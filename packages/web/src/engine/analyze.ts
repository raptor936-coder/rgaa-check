// Exécution de l'analyse dans le navigateur de l'utilisateur.
// Le HTML analysé est rendu dans la page isolée /sandbox/frame.html, chargée dans une iframe
// sandbox="allow-scripts" SANS allow-same-origin : origine opaque, aucun accès à l'application,
// CSP propre n'autorisant que axe-core et le script d'analyse. Le contenu y est transmis par
// message et inséré sans qu'aucun de ses scripts puisse s'exécuter.
import { disabledRules, type AnalysisResult, type RunnerOutput, type Scope } from '@rgaa/core';
import { buildInWorker, prepareInWorker } from './compute.ts';

let locale: Promise<unknown> | null = null;
/** Traduction française d'axe-core, chargée à la première analyse et transmise à l'iframe. */
const loadLocale = () => (locale ??= import('axe-core/locales/fr.json').then((m) => m.default));

// Relative à l'adresse de l'application : fonctionne à la racine (serveur) comme dans un sous-dossier (GitHub Pages).
const FRAME_URL = () => new URL(`sandbox/frame.html?v=${__AXE_VERSION__}`, document.baseURI).href;

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

const TIMEOUT_MS = 30_000;
/** Délai pour que la page isolée signale qu'elle est prête (sinon : navigateur qui la bloque). */
const READY_TIMEOUT_MS = 8_000;

export interface HtmlAnalysisOptions {
  name: string;
  scope: Scope;
  baseTextColor?: string;
  baseBackground?: string;
}

/** Exécute axe-core sur un document déjà préparé (voir prepareInWorker). */
export async function runInSandbox(doc: string, opts: HtmlAnalysisOptions): Promise<RunnerOutput> {
  const fr = await loadLocale();
  const token = randomId();
  const options = { root: opts.scope === 'fragment' ? 'body' : 'document', disableRules: disabledRules(opts.scope), locale: fr };
  return new Promise<RunnerOutput>((resolve) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.title = 'Rendu technique utilisé pour l’analyse';
    // Dans la fenêtre mais invisible et inerte : Chrome suspend le rendu des iframes d'une autre
    // origine placées hors écran, ce qui empêcherait axe de calculer la visibilité et les contrastes.
    frame.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:900px;border:0;opacity:0;pointer-events:none;z-index:-1';
    const cleanup = () => {
      clearTimeout(timer);
      clearTimeout(readyTimer);
      window.removeEventListener('message', onMessage);
      frame.remove();
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve({ error: `délai de ${TIMEOUT_MS / 1000} s dépassé` } as RunnerOutput);
    }, TIMEOUT_MS);
    const readyTimer = setTimeout(() => {
      cleanup();
      resolve({
        error:
          "la page d’analyse isolée n’a pas pu démarrer. Votre navigateur (ou une extension) bloque peut-être les cadres isolés (iframe « sandbox ») : essayez avec Chrome, Edge ou Firefox à jour, sans bloqueur.",
      } as RunnerOutput);
    }, READY_TIMEOUT_MS);
    let sent = false;
    function onMessage(e: MessageEvent) {
      // Seuls les messages de NOTRE iframe sont pris en compte (et le résultat avec le bon jeton).
      if (e.source !== frame.contentWindow || !e.data) return;
      if (e.data.type === 'rgaa-ready' && !sent) {
        sent = true;
        clearTimeout(readyTimer);
        // Origine opaque : la cible ne peut être que '*', mais seule notre iframe reçoit le message.
        frame.contentWindow!.postMessage({ type: 'rgaa-start', token, html: doc, options }, '*');
        return;
      }
      if (e.data.type !== 'rgaa-result' || e.data.token !== token) return;
      cleanup();
      resolve(e.data.result as RunnerOutput);
    }
    window.addEventListener('message', onMessage);
    frame.src = FRAME_URL();
    document.body.appendChild(frame);
  });
}

export async function analyzeHtml(source: string, opts: HtmlAnalysisOptions): Promise<AnalysisResult> {
  // 1. parse5 + document isolé (worker) ; 2. axe-core (page isolée) ; 3. assemblage (worker).
  const prepared = await prepareInWorker(source, opts.scope, { baseTextColor: opts.baseTextColor, baseBackground: opts.baseBackground });
  const runner = await runInSandbox(prepared.doc, opts);
  return buildInWorker(
    {
      source,
      runner,
      options: { mode: 'html', scope: opts.scope, name: opts.name, baseTextColor: opts.baseTextColor, baseBackground: opts.baseBackground },
    },
    prepared.ref,
  );
}
