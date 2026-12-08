// Annonces pour les lecteurs d'écran (zone aria-live unique, créée par l'application).
let region: HTMLElement | null = null;
export function registerLiveRegion(el: HTMLElement | null) {
  region = el;
}
export function announce(message: string) {
  if (!region) return;
  region.textContent = '';
  // Petit délai pour que le changement soit bien perçu par les lecteurs d'écran.
  setTimeout(() => {
    if (region) region.textContent = message;
  }, 60);
}
