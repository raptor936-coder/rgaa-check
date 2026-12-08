// Analyse de plusieurs pages : recherche des pages (plan du site, liens) et jeton d'analyse groupée.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

let server: http.Server;
let port = 0;
const hits: string[] = [];
let discover: typeof import('../src/discover.ts');
let app: Awaited<ReturnType<typeof import('../src/index.ts').buildServer>>;

const base = () => `http://127.0.0.1:${port}`;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    hits.push(`${req.headers.host}${req.url}`);
    const send = (type: string, body: string) => {
      res.writeHead(200, { 'Content-Type': type });
      res.end(body);
    };
    const page = (title: string, body: string) =>
      send('text/html; charset=utf-8', `<!DOCTYPE html><html lang="fr"><head><title>${title}</title></head><body><main><h1>${title}</h1>${body}</main></body></html>`);
    if (req.url === '/robots.txt') return send('text/plain', `User-agent: *\nSitemap: ${base()}/sitemap-index.xml\n`);
    if (req.url === '/sitemap.xml') {
      res.writeHead(404);
      return res.end();
    }
    if (req.url === '/protege/sitemap.xml') {
      res.writeHead(202, { 'Content-Type': 'text/html; charset=UTF-8', 'Content-Length': '0', 'x-amzn-waf-action': 'challenge' });
      return res.end();
    }
    if (req.url === '/sitemap-index.xml')
      return send('application/xml', `<?xml version="1.0"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${base()}/sitemap-1.xml</loc></sitemap><sitemap><loc>http://localhost:${port}/secret.xml</loc></sitemap></sitemapindex>`);
    if (req.url === '/sitemap-1.xml')
      return send(
        'application/xml',
        `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', '/formations', '/formations?utm_source=x&amp;page=2', '/brochure.pdf', '/user/login', 'https://exemple.org/ailleurs']
          .map((p) => `<url><loc>${p.startsWith('http') ? p : base() + p}</loc></url>`)
          .join('')}</urlset>`,
      );
    if (req.url === '/accueil')
      return page(
        'Accueil',
        `<a href="/formations">Formations</a> <a href="/contact#form">Contact</a> <a href="/contact">Contact</a> <a href="/doc.pdf">PDF</a> <a href="https://exemple.org/">Ailleurs</a> <a href="http://localhost:${port}/secret">Interne</a> <a href="mailto:a@b.fr">Mail</a> <a href="/fr/admin/content">Admin</a>`,
      );
    if (req.url === '/formations' || req.url === '/contact' || req.url === '/') return page('Page', '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">');
    if (req.url?.startsWith('/secret')) return send('text/html', 'SECRET');
    res.writeHead(404, { 'Content-Type': 'text/html' });
    res.end('introuvable');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
  process.env.RGAA_ALLOWED_PRIVATE_HOSTS = '127.0.0.1';
  process.env.RGAA_ALLOWED_PORTS = `80,443,${port}`;
  process.env.RGAA_RATE_LIMIT = '2';
  process.env.RGAA_SITE_MAX_PAGES = '3';
  process.env.LOG_LEVEL = 'silent';
  discover = await import('../src/discover.ts');
  app = await (await import('../src/index.ts')).buildServer();
});

afterAll(async () => {
  await app?.close();
  server.close();
});

