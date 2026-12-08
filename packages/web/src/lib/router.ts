// Routage minimal par fragment d'URL (#/html, #/analyse/123…) : aucune dépendance, fonctionne en statique.
import { useEffect, useState } from 'react';

export type Route =
  | { name: 'accueil' }
  | { name: 'html' }
  | { name: 'url' }
  | { name: 'site' }
  | { name: 'drupal' }
  | { name: 'site-resultats'; id: string }
  | { name: 'historique' }
  | { name: 'analyse'; id: string }
  | { name: 'introuvable' };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  if (path === '/' || path === '') return { name: 'accueil' };
  if (path === '/html') return { name: 'html' };
  if (path === '/url') return { name: 'url' };
  if (path === '/site') return { name: 'site' };
  if (path === '/drupal') return { name: 'drupal' };
  if (path === '/historique') return { name: 'historique' };
  const s = /^\/site\/([\w-]+)$/.exec(path);
  if (s) return { name: 'site-resultats', id: s[1] };
  const m = /^\/analyse\/([\w-]+)$/.exec(path);
  if (m) return { name: 'analyse', id: m[1] };
  return { name: 'introuvable' };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const navigate = (path: string) => {
  location.hash = path;
};
