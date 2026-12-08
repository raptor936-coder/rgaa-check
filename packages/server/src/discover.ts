// Analyse de plusieurs pages : recherche des pages d'un site et autorisations d'analyse groupée.
// Toutes les requêtes passent par le navigateur isolé et le proxy filtrant (mêmes protections SSRF
// que l'analyse d'une page). Seules les pages du même site que l'adresse de départ sont retenues.
import { randomBytes } from 'node:crypto';
import { config } from './config.ts';
import { withProxiedPage, withSlot, withTimeout } from './analyze-url.ts';
import { BlockedError, resolveAllowed, validateUrlSyntax } from './ssrf.ts';
import { isBotChallenge } from './protection.ts';

export type DiscoverMode = 'plan' | 'liens' | 'liste';

export interface DiscoverOk {
  ok: true;
  mode: DiscoverMode;
  /** Pages retenues (au plus `max`), dans l'ordre de découverte. */
  urls: string[];
  /** Nombre de pages trouvées avant la limite. */
  found: number;
  /** Jeton autorisant l'analyse de ces pages sans limitation de débit par minute. */
  job: string;
  expiresAt: string;
  notes: string[];
}
export interface DiscoverError {
  ok: false;
  code: string;
  message: string;
}

/** Fichiers qui ne sont pas des pages HTML (documents, images, archives…). */
const NOT_PAGE = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|csv|txt|xml|json|zip|rar|7z|gz|tar|jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?|mp[34]|m4[av]|webm|ogg|wav|avi|mov|woff2?|ttf|eot|css|js|ics|vcf|exe|dmg|apk)$/i;
/** Pages techniques Drupal sans intérêt pour un contrôle de contenu (connexion, administration…). */
const TECHNICAL = /^\/(?:[a-z]{2}\/)?(?:user|admin|node\/add|node\/\d+\/(?:edit|delete|revisions)|batch|cron|update\.php|install\.php|core\/|sites\/[^/]+\/files\/|filter\/tips|search|recherche)(?:[/?]|$)/i;

/** Normalise une adresse : sans fragment, sans identifiants ; null si elle doit être écartée. */
export function normalizeCandidate(raw: string, base: URL, sameHost: boolean): string | null {
  let u: URL;
  try {
    u = new URL(raw, base);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  if (sameHost && u.hostname.replace(/^www\./, '') !== base.hostname.replace(/^www\./, '')) return null;
  u.hash = '';
  if (NOT_PAGE.test(u.pathname) || TECHNICAL.test(u.pathname)) return null;
  // Paramètres de suivi retirés ; les autres sont conservés (pagination, filtres…).
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_)/i.test(k)) u.searchParams.delete(k);
  return u.href;
}

/** Extrait les adresses <loc> d'un plan de site XML (urlset ou sitemapindex). */
export function parseSitemap(xml: string): { pages: string[]; sitemaps: string[] } {
  const decode = (s: string) =>
    s
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .trim();
  const locs = (block: string) => [...block.matchAll(/<(?:\w+:)?loc>([\s\S]*?)<\/(?:\w+:)?loc>/gi)].map((m) => decode(m[1]));
  const isIndex = /<(?:\w+:)?sitemapindex[\s>]/i.test(xml);
  return isIndex ? { pages: [], sitemaps: locs(xml) } : { pages: locs(xml), sitemaps: [] };
}

/* ------------------------------------ Jetons ------------------------------------ */

interface Job {
  ip: string;
  urls: Set<string>;
  remaining: number;
  expires: number;
}
const jobs = new Map<string, Job>();
const JOB_TTL_MS = 2 * 60 * 60 * 1000;

function createJob(ip: string, urls: string[]): { job: string; expiresAt: string } {
  const now = Date.now();
  for (const [k, j] of jobs) if (j.expires < now) jobs.delete(k);
  // Au plus `jobsPerIp` analyses groupées actives par adresse IP : au-delà, la plus ancienne est
  // remplacée (Map : ordre d'insertion).
  const own = [...jobs].filter(([, j]) => j.ip === ip);
  for (const [k] of own.slice(0, Math.max(0, own.length - config.jobsPerIp + 1))) jobs.delete(k);
  const job = randomBytes(18).toString('base64url');
  // Chaque page peut être relancée une fois (erreur passagère).
  jobs.set(job, { ip, urls: new Set(urls), remaining: urls.length * 2, expires: now + JOB_TTL_MS });
  return { job, expiresAt: new Date(now + JOB_TTL_MS).toISOString() };
}