describe('recherche des pages d’un site', () => {
  it('lit le plan du site (robots.txt, index de plans) et ne garde que les pages du site', async () => {
    const before = hits.length;
    const r = await discover.discoverPages({ mode: 'plan', url: `${base()}/` }, '1.1.1.1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.urls).toEqual([`${base()}/`, `${base()}/formations`, `${base()}/formations?page=2`]);
    expect(hits.slice(before).some((h) => h.startsWith('localhost'))).toBe(false);
  });

  it('collecte les liens de la page de départ (même site, sans documents ni pages techniques)', async () => {
    const r = await discover.discoverPages({ mode: 'liens', url: `${base()}/accueil`, max: 10 }, '1.1.1.1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.urls).toEqual([`${base()}/accueil`, `${base()}/formations`, `${base()}/contact`]);
  });

  it('liste d’adresses : adresses internes et invalides écartées, limite appliquée', async () => {
    const r = await discover.discoverPages(
      { mode: 'liste', urls: [`${base()}/formations`, 'http://localhost/x', 'ftp://a.fr/', `${base()}/contact`, `${base()}/`, `${base()}/accueil`], max: 50 },
      '1.1.1.1',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.urls).toHaveLength(3);
    expect(r.urls.some((u) => u.includes('localhost'))).toBe(false);
    expect(r.notes.join(' ')).toMatch(/ignorée|écartées/);
  });

  it('réutilise la liste des pages d’un site pendant une heure (le plan n’est pas relu)', async () => {
    discover.clearDiscoverCache();
    const first = await discover.discoverPages({ mode: 'plan', url: `${base()}/` }, '1.1.1.2');
    const before = hits.length;
    const again = await discover.discoverPages({ mode: 'plan', url: `${base()}/` }, '1.1.1.3');
    expect(hits.length).toBe(before);
    expect(again.ok && first.ok && again.urls).toEqual(first.ok && first.urls);
    if (again.ok) expect(again.notes.join(' ')).toMatch(/moins d’une heure/);
  });

  it('plusieurs analyses de site en même temps derrière une même adresse IP', async () => {
    const ip = '1.1.1.4';
    const a = await discover.discoverPages({ mode: 'liste', urls: [`${base()}/formations`] }, ip);
    const b = await discover.discoverPages({ mode: 'liste', urls: [`${base()}/contact`] }, ip);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    // Le jeton du premier testeur reste valable après celui du second (3 par adresse par défaut).
    expect(discover.jobAllows(a.job, ip, `${base()}/formations`)).toBe(true);
    expect(discover.jobAllows(b.job, ip, `${base()}/contact`)).toBe(true);
    // Au-delà, le plus ancien est remplacé.
    await discover.discoverPages({ mode: 'liste', urls: [`${base()}/`] }, ip);
    await discover.discoverPages({ mode: 'liste', urls: [`${base()}/accueil`] }, ip);
    expect(discover.jobAllows(a.job, ip, `${base()}/formations`)).toBe(false);
    expect(discover.jobAllows(b.job, ip, `${base()}/contact`)).toBe(true);
  });

  it('plan du site absent : message explicite', async () => {
    const r = await discover.discoverPages({ mode: 'plan', url: `${base()}/inexistant/sitemap.xml` }, '1.1.1.1');
    expect(r).toMatchObject({ ok: false, code: 'NO_SITEMAP' });
  });

  it('plan du site refusé par une protection anti-robots : message explicite', async () => {
    const r = await discover.discoverPages({ mode: 'plan', url: `${base()}/protege/sitemap.xml` }, '1.1.1.1');
    expect(r).toMatchObject({ ok: false, code: 'SITE_PROTECTION' });
    if (!r.ok) expect(r.message).toMatch(/protection anti-robots/);
  });

  it('normalisation des adresses candidates', () => {
    const b = new URL('https://www.esiee-it.fr/fr');
    expect(discover.normalizeCandidate('/fr/formations#haut', b, true)).toBe('https://www.esiee-it.fr/fr/formations');
    expect(discover.normalizeCandidate('https://esiee-it.fr/fr/a?utm_medium=x&p=1', b, true)).toBe('https://esiee-it.fr/fr/a?p=1');
    expect(discover.normalizeCandidate('/sites/default/files/x.pdf', b, true)).toBeNull();
    expect(discover.normalizeCandidate('/fr/user/login', b, true)).toBeNull();
    expect(discover.normalizeCandidate('https://autre.fr/', b, true)).toBeNull();
    expect(discover.normalizeCandidate('javascript:alert(1)', b, true)).toBeNull();
  });
});

describe('en-têtes sans intégration Drupal', () => {
  it("l'application refuse d'être affichée dans un autre site", async () => {
    const r = await app.inject({ method: 'GET', url: '/api/health' });
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(r.headers['x-frame-options']).toBe('DENY');
  });
});

describe('jeton d’analyse groupée', () => {
  const analyze = (url: string, job?: string) => app.inject({ method: 'POST', url: '/api/analyze-url', payload: job ? { url, job } : { url } });

  it('les pages du jeton échappent à la limite par minute, pas les autres', async () => {
    const d = await app.inject({ method: 'POST', url: '/api/site/discover', payload: { mode: 'liste', urls: [`${base()}/formations`, `${base()}/contact`, `${base()}/`] } });
    const { job, urls } = d.json() as { job: string; urls: string[] };
    expect(urls).toHaveLength(3);
    // 3 analyses avec le jeton alors que la limite est de 2 par minute.
    for (const u of urls) expect((await analyze(u, job)).statusCode).toBe(200);
    // Sans jeton (ou pour une page hors du jeton), la limite s'applique.
    expect((await analyze(`${base()}/accueil`, job)).statusCode).toBe(200);
    expect((await analyze(`${base()}/accueil`, job)).statusCode).toBe(200);
    expect((await analyze(`${base()}/accueil`)).statusCode).toBe(429);
    expect((await analyze(`${base()}/formations`, 'faux-jeton')).statusCode).toBe(429);
  }, 60_000);
});
