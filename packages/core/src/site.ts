// Analyse de plusieurs pages : synthèse consolidée (problèmes les plus répandus, éléments communs
// à plusieurs pages, état des critères sur l'ensemble des pages) et rapport HTML.
import type { AnalysisResult, CriterionStatus, Finding, FindingStatus, Severity, Theme } from './types.ts';
import { CRITERION_STATUS_LABEL, FINDING_STATUS_LABEL, SEVERITY_LABEL, SEVERITY_ORDER, themeLabel } from './themes.ts';
import { CRITERIA, REFERENTIEL_VERSION, criterionUrl } from './referentiel/index.ts';
import { REPORT_CSS, esc, fmtDate } from './report/html.ts';
import { TOOL_VERSION } from './analyze.ts';

export interface SitePageInput {
  url: string;
  /** Résultat de l'analyse ; absent si la page n'a pas pu être analysée. */
  result?: AnalysisResult | null;
  error?: string;
}

export interface SiteProblem {
  ruleId: string;
  title: string;
  status: FindingStatus;
  severity: Severity;
  theme: Theme;
  criteria: string[];
  /** Pages concernées (adresses). */
  pages: string[];
  occurrences: number;
  /** Occurrences dont le même élément se répète sur plusieurs pages (gabarit, menu, pied de page…). */
  repeated: number;
}

export interface SiteRepeated {
  ruleId: string;
  title: string;
  status: FindingStatus;
  snippet: string;
  pages: number;
}

export interface SiteCriterion {
  id: string;
  title: string;
  theme: Theme;
  /** Statut consolidé : le plus défavorable rencontré. */
  status: CriterionStatus;
  counts: Record<CriterionStatus, number>;
}

export interface SiteSummary {
  pages: { url: string; title: string; ok: boolean; error?: string; violations: number; manual: number; score: number | null }[];
  analysed: number;
  failed: number;
  totals: { violations: number; manual: number };
  problems: SiteProblem[];
  repeated: SiteRepeated[];
  criteria: SiteCriterion[];
}

const STATUS_RANK: CriterionStatus[] = ['non-conforme', 'a-verifier', 'reussi', 'non-verifiable', 'non-applicable'];

/** Clé d'un élément, indépendante de sa position : règle + extrait de code normalisé. */
const elementKey = (f: Finding) => `${f.ruleId}|${f.element.snippet.replace(/\s+/g, ' ').trim().slice(0, 300)}`;

