// En-têtes de la page d'analyse isolée /sandbox/frame.html (utilisés par le serveur et par Vite en développement).
// - sandbox allow-scripts : origine opaque même si la page est ouverte directement ;
// - scripts autorisés : uniquement axe-core et le script d'analyse servis par l'application ;
// - 'unsafe-eval' : axe-core compile ses messages traduits (new Function) ;
// - aucune requête sortante : le contenu analysé ne peut rien charger ni envoyer (images data: seulement).
// - frame-ancestors : l'application elle-même et, si l'outil est intégré à Drupal (bouton CKEditor),
//   les sites Drupal autorisés (la directive s'applique à TOUS les cadres parents).
export function frameCsp(origin: string, extraAncestors: string[] = []): string {
  return [
    'sandbox allow-scripts',
    "default-src 'none'",
    `script-src ${origin}/sandbox/axe.min.js ${origin}/sandbox/runner.js 'unsafe-eval'`,
    "style-src 'unsafe-inline'",
    'img-src data:',
    'font-src data:',
    "form-action 'none'",
    "base-uri 'none'",
    `frame-ancestors ${[origin, ...extraAncestors].join(' ')}`,
  ].join('; ');
}

/** Origine reconstruite depuis la requête, acceptée seulement si elle a une forme saine. */
export function safeOrigin(origin: string): string | null {
  return /^https?:\/\/[a-z0-9.-]+(:\d+)?$|^https?:\/\/\[[0-9a-f:]+\](:\d+)?$/i.test(origin) ? origin : null;
}

/** Liste d'origines séparées par des virgules (ex. « https://www.esiee-it.fr,https://preprod.esiee-it.fr »). */
export function parseOrigins(list: string | undefined): string[] {
  return (list ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => !!safeOrigin(o));
}
