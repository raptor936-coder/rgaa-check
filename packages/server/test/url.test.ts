// Analyse d'URL : chargement réel dans Chromium via le proxy filtrant, protections SSRF.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

let server: http.Server;
let port = 0;
const hits: string[] = [];
let mod: typeof import('../src/analyze-url.ts');

beforeAll(async () => {
  server = http.createServer((req, res) => {
    hits.push(`${req.headers.host}${req.url}`);
    const html = (body: string) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!DOCTYPE html><html lang="fr"><head><title>Page de test</title></head><body><main>${body}</main></body></html>`);
    };
    if (req.url === '/ok') return html('<h1>Test</h1><img src="/logo.png"><p><a href="/x">En savoir plus</a></p>');
    if (req.url === '/js') return html('<h1>JS</h1><div id="c"></div><script>document.getElementById("c").innerHTML = \'<button></button>\'</script>');
    if (req.url === '/redirect') {
      res.writeHead(302, { Location: `http://localhost:${port}/secret` });
      return res.end();
    }
    if (req.url === '/piege') return html(`<h1>Piège</h1><img alt="x" src="http://localhost:${port}/secret.png"><iframe title="t" src="http://localhost:${port}/secret-frame"></iframe>`);
    if (req.url === '/traceurs')
      return html('<h1>Mesure</h1><script src="https://www.googletagmanager.com/gtag/js?id=G-TEST"></script><img alt="" src="https://ad.doubleclick.net/pixel">');
    // Protection anti-robots : défi franchi par le navigateur (rechargement), ou blocage complet.
    if (req.url === '/defi') {
      if (req.headers.cookie?.includes('defi=ok')) return html('<h1>Contenu réel</h1><p>Texte de la page, assez long pour être analysé normalement par l’outil, une fois le défi de la protection franchi par le navigateur.</p>');
      res.writeHead(202, { 'Content-Type': 'text/html', 'x-amzn-waf-action': 'challenge' });
      return res.end("<script>document.cookie='defi=ok';location.reload()</script>");
    }
    if (req.url === '/bloque') {
      res.writeHead(202, { 'Content-Type': 'text/html; charset=UTF-8', 'Content-Length': '0', 'x-amzn-waf-action': 'challenge' });
      return res.end();
    }
    if (req.url === '/json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end('{}');
    }
    if (req.url?.startsWith('/secret')) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end('SECRET');
    }
    if (req.url === '/logo.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      return res.end();
    }
    res.writeHead(404, { 'Content-Type': 'text/html' });
    res.end('introuvable');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
  // Seul 127.0.0.1 est autorisé pour les tests ; « localhost » reste interdit.
  process.env.RGAA_ALLOWED_PRIVATE_HOSTS = '127.0.0.1';
  process.env.RGAA_ALLOWED_PORTS = `80,443,${port}`;
  mod = await import('../src/analyze-url.ts');
});

afterAll(async () => {
  await mod?.shutdown();
  server.close();
});

const base = () => `http://127.0.0.1:${port}`;

describe('analyse d’une URL', () => {
  it('analyse une page accessible et renvoie le DOM rendu et les résultats axe', async () => {
    const r = await mod.analyzeUrl(`${base()}/ok`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.title).toBe('Page de test');
    expect(r.runner.violations.map((v) => v.id)).toContain('image-alt');
    expect(r.rendered).toContain('<img src="/logo.png">');
  });

  it('analyse le DOM après exécution du JavaScript de la page', async () => {
    const r = await mod.analyzeUrl(`${base()}/js`);
    expect(r.ok && r.runner.violations.map((v) => v.id)).toContain('button-name');
  });

  it('bloque une redirection vers une adresse interne', async () => {
    const before = hits.length;
    const r = await mod.analyzeUrl(`${base()}/redirect`);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('BLOCKED_HOST');
    expect(hits.slice(before).some((h) => h.startsWith('localhost') && h.includes('/secret'))).toBe(false);
  });

  it('bloque les ressources (images, iframes) pointant vers une adresse interne', async () => {
    const before = hits.length;
    const r = await mod.analyzeUrl(`${base()}/piege`);
    expect(r.ok).toBe(true);
    expect(hits.slice(before).filter((h) => h.startsWith('localhost'))).toEqual([]);
    if (r.ok) expect(r.limitations.join(' ')).toMatch(/bloquée/);
  });

  it('bloque la mesure d’audience et la publicité, et le signale', async () => {
    const r = await mod.analyzeUrl(`${base()}/traceurs`);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.limitations.join(' ')).toMatch(/2 requête\(s\) de mesure d'audience ou de publicité bloquée\(s\)/);
  });

  it('protection anti-robots : défi franchi par le navigateur, ou blocage signalé sans analyser la page de blocage', async () => {
    const ok = await mod.analyzeUrl(`${base()}/defi`);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.rendered).toContain('Contenu réel');
    expect(await mod.analyzeUrl(`${base()}/bloque`)).toMatchObject({ ok: false, code: 'SITE_PROTECTION' });
  });

  it('message explicite pour une page introuvable', async () => {
    const r = await mod.analyzeUrl(`${base()}/nexiste-pas`);
    expect(r).toMatchObject({ ok: false, code: 'HTTP_404' });
  });

  it('refuse un contenu qui n’est pas du HTML', async () => {
    const r = await mod.analyzeUrl(`${base()}/json`);
    expect(r).toMatchObject({ ok: false, code: 'NOT_HTML' });
  });

  it('refuse les adresses locales, privées et les schémas non web', async () => {
    for (const u of ['http://localhost/', 'http://10.0.0.1/', 'http://169.254.169.254/', 'http://[::1]/', 'file:///etc/passwd', 'javascript:alert(1)', 'http://0177.0.0.1/']) {
      const r = await mod.analyzeUrl(u);
      expect(r.ok, u).toBe(false);
    }
  });
});
