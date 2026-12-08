// Assemblage d'une analyse complète : règles ESIEE-IT + résultats axe-core + statut des 106 critères.
import type { AnalysisOptions, AnalysisResult, CriterionResult, Finding, RuleResult, RunnerOutput, Theme } from './types.ts';
import { parseSource, getAttr, type ParsedSource, type El } from './html/parse.ts';
import { runEsieeRules } from './rules/index.ts';
import { buildMapping, convertAxe, cmpCrit } from './axe/convert.ts';
import { CRITERIA, REFERENTIEL_VERSION } from './referentiel/index.ts';
import { SEVERITY_ORDER, THEMES, SCORE_DISCLAIMER } from './themes.ts';

export const TOOL_VERSION = '0.1.0';

export interface BuildInput {
  source: string;
  options: AnalysisOptions;
  /** Résultat du script exécuté dans le navigateur ; null si axe n'a pas pu tourner. */
  runner: RunnerOutput | null;
  parsed?: ParsedSource;
  /** Limites supplémentaires (ex. récupération d'URL partielle). */
  limitations?: string[];
  /** Force le statut « analyse incomplète ». */
  incomplete?: boolean;
  date?: string;
}

/** Présence d'éléments par thématique RGAA : sert à justifier la non-applicabilité. */
const PRESENCE: Record<number, { test: (e: El) => boolean; absent: string }> = {
  1: {
    test: (e) =>
      ['img', 'svg', 'area', 'canvas', 'picture', 'drupal-media'].includes(e.tagName) ||
      (e.tagName === 'input' && getAttr(e, 'type') === 'image') ||
      (['object', 'embed'].includes(e.tagName) && /^image\//.test(getAttr(e, 'type') ?? '')) ||
      getAttr(e, 'role') === 'img',
    absent: 'Aucune image (img, svg, canvas, média Drupal…) dans le contenu analysé.',
  },
  2: { test: (e) => e.tagName === 'iframe' || e.tagName === 'frame', absent: 'Aucun cadre (iframe) dans le contenu analysé.' },
  4: {
    test: (e) => ['video', 'audio', 'object', 'embed', 'iframe', 'drupal-media'].includes(e.tagName),
    absent: 'Aucun média temporel (vidéo, audio, lecteur intégré, média Drupal) dans le contenu analysé.',
  },
  5: { test: (e) => e.tagName === 'table' || ['table', 'grid'].includes(getAttr(e, 'role') ?? ''), absent: 'Aucun tableau dans le contenu analysé.' },
  6: { test: (e) => (e.tagName === 'a' && getAttr(e, 'href') !== undefined) || e.tagName === 'area' || getAttr(e, 'role') === 'link', absent: 'Aucun lien dans le contenu analysé.' },
  11: {
    test: (e) =>
      (e.tagName === 'input' && getAttr(e, 'type') !== 'hidden') ||
      ['select', 'textarea', 'button', 'form'].includes(e.tagName) ||
      ['textbox', 'checkbox', 'radio', 'combobox', 'listbox', 'slider', 'spinbutton', 'switch', 'searchbox', 'button'].includes(getAttr(e, 'role') ?? ''),
    absent: 'Aucun champ de formulaire ni bouton dans le contenu analysé.',
  },
};

function criteriaStatus(p: ParsedSource, findings: Finding[], rules: RuleResult[], scope: 'fragment' | 'page'): CriterionResult[] {
  const present = new Map<number, boolean>();
  for (const [topic, def] of Object.entries(PRESENCE)) present.set(Number(topic), p.elements.some(def.test));

  return CRITERIA.map((c) => {
    const fs = findings.filter((f) => f.criteria.includes(c.id));
    const violations = fs.filter((f) => f.status === 'violation').length;
    const manual = fs.length - violations;
    const base = { id: c.id, title: c.title, theme: c.theme, topicTitle: c.topicTitle, violations, manual };
    if (scope === 'fragment' && c.pageLevel)
      return { ...base, status: 'non-applicable' as const, justification: 'Critère de niveau page : non évalué sur un fragment. À vérifier sur la page publiée (analyse d’URL).' };
    if (PRESENCE[c.topic] && present.get(c.topic) === false && !fs.length)
      return { ...base, status: 'non-applicable' as const, justification: PRESENCE[c.topic].absent };
    if (violations)
      return { ...base, status: 'non-conforme' as const, justification: `${violations} non-conformité(s) détectée(s) automatiquement${manual ? `, ${manual} point(s) à vérifier` : ''}.` };
    if (manual) return { ...base, status: 'a-verifier' as const, justification: `${manual} point(s) à vérifier manuellement.` };
    const related = rules.filter((r) => r.criteria.includes(c.id));
    const passed = related.filter((r) => r.status === 'pass');
    if (passed.length)
      return {
        ...base,
        status: 'reussi' as const,
        justification: `${passed.length} contrôle(s) automatique(s) réussi(s). La pertinence (qualité des textes, cohérence) reste à vérifier par une personne.`,
      };
    if (related.length)
      return { ...base, status: 'non-verifiable' as const, justification: 'Aucun élément détecté par les contrôles automatiques ; une vérification manuelle reste nécessaire.' };
    return { ...base, status: 'non-verifiable' as const, justification: 'Ce critère ne peut pas être contrôlé automatiquement : vérification humaine nécessaire.' };
  });
}

export function buildAnalysis(input: BuildInput): AnalysisResult {
  const { source, options, runner } = input;
  const p = input.parsed ?? parseSource(source, options.scope);
  const limitations: string[] = [...(input.limitations ?? [])];
  let complete = !input.incomplete;

  const esiee = runEsieeRules(p);
  let axeFindings: Finding[] = [];
  let axeRules: RuleResult[] = [];
  let mappingExact = true;
  if (runner && !runner.error) {
    const mapping = buildMapping(p, runner);
    mappingExact = mapping.exact;
    ({ findings: axeFindings, rules: axeRules } = convertAxe(p, runner, mapping));
  } else {
    complete = false;
    limitations.unshift(`Les contrôles axe-core n'ont pas pu être exécutés${runner?.error ? ` (${runner.error})` : ''} : seuls les contrôles sur le code source ont été réalisés.`);
  }

  // Puces seules déjà couvertes par une fausse liste : la fiche « symbole seul » d'axe ferait doublon
  // (la correction de la liste supprime ces paragraphes).
  const markers = new Set(esiee.findings.flatMap((f) => (f.ruleId === 'esiee-fausse-liste' ? ((f.data?.marqueurs as number[] | undefined) ?? []) : [])));
  if (markers.size)
    axeFindings = axeFindings.filter(
      (f) => !(f.ruleId === 'color-contrast' && f.data?.messageKey === 'nonBmp' && f.element.location && markers.has(f.element.location.startOffset)),
    );
  const findings = [...axeFindings, ...esiee.findings].sort(
    (a, b) =>
      (a.status === b.status ? 0 : a.status === 'violation' ? -1 : 1) ||
      SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
      (a.element.location?.startOffset ?? Infinity) - (b.element.location?.startOffset ?? Infinity),
  );
  // Identifiants uniques garantis.
  const seen = new Map<string, number>();
  for (const f of findings) {
    const n = seen.get(f.id) ?? 0;
    seen.set(f.id, n + 1);
    if (n) f.id = `${f.id}#${n}`;
  }
  const rules = [...axeRules, ...esiee.rules];
  const criteria = criteriaStatus(p, findings, rules, options.scope);

  const byTheme = Object.fromEntries(THEMES.map((t) => [t.id, { violations: 0, manual: 0 }])) as Record<Theme, { violations: number; manual: number }>;
  for (const f of findings) byTheme[f.theme][f.status === 'violation' ? 'violations' : 'manual']++;
  const rulesPassed = rules.filter((r) => r.status === 'pass').length;
  const rulesFailed = rules.filter((r) => r.status === 'violation').length;
  const notTestable = criteria.filter((c) => c.status === 'non-verifiable').length;

  limitations.push(
    `Les contrôles automatisés ne couvrent qu'une partie du RGAA : ${notTestable} critère(s) sur ${criteria.length} n'ont pu faire l'objet d'aucun contrôle automatique et doivent être vérifiés par une personne. Aucune déclaration de conformité ne peut être faite à partir de ce rapport.`,
  );
  if (options.mode === 'html') {
    limitations.push(
      "Les scripts du contenu ne sont pas exécutés ; les images, polices, feuilles de style externes, iframes et médias ne sont pas chargés (isolation de sécurité). Les contrastes sur image de fond ne peuvent pas être évalués.",
    );
    if (options.scope === 'fragment')
      limitations.push(
        `Analyse d'un fragment destiné à Drupal : les critères de niveau page ne sont pas évalués, et les styles du thème ne sont pas connus. Couleurs héritées supposées : texte ${options.baseTextColor || '#000000'} sur fond ${options.baseBackground || '#ffffff'}.`,
      );
  }
  if (!mappingExact)
    limitations.push("La correspondance entre le rendu du navigateur et le code source n'est pas exacte : la position dans le code de certains éléments signalés par axe-core n'est pas indiquée.");

  return {
    schema: 1,
    tool: { name: 'RGAA ESIEE-IT', version: TOOL_VERSION, axeVersion: runner?.axeVersion ?? 'non exécuté', referentiel: REFERENTIEL_VERSION },
    mode: options.mode,
    scope: options.scope,
    target: { name: options.name, url: options.url, finalUrl: options.finalUrl },
    date: input.date ?? new Date().toISOString(),
    complete,
    limitations,
    findings,
    rules: rules.sort((a, b) => cmpCrit(a.criteria[0] ?? '99', b.criteria[0] ?? '99')),
    criteria,
    stats: {
      violations: findings.filter((f) => f.status === 'violation').length,
      manual: findings.filter((f) => f.status === 'manual').length,
      rulesPassed,
      rulesFailed,
      rulesInapplicable: rules.filter((r) => r.status === 'inapplicable').length,
      criteriaNotTestable: notTestable,
      byTheme,
    },
    score: {
      value: rulesPassed + rulesFailed ? Math.round((100 * rulesPassed) / (rulesPassed + rulesFailed)) : null,
      label: SCORE_DISCLAIMER,
    },
    mapping: { exact: mappingExact },
  };
}
