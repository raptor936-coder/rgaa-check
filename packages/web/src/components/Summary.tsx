// Tableau de bord : score indicatif, compteurs, répartition par thématique.
import { THEMES, type AnalysisResult } from '@rgaa/core';

export function Summary({ r }: { r: AnalysisResult }) {
  const max = Math.max(1, ...THEMES.map((t) => r.stats.byTheme[t.id].violations + r.stats.byTheme[t.id].manual));
  const tiles = [
    { n: r.stats.violations, label: 'non-conformité(s) détectée(s) automatiquement', cls: 'text-erreur' },
    { n: r.stats.manual, label: 'vérification(s) manuelle(s) nécessaire(s)', cls: 'text-alerte' },
    { n: r.stats.rulesPassed, label: 'contrôle(s) automatique(s) réussi(s)', cls: 'text-succes' },
    { n: r.stats.criteriaNotTestable, label: 'critère(s) non vérifiable(s) automatiquement', cls: 'text-bleu' },
  ];
  return (
    <section aria-labelledby="synthese-titre" className="space-y-4">
      <h2 id="synthese-titre" className="text-xl font-bold text-bleu">
        Synthèse
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="card p-4 lg:col-span-1 bg-fond">
          <p className="text-3xl font-extrabold text-bleu">{r.score.value === null ? '–' : `${r.score.value} %`}</p>
          <p className="font-semibold">Score indicatif interne</p>
          <p className="text-xs mt-1">{r.score.label}</p>
        </div>
        {tiles.map((t) => (
          <div key={t.label} className="card p-4">
            <p className={`text-3xl font-extrabold ${t.cls}`}>{t.n}</p>
            <p className="font-semibold">{t.label}</p>
          </div>
        ))}
      </div>
      <div className="card p-4 overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="text-left font-bold text-texte-fort mb-2">Répartition par thématique</caption>
          <thead>
            <tr className="text-left">
              <th scope="col" className="py-1 pr-2">Thématique</th>
              <th scope="col" className="py-1 pr-2">Non-conformités</th>
              <th scope="col" className="py-1 pr-2">À vérifier</th>
              <th scope="col" className="py-1 w-1/3"><span className="visually-hidden">Graphique</span></th>
            </tr>
          </thead>
          <tbody>
            {THEMES.map((t) => {
              const s = r.stats.byTheme[t.id];
              return (
                <tr key={t.id} className="border-t border-bord">
                  <th scope="row" className="text-left font-medium py-1 pr-2">{t.label}</th>
                  <td className="py-1 pr-2">{s.violations}</td>
                  <td className="py-1 pr-2">{s.manual}</td>
                  <td className="py-1" aria-hidden="true">
                    <div className="flex h-3 rounded overflow-hidden bg-neutre-fond">
                      <div className="bg-erreur" style={{ width: `${(100 * s.violations) / max}%` }} />
                      <div className="bg-alerte" style={{ width: `${(100 * s.manual) / max}%` }} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
