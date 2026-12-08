// Fabriques de corrections conservatrices : chaque correction est un ensemble de patchs
// ciblés sur le code original. Rien n'est régénéré : classes, styles, attributs data-*,
// éléments Drupal et mise en forme du code restent intacts en dehors des zones modifiées.
import type { Fix, FixKind, Patch, PatchTemplate } from '../types.ts';
import type { ParsedSource, El } from '../html/parse.ts';
import { afterTagNameOffset, attrLoc, endTagLoc, startTagLoc, tagNameRanges, escapeAttr } from '../html/parse.ts';

let counter = 0;
const fid = (prefix: string) => `${prefix}-${++counter}`;

interface Base {
  kind: FixKind;
  label: string;
  explanation: string;
  brandColor?: boolean;
}

/** Plage complète d'un attribut, espace qui le précède compris (pour le supprimer). */
function attrRangeWithSpace(p: ParsedSource, el: El, name: string): { start: number; end: number } | undefined {
  const l = attrLoc(p, el, name);
  if (!l) return undefined;
  let start = l.startOffset;
  while (start > 0 && /\s/.test(p.source[start - 1])) start--;
  return { start, end: l.endOffset };
}

/** Définit un attribut à une valeur fixe (remplace la valeur existante ou ajoute l'attribut). */
export function setAttrFix(p: ParsedSource, el: El, name: string, value: string, b: Base): Fix | null {
  const text = `${name}="${escapeAttr(value)}"`;
  const l = attrLoc(p, el, name);
  let patch: Patch;
  if (l) patch = { start: l.startOffset, end: l.endOffset, text };
  else {
    const at = afterTagNameOffset(p, el);
    if (at === undefined) return null;
    patch = { start: at, end: at, text: ' ' + text };
  }
  return { id: fid('fix'), ...b, patches: [patch] };
}

/** Attribut dont la valeur est saisie par l'utilisateur. */
export function inputAttrFix(
  p: ParsedSource,
  el: El,
  name: string,
  b: Base & { inputLabel: string; help?: string; suggestion?: string },
): Fix | null {
  const l = attrLoc(p, el, name);
  let tpl: PatchTemplate;
  if (l) tpl = { start: l.startOffset, end: l.endOffset, text: `${name}="{value}"`, escape: 'attr' };
  else {
    const at = afterTagNameOffset(p, el);
    if (at === undefined) return null;
    tpl = { start: at, end: at, text: ` ${name}="{value}"`, escape: 'attr' };
  }
  return {
    id: fid('fix'),
    kind: b.kind,
    label: b.label,
    explanation: b.explanation,
    patches: [],
    input: { label: b.inputLabel, help: b.help, suggestion: b.suggestion, templates: [tpl] },
  };
}

export function removeAttrFix(p: ParsedSource, el: El, name: string, b: Base): Fix | null {
  const r = attrRangeWithSpace(p, el, name);
  if (!r) return null;
  return { id: fid('fix'), ...b, patches: [{ ...r, text: '' }] };
}

/** Renomme la balise (ouvrante et fermante) en conservant tous les attributs. */
export function renameTagFix(p: ParsedSource, el: El, newTag: string, b: Base, extra: Patch[] = []): Fix | null {
  const r = tagNameRanges(p, el);
  if (!r) return null;
  return { id: fid('fix'), ...b, patches: [...r.map((x) => ({ ...x, text: newTag })), ...extra] };
}

/** Insère du HTML juste avant la balise fermante (ex. texte masqué dans un lien). */
export function insertBeforeEndFix(p: ParsedSource, el: El, html: string, b: Base): Fix | null {
  const e = endTagLoc(p, el);
  if (!e) return null;
  return { id: fid('fix'), ...b, patches: [{ start: e.startOffset, end: e.startOffset, text: html }] };
}

export function insertBeforeEndInputFix(
  p: ParsedSource,
  el: El,
  template: string,
  b: Base & { inputLabel: string; help?: string; suggestion?: string },
): Fix | null {
  const e = endTagLoc(p, el);
  if (!e) return null;
  return {
    id: fid('fix'),
    kind: b.kind,
    label: b.label,
    explanation: b.explanation,
    patches: [],
    input: {
      label: b.inputLabel,
      help: b.help,
      suggestion: b.suggestion,
      templates: [{ start: e.startOffset, end: e.startOffset, text: template, escape: 'text' }],
    },
  };
}

export function insertAfterStartInputFix(
  p: ParsedSource,
  el: El,
  template: string,
  b: Base & { inputLabel: string; help?: string; suggestion?: string },
): Fix | null {
  const s = startTagLoc(p, el);
  if (!s) return null;
  return {
    id: fid('fix'),
    kind: b.kind,
    label: b.label,
    explanation: b.explanation,
    patches: [],
    input: {
      label: b.inputLabel,
      help: b.help,
      suggestion: b.suggestion,
      templates: [{ start: s.endOffset, end: s.endOffset, text: template, escape: 'text' }],
    },
  };
}

/** Entoure une suite d'éléments frères consécutifs (ex. <li> orphelins dans un <ul>). */
export function wrapFix(p: ParsedSource, first: El, last: El, open: string, close: string, b: Base): Fix | null {
  const s = startTagLoc(p, first);
  const e = endTagLoc(p, last) ?? startTagLoc(p, last);
  if (!s || !e) return null;
  return {
    id: fid('fix'),
    ...b,
    patches: [
      { start: s.startOffset, end: s.startOffset, text: open },
      { start: e.endOffset, end: e.endOffset, text: close },
    ],
  };
}

/** Correction sans patch : uniquement une consigne éditoriale. */
export function editorialFix(label: string, explanation: string): Fix {
  return { id: fid('fix'), kind: 'editoriale', label, explanation, patches: [] };
}

/** Texte visuellement masqué : classe fournie par le cœur de Drupal (system/base). */
export const VISUALLY_HIDDEN = 'visually-hidden';
