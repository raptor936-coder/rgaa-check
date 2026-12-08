// Mode B – récupération d'une page publique dans Chromium (via le proxy filtrant) et analyse axe-core.
// Architecture prévue pour l'analyse de plusieurs pages : analyzeUrl() traite une page et peut être
// appelée par un futur explorateur de site (file d'attente + même navigateur partagé).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium, type Browser, type Page } from 'playwright';
import { disabledRules, type RunnerOutput } from '@rgaa/core';
import { config } from './config.ts';
import { FilteringProxy, type ProxySession } from './proxy.ts';
import { BlockedError, resolveAllowed, validateUrlSyntax } from './ssrf.ts';
import { isBotChallenge } from './protection.ts';
import { isTracker } from './trackers.ts';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const locale = JSON.parse(readFileSync(require.resolve('axe-core/locales/fr.json'), 'utf8'));
const runnerSource = readFileSync(new URL('../../core/src/axe/runner.js', import.meta.url), 'utf8');

export interface UrlAnalysisOk {
  ok: true;
  url: string;
  finalUrl: string;
  status: number;
  title: string;
  rendered: string;
  runner: RunnerOutput;
  limitations: string[];
  partial: boolean;
}
export interface UrlAnalysisError {
  ok: false;
  code: string;
  message: string;
}

/* ------------------------- Navigateur partagé et file d'attente ------------------------- */

let proxy: FilteringProxy | null = null;
let browserPromise: Promise<Browser> | null = null;

async function getBrowser(): Promise<{ browser: Browser; proxy: FilteringProxy }> {
  if (!proxy) {
    proxy = new FilteringProxy();
    await proxy.start();
  }
  const p = proxy;
  browserPromise ??= chromium
    .launch({
      proxy: { server: `http://127.0.0.1:${p.port}` },
      args: [
        // Sans cette option, Chromium contourne le proxy pour localhost / 127.0.0.1.
        '--proxy-bypass-list=<-loopback>',
        // Pas de WebRTC hors proxy (évite les connexions UDP directes).
        '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
        '--disable-features=WebRtcHideLocalIpsWithMdns',
      ],
    })
    .then((b) => {
      b.on('disconnected', () => (browserPromise = null));
      return b;
    });
  return { browser: await browserPromise, proxy: p };
}

export async function shutdown() {
  if (browserPromise) await (await browserPromise).close().catch(() => {});
  if (proxy) await proxy.stop().catch(() => {});
}

let running = 0;
const queue: (() => void)[] = [];
export async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= config.maxConcurrent) {
    if (queue.length >= config.maxQueue) throw new BlockedError('BUSY', 'Le service est très sollicité : réessayez dans une minute.');
    await new Promise<void>((resolve) => queue.push(resolve));
  }
  running++;
  try {
    return await fn();
  } finally {
    running--;
    queue.shift()?.();
  }
}

/* --------------------------------------- Analyse --------------------------------------- */

const HTTP_MESSAGES: Record<number, string> = {
  401: 'La page est protégée par une authentification (401) : seules les pages publiques peuvent être analysées.',
  403: "L'accès à la page est refusé (403) : elle est peut-être protégée ou bloque les robots.",
  404: 'La page est introuvable (404).',
  410: "La page n'existe plus (410).",
  429: 'Le site limite le nombre de requêtes (429) : réessayez plus tard.',
};

export async function analyzeUrl(raw: string): Promise<UrlAnalysisOk | UrlAnalysisError> {
  try {
    const url = validateUrlSyntax(raw.trim());
    await resolveAllowed(url.hostname); // erreur explicite avant même de lancer le navigateur
    return await withSlot(() => withTimeout(run(url), config.totalTimeoutMs));
  } catch (e) {
    if (e instanceof BlockedError) return { ok: false, code: e.code, message: e.message };
    return { ok: false, code: 'ERROR', message: `La page n'a pas pu être analysée : ${(e as Error).message}` };
  }
}

export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new BlockedError('TIMEOUT', `L'analyse a dépassé le délai maximal de ${Math.round(ms / 1000)} secondes.`)), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

