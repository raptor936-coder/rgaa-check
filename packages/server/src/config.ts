// Configuration par variables d'environnement (valeurs par défaut adaptées à un usage local).
import { parseOrigins } from '@rgaa/core';
/** Valeur utilisée pour « sans limite » (RGAA_SITE_MAX_PAGES=0). */
export const UNLIMITED = 1_000_000;
const num = (v: string | undefined, d: number) => (v && /^\d+$/.test(v) ? Number(v) : d);

export const config = {
  host: process.env.HOST ?? '127.0.0.1',
  port: num(process.env.PORT, 8787),
  /** Ports autorisés pour les pages analysées. */
  allowedPorts: (process.env.RGAA_ALLOWED_PORTS ?? '80,443').split(',').map((p) => Number(p.trim())).filter(Boolean),
  /**
   * Noms d'hôtes internes explicitement autorisés malgré une adresse privée (ex. préproduction
   * sur le réseau ESIEE-IT). Vide par défaut : seules les adresses publiques sont accessibles.
   */
  allowedPrivateHosts: (process.env.RGAA_ALLOWED_PRIVATE_HOSTS ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean),
  navigationTimeoutMs: num(process.env.RGAA_NAV_TIMEOUT_MS, 20_000),
  totalTimeoutMs: num(process.env.RGAA_TOTAL_TIMEOUT_MS, 45_000),
  /** Volume maximal téléchargé pour une page et toutes ses ressources. */
  maxTotalBytes: num(process.env.RGAA_MAX_TOTAL_BYTES, 15 * 1024 * 1024),
  /** Taille maximale du HTML rendu renvoyé au navigateur. */
  maxHtmlBytes: num(process.env.RGAA_MAX_HTML_BYTES, 5 * 1024 * 1024),
  maxRedirects: 5,
  maxConcurrent: num(process.env.RGAA_MAX_CONCURRENT, 2),
  maxQueue: num(process.env.RGAA_MAX_QUEUE, 6),
  rateLimitPerMinute: num(process.env.RGAA_RATE_LIMIT, 10),
  /** Recherches de pages (analyse de site) par minute et par adresse IP. */
  discoverRateLimitPerMinute: num(process.env.RGAA_DISCOVER_RATE_LIMIT, 5),
  /**
   * Analyses de site actives par adresse IP. Plusieurs personnes derrière la même adresse (réseau
   * d'une école) peuvent ainsi analyser chacune un site en même temps.
   */
  jobsPerIp: Math.max(1, num(process.env.RGAA_JOBS_PER_IP, 3)),
  /** Durée pendant laquelle la liste des pages d'un site (plan, liens) est réutilisée. */
  discoverCacheMs: num(process.env.RGAA_DISCOVER_CACHE_MIN, 60) * 60_000,
  /** Nombre maximal de pages d'une analyse groupée (plusieurs pages d'un site). 0 : sans limite. */
  siteMaxPages: num(process.env.RGAA_SITE_MAX_PAGES, 30) || UNLIMITED,
  userAgent: process.env.RGAA_USER_AGENT ?? 'Mozilla/5.0 (compatible; RGAA-ESIEE-IT/0.1; audit d’accessibilité)',
  /**
   * Sites Drupal autorisés à intégrer l'outil (bouton « Vérifier l'accessibilité » de CKEditor),
   * ex. « https://www.esiee-it.fr ». « * » : n'importe quel site. Vide : l'outil ne peut être affiché
   * dans aucun autre site.
   */
  drupalOrigins: process.env.RGAA_DRUPAL_ORIGINS?.trim() === '*' ? ['*'] : parseOrigins(process.env.RGAA_DRUPAL_ORIGINS),
  /**
   * L'outil est servi en HTTPS par un intermédiaire (tunnel, reverse proxy) qui n'envoie pas
   * X-Forwarded-Proto : force « https » dans l'origine utilisée par la politique de la page isolée.
   */
  forceHttps: process.env.RGAA_FORCE_HTTPS === '1',
  /** Mot de passe d'accès (authentification HTTP Basic). Vide : pas de mot de passe. */
  accessPassword: process.env.RGAA_ACCESS_PASSWORD ?? '',
  accessUser: process.env.RGAA_ACCESS_USER ?? 'testeur',
  /** Mots de passe erronés tolérés par adresse IP sur 10 minutes. */
  accessMaxFailures: Math.max(1, num(process.env.RGAA_ACCESS_MAX_FAILURES, 20)),
  staticDir: process.env.RGAA_STATIC_DIR ?? new URL('../../web/dist/', import.meta.url).pathname,
};
