// Services de mesure d'audience, de publicité et de télémétrie : bloqués pendant l'analyse d'une URL.
// Ils ne changent pas l'accessibilité du contenu, ralentissent le chargement (attente de fin d'activité
// réseau) et chaque analyse serait comptée comme une visite dans les statistiques du site analysé.
// Les polices, bibliothèques (jQuery…), lecteurs vidéo, cartes et bandeaux de consentement ne sont PAS
// bloqués : ils font partie de ce que voit l'utilisateur.

/** Domaines bloqués (et leurs sous-domaines). */
const TRACKER_DOMAINS = [
  // Google
  'google-analytics.com',
  'analytics.google.com',
  'googletagmanager.com',
  'googletagservices.com',
  'doubleclick.net',
  'googleadservices.com',
  'googlesyndication.com',
  'adservice.google.com',
  'google.com/pagead',
  'google.com/ccm',
  'google.com/ads/',
  // Matomo hébergé, AT Internet / Piano, Xiti
  'matomo.cloud',
  'xiti.com',
  'ati-host.net',
  'piano.io',
  // Microsoft
  'clarity.ms',
  'bat.bing.com',
  'events.data.microsoft.com',
  'mkt.dynamics.com',
  // Réseaux sociaux (pixels publicitaires)
  'connect.facebook.net',
  'facebook.com/tr',
  'snap.licdn.com',
  'px.ads.linkedin.com',
  'analytics.tiktok.com',
  'analytics.twitter.com',
  'ads-twitter.com',
  'static.ads-twitter.com',
  // Mesure et publicité diverses
  'hotjar.com',
  'hotjar.io',
  'contentsquare.net',
  'criteo.com',
  'criteo.net',
  'adnxs.com',
  'taboola.com',
  'outbrain.com',
  'quantserve.com',
  'scorecardresearch.com',
  'mouseflow.com',
  'segment.io',
  'segment.com',
  'mixpanel.com',
  'amplitude.com',
  'heapanalytics.com',
  'fullstory.com',
  'newrelic.com',
  'nr-data.net',
];

/** Fichiers de mesure d'audience servis par le site lui-même (Matomo, Piwik…). */
const TRACKER_PATHS = /\/(matomo|piwik)\.(js|php)$/i;

export function isTracker(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const host = u.hostname.toLowerCase();
  const hostPath = host + u.pathname;
  if (TRACKER_PATHS.test(u.pathname)) return true;
  return TRACKER_DOMAINS.some((d) => (d.includes('/') ? hostPath.startsWith(d) || hostPath.includes('.' + d) : host === d || host.endsWith('.' + d)));
}