/**
 * Ouvre une page dans un contexte de navigateur isolé, dont tout le trafic passe par le proxy
 * filtrant (identifiants propres à ce contexte), et la ferme après usage. Utilisé pour l'analyse
 * d'une page et pour la recherche des pages d'un site.
 */
export interface PageStats {
  /** Requêtes de mesure d'audience ou de publicité bloquées. */
  trackers: number;
}

export async function withProxiedPage<T>(fn: (page: Page, session: ProxySession, stats: PageStats) => Promise<T>): Promise<T> {
  const { browser, proxy: px } = await getBrowser();
  const session = px.open();
  const context = await browser.newContext({
    proxy: { server: `http://127.0.0.1:${px.port}`, username: session.id, password: session.secret },
    viewport: { width: 1280, height: 900 },
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    userAgent: config.userAgent,
    javaScriptEnabled: true,
    bypassCSP: true, // nécessaire pour injecter axe-core dans la page
    serviceWorkers: 'block',
    acceptDownloads: false,
    permissions: [],
  });
  const stats: PageStats = { trackers: 0 };
  try {
    const page = await context.newPage();
    // Seconde barrière (en plus du proxy) : schémas autorisés et volume, médias non chargés.
    await page.route('**/*', (route) => {
      const req = route.request();
      if (!/^(https?|data|blob):/i.test(req.url())) return route.abort('blockedbyclient');
      if (req.resourceType() === 'media' || session.exceeded) return route.abort('blockedbyclient');
      if (isTracker(req.url())) {
        stats.trackers++;
        return route.abort('blockedbyclient');
      }
      return route.continue();
    });
    page.on('dialog', (d) => d.dismiss().catch(() => {}));
    page.on('popup', (p) => p.close().catch(() => {}));
    return await fn(page, session, stats);
  } finally {
    await context.close().catch(() => {});
    px.close(session);
  }
}

