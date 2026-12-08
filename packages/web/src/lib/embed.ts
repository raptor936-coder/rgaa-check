// Intégration dans Drupal (bouton « Vérifier l'accessibilité » de CKEditor 5) : l'outil est affiché
// dans une iframe d'un site Drupal autorisé (RGAA_DRUPAL_ORIGINS) et échange avec lui par postMessage.
const KEY = 'rgaa-embed';

export const isEmbedded = () => window.parent !== window;

/** Origine du site Drupal qui a transmis le contenu (mémorisée pour l'onglet courant). */
export function embedOrigin(): string | null {
  try {
    return isEmbedded() ? sessionStorage.getItem(KEY) : null;
  } catch {
    return null;
  }
}
export function setEmbedOrigin(origin: string) {
  try {
    sessionStorage.setItem(KEY, origin);
  } catch {
    /* stockage indisponible : le renvoi vers CKEditor ne sera pas proposé */
  }
}

/** Envoie le code corrigé à CKEditor (uniquement vers l'origine qui a transmis le contenu). */
export function sendToDrupal(html: string): boolean {
  const origin = embedOrigin();
  if (!origin) return false;
  window.parent.postMessage({ type: 'rgaa-drupal-apply', version: 1, html }, origin);
  return true;
}
