// Petits composants d'affichage : badges de statut (texte + icône, jamais la couleur seule).
import type { ReactNode } from 'react';
import { CRITERION_STATUS_LABEL, FIX_KIND_LABEL, SEVERITY_LABEL, type CriterionStatus, type FixKind, type Severity } from '@rgaa/core';

const Icon = ({ d }: { d: string }) => (
  <svg aria-hidden="true" viewBox="0 0 20 20" width="14" height="14" fill="currentColor" className="shrink-0">
    <path d={d} />
  </svg>
);
export const ICONS = {
  error: 'M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm-1 4h2v6H9V6zm0 7h2v2H9v-2z',
  warn: 'M10 2 1 18h18L10 2zm-1 6h2v5H9V8zm0 6h2v2H9v-2z',
  ok: 'M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm-1.2 11.4L5 9.6l1.4-1.4 2.4 2.4 4.8-4.8L15 7.2l-6.2 6.2z',
  info: 'M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm-1 4h2v2H9V6zm0 3h2v5H9V9z',
  na: 'M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM5 9h10v2H5V9z',
};

type Tone = 'erreur' | 'alerte' | 'succes' | 'neutre' | 'info';
const TONE: Record<Tone, string> = {
  erreur: 'bg-erreur-fond text-erreur border-erreur/40',
  alerte: 'bg-alerte-fond text-alerte border-alerte/40',
  succes: 'bg-succes-fond text-succes border-succes/40',
  neutre: 'bg-neutre-fond text-neutre border-neutre/30',
  info: 'bg-fond text-bleu border-bord',
};
const TONE_ICON: Record<Tone, string> = { erreur: ICONS.error, alerte: ICONS.warn, succes: ICONS.ok, neutre: ICONS.na, info: ICONS.info };

export function Badge({ tone, children, icon = true }: { tone: Tone; children: ReactNode; icon?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE[tone]}`}>
      {icon && <Icon d={TONE_ICON[tone]} />}
      {children}
    </span>
  );
}

export const StatusBadge = ({ status }: { status: 'violation' | 'manual' }) =>
  status === 'violation' ? <Badge tone="erreur">Non-conformité</Badge> : <Badge tone="alerte">À vérifier</Badge>;

export const SeverityBadge = ({ severity }: { severity: Severity }) => (
  <Badge tone={severity === 'critique' || severity === 'majeure' ? 'erreur' : severity === 'moderee' ? 'alerte' : 'neutre'} icon={false}>
    Gravité : {SEVERITY_LABEL[severity].toLowerCase()}
  </Badge>
);

const CRIT_TONE: Record<CriterionStatus, Tone> = {
  'non-conforme': 'erreur',
  'a-verifier': 'alerte',
  reussi: 'succes',
  'non-verifiable': 'info',
  'non-applicable': 'neutre',
};
export const CriterionBadge = ({ status }: { status: CriterionStatus }) => <Badge tone={CRIT_TONE[status]}>{CRITERION_STATUS_LABEL[status]}</Badge>;

export const FixKindBadge = ({ kind }: { kind: FixKind }) => (
  <Badge tone={kind === 'sure' ? 'succes' : kind === 'a-valider' ? 'alerte' : 'info'} icon={false}>
    {FIX_KIND_LABEL[kind]}
  </Badge>
);

export function Notice({ tone = 'info', title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div className={`rounded-lg border-l-4 px-4 py-3 ${TONE[tone]} border`}>
      {title && <p className="font-bold flex items-center gap-2"><Icon d={TONE_ICON[tone]} />{title}</p>}
      <div className="text-texte-fort">{children}</div>
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2" role="status">
      <svg aria-hidden="true" className="animate-spin" width="18" height="18" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity=".25" strokeWidth="4" fill="none" />
        <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" fill="none" />
      </svg>
      {label}
    </span>
  );
}
