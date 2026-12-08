import { Suspense, lazy, useEffect, useRef } from 'react';
import { useRoute, type Route } from './lib/router.ts';
import { registerLiveRegion } from './lib/announce.ts';
import { Home } from './pages/Home.tsx';
import { STATIC } from './lib/mode.ts';
import { ServerOnly } from './components/ServerOnly.tsx';
// Les écrans lourds (éditeur, moteur d'analyse) sont chargés à la demande.
const HtmlPage = lazy(() => import('./pages/HtmlPage.tsx').then((m) => ({ default: m.HtmlPage })));
const UrlPage = lazy(() => import('./pages/UrlPage.tsx').then((m) => ({ default: m.UrlPage })));
const SitePage = lazy(() => import('./pages/SitePage.tsx').then((m) => ({ default: m.SitePage })));
const SiteReportPage = lazy(() => import('./pages/SiteReportPage.tsx').then((m) => ({ default: m.SiteReportPage })));
const DrupalPage = lazy(() => import('./pages/DrupalPage.tsx').then((m) => ({ default: m.DrupalPage })));
const HistoryPage = lazy(() => import('./pages/HistoryPage.tsx').then((m) => ({ default: m.HistoryPage })));
const AnalysisPage = lazy(() => import('./pages/AnalysisPage.tsx').then((m) => ({ default: m.AnalysisPage })));

const ALL_NAV: { href: string; label: string; match: Route['name'][] }[] = [
  { href: '#/', label: 'Accueil', match: ['accueil'] },
  { href: '#/html', label: 'Analyser du HTML', match: ['html'] },
  { href: '#/url', label: 'Analyser une URL', match: ['url'] },
  { href: '#/site', label: 'Analyser un site', match: ['site'] },
  { href: '#/historique', label: 'Historique', match: ['historique', 'analyse', 'site-resultats'] },
];
// Version statique : les analyses qui demandent un serveur ne sont pas proposées.
const NAV = STATIC ? ALL_NAV.filter((n) => n.href !== '#/url' && n.href !== '#/site') : ALL_NAV;

const TITLES: Record<Route['name'], string> = {
  accueil: 'Accueil',
  html: 'Analyser du HTML',
  url: 'Analyser une URL',
  site: 'Analyser un site',
  'site-resultats': 'Analyse d’un site',
  drupal: 'Vérification d’un contenu Drupal',
  historique: 'Historique des analyses',
  analyse: 'Résultats d’analyse',
  introuvable: 'Page introuvable',
};

export function App() {
  const route = useRoute();
  const first = useRef(true);
  const mainRef = useRef<HTMLElement>(null);
  const lastH1 = useRef<{ el: Element | null; text: string }>({ el: null, text: '' });

  // Changement de page : titre du document mis à jour et focus placé sur le titre principal.
  useEffect(() => {
    document.title = `${TITLES[route.name]} – RGAA Check`;
    if (first.current) {
      first.current = false;
      const h1 = mainRef.current?.querySelector('h1') ?? null;
      lastH1.current = { el: h1, text: h1?.textContent ?? '' };
      return;
    }
    // Les écrans sont chargés à la demande (et les résultats lus dans l'historique) : on attend
    // que le titre du nouvel écran soit affiché, au plus 3 secondes.
    const previous = lastH1.current;
    const started = Date.now();
    const t = setInterval(() => {
      const h1 = mainRef.current?.querySelector('h1');
      if (h1 && (h1 !== previous.el || h1.textContent !== previous.text)) {
        clearInterval(t);
        lastH1.current = { el: h1, text: h1.textContent ?? '' };
        h1.setAttribute('tabindex', '-1');
        h1.focus();
        window.scrollTo(0, 0);
      } else if (Date.now() - started > 3000) clearInterval(t);
    }, 30);
    return () => clearInterval(t);
  }, [route]);

  const skip = (e: React.MouseEvent) => {
    e.preventDefault();
    mainRef.current?.focus();
  };

  return (
    <>
      <a href="#contenu" className="skip-link" onClick={skip}>
        Aller au contenu
      </a>
      <header className="bg-bleu text-white">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <a href="#/" className="text-xl font-extrabold tracking-tight text-white no-underline focus-visible:outline-white">
            RGAA <span className="font-bold">Check</span>
          </a>
          <nav aria-label="Navigation principale">
            <ul className="flex flex-wrap gap-1">
              {NAV.map((n) => {
                const current = n.match.includes(route.name);
                return (
                  <li key={n.href}>
                    <a
                      href={n.href}
                      aria-current={current ? 'page' : undefined}
                      className={`block rounded-md px-3 py-2 font-semibold text-white hover:bg-black/20 focus-visible:outline-white ${current ? 'bg-black/25 underline underline-offset-4' : ''}`}
                    >
                      {n.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </header>
      <main id="contenu" ref={mainRef} tabIndex={-1} className="mx-auto max-w-7xl px-4 py-6 outline-none">
        <Suspense fallback={<p role="status">Chargement…</p>}>
        {route.name === 'accueil' && <Home />}
        {route.name === 'html' && <HtmlPage />}
        {route.name === 'url' && (STATIC ? <ServerOnly title="Analyser une URL" /> : <UrlPage />)}
        {route.name === 'site' && (STATIC ? <ServerOnly title="Analyser un site" /> : <SitePage />)}
        {route.name === 'drupal' && <DrupalPage />}
        {route.name === 'site-resultats' && <SiteReportPage id={route.id} />}
        {route.name === 'historique' && <HistoryPage />}
        {route.name === 'analyse' && <AnalysisPage id={route.id} />}
        </Suspense>
        {route.name === 'introuvable' && (
          <div>
            <h1 className="text-2xl font-bold text-bleu">Page introuvable</h1>
            <p className="mt-2">
              <a href="#/" className="text-bleu underline">
                Retour à l’accueil
              </a>
            </p>
          </div>
        )}
      </main>
      <footer className="border-t border-bord bg-fond mt-12">
        <div className="mx-auto max-w-7xl px-4 py-4 text-sm text-texte-fort">
          RGAA Check – outil interne d’aide au contrôle de l’accessibilité · Référentiel RGAA 4.1.2 · Moteur axe-core. Les résultats ne constituent pas un audit de conformité. Les contenus analysés restent
          sur votre poste (historique stocké dans ce navigateur).
        </div>
      </footer>
      <div ref={registerLiveRegion} aria-live="polite" aria-atomic="true" className="visually-hidden" />
    </>
  );
}