async function run(url: URL): Promise<UrlAnalysisOk | UrlAnalysisError> {
  return withProxiedPage(async (page, session, stats) => {
    const limitations: string[] = [];
    let partial = false;
    let response;
    try {
      response = await page.goto(url.href, { waitUntil: 'load', timeout: config.navigationTimeoutMs });
    } catch (e) {
      const msg = (e as Error).message;
      if (/Timeout/i.test(msg)) {
        partial = true;
        limitations.push("La page n'a pas fini de se charger dans le délai imparti : l'analyse porte sur l'état atteint à ce moment-là.");
      } else if (/ERR_TUNNEL_CONNECTION_FAILED|ERR_PROXY|403/.test(msg) && session.blocked.size) {
        return {
          ok: false,
          code: 'BLOCKED_HOST',
          message: "La page redirige vers une adresse interne ou non autorisée : l'analyse a été bloquée par sécurité.",
        };
      } else if (/ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_REFUSED|ERR_CONNECTION_TIMED_OUT|ERR_ADDRESS_UNREACHABLE/.test(msg)) {
        return { ok: false, code: 'UNREACHABLE', message: 'Le site ne répond pas ou est injoignable depuis le serveur.' };
      } else if (/ERR_CERT|SSL/.test(msg)) {
        return { ok: false, code: 'TLS', message: 'Le certificat HTTPS du site est invalide : la page ne peut pas être analysée en sécurité.' };
      } else {
        return { ok: false, code: 'NAVIGATION', message: `Impossible de charger la page (${msg.split('\n')[0].slice(0, 160)}).` };
      }
    }
    const status = response?.status() ?? 0;
    if (response?.headers()['x-rgaa-blocked'])
      return { ok: false, code: 'BLOCKED_HOST', message: "La page redirige vers une adresse interne ou non autorisée : l'analyse a été bloquée par sécurité." };
    if (response && status >= 400)
      return { ok: false, code: `HTTP_${status}`, message: HTTP_MESSAGES[status] ?? `Le serveur a répondu avec une erreur (HTTP ${status}).` };
    const ctype = (response?.headers()['content-type'] ?? '').toLowerCase();
    if (response && ctype && !ctype.includes('html'))
      return { ok: false, code: 'NOT_HTML', message: `L'adresse ne renvoie pas une page HTML (type : ${ctype.split(';')[0]}).` };
    // Première réponse d'une protection anti-robots : un navigateur ordinaire peut la franchir de
    // lui-même (rechargement automatique). Sinon, on n'analyse pas la page de blocage.
    const challenged = !!response && isBotChallenge(status, response.headers());

    // Laisse le temps aux contenus chargés en JavaScript (sans attendre indéfiniment).
    await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {
      limitations.push('Des requêtes étaient encore en cours après le chargement : certains contenus tardifs peuvent manquer.');
    });
    const finalUrl = page.url();
    if (!/^https?:/.test(finalUrl)) return { ok: false, code: 'NAVIGATION', message: "La page n'a pas pu être chargée." };
    // Le défi se résout en quelques secondes au plus ; la page réelle doit alors avoir un contenu.
    if (
      challenged &&
      !(await page
        .waitForFunction(() => (document.body?.innerText ?? '').trim().length >= 100, null, { timeout: 6000 })
        .then(() => page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {}))
        .then(() => true)
        .catch(() => false))
    )
      return {
        ok: false,
        code: 'SITE_PROTECTION',
        message: "Le site a refusé l'accès automatique à cette page (protection anti-robots). Réessayez plus tard ; pour une solution durable, l'équipe du site peut autoriser l'outil.",
      };

    if (session.exceeded) {
      partial = true;
      limitations.push(
        `Le volume maximal téléchargeable (${Math.round(config.maxTotalBytes / 1024 / 1024)} Mo) a été atteint : certaines ressources n'ont pas été chargées.`,
      );
    }
    if (stats.trackers)
      limitations.push(
        `${stats.trackers} requête(s) de mesure d'audience ou de publicité bloquée(s) (Google Tag Manager, Matomo…) : elles n'ont pas d'effet sur l'accessibilité du contenu, et l'analyse n'est pas comptée dans les statistiques du site.`,
      );
    if (session.blocked.size) limitations.push(`${session.blocked.size} ressource(s) pointant vers des adresses non autorisées ont été bloquées.`);

    // Injection d'axe-core et du script d'analyse (sans ajouter d'élément au DOM).
    await page.evaluate(`${axeSource}\n;${runnerSource}`);
    const runner = (await page.evaluate((opts) => (window as unknown as { __rgaaRun: (o: unknown) => Promise<unknown> }).__rgaaRun(opts), {
      root: 'document',
      disableRules: disabledRules('page'),
      locale,
    })) as RunnerOutput;

    const rendered = await page.content();
    if (Buffer.byteLength(rendered) > config.maxHtmlBytes)
      return {
        ok: false,
        code: 'TOO_LARGE',
        message: `La page rendue dépasse ${Math.round(config.maxHtmlBytes / 1024 / 1024)} Mo : elle est trop volumineuse pour être analysée.`,
      };

    const signals = await page.evaluate(() => ({
      password: !!document.querySelector('input[type="password"]'),
      iframes: document.querySelectorAll('iframe').length,
      cookieBanner: !!document.querySelector(
        '[id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i], #tarteaucitronRoot, #didomi-host, #onetrust-banner-sdk',
      ),
    }));
    if (signals.password)
      limitations.push("La page contient un champ de mot de passe : il s'agit peut-être d'une page de connexion et non du contenu attendu.");
    if (signals.cookieBanner)
      limitations.push('Un bandeau de gestion des cookies semble présent : il a été analysé tel quel et peut masquer une partie de la page.');
    if (signals.iframes) limitations.push(`${signals.iframes} cadre(s) (iframe) présent(s) : leur contenu n'est pas analysé.`);
    limitations.push(
      "Page rendue par Chromium sur le serveur (1280 × 900 px), dans son état initial : menus fermés, aucune interaction (survol, clavier, ouverture de fenêtres) n'est testée. Le zoom, l'adaptation mobile et la navigation au clavier doivent être vérifiés manuellement.",
    );

    return { ok: true, url: url.href, finalUrl, status, title: runner.title ?? '', rendered, runner, limitations, partial };
  });
}
