// État des 106 critères du RGAA, filtrable par statut.
import { useState } from 'react';
import { CRITERION_STATUS_LABEL, criterionUrl, type AnalysisResult, type CriterionStatus } from '@rgaa/core';
import { CriterionBadge } from './ui.tsx';

const ORDER: CriterionStatus[] = ['non-conforme', 'a-verifier', 'reussi', 'non-verifiable', 'non-applicable'];

export function CriteriaTable({ r }: { r: AnalysisResult }) {
  const [filter, setFilter] = useState<CriterionStatus | ''>('');
  const counts = Object.fromEntries(ORDER.map((s) => [s, r.criteria.filter((c) => c.status === s).length]));
  const rows = filter ? r.criteria.filter((c) => c.status === filter) : r.criteria;
  return (
    <section aria-labelledby="crit-titre" className="space-y-3">
      <h2 id="crit-titre" className="text-xl font-bold text-bleu">
        Les {r.criteria.length} critères du {r.tool.referentiel}
      </h2>
      <p>
        Chaque critère est classé selon ce que les contrôles automatiques ont pu établir. « Contrôles automatiques réussis » ne signifie pas « conforme » : la pertinence doit toujours être vérifiée par une
        personne.
      </p>
      <div>
        <label htmlFor="crit-filtre" className="label">
          Afficher
        </label>
        <select id="crit-filtre" className="field max-w-md" value={filter} onChange={(e) => setFilter(e.target.value as CriterionStatus | '')}>
          <option value="">Tous les critères ({r.criteria.length})</option>
          {ORDER.map((s) => (
            <option key={s} value={s}>
              {CRITERION_STATUS_LABEL[s]} ({counts[s]})
            </option>
          ))}
        </select>
      </div>
      <div className="overflow-x-auto card">
        <table className="w-full text-sm">
          <caption className="visually-hidden">Statut des critères RGAA ({rows.length} affichés)</caption>
          <thead className="bg-fond">
            <tr className="text-left">
              <th scope="col" className="p-2">Critère</th>
              <th scope="col" className="p-2">Intitulé</th>
              <th scope="col" className="p-2">Statut</th>
              <th scope="col" className="p-2">Justification</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-t border-bord align-top">
                <th scope="row" className="p-2 text-left">
                  <a href={criterionUrl(c.id)} target="_blank" rel="noopener noreferrer" className="text-bleu underline">
                    {c.id}
                    <span className="visually-hidden"> (nouvelle fenêtre)</span>
                  </a>
                </th>
                <td className="p-2">{c.title}</td>
                <td className="p-2">
                  <CriterionBadge status={c.status} />
                </td>
                <td className="p-2">{c.justification}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
