// Cadre commun des règles RGAA Check (contrôles complémentaires à axe-core, sur le code source).
import type { Confidence, Finding, Fix, Scope, Severity, Theme } from '../types.ts';
import type { ParsedSource, El } from '../html/parse.ts';
import { nearestLoc, selectorOf, snippetOf } from '../html/parse.ts';

export interface EsieeRule {
  id: string;
  title: string;
  theme: Theme;
  criteria: string[];
  /** Statut des constats : non-conformité certaine ou vérification humaine. */
  status: 'violation' | 'manual';
  severity: Severity;
  confidence: Confidence;
  /** Explication générale (peut être précisée par constat). */
  explanation: string;
  recommendation: string;
  /** Message lorsque la règle ne trouve aucun élément concerné. */
  inapplicable: string;
  run(ctx: RuleContext): RuleRun;
}

export interface RuleRun {
  applicable: boolean;
  findings: Finding[];
}

export interface RuleContext {
  p: ParsedSource;
  scope: Scope;
  els: El[];
  /** Éléments par nom de balise (calculé une fois). */
  byTag(tag: string): El[];
}

export interface FindingOverrides {
  explanation?: string;
  recommendation?: string;
  severity?: Severity;
  confidence?: Confidence;
  status?: 'violation' | 'manual';
  fixes?: (Fix | null)[];
  data?: Record<string, unknown>;
  criteria?: string[];
  title?: string;
}

export function makeFinding(ctx: RuleContext, rule: EsieeRule, el: El, o: FindingOverrides = {}): Finding {
  const loc = nearestLoc(ctx.p, el);
  const status = o.status ?? rule.status;
  return {
    id: `${rule.id}@${loc ? loc.startOffset : selectorOf(el)}`,
    ruleId: rule.id,
    engine: 'esiee',
    status,
    theme: rule.theme,
    criteria: o.criteria ?? rule.criteria,
    tests: [],
    title: o.title ?? rule.title,
    explanation: o.explanation ?? rule.explanation,
    recommendation: o.recommendation ?? rule.recommendation,
    severity: o.severity ?? rule.severity,
    confidence: o.confidence ?? rule.confidence,
    element: { tag: el.tagName, snippet: snippetOf(ctx.p, el), selector: selectorOf(el), location: loc },
    fixes: (o.fixes ?? []).filter((f): f is Fix => !!f),
    data: o.data,
  };
}

export function createContext(p: ParsedSource): RuleContext {
  const map = new Map<string, El[]>();
  for (const el of p.elements) {
    const k = el.tagName.toLowerCase();
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(el);
  }
  return { p, scope: p.scope, els: p.elements, byTag: (t) => map.get(t) ?? [] };
}

/** Normalise un texte pour les comparaisons (minuscules, sans accents ni ponctuation finale). */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, "'")
    .replace(/[\s ]+/g, ' ')
    .replace(/^[\s>»›→.…:-]+|[\s>»›→.…:!-]+$/g, '')
    .trim();
}
