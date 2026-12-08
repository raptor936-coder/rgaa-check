// Calcul du code corrigé à partir des décisions de l'utilisateur (accepter / ignorer).
import type { Finding, Patch } from '../types.ts';
import { applyPatches, patchesFromTemplates } from './patch.ts';
import type { AppliedFixSummary } from '../report/html.ts';

export interface Decision {
  state: 'accepted' | 'ignored';
  fixId?: string;
  /** Saisie de l'utilisateur pour une correction éditoriale. */
  value?: string;
}

export interface CorrectionResult {
  output: string;
  applied: AppliedFixSummary[];
  /** Corrections refusées car elles touchent la même zone qu'une autre correction acceptée. */
  conflicts: AppliedFixSummary[];
  ignored: string[];
  changed: boolean;
}

export function correctionFromDecisions(original: string, findings: Finding[], decisions: Record<string, Decision>): CorrectionResult {
  const patches: { patch: Patch; owner: AppliedFixSummary }[] = [];
  const ignored: string[] = [];
  for (const f of findings) {
    const d = decisions[f.id];
    if (!d) continue;
    if (d.state === 'ignored') {
      ignored.push(`${f.title} (${f.element.location ? `ligne ${f.element.location.startLine}` : f.element.tag})`);
      continue;
    }
    const fix = f.fixes.find((x) => x.id === d.fixId);
    if (!fix) continue;
    const owner: AppliedFixSummary = { findingTitle: f.title, fixLabel: fix.label, value: d.value };
    const ps = fix.input ? (d.value?.trim() ? patchesFromTemplates(fix.input.templates, d.value.trim()) : []) : fix.patches;
    ps.forEach((patch) => patches.push({ patch, owner }));
  }
  const res = applyPatches(original, patches.map((p) => p.patch));
  const conflictOwners = new Set(res.conflicts.map((c) => patches.find((p) => p.patch === c)!.owner));
  const applied = [...new Set(patches.map((p) => p.owner))].filter((o) => !conflictOwners.has(o));
  return { output: res.output, applied, conflicts: [...conflictOwners], ignored, changed: res.output !== original };
}
