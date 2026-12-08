import type { Theme, Severity, Confidence, CriterionStatus, FixKind } from './types.ts';

export const THEMES: { id: Theme; label: string }[] = [
  { id: 'images', label: 'Images' },
  { id: 'structure', label: 'Structure et titres' },
  { id: 'liens', label: 'Liens' },
  { id: 'couleurs', label: 'Couleurs et contrastes' },
  { id: 'listes', label: 'Listes' },
  { id: 'tableaux', label: 'Tableaux' },
  { id: 'formulaires', label: 'Formulaires' },
  { id: 'medias', label: 'Médias et contenus intégrés' },
  { id: 'navigation', label: 'Navigation et interactions' },
  { id: 'presentation', label: 'Présentation' },
  { id: 'consultation', label: 'Consultation' },
];

export const themeLabel = (t: Theme): string => THEMES.find((x) => x.id === t)?.label ?? t;

export const SEVERITY_LABEL: Record<Severity, string> = {
  critique: 'Critique',
  majeure: 'Majeure',
  moderee: 'Modérée',
  mineure: 'Mineure',
};
export const SEVERITY_ORDER: Severity[] = ['critique', 'majeure', 'moderee', 'mineure'];

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  elevee: 'Élevée',
  moyenne: 'Moyenne',
  faible: 'Faible',
};

export const FINDING_STATUS_LABEL = {
  violation: 'Non-conformité détectée',
  manual: 'À vérifier manuellement',
} as const;

export const CRITERION_STATUS_LABEL: Record<CriterionStatus, string> = {
  'non-conforme': 'Non-conformité détectée automatiquement',
  'a-verifier': 'Vérification humaine nécessaire',
  'non-verifiable': 'Non vérifiable automatiquement',
  reussi: 'Contrôles automatiques réussis',
  'non-applicable': 'Non applicable',
};

export const FIX_KIND_LABEL: Record<FixKind, string> = {
  sure: 'Correction sûre',
  'a-valider': 'Correction à valider',
  editoriale: 'Intervention éditoriale',
};

/** Couleurs de l'identité visuelle ESIEE-IT : jamais modifiées sans validation. */
export const BRAND_COLORS = ['#2456a6', '#3979c9', '#eef4fc', '#dce7f5', '#5b5b5b'];

export const SCORE_DISCLAIMER =
  "Indicateur interne calculé sur les seuls contrôles automatisés. Ce n'est pas un taux de conformité RGAA : seule un audit complet, avec vérifications humaines, permet de l'établir.";
