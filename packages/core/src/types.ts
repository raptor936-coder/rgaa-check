// Types partagés par le moteur d'analyse, le moteur de correction, les rapports et l'interface.

/** Thématiques affichées dans l'outil (regroupement adapté aux équipes ESIEE-IT). */
export type Theme =
  | 'images'
  | 'structure'
  | 'liens'
  | 'couleurs'
  | 'listes'
  | 'tableaux'
  | 'formulaires'
  | 'medias'
  | 'navigation'
  | 'presentation'
  | 'consultation';

/** Statut d'un résultat individuel (les catégories 1 et 2 du cahier des charges). */
export type FindingStatus = 'violation' | 'manual';

/** Statut d'une règle de contrôle (catégories 1, 2, 4 et 5). */
export type RuleStatus = 'violation' | 'manual' | 'pass' | 'inapplicable';

/** Statut d'un critère RGAA dans le rapport. */
export type CriterionStatus = 'non-conforme' | 'a-verifier' | 'reussi' | 'non-verifiable' | 'non-applicable';

export type Severity = 'critique' | 'majeure' | 'moderee' | 'mineure';
export type Confidence = 'elevee' | 'moyenne' | 'faible';

export type AnalysisMode = 'html' | 'url';
/** fragment : contenu intégré dans une page Drupal ; page : document complet. */
export type Scope = 'fragment' | 'page';

export interface SourceLocation {
  startOffset: number;
  endOffset: number;
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
}

/** Modification textuelle ciblée : remplace source[start, end) par text. */
export interface Patch {
  start: number;
  end: number;
  text: string;
}

/** Modèle de patch dont le texte dépend d'une saisie de l'utilisateur ({value}). */
export interface PatchTemplate {
  start: number;
  end: number;
  /** Texte contenant {value}, remplacé par la saisie échappée. */
  text: string;
  escape: 'attr' | 'text';
}

/**
 * sure : correction mécanique sans effet visuel attendu ;
 * a-valider : correction proposée mais qui peut changer le rendu ou le sens ;
 * editoriale : nécessite une saisie ou une décision humaine (rien n'est inventé).
 */
export type FixKind = 'sure' | 'a-valider' | 'editoriale';

export interface Fix {
  id: string;
  kind: FixKind;
  label: string;
  explanation: string;
  /** Patchs appliqués si la correction est acceptée (vide si une saisie est requise). */
  patches: Patch[];
  /** Saisie requise : les patchs sont produits à partir de la valeur saisie. */
  input?: {
    label: string;
    help?: string;
    /** Suggestion tirée du contenu existant (jamais inventée) ; l'utilisateur doit la confirmer. */
    suggestion?: string;
    templates: PatchTemplate[];
  };
  /** La correction touche une couleur de l'identité visuelle ESIEE-IT. */
  brandColor?: boolean;
}

export interface ElementRef {
  tag: string;
  snippet: string;
  selector?: string;
  location?: SourceLocation;
}

export interface Finding {
  /** Identifiant stable dans une analyse (règle + position). */
  id: string;
  ruleId: string;
  engine: 'axe' | 'esiee';
  status: FindingStatus;
  theme: Theme;
  /** Critères RGAA (ex. « 1.1 »). Vide si la règle est une bonne pratique hors RGAA. */
  criteria: string[];
  /** Tests RGAA (ex. « 1.1.1 ») lorsqu'ils sont connus. */
  tests: string[];
  title: string;
  explanation: string;
  recommendation: string;
  severity: Severity;
  confidence: Confidence;
  element: ElementRef;
  fixes: Fix[];
  helpUrl?: string;
  data?: Record<string, unknown>;
}

export interface RuleResult {
  ruleId: string;
  engine: 'axe' | 'esiee';
  title: string;
  theme: Theme;
  criteria: string[];
  status: RuleStatus;
  count: number;
  justification?: string;
}

export interface CriterionResult {
  id: string;
  title: string;
  theme: Theme;
  topicTitle: string;
  status: CriterionStatus;
  justification: string;
  violations: number;
  manual: number;
}

export interface AnalysisOptions {
  mode: AnalysisMode;
  scope: Scope;
  /** Nom du fichier ou titre de l'analyse. */
  name: string;
  url?: string;
  finalUrl?: string;
  /** Couleurs supposées héritées du thème Drupal (mode fragment). */
  baseTextColor?: string;
  baseBackground?: string;
}

export interface AnalysisResult {
  schema: 1;
  tool: { name: string; version: string; axeVersion: string; referentiel: string };
  mode: AnalysisMode;
  scope: Scope;
  target: { name: string; url?: string; finalUrl?: string };
  date: string;
  /** false si une partie de l'analyse n'a pas pu être réalisée. */
  complete: boolean;
  limitations: string[];
  findings: Finding[];
  rules: RuleResult[];
  criteria: CriterionResult[];
  stats: {
    violations: number;
    manual: number;
    rulesPassed: number;
    rulesFailed: number;
    rulesInapplicable: number;
    criteriaNotTestable: number;
    byTheme: Record<Theme, { violations: number; manual: number }>;
  };
  score: { value: number | null; label: string };
  /** Correspondance entre les éléments du rendu et le code source (mode HTML). */
  mapping: { exact: boolean; note?: string };
}

/* ---------- Sortie du script exécuté dans le navigateur (iframe ou Playwright) ---------- */

export interface RunnerNode {
  /** Position de l'élément dans la liste ordonnée des éléments de la racine analysée. */
  index: number | null;
  target: string[];
  html: string;
  failureSummary?: string;
  data?: Record<string, unknown>;
  impact?: string | null;
}

export interface RunnerRule {
  id: string;
  impact?: string | null;
  tags: string[];
  help: string;
  description: string;
  helpUrl: string;
  nodes: RunnerNode[];
}

export interface RunnerOutput {
  axeVersion: string;
  violations: RunnerRule[];
  incomplete: RunnerRule[];
  passes: RunnerRule[];
  inapplicable: RunnerRule[];
  /** Noms des balises de la racine, dans l'ordre du document (vérification de la correspondance). */
  tagSequence: string[];
  title?: string;
  lang?: string;
  error?: string;
}
