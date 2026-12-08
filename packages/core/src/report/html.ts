// Rapport d'audit autonome (un seul fichier HTML, accessible, imprimable en PDF).
import type { AnalysisResult, Finding } from '../types.ts';
import { CONFIDENCE_LABEL, CRITERION_STATUS_LABEL, FINDING_STATUS_LABEL, SEVERITY_LABEL, THEMES, themeLabel } from '../themes.ts';
import { criterionUrl } from '../referentiel/index.ts';

export const esc = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface AppliedFixSummary {
  findingTitle: string;
  fixLabel: string;
  value?: string;
}

export interface ReportExtras {
  appliedFixes?: AppliedFixSummary[];
  ignored?: string[];
  /** Analyse relancée après correction. */
  afterCorrection?: AnalysisResult | null;
}

/** Feuille de style commune aux rapports (page unique et site). */
export const REPORT_CSS = `  :root { --bleu:#2456A6; --bleu2:#3979C9; --fond:#EEF4FC; --bord:#DCE7F5; --texte:#3f3f3f; }
  body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: var(--texte); line-height: 1.5; margin: 0 auto; max-width: 960px; padding: 24px; }
  h1, h2, h3 { color: var(--bleu); line-height: 1.25; }
  h1 { font-size: 1.6rem; } h2 { border-bottom: 2px solid var(--bord); padding-bottom: 4px; margin-top: 2em; }
  a { color: var(--bleu); }
  .alerte { background: #fff6e5; border-left: 6px solid #b45f06; padding: 12px 16px; }
  .chiffres { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; padding: 0; list-style: none; }
  .chiffres li { background: var(--fond); border: 1px solid var(--bord); border-radius: 8px; padding: 12px; }
  .chiffres strong { display: block; font-size: 1.6rem; color: var(--bleu); }
  table { border-collapse: collapse; width: 100%; font-size: .92rem; }
  th, td { border: 1px solid var(--bord); padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: var(--fond); }
  .finding { border: 1px solid var(--bord); border-left: 6px solid var(--bleu2); border-radius: 6px; padding: 8px 16px; margin: 12px 0; break-inside: avoid; }
  .finding.violation { border-left-color: #b3261e; }
  .finding h4 { margin: .4em 0; font-size: 1.05rem; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 2px 12px; margin: 0; }
  dt { font-weight: 600; }
  dd { margin: 0; }
  pre { background: #f6f8fb; border: 1px solid var(--bord); padding: 8px; overflow-x: auto; white-space: pre-wrap; word-break: break-all; font-size: .85rem; }
  @media print { body { max-width: none; padding: 0; } a { color: inherit; } h2 { break-after: avoid; } }
`;

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' });

const loc = (f: Finding) => (f.element.location ? `ligne ${f.element.location.startLine}, colonne ${f.element.location.startCol}` : f.element.selector ? `sélecteur ${f.element.selector}` : 'position non déterminée');

