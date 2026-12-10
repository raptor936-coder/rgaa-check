// Fiche d'une anomalie : explication, extrait, recommandation, corrections (Accepter / Ignorer / Voir dans le code).
import { useId, useState } from 'react';
import { CONFIDENCE_LABEL, criterionUrl, getCriterion, themeLabel, type Decision, type Finding, type Fix } from '@rgaa/core';
import { Badge, FixKindBadge, SeverityBadge, StatusBadge } from './ui.tsx';

interface Props {
  finding: Finding;
  decision?: Decision;
  onDecide: (d: Decision | null) => void;
  onShowCode?: () => void;
  canFix: boolean;
  defaultOpen?: boolean;
}

export function FindingCard({ finding: f, decision, onDecide, onShowCode, canFix, defaultOpen }: Props) {
  const [open, setOpen] = useState(!!defaultOpen);
  const detailId = useId();
  const ignored = decision?.state === 'ignored';
  const accepted = decision?.state === 'accepted' ? f.fixes.find((x) => x.id === decision.fixId) : undefined;

  return (
    <article className={`card p-4 ${ignored ? 'opacity-70' : ''} ${f.status === 'violation' ? 'border-l-4 border-l-erreur' : 'border-l-4 border-l-alerte'}`} aria-labelledby={`${detailId}-t`}>
      <div className="flex flex-wrap items-center gap-2 mb-1">
        <StatusBadge status={f.status} />
        <SeverityBadge severity={f.severity} />
        {accepted && <Badge tone="succes">Correction acceptée</Badge>}
        {ignored && <Badge tone="neutre">Ignoré</Badge>}
      </div>
      <h3 id={`${detailId}-t`} className="text-base font-bold text-texte-fort">
        {f.title}
      </h3>
      <p className="text-sm text-texte-fort mt-1">
        <span className="font-semibold">Critère{f.criteria.length > 1 ? 's' : ''} RGAA : </span>
        {f.criteria.length
          ? f.criteria.map((c, i) => (
              <span key={c}>
                {i > 0 && ', '}
                <a href={criterionUrl(c)} target="_blank" rel="noopener noreferrer" className="text-bleu underline" title={getCriterion(c)?.title}>
                  {c}
                  <span className="visually-hidden"> – {getCriterion(c)?.title} (nouvelle fenêtre)</span>
                </a>
              </span>
            ))
          : 'bonne pratique (hors critère)'}
        {' · '}
        <span>{themeLabel(f.theme)}</span>
        {' · '}
        <span>&lt;{f.element.tag}&gt; {f.element.location ? `ligne ${f.element.location.startLine}, col. ${f.element.location.startCol}` : 'position non déterminée'}</span>
      </p>
      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" className="btn btn-secondary btn-sm" aria-expanded={open} aria-controls={detailId} onClick={() => setOpen(!open)}>
          {open ? 'Masquer le détail' : 'Voir le détail et les corrections'}
        </button>
        {onShowCode && f.element.location && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onShowCode}>
            Voir dans le code
          </button>
        )}
        {decision ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDecide(null)}>
            {ignored ? 'Ne plus ignorer' : 'Annuler la correction'}
          </button>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDecide({ state: 'ignored' })}>
            Ignorer
          </button>
        )}
      </div>

      <div id={detailId} hidden={!open} className="mt-4 space-y-3 text-sm">
        <p className="whitespace-pre-line">{f.explanation}</p>
        <div>
          <p className="font-semibold">Extrait HTML concerné</p>
          <pre className="snippet">{f.element.snippet}</pre>
        </div>
        <p>
          <span className="font-semibold">Recommandation : </span>
          {f.recommendation}
        </p>
        <p className="text-texte-fort">
          Confiance de la détection : <strong>{CONFIDENCE_LABEL[f.confidence]}</strong> · Contrôle : {f.engine === 'axe' ? `axe-core (${f.ruleId})` : `RGAA Check (${f.ruleId})`}
          {f.helpUrl && (
            <>
              {' · '}
              <a href={f.helpUrl} target="_blank" rel="noopener noreferrer" className="text-bleu underline">
                Documentation axe<span className="visually-hidden"> (nouvelle fenêtre, en anglais)</span>
              </a>
            </>
          )}
        </p>
        {f.fixes.length > 0 ? (
          <div className="space-y-3">
            <p className="font-semibold">Correction{f.fixes.length > 1 ? 's' : ''} proposée{f.fixes.length > 1 ? 's' : ''}</p>
            {f.fixes.map((fix) => (
              <FixBlock key={fix.id} fix={fix} accepted={accepted?.id === fix.id} acceptedValue={decision?.value} disabled={!canFix || ignored} onAccept={(value) => onDecide({ state: 'accepted', fixId: fix.id, value })} />
            ))}
          </div>
        ) : (
          <p className="text-texte-fort">Aucune correction automatique sûre : une intervention éditoriale ou technique est nécessaire.</p>
        )}
      </div>
    </article>
  );
}

function FixBlock({ fix, accepted, acceptedValue, disabled, onAccept }: { fix: Fix; accepted: boolean; acceptedValue?: string; disabled: boolean; onAccept: (value?: string) => void }) {
  const [value, setValue] = useState(acceptedValue ?? '');
  const inputId = useId();
  const helpId = useId();
  const needsInput = !!fix.input;
  const noPatch = !needsInput && fix.patches.length === 0;
  return (
    <div className={`rounded-lg border p-3 ${accepted ? 'border-succes bg-succes-fond' : 'border-bord bg-fond/50'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <FixKindBadge kind={fix.kind} />
        {fix.brandColor && <Badge tone="alerte">Couleur de l’identité ESIEE-IT : validation requise</Badge>}
      </div>
      <p className="font-semibold mt-1">{fix.label}</p>
      <p className="mt-1">{fix.explanation}</p>
      {needsInput && (
        <div className="mt-2">
          <label htmlFor={inputId} className="label">
            {fix.input!.label}
          </label>
          {fix.input!.help && (
            <p id={helpId} className="text-texte-fort mb-1">
              {fix.input!.help}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <input id={inputId} className="field max-w-xl" value={value} onChange={(e) => setValue(e.target.value)} aria-describedby={fix.input!.help ? helpId : undefined} disabled={disabled} />
            {fix.input!.suggestion && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setValue(fix.input!.suggestion!)} disabled={disabled}>
                Utiliser la suggestion « {fix.input!.suggestion} »
              </button>
            )}
          </div>
        </div>
      )}
      {!noPatch &&
        (accepted && !needsInput ? (
          // Correction sans valeur à saisir : déjà appliquée, rien à mettre à jour.
          <p className="mt-2 font-semibold text-succes">
            <span aria-hidden="true">✓ </span>Correction acceptée : elle est appliquée au code corrigé. Pour revenir en arrière, utilisez « Annuler la correction ».
          </p>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-sm mt-2"
            // Valeur saisie : le bouton ne sert que si la valeur a changé depuis l'acceptation.
            disabled={disabled || (needsInput && (!value.trim() || (accepted && value.trim() === acceptedValue)))}
            onClick={() => onAccept(needsInput ? value.trim() : undefined)}
          >
            {accepted ? 'Mettre à jour la correction avec ce texte' : 'Accepter cette correction'}
          </button>
        ))}
    </div>
  );
}
