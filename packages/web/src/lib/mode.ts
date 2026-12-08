// Version statique (GitHub Pages) : pas de serveur, donc ni analyse d'URL ni analyse de site.
// Activée à la compilation par VITE_RGAA_STATIC=1.
export const STATIC = import.meta.env.VITE_RGAA_STATIC === '1';
