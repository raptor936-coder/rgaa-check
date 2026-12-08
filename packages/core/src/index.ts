// Point d'entrée du moteur RGAA ESIEE-IT (utilisable dans le navigateur et dans Node).
export * from './types.ts';
export * from './themes.ts';
export { CRITERIA, TOPICS, REFERENTIEL_VERSION, getCriterion, criterionUrl } from './referentiel/index.ts';
export { parseSource, looksLikeFullDocument, type ParsedSource } from './html/parse.ts';
export { buildAnalysisDocument, buildPreviewDocument } from './html/sandbox.ts';
export { frameCsp, safeOrigin, parseOrigins } from './html/frame-csp.ts';
export { disabledRules } from './axe/config.ts';
export { buildAnalysis, TOOL_VERSION, type BuildInput } from './analyze.ts';
export { applyPatches, patchesFromTemplates } from './fix/patch.ts';
export { checkPreservation, type PreservationReport } from './fix/preserve.ts';
export { renderReportHtml, type AppliedFixSummary, type ReportExtras } from './report/html.ts';
export { contrastRatio, parseColor, nearestCompliantColor } from './color.ts';
export { ESIEE_RULES } from './rules/index.ts';
export { correctionFromDecisions, type Decision, type CorrectionResult } from './fix/session.ts';
export { aggregateSite, renderSiteReportHtml, type SitePageInput, type SiteSummary, type SiteProblem, type SiteRepeated, type SiteCriterion } from './site.ts';
