// Application de patchs textuels sur le code original (qui n'est jamais modifié en place).
import type { Patch, PatchTemplate } from '../types.ts';
import { escapeAttr, escapeText } from '../html/parse.ts';

export interface ApplyResult {
  output: string;
  applied: Patch[];
  /** Patchs refusés car ils chevauchent un patch déjà retenu. */
  conflicts: Patch[];
}

/**
 * Applique les patchs dans l'ordre des positions. Deux insertions au même endroit sont conservées
 * dans leur ordre d'arrivée ; un patch qui chevauche un remplacement déjà retenu est refusé.
 */
export function applyPatches(source: string, patches: Patch[]): ApplyResult {
  const indexed = patches.map((p, i) => ({ p, i }));
  indexed.sort((a, b) => a.p.start - b.p.start || a.p.end - b.p.end || a.i - b.i);
  const applied: Patch[] = [];
  const conflicts: Patch[] = [];
  let lastEnd = -1;
  for (const { p } of indexed) {
    if (p.start < 0 || p.end > source.length || p.start > p.end) {
      conflicts.push(p);
      continue;
    }
    const prev = applied[applied.length - 1];
    const overlaps = prev && (p.start < lastEnd || (p.start === prev.start && p.end > p.start && prev.end > prev.start));
    if (overlaps) {
      conflicts.push(p);
      continue;
    }
    applied.push(p);
    lastEnd = Math.max(lastEnd, p.end);
  }
  let out = '';
  let pos = 0;
  for (const p of applied) {
    out += source.slice(pos, p.start) + p.text;
    pos = p.end;
  }
  out += source.slice(pos);
  return { output: out, applied, conflicts };
}

/** Transforme des modèles de patch en patchs à partir d'une saisie de l'utilisateur. */
export function patchesFromTemplates(templates: PatchTemplate[], value: string): Patch[] {
  return templates.map((t) => ({
    start: t.start,
    end: t.end,
    text: t.text.split('{value}').join(t.escape === 'attr' ? escapeAttr(value) : escapeText(value)),
  }));
}