export function aggregateSite(input: SitePageInput[]): SiteSummary {
  const ok = input.filter((p): p is SitePageInput & { result: AnalysisResult } => !!p.result);
  const problems = new Map<string, SiteProblem & { pageSet: Set<string> }>();
  const elements = new Map<string, { f: Finding; pages: Set<string> }>();

  for (const p of ok) {
    for (const f of p.result.findings) {
      const key = `${f.ruleId}|${f.status}`;
      let pb = problems.get(key);
      if (!pb) {
        const rule = p.result.rules.find((r) => r.ruleId === f.ruleId);
        pb = { ruleId: f.ruleId, title: rule?.title ?? f.title, status: f.status, severity: f.severity, theme: f.theme, criteria: f.criteria, pages: [], occurrences: 0, repeated: 0, pageSet: new Set() };
        problems.set(key, pb);
      }
      pb.occurrences++;
      pb.pageSet.add(p.url);
      if (SEVERITY_ORDER.indexOf(f.severity) < SEVERITY_ORDER.indexOf(pb.severity)) pb.severity = f.severity;
      const ek = elementKey(f);
      const e = elements.get(ek) ?? { f, pages: new Set<string>() };
      e.pages.add(p.url);
      elements.set(ek, e);
    }
  }

  // Élément « commun » : même règle et même code sur au moins 2 pages et au moins la moitié des pages.
  const threshold = Math.max(2, Math.ceil(ok.length / 2));
  const repeated: SiteRepeated[] = [];
  const repeatedKeys = new Set<string>();
  for (const [k, e] of elements)
    if (e.pages.size >= threshold) {
      repeatedKeys.add(k);
      repeated.push({ ruleId: e.f.ruleId, title: e.f.title, status: e.f.status, snippet: e.f.element.snippet, pages: e.pages.size });
    }
  for (const p of ok) for (const f of p.result.findings) if (repeatedKeys.has(elementKey(f))) problems.get(`${f.ruleId}|${f.status}`)!.repeated++;

  const criteria: SiteCriterion[] = CRITERIA.map((c) => {
    const counts = Object.fromEntries(STATUS_RANK.map((s) => [s, 0])) as Record<CriterionStatus, number>;
    for (const p of ok) {
      const st = p.result.criteria.find((x) => x.id === c.id)?.status;
      if (st) counts[st]++;
    }
    const status = STATUS_RANK.find((s) => counts[s] > 0) ?? 'non-verifiable';
    return { id: c.id, title: c.title, theme: c.theme, status, counts };
  });

  const list = [...problems.values()]
    .map(({ pageSet, ...pb }) => ({ ...pb, pages: [...pageSet] }))
    .sort(
      (a, b) =>
        (a.status === b.status ? 0 : a.status === 'violation' ? -1 : 1) ||
        b.pages.length - a.pages.length ||
        SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
        b.occurrences - a.occurrences,
    );

  return {
    pages: input.map((p) => ({
      url: p.url,
      title: p.result?.target.name ?? p.url,
      ok: !!p.result,
      error: p.result ? undefined : (p.error ?? 'Non analysée'),
      violations: p.result?.stats.violations ?? 0,
      manual: p.result?.stats.manual ?? 0,
      score: p.result?.score.value ?? null,
    })),
    analysed: ok.length,
    failed: input.length - ok.length,
    totals: {
      violations: ok.reduce((n, p) => n + p.result.stats.violations, 0),
      manual: ok.reduce((n, p) => n + p.result.stats.manual, 0),
    },
    problems: list,
    repeated: repeated.sort((a, b) => b.pages - a.pages || (a.status === 'violation' ? -1 : 1)),
    criteria,
  };
}

