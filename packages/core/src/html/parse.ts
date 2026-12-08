// Analyse syntaxique du HTML source avec parse5 (conforme à la spécification HTML,
// donc identique à l'arbre construit par les navigateurs) en conservant les positions.
import { parse } from 'parse5';
import type { DefaultTreeAdapterTypes as T } from 'parse5';
import type { Scope, SourceLocation } from '../types.ts';

export type El = T.Element;
export type Node = T.Node;

/**
 * Préfixe utilisé pour analyser un fragment comme le ferait le navigateur dans le corps
 * d'une page. Il ne contient aucun saut de ligne : seule la colonne de la ligne 1 est décalée.
 */
export const FRAGMENT_PREFIX = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Fragment</title></head><body>';
export const FRAGMENT_SUFFIX = '</body></html>';

export interface ParsedSource {
  source: string;
  scope: Scope;
  doc: T.Document;
  /** body (fragment) ou html (page). */
  root: El;
  /** Décalage entre les positions parse5 et le code source de l'utilisateur. */
  shift: number;
  /** Descendants de la racine, dans l'ordre du document (comme getElementsByTagName('*')). */
  elements: El[];
}

/** Indique si le code ressemble à un document complet plutôt qu'à un fragment. */
export function looksLikeFullDocument(source: string): boolean {
  return /^\s*(<!--[\s\S]*?-->\s*)*(<!doctype\s|<html[\s>])/i.test(source);
}

export function parseSource(source: string, scope: Scope): ParsedSource {
  const isFragment = scope === 'fragment';
  const text = isFragment ? FRAGMENT_PREFIX + source + FRAGMENT_SUFFIX : source;
  const doc = parse(text, { sourceCodeLocationInfo: true, scriptingEnabled: true });
  const html = doc.childNodes.find(isElement) as El;
  const root = isFragment ? (html.childNodes.find((n) => isElement(n) && n.tagName === 'body') as El) : html;
  const elements: El[] = [];
  walk(root, (el) => {
    elements.push(el);
  });
  return { source, scope, doc, root, shift: isFragment ? FRAGMENT_PREFIX.length : 0, elements };
}

export function isElement(n: Node | undefined): n is El {
  return !!n && typeof (n as El).tagName === 'string';
}

/** Parcourt les descendants (hors racine) dans l'ordre du document. */
export function walk(root: El, visit: (el: El) => void | false): void {
  const stack: Node[] = [...childNodes(root)].reverse();
  while (stack.length) {
    const n = stack.pop()!;
    if (!isElement(n)) continue;
    if (visit(n) === false) continue;
    const kids = childNodes(n);
    for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
  }
}

export function childNodes(n: Node): Node[] {
  return ((n as El).childNodes as Node[] | undefined) ?? [];
}

export const childElements = (el: El): El[] => childNodes(el).filter(isElement);

/** Position de chaque nœud parmi ses frères, calculée une fois par parent (évite les indexOf répétés). */
const nodeIndexes = new WeakMap<Node, Map<Node, number>>();
export function nodeIndex(n: Node): number {
  const parent = (n as El).parentNode as Node | null;
  if (!parent) return -1;
  let m = nodeIndexes.get(parent);
  if (!m) {
    m = new Map(childNodes(parent).map((c, i) => [c, i]));
    nodeIndexes.set(parent, m);
  }
  return m.get(n) ?? -1;
}

export function getAttr(el: El, name: string): string | undefined {
  return el.attrs.find((a) => a.name === name)?.value;
}
export const hasAttr = (el: El, name: string): boolean => el.attrs.some((a) => a.name === name);

export function closest(el: El, pred: (e: El) => boolean): El | null {
  let cur: Node | null = el.parentNode as Node | null;
  while (cur && isElement(cur)) {
    if (pred(cur)) return cur;
    cur = cur.parentNode as Node | null;
  }
  return null;
}

/** Texte brut normalisé (sans les éléments script/style/template). */
export function textContent(n: Node): string {
  let out = '';
  const rec = (x: Node) => {
    if ((x as T.TextNode).nodeName === '#text') out += (x as T.TextNode).value;
    else if (isElement(x) && !['script', 'style', 'template', 'noscript'].includes(x.tagName)) childNodes(x).forEach(rec);
  };
  rec(n);
  return out.replace(/\s+/g, ' ').trim();
}

/** Approximation du nom accessible : aria-label, texte, alternatives des images. */
export function accessibleText(el: El): string {
  const label = getAttr(el, 'aria-label');
  if (label && label.trim()) return label.trim();
  let out = '';
  const rec = (x: Node) => {
    if ((x as T.TextNode).nodeName === '#text') out += (x as T.TextNode).value;
    else if (isElement(x)) {
      if (getAttr(x, 'aria-hidden') === 'true') return;
      if (x.tagName === 'img') out += ' ' + (getAttr(x, 'alt') ?? '') + ' ';
      else if (x.tagName === 'svg') out += ' ' + (getAttr(x, 'aria-label') ?? textContent(childElements(x).find((c) => c.tagName === 'title') ?? x)) + ' ';
      else if (!['script', 'style', 'template'].includes(x.tagName)) childNodes(x).forEach(rec);
    }
  };
  childNodes(el).forEach(rec);
  return out.replace(/\s+/g, ' ').trim();
}

