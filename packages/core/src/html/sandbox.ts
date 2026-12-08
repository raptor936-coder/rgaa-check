// Construction des documents isolés utilisés pour l'analyse et l'aperçu.
// Le HTML de l'utilisateur n'est jamais exécuté dans l'application : il est rendu dans une
// iframe sandbox (origine opaque) avec une CSP qui n'autorise que le script d'analyse (nonce).
import type { ParsedSource, El } from './parse.ts';
import { FRAGMENT_SUFFIX, attrLoc, startTagLoc, isElement } from './parse.ts';
import type { Patch } from '../types.ts';
import { applyPatches } from '../fix/patch.ts';

/**
 * Neutralise, sans changer la longueur du texte ni la structure de l'arbre, ce qui pourrait
 * déclencher un chargement ou une navigation : gestionnaires on*, <meta http-equiv>, <base href>.
 * (Les scripts sont de toute façon bloqués par la CSP ; ceci est une défense supplémentaire.)
 */
export function neutralizationPatches(p: ParsedSource): Patch[] {
  const patches: Patch[] = [];
  const rename = (el: El, name: string) => {
    const l = attrLoc(p, el, name);
    if (l && p.source[l.startOffset].toLowerCase() === name[0]) patches.push({ start: l.startOffset, end: l.startOffset + 1, text: 'x' });
  };
  const visit = (el: El) => {
    for (const a of el.attrs) if (/^on/i.test(a.name)) rename(el, a.name);
    if (el.tagName === 'meta' && el.attrs.some((a) => a.name === 'http-equiv')) rename(el, 'http-equiv');
    if (el.tagName === 'base' && el.attrs.some((a) => a.name === 'href')) rename(el, 'href');
  };
  // En mode page, l'en-tête fait partie du document de l'utilisateur.
  const all: El[] = [];
  const rec = (n: El) => {
    all.push(n);
    for (const c of n.childNodes) if (isElement(c)) rec(c);
  };
  if (p.scope === 'page') {
    for (const c of p.doc.childNodes) if (isElement(c)) rec(c);
  } else p.elements.forEach((e) => all.push(e));
  all.forEach(visit);
  return patches;
}

// 'unsafe-eval' : axe-core compile ses messages traduits avec new Function(). Cela n'autorise
// que le code déjà en cours d'exécution (le nôtre) ; les scripts du contenu analysé (sans nonce,
// hors des URL autorisées) restent bloqués, et l'iframe a de toute façon une origine opaque.
const CSP = (scriptSrc: string | null) =>
  [
    "default-src 'none'",
    scriptSrc === null ? "script-src 'none'" : `script-src ${scriptSrc} 'unsafe-eval'`.replace('  ', ' '),
    "style-src 'unsafe-inline'",
    'img-src data:',
    'font-src data:',
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ');

const safeJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, '');

/**
 * Deux façons de fournir le script d'analyse :
 * - inline : axeSource + runnerSource + nonce (le résultat est posté automatiquement au chargement) ;
 * - external : document SANS script, transmis par message à la page dédiée /sandbox/frame.html
 *   (qui contient déjà axe-core et a sa propre CSP). Utilisé par l'application web.
 */
export type AnalysisDocOptions = {
  runOptions?: Record<string, unknown>;
  token?: string;
  baseTextColor?: string;
  baseBackground?: string;
} & ({ axeSource: string; runnerSource: string; nonce: string; runOptions: Record<string, unknown>; token: string; external?: undefined } | { external: true; axeSource?: undefined });


/** Position d'insertion des éléments internes dans un document complet. */
function headInsertionOffset(p: ParsedSource): number {
  const html = p.root;
  const head = html.childNodes.find((n) => isElement(n) && n.tagName === 'head') as El | undefined;
  const headTag = head && startTagLoc(p, head);
  if (headTag) return headTag.endOffset;
  const htmlTag = startTagLoc(p, html);
  if (htmlTag) return htmlTag.endOffset;
  const m = /^\s*(<!--[\s\S]*?-->\s*)*<!doctype[^>]*>/i.exec(p.source);
  return m ? m[0].length : 0;
}

export function buildAnalysisDocument(p: ParsedSource, o: AnalysisDocOptions): string {
  const neutral = applyPatches(p.source, neutralizationPatches(p)).output;
  const style = `<style data-rgaa-internal>body{color:${cssColor(o.baseTextColor, '#000000')};background-color:${cssColor(o.baseBackground, '#ffffff')}}</style>`;
  let script: string;
  let scriptSrc: string;
  if (o.external) {
    // Aucun script : seul l'évaluation de code déjà chargé (axe) reste permise.
    script = '';
    scriptSrc = '';
  } else {
    script =
      `<script nonce="${o.nonce}" data-rgaa-internal>${o.axeSource}\n;${o.runnerSource}\n;` +
      `window.addEventListener('load',function(){window.__rgaaRun(${safeJson(o.runOptions)}).then(function(r){parent.postMessage({type:'rgaa-result',token:${safeJson(o.token)},result:r},'*')},function(e){parent.postMessage({type:'rgaa-result',token:${safeJson(o.token)},result:{error:String(e&&e.message||e)}},'*')})});</script>`;
    scriptSrc = `'nonce-${o.nonce}'`;
  }
  const internal = `<meta http-equiv="Content-Security-Policy" content="${CSP(scriptSrc)}" data-rgaa-internal>${style}${script}`;
  if (p.scope === 'fragment') {
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Fragment</title>${internal}</head><body>${neutral}${FRAGMENT_SUFFIX}`;
  }
  const at = headInsertionOffset(p);
  return neutral.slice(0, at) + internal + neutral.slice(at);
}

/** Aperçu visuel sans aucun script (à afficher dans une iframe sandbox=""). */
export function buildPreviewDocument(p: ParsedSource, base?: { text?: string; background?: string }): string {
  const neutral = applyPatches(p.source, neutralizationPatches(p)).output;
  const meta = `<meta http-equiv="Content-Security-Policy" content="${CSP(null)}">`;
  const style = `<style>body{margin:16px;font-family:system-ui,sans-serif;color:${cssColor(base?.text, '#000000')};background-color:${cssColor(base?.background, '#ffffff')}}img{max-width:100%;height:auto;outline:1px dashed #9aa;min-width:24px;min-height:24px}</style>`;
  if (p.scope === 'fragment') return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">${meta}${style}</head><body>${neutral}${FRAGMENT_SUFFIX}`;
  const at = headInsertionOffset(p);
  return neutral.slice(0, at) + meta + neutral.slice(at);
}

/** N'accepte que des couleurs CSS simples (évite toute injection dans la feuille de style). */
function cssColor(v: string | undefined, fallback: string): string {
  return v && /^#[0-9a-f]{3,8}$|^rgba?\([\d\s.,%]+\)$/i.test(v.trim()) ? v.trim() : fallback;
}