/** Rapport HTML autonome de l'analyse d'un site (imprimable en PDF). */
export function renderSiteReportHtml(site: { name: string; date: string; mode: string }, s: SiteSummary): string {
  const title = `Rapport d'accessibilité – ${site.name} (${s.pages.length} pages)`;
  const crit = (ids: string[]) => (ids.length ? ids.map((c) => `<a href="${criterionUrl(c)}">${esc(c)}</a>`).join(', ') : '–');
  const counts = (c: SiteCriterion) =>
    STATUS_RANK.filter((st) => c.counts[st])
      .map((st) => `${esc(CRITERION_STATUS_LABEL[st])} : ${c.counts[st]}`)
      .join(' ; ');
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
${REPORT_CSS}
.visually-hidden{position:absolute!important;clip:rect(1px,1px,1px,1px);overflow:hidden;height:1px;width:1px;word-wrap:normal}
</style>
</head>
<body>
<header>
  <p>RGAA ESIEE-IT – rapport généré automatiquement</p>
  <h1>${esc(title)}</h1>
  <dl>
    <dt>Site</dt><dd>${esc(site.name)}</dd>
    <dt>Date de l'analyse</dt><dd>${esc(fmtDate(site.date))}</dd>
    <dt>Pages</dt><dd>${s.analysed} analysée(s)${s.failed ? `, ${s.failed} en échec` : ''} (sélection : ${esc(site.mode)})</dd>
    <dt>Référentiel</dt><dd>${esc(REFERENTIEL_VERSION)}</dd>
    <dt>Outil</dt><dd>RGAA ESIEE-IT ${esc(TOOL_VERSION)}</dd>
  </dl>
</header>
<main>
<p class="alerte"><strong>Important :</strong> ce rapport n'est pas un audit de conformité RGAA. Il consolide des contrôles automatisés sur un échantillon de pages ; la majorité des critères demandent une vérification humaine.</p>

<h2>Synthèse</h2>
<ul class="chiffres">
  <li><strong>${s.analysed}</strong> page(s) analysée(s)</li>
  <li><strong>${s.totals.violations}</strong> non-conformité(s) détectée(s)</li>
  <li><strong>${s.totals.manual}</strong> point(s) à vérifier</li>
  <li><strong>${s.criteria.filter((c) => c.status === 'non-conforme').length}</strong> critère(s) non conforme(s) sur au moins une page</li>
</ul>

<h2>Problèmes les plus répandus (${s.problems.length})</h2>
<table>
  <caption class="visually-hidden">Problèmes regroupés par contrôle, du plus répandu au moins répandu</caption>
  <thead><tr><th scope="col">Problème</th><th scope="col">Statut</th><th scope="col">Critères</th><th scope="col">Pages</th><th scope="col">Occurrences</th></tr></thead>
  <tbody>${s.problems
    .map(
      (p) =>
        `<tr><td>${esc(p.title)}<br><small>${esc(themeLabel(p.theme))} · gravité ${esc(SEVERITY_LABEL[p.severity].toLowerCase())}</small></td><td>${esc(FINDING_STATUS_LABEL[p.status])}</td><td>${crit(p.criteria)}</td><td>${p.pages.length} / ${s.analysed}</td><td>${p.occurrences}${p.repeated ? `<br><small>dont ${p.repeated} sur des éléments communs</small>` : ''}</td></tr>`,
    )
    .join('')}</tbody>
</table>

${
  s.repeated.length
    ? `<h2>Éléments communs à plusieurs pages (${s.repeated.length})</h2>
<p>Ces éléments présentent le même problème sur au moins la moitié des pages : ils proviennent probablement du thème, d'un menu, d'un bloc ou du pied de page. Une seule correction dans Drupal les règle partout.</p>
${s.repeated
  .slice(0, 100)
  .map((r) => `<article class="finding ${r.status}"><h4>${esc(r.title)}</h4><p>${esc(FINDING_STATUS_LABEL[r.status])} · présent sur ${r.pages} page(s)</p><pre><code>${esc(r.snippet)}</code></pre></article>`)
  .join('')}`
    : ''
}

<h2>Pages analysées</h2>
<table>
  <caption class="visually-hidden">Résultat par page</caption>
  <thead><tr><th scope="col">Page</th><th scope="col">Non-conformités</th><th scope="col">À vérifier</th><th scope="col">Score indicatif</th></tr></thead>
  <tbody>${s.pages
    .map((p) =>
      p.ok
        ? `<tr><th scope="row"><a href="${esc(p.url)}">${esc(p.title)}</a><br><small>${esc(p.url)}</small></th><td>${p.violations}</td><td>${p.manual}</td><td>${p.score ?? '–'}${p.score !== null ? ' %' : ''}</td></tr>`
        : `<tr><th scope="row">${esc(p.url)}</th><td colspan="3">Échec : ${esc(p.error)}</td></tr>`,
    )
    .join('')}</tbody>
</table>

<h2>État des critères sur l'ensemble des pages</h2>
<p>Statut le plus défavorable rencontré, puis le nombre de pages par statut.</p>
<table>
  <caption class="visually-hidden">Statut consolidé de chaque critère</caption>
  <thead><tr><th scope="col">Critère</th><th scope="col">Intitulé</th><th scope="col">Statut</th><th scope="col">Pages</th></tr></thead>
  <tbody>${s.criteria.map((c) => `<tr><th scope="row"><a href="${criterionUrl(c.id)}">${esc(c.id)}</a></th><td>${esc(c.title)}</td><td>${esc(CRITERION_STATUS_LABEL[c.status])}</td><td>${counts(c)}</td></tr>`).join('')}</tbody>
</table>
</main>
</body>
</html>`;
}