/** Vrai si l'analyse de cette page est couverte par le jeton (la limite par minute ne s'applique pas). */
export function jobAllows(job: string | undefined, ip: string, url: string | undefined): boolean {
  if (!job || !url) return false;
  const j = jobs.get(job);
  return !!j && j.ip === ip && j.expires > Date.now() && j.remaining > 0 && j.urls.has(url);
}
/** Décompte une analyse effectuée avec le jeton. */
export function consumeJob(job: string) {
  const j = jobs.get(job);
  if (j) j.remaining--;
}

/* ----------------------------------- Recherche ----------------------------------- */

type Fetched = { text: string | null; protected: boolean };

async function fetchText(page: import('playwright').Page, url: string): Promise<Fetched> {
  const res = await page.goto(url, { waitUntil: 'commit', timeout: config.navigationTimeoutMs }).catch(() => null);
  if (!res || res.headers()['x-rgaa-blocked']) return { text: null, protected: false };
  if (isBotChallenge(res.status(), res.headers())) return { text: null, protected: true };
  if (res.status() >= 400) return { text: null, protected: false };
  const body = await res.body().catch(() => null);
  if (!body || body.length > config.maxTotalBytes) return { text: null, protected: false };
  return { text: body.toString('utf8'), protected: false };
}

async function fromSitemap(start: URL, max: number, notes: string[]): Promise<string[]> {
  return withProxiedPage(async (page) => {
    const queue: string[] = [];
    let blockedByProtection = false;
    if (/\.xml$/i.test(start.pathname)) queue.push(start.href);
    else {
      queue.push(new URL('/sitemap.xml', start).href);
      const robots = await fetchText(page, new URL('/robots.txt', start).href);
      blockedByProtection ||= robots.protected;
      for (const m of robots.text?.matchAll(/^\s*sitemap:\s*(\S+)/gim) ?? []) if (!queue.includes(m[1])) queue.push(m[1]);
    }
    const pages: string[] = [];
    const seen = new Set<string>();
    let fetched = 0;
    // Plan de site principal + au plus 10 plans secondaires (index de plans de site).
    while (queue.length && fetched < 11 && pages.length < max * 4) {
      const sm = queue.shift()!;
      const norm = normalizeSitemapUrl(sm, start);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      fetched++;
      const { text: xml, protected: prot } = await fetchText(page, norm);
      blockedByProtection ||= prot;
      if (!xml || !/<(?:\w+:)?(urlset|sitemapindex)[\s>]/i.test(xml)) continue;
      const parsed = parseSitemap(xml);
      queue.push(...parsed.sitemaps);
      pages.push(...parsed.pages);
    }
    if (!fetched || !seen.size) notes.push('Aucun plan de site trouvé.');
    if (!pages.length && blockedByProtection)
      throw new BlockedError(
        'SITE_PROTECTION',
        "Le site a refusé la lecture automatique de son plan (protection anti-robots). Essayez « Liens d'une page », ou ouvrez le plan du site dans votre navigateur et collez ses adresses dans « Liste d'adresses ». Pour une solution durable, l'équipe du site peut autoriser l'outil.",
      );
    if (!pages.length) throw new BlockedError('NO_SITEMAP', `Aucun plan de site exploitable n'a été trouvé (${new URL('/sitemap.xml', start).href}). Essayez « Liens d'une page » ou une liste d'adresses.`);
    return pages;
  });
}

function normalizeSitemapUrl(raw: string, start: URL): string | null {
  try {
    const u = new URL(raw, start);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (u.hostname.replace(/^www\./, '') !== start.hostname.replace(/^www\./, '')) return null;
    if (/\.gz$/i.test(u.pathname)) return null; // plans compressés non pris en charge
    return u.href;
  } catch {
    return null;
  }
}

async function fromLinks(start: URL): Promise<string[]> {
  return withProxiedPage(async (page) => {
    const res = await page.goto(start.href, { waitUntil: 'load', timeout: config.navigationTimeoutMs }).catch((e: Error) => {
      if (/Timeout/i.test(e.message)) return null;
      throw new BlockedError('NAVIGATION', "La page de départ n'a pas pu être chargée.");
    });
    if (res?.headers()['x-rgaa-blocked']) throw new BlockedError('BLOCKED_HOST', "La page redirige vers une adresse interne ou non autorisée : la recherche a été bloquée par sécurité.");
    if (res && res.status() >= 400) throw new BlockedError(`HTTP_${res.status()}`, `La page de départ renvoie une erreur (HTTP ${res.status()}).`);
    await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
    const finalUrl = page.url();
    const hrefs = await page.evaluate(() => Array.from(document.querySelectorAll('a[href]'), (a) => (a as HTMLAnchorElement).href));
    return [finalUrl, ...hrefs];
  });
}

