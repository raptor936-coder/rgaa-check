// Contrôle de préservation : compare les attributs sensibles avant / après correction.
import { parseSource, type ParsedSource } from '../html/parse.ts';
import type { Scope } from '../types.ts';

const WATCHED = (name: string) => name === 'class' || name === 'style' || name === 'id' || name === 'href' || name === 'src' || name.startsWith('data-');

export interface PreservationReport {
  removed: string[];
  added: string[];
  drupalMediaBefore: number;
  drupalMediaAfter: number;
  ok: boolean;
}

function inventory(p: ParsedSource): Map<string, number> {
  const m = new Map<string, number>();
  for (const el of p.elements)
    for (const a of el.attrs)
      if (WATCHED(a.name)) {
        const k = `${el.tagName === 'drupal-media' ? 'drupal-media ' : ''}${a.name}="${a.value}"`;
        m.set(k, (m.get(k) ?? 0) + 1);
      }
  return m;
}

/** Liste les attributs (classes, styles, liens, data-*…) qui disparaissent ou apparaissent. */
export function checkPreservation(original: string, corrected: string, scope: Scope): PreservationReport {
  const a = parseSource(original, scope);
  const b = parseSource(corrected, scope);
  const ia = inventory(a);
  const ib = inventory(b);
  const removed: string[] = [];
  const added: string[] = [];
  for (const [k, n] of ia) for (let i = ib.get(k) ?? 0; i < n; i++) removed.push(k);
  for (const [k, n] of ib) for (let i = ia.get(k) ?? 0; i < n; i++) added.push(k);
  const dm = (p: ParsedSource) => p.elements.filter((e) => e.tagName === 'drupal-media').length;
  const before = dm(a);
  const after = dm(b);
  return { removed, added, drupalMediaBefore: before, drupalMediaAfter: after, ok: removed.length === 0 && before === after };
}