export function renderReportHtml(r: AnalysisResult, extras: ReportExtras = {}): string {
  const title = `Rapport d'analyse d'accessibilité – ${r.target.name}`;
  const findingsByTheme = THEMES.map((t) => ({ t, list: r.findings.filter((f) => f.theme === t.id) })).filter((x) => x.list.length);
  const crit = (ids: string[]) => (ids.length ? ids.map((c) => `<a href="${criterionUrl(c)}">${esc(c)}</a>`).join(', ') : 'Bonne pratique (hors critère)');

  const findingHtml = (f: Finding) => `
    <article class="finding ${f.status}">
      <h4>${esc(f.title)}</h4>
      <dl>
        <dt>Statut</dt><dd><strong>${esc(FINDING_STATUS_LABEL[f.status])}</strong></dd>
        <dt>Critère(s) RGAA</dt><dd>${crit(f.criteria)}</dd>
        <dt>Gravité</dt><dd>${esc(SEVERITY_LABEL[f.severity])}</dd>
        <dt>Confiance de la détection</dt><dd>${esc(CONFIDENCE_LABEL[f.confidence])}</dd>
        <dt>Localisation</dt><dd>${esc(loc(f))}</dd>
        <dt>Contrôle</dt><dd>${esc(f.engine === 'axe' ? `axe-core (${f.ruleId})` : `RGAA ESIEE-IT (${f.ruleId})`)}</dd>
      </dl>
      <pre><code>${esc(f.element.snippet)}</code></pre>
      <p>${esc(f.explanation).replace(/\n/g, '<br>')}</p>
      <p><strong>Recommandation :</strong> ${esc(f.recommendation)}</p>
      ${f.fixes.length ? `<p><strong>Correction(s) proposée(s) :</strong> ${f.fixes.map((x) => esc(x.label)).join(' ; ')}</p>` : ''}
    </article>`;

  const after = extras.afterCorrection;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
${REPORT_CSS}</style>
</head>
<body>
<header>
  <p>RGAA ESIEE-IT – rapport généré automatiquement</p>
  <h1>${esc(title)}</h1>
  <dl>
    <dt>Contenu analysé</dt><dd>${esc(r.target.name)}${r.target.url ? ` – <a href="${esc(r.target.url)}">${esc(r.target.url)}</a>` : ''}${r.target.finalUrl && r.target.finalUrl !== r.target.url ? ` (après redirection : ${esc(r.target.finalUrl)})` : ''}</dd>
    <dt>Date de l'analyse</dt><dd>${esc(fmtDate(r.date))}</dd>
    <dt>Mode d'analyse</dt><dd>${r.mode === 'html' ? `Code HTML (${r.scope === 'fragment' ? 'fragment de contenu Drupal' : 'document complet'})` : 'URL (page rendue par un navigateur)'}</dd>
    <dt>Référentiel</dt><dd>${esc(r.tool.referentiel)}</dd>
    <dt>Outils</dt><dd>${esc(r.tool.name)} ${esc(r.tool.version)}, axe-core ${esc(r.tool.axeVersion)}</dd>
    <dt>Analyse complète</dt><dd>${r.complete ? 'Oui (dans les limites ci-dessous)' : '<strong>Non : analyse partielle</strong>'}</dd>
  </dl>
</header>
<main>
<p class="alerte"><strong>Important :</strong> ce rapport n'est pas un audit de conformité RGAA. Il présente le résultat de contrôles automatisés et la liste des vérifications humaines nécessaires. L'absence d'erreur automatique ne signifie pas que le contenu est conforme.</p>

<h2>Synthèse</h2>
<ul class="chiffres">
  <li><strong>${r.score.value ?? '–'}${r.score.value !== null ? ' %' : ''}</strong> score indicatif interne</li>
  <li><strong>${r.stats.violations}</strong> non-conformité(s) détectée(s)</li>
  <li><strong>${r.stats.manual}</strong> point(s) à vérifier manuellement</li>
  <li><strong>${r.stats.rulesPassed}</strong> contrôle(s) automatique(s) réussi(s)</li>
  <li><strong>${r.stats.criteriaNotTestable}</strong> critère(s) non vérifiable(s) automatiquement</li>
</ul>
<p><small>${esc(r.score.label)}</small></p>

<h3>Répartition par thématique</h3>
<table>
  <caption class="visually-hidden">Nombre de constats par thématique</caption>
  <thead><tr><th scope="col">Thématique</th><th scope="col">Non-conformités</th><th scope="col">À vérifier</th></tr></thead>
  <tbody>${THEMES.map((t) => `<tr><th scope="row">${esc(t.label)}</th><td>${r.stats.byTheme[t.id].violations}</td><td>${r.stats.byTheme[t.id].manual}</td></tr>`).join('')}</tbody>
</table>

<h2>Limites de l'analyse</h2>
<ul>${r.limitations.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>

<h2>Anomalies et vérifications (${r.findings.length})</h2>
${findingsByTheme.length ? findingsByTheme.map(({ t, list }) => `<section><h3>${esc(t.label)} (${list.length})</h3>${list.map(findingHtml).join('')}</section>`).join('') : '<p>Aucune anomalie ni vérification signalée par les contrôles automatiques. Les critères non vérifiables automatiquement restent à contrôler.</p>'}

${
  extras.appliedFixes?.length
    ? `<h2>Corrections appliquées (${extras.appliedFixes.length})</h2><ul>${extras.appliedFixes.map((a) => `<li><strong>${esc(a.fixLabel)}</strong> – ${esc(a.findingTitle)}${a.value ? ` (saisie : « ${esc(a.value)} »)` : ''}</li>`).join('')}</ul>
       ${after ? `<p>Après correction, une nouvelle analyse automatique signale <strong>${after.stats.violations}</strong> non-conformité(s) et <strong>${after.stats.manual}</strong> point(s) à vérifier. Le code corrigé n'est pas garanti conforme.</p>` : ''}`
    : ''
}
${extras.ignored?.length ? `<h2>Constats ignorés par l'utilisateur (${extras.ignored.length})</h2><ul>${extras.ignored.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}

<h2>État des ${r.criteria.length} critères du ${esc(r.tool.referentiel)}</h2>
<table>
  <caption class="visually-hidden">Statut de chaque critère</caption>
  <thead><tr><th scope="col">Critère</th><th scope="col">Intitulé</th><th scope="col">Statut</th><th scope="col">Justification</th></tr></thead>
  <tbody>${r.criteria.map((c) => `<tr><th scope="row"><a href="${criterionUrl(c.id)}">${esc(c.id)}</a></th><td>${esc(c.title)}</td><td>${esc(CRITERION_STATUS_LABEL[c.status])}</td><td>${esc(c.justification)}</td></tr>`).join('')}</tbody>
</table>

<h2>Contrôles automatiques réalisés (${r.rules.length})</h2>
<table>
  <caption class="visually-hidden">Liste des contrôles exécutés</caption>
  <thead><tr><th scope="col">Contrôle</th><th scope="col">Thématique</th><th scope="col">Critères</th><th scope="col">Résultat</th></tr></thead>
  <tbody>${r.rules
    .map(
      (x) =>
        `<tr><td>${esc(x.title)} <small>(${esc(x.engine === 'axe' ? 'axe-core' : 'ESIEE-IT')} : ${esc(x.ruleId)})</small></td><td>${esc(themeLabel(x.theme))}</td><td>${esc(x.criteria.join(', ') || '–')}</td><td>${esc({ violation: 'Non-conformité', manual: 'À vérifier', pass: 'Réussi', inapplicable: 'Non applicable' }[x.status])}${x.justification ? ` – ${esc(x.justification)}` : ''}${x.count ? ` (${x.count})` : ''}</td></tr>`,
    )
    .join('')}</tbody>
</table>
</main>
<style>.visually-hidden{position:absolute!important;clip:rect(1px,1px,1px,1px);overflow:hidden;height:1px;width:1px;word-wrap:normal}</style>
</body>
</html>`;
}