/* ---------------------------- Mémoire des recherches ---------------------------- */
// La liste brute des pages d'un site (plan du site ou liens d'une page) est réutilisée pendant
// une heure : plusieurs testeurs analysant le même site ne relisent pas son plan à chaque fois,
// ce qui ménage le site (et sa protection anti-robots).

const discoverCache = new Map<string, { candidates: string[]; notes: string[]; until: number }>();

function cached(key: string): { candidates: string[]; notes: string[] } | null {
  const c = discoverCache.get(key);
  if (!c) return null;
  if (c.until < Date.now()) {
    discoverCache.delete(key);
    return null;
  }
  return c;
}

function remember(key: string, candidates: string[], notes: string[]) {
  if (!config.discoverCacheMs) return;
  if (discoverCache.size >= 50) discoverCache.delete(discoverCache.keys().next().value!);
  discoverCache.set(key, { candidates, notes: [...notes], until: Date.now() + config.discoverCacheMs });
}

/** Vide la mémoire des recherches (tests). */
export function clearDiscoverCache() {
  discoverCache.clear();
}

export async function discoverPages(input: { mode: DiscoverMode; url?: string; urls?: string[]; max?: number }, ip: string): Promise<DiscoverOk | DiscoverError> {
  const max = Math.max(1, Math.min(input.max ?? config.siteMaxPages, config.siteMaxPages));
  const notes: string[] = [];
  try {
    let candidates: string[];
    let base: URL;
    if (input.mode === 'liste') {
      const list = (input.urls ?? []).map((u) => u.trim()).filter(Boolean);
      if (!list.length) throw new BlockedError('EMPTY', 'Saisissez au moins une adresse.');
      base = validateUrlSyntax(list[0]);
      candidates = list;
    } else {
      base = validateUrlSyntax((input.url ?? '').trim());
      await resolveAllowed(base.hostname);
      const key = `${input.mode}|${base.href}`;
      const hit = cached(key);
      if (hit) {
        candidates = hit.candidates;
        notes.push(...hit.notes, 'Liste des pages reprise d’une recherche faite il y a moins d’une heure.');
      } else {
        // Le plan du site est lu en entier (jusqu'au maximum autorisé), quelle que soit la limite demandée,
        // pour que la liste mémorisée serve aussi à une recherche plus large.
        const own: string[] = [];
        candidates = await withSlot(() => withTimeout(input.mode === 'plan' ? fromSitemap(base, config.siteMaxPages, own) : fromLinks(base), config.totalTimeoutMs));
        notes.push(...own);
        remember(key, candidates, own);
      }
    }
    const sameHost = input.mode !== 'liste';
    const urls: string[] = [];
    const rejected: string[] = [];
    for (const c of candidates) {
      const n = input.mode === 'liste' ? normalizeListed(c) : normalizeCandidate(c, base, sameHost);
      if (!n) {
        if (input.mode === 'liste') rejected.push(c);
        continue;
      }
      if (!urls.includes(n)) urls.push(n);
    }
    if (rejected.length) notes.push(`${rejected.length} adresse(s) invalide(s) ou non autorisée(s) ignorée(s) : ${rejected.slice(0, 5).join(', ')}${rejected.length > 5 ? '…' : ''}`);
    // Vérification réseau de chaque nom d'hôte (une fois par hôte).
    const hosts = [...new Set(urls.map((u) => new URL(u).hostname))];
    const blocked = new Set<string>();
    for (const h of hosts) await resolveAllowed(h).catch(() => blocked.add(h));
    const allowed = urls.filter((u) => !blocked.has(new URL(u).hostname));
    if (blocked.size) notes.push(`Adresses internes, privées ou introuvables écartées : ${[...blocked].join(', ')}.`);
    if (!allowed.length) throw new BlockedError('NO_PAGES', "Aucune page analysable n'a été trouvée.");
    const kept = allowed.slice(0, max);
    if (allowed.length > max) notes.push(`${allowed.length} pages trouvées : seules les ${max} premières sont proposées (limite de l'outil).`);
    return { ok: true, mode: input.mode, urls: kept, found: allowed.length, ...createJob(ip, kept), notes };
  } catch (e) {
    if (e instanceof BlockedError) return { ok: false, code: e.code, message: e.message };
    return { ok: false, code: 'ERROR', message: `La recherche des pages a échoué : ${(e as Error).message}` };
  }
}

function normalizeListed(raw: string): string | null {
  try {
    const u = validateUrlSyntax(raw);
    u.hash = '';
    return u.href;
  } catch {
    return null;
  }
}
