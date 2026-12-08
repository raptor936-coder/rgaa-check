import type { EsieeRule } from './framework.ts';
import { imageRules } from './images.ts';
import { structureRules } from './structure.ts';
import { linkRules } from './liens.ts';
import { listRules, tableRules } from './listes-tableaux.ts';
import { formRules, mediaRules, interactionRules } from './autres.ts';
import { createContext } from './framework.ts';
import type { ParsedSource } from '../html/parse.ts';
import type { Finding, RuleResult } from '../types.ts';

export const ESIEE_RULES: EsieeRule[] = [
  ...imageRules,
  ...structureRules,
  ...linkRules,
  ...listRules,
  ...tableRules,
  ...formRules,
  ...mediaRules,
  ...interactionRules,
];

export function runEsieeRules(p: ParsedSource): { findings: Finding[]; rules: RuleResult[] } {
  const ctx = createContext(p);
  const findings: Finding[] = [];
  const rules: RuleResult[] = [];
  for (const rule of ESIEE_RULES) {
    let res;
    try {
      res = rule.run(ctx);
    } catch (e) {
      // Une règle défaillante ne doit pas faire échouer toute l'analyse : elle est signalée.
      rules.push({ ruleId: rule.id, engine: 'esiee', title: rule.title, theme: rule.theme, criteria: rule.criteria, status: 'manual', count: 0, justification: `Erreur interne du contrôle : ${(e as Error).message}` });
      continue;
    }
    findings.push(...res.findings);
    const hasViolation = res.findings.some((f) => f.status === 'violation');
    rules.push({
      ruleId: rule.id,
      engine: 'esiee',
      title: rule.title,
      theme: rule.theme,
      criteria: rule.criteria,
      status: !res.applicable ? 'inapplicable' : hasViolation ? 'violation' : res.findings.length ? 'manual' : 'pass',
      count: res.findings.length,
      justification: res.applicable ? undefined : rule.inapplicable,
    });
  }
  return { findings, rules };
}