/* ---------------------------- Positions dans le source ---------------------------- */

interface RawLoc {
  startOffset: number;
  endOffset: number;
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
}

function adjust(p: ParsedSource, l: RawLoc | undefined | null): SourceLocation | undefined {
  if (!l) return undefined;
  const s = p.shift;
  if (l.startOffset < s || l.endOffset > s + p.source.length) return undefined;
  return {
    startOffset: l.startOffset - s,
    endOffset: l.endOffset - s,
    startLine: l.startLine,
    startCol: l.startLine === 1 ? l.startCol - s : l.startCol,
    endLine: l.endLine,
    endCol: l.endLine === 1 ? l.endCol - s : l.endCol,
  };
}

/** Position de l'élément complet (de la balise ouvrante à la balise fermante). */
export const elementLoc = (p: ParsedSource, el: El) => adjust(p, el.sourceCodeLocation as RawLoc | undefined);
export const startTagLoc = (p: ParsedSource, el: El) => adjust(p, el.sourceCodeLocation?.startTag as RawLoc | undefined);
export const endTagLoc = (p: ParsedSource, el: El) => adjust(p, el.sourceCodeLocation?.endTag as RawLoc | undefined);
export const attrLoc = (p: ParsedSource, el: El, name: string) =>
  adjust(p, el.sourceCodeLocation?.attrs?.[name] as RawLoc | undefined);

/** Position la plus proche : l'élément lui-même ou, à défaut, un ancêtre (éléments implicites). */
export function nearestLoc(p: ParsedSource, el: El): SourceLocation | undefined {
  let cur: Node | null = el;
  while (cur && isElement(cur)) {
    const l = elementLoc(p, cur);
    if (l) return l;
    cur = cur.parentNode as Node | null;
  }
  return undefined;
}

/** Extrait du code source (balise ouvrante + début du contenu), limité en longueur. */
export function snippetOf(p: ParsedSource, el: El, max = 280): string {
  const l = nearestLoc(p, el);
  if (!l) return `<${el.tagName}>`;
  const s = p.source.slice(l.startOffset, l.endOffset);
  return s.length > max ? s.slice(0, max) + ' …' : s;
}

/**
 * Rang de chaque enfant parmi les frères de même balise, calculé une seule fois par parent :
 * sans ce cache, le sélecteur d'un élément parmi N frères coûte O(N), soit O(N²) pour un
 * contenu « plat » (des milliers de paragraphes directement dans le corps de texte).
 */
const typePositions = new WeakMap<El, Map<El, { index: number; count: number }>>();
function typePosition(parent: El, el: El): { index: number; count: number } {
  let m = typePositions.get(parent);
  if (!m) {
    m = new Map();
    const counts = new Map<string, number>();
    const kids = childElements(parent);
    for (const c of kids) {
      const n = (counts.get(c.tagName) ?? 0) + 1;
      counts.set(c.tagName, n);
      m.set(c, { index: n, count: 0 });
    }
    for (const c of kids) m.get(c)!.count = counts.get(c.tagName)!;
    typePositions.set(parent, m);
  }
  return m.get(el) ?? { index: 1, count: 1 };
}

/** Sélecteur lisible pour situer l'élément (affichage uniquement). */
export function selectorOf(el: El): string {
  const parts: string[] = [];
  let cur: El | null = el;
  while (cur && cur.tagName !== 'body' && cur.tagName !== 'html') {
    let part = cur.tagName;
    const id = getAttr(cur, 'id');
    if (id) {
      parts.unshift(`${part}#${id}`);
      break;
    }
    const parent = cur.parentNode as Node | null;
    if (parent && isElement(parent)) {
      const pos = typePosition(parent, cur);
      if (pos.count > 1) part += `:nth-of-type(${pos.index})`;
    }
    parts.unshift(part);
    cur = parent && isElement(parent) ? parent : null;
  }
  return parts.join(' > ');
}

/** Échappement d'une valeur d'attribut placée entre guillemets doubles. */
export const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Position juste après le nom de balise dans la balise ouvrante (pour insérer un attribut). */
export function afterTagNameOffset(p: ParsedSource, el: El): number | undefined {
  const l = startTagLoc(p, el);
  if (!l) return undefined;
  const m = /^<[^\s/>]+/.exec(p.source.slice(l.startOffset, l.endOffset));
  return m ? l.startOffset + m[0].length : undefined;
}

/** Plage du nom de balise dans la balise ouvrante et dans la balise fermante (renommage). */
export function tagNameRanges(p: ParsedSource, el: El): { start: number; end: number }[] | undefined {
  const s = startTagLoc(p, el);
  const e = endTagLoc(p, el);
  if (!s || !e) return undefined;
  const len = el.tagName.length;
  const src = p.source;
  if (src.slice(s.startOffset + 1, s.startOffset + 1 + len).toLowerCase() !== el.tagName) return undefined;
  if (src.slice(e.startOffset + 2, e.startOffset + 2 + len).toLowerCase() !== el.tagName) return undefined;
  return [
    { start: s.startOffset + 1, end: s.startOffset + 1 + len },
    { start: e.startOffset + 2, end: e.startOffset + 2 + len },
  ];
}
