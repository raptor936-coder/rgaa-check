// Suivi et rapport consolidé d'une analyse de site (plusieurs pages).
import { useEffect, useMemo, useRef, useState } from 'react';
import { aggregateSite, renderSiteReportHtml, FINDING_STATUS_LABEL, SEVERITY_LABEL, CRITERION_STATUS_LABEL, themeLabel, criterionUrl, type AnalysisResult } from '@rgaa/core';
import { Badge, CriterionBadge, Notice, Spinner, StatusBadge } from '../components/ui.tsx';
import { db, deleteSite, loadAnalyses, type StoredSite, type SitePageStatus } from '../engine/db.ts';
import { cancelSite, isRunning, runSite, subscribe } from '../engine/siteRunner.ts';
import { announce } from '../lib/announce.ts';
import { download, formatDate, slug } from '../lib/files.ts';
import { navigate } from '../lib/router.ts';

const MODE_LABEL: Record<StoredSite['mode'], string> = { plan: 'plan du site', liens: 'liens d’une page', liste: 'liste d’adresses' };

const PAGE_STATUS: Record<SitePageStatus, { label: string; tone: 'info' | 'succes' | 'erreur' | 'neutre' | 'alerte' }> = {
  attente: { label: 'En attente', tone: 'neutre' },
  'en-cours': { label: 'En cours', tone: 'info' },
  ok: { label: 'Analysée', tone: 'succes' },
  erreur: { label: 'Échec', tone: 'erreur' },
  annulee: { label: 'Non analysée', tone: 'alerte' },
};

export function SiteReportPage({ id }: { id: string }) {
  const [site, setSite] = useState<StoredSite | null | undefined>(undefined);
  const [results, setResults] = useState<Map<string, AnalysisResult>>(new Map());
  const [active, setActive] = useState(isRunning(id));
  const lastProgress = useRef('');

  useEffect(() => {
    let alive = true;
    db.sites.get(id).then((s) => alive && setSite(s ?? null));
    const unsub = subscribe(id, (s) => {
      setSite(s);
      setActive(isRunning(id));
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [id]);

  // Résultats des pages analysées (chargés au fur et à mesure).
  const okIds = site?.pages.filter((p) => p.status === 'ok' && p.analysisId).map((p) => p.analysisId!) ?? [];
  const okKey = okIds.join(',');
  useEffect(() => {
    const missing = okIds.filter((a) => !results.has(a));
    if (!missing.length) return;
    loadAnalyses(missing).then((list) =>
      setResults((prev) => {
        const next = new Map(prev);
        list.forEach((a) => a && next.set(a.id, a.result));
        return next;
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [okKey]);

  // Annonce de la progression (une fois par page terminée, puis à la fin).
  const done = site?.pages.filter((p) => p.status === 'ok' || p.status === 'erreur').length ?? 0;
  const progressKey = site ? `${done}|${site.finished}|${active}` : '';
  useEffect(() => {
    if (!site || progressKey === lastProgress.current) return;
    const first = lastProgress.current === '';
    lastProgress.current = progressKey;
    if (first) return;
    if (!active) announce(site.finished ? `Analyse du site terminée : ${done} page(s) analysée(s).` : `Analyse arrêtée : ${done} page(s) sur ${site.pages.length} analysée(s).`);
    else announce(`${done} page(s) sur ${site.pages.length} analysée(s).`);
  }, [progressKey, site, done, active]);

  const summary = useMemo(
    () => (site ? aggregateSite(site.pages.map((p) => ({ url: p.url, result: p.analysisId ? results.get(p.analysisId) : null, error: p.status === 'erreur' ? p.error : PAGE_STATUS[p.status].label }))) : null),
    [site, results],
  );

  if (site === undefined) return <p role="status">Chargement…</p>;
  if (site === null)
    return (
      <div>
        <h1 className="text-2xl font-bold text-bleu">Analyse de site introuvable</h1>
        <p className="mt-2">Elle a peut-être été supprimée de l’historique.</p>
      </div>
    );

  const total = site.pages.length;
  const remaining = site.pages.filter((p) => p.status === 'attente' || p.status === 'annulee').length;

  async function remove() {
    if (!window.confirm(`Supprimer définitivement l’analyse du site « ${site!.name} » et les analyses de ses ${total} pages ?`)) return;
    cancelSite(id);
    await deleteSite(id);
    announce('Analyse de site supprimée.');
    navigate('/historique');
  }
  const exportHtml = () => summary && download(`rapport-site-${slug(site.name)}.html`, renderSiteReportHtml({ name: site.name, date: site.createdAt, mode: MODE_LABEL[site.mode] }, summary), 'text/html');
  const exportJson = () =>
    summary && download(`rapport-site-${slug(site.name)}.json`, JSON.stringify({ schema: 1, site: { ...site }, synthese: summary }, null, 2), 'application/json');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-bleu">Analyse du site {site.name}</h1>
        <p className="mt-1">
          {formatDate(site.createdAt)} · {total} page(s) · sélection : {MODE_LABEL[site.mode]}
        </p>
      </div>

      <section aria-labelledby="progression" className="card p-5 space-y-3">
        <h2 id="progression" className="text-xl font-bold text-bleu">
          Progression
        </h2>
        <label className="block">
          <span className="label">
            {done} page(s) sur {total} analysée(s)
          </span>
          <progress className="w-full h-3" max={total} value={done} />
        </label>
        {active && <Spinner label="Analyse en cours, une page à la fois…" />}
        <div className="flex flex-wrap gap-2">
          {active ? (
            <button type="button" className="btn btn-secondary" onClick={() => cancelSite(id)}>
              Arrêter l’analyse
            </button>
          ) : (
            remaining > 0 && (
              <button type="button" className="btn btn-primary" onClick={() => void runSite(id)}>
                Reprendre l’analyse ({remaining} page(s) restante(s))
              </button>
            )
          )}
          {!active && done > 0 && (
            <>
              <button type="button" className="btn btn-secondary" onClick={exportHtml}>
                Télécharger le rapport HTML
              </button>
              <button type="button" className="btn btn-secondary" onClick={exportJson}>
                Télécharger les données (JSON)
              </button>
            </>
          )}
          {!active && (
            <button type="button" className="btn btn-danger" onClick={remove}>
              Supprimer cette analyse
            </button>
          )}
        </div>
        {site.notes.length > 0 && (
          <ul className="list-disc pl-5 text-sm">
            {site.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
      </section>

      {summary && summary.analysed > 0 && (
        <>
          <Notice tone="alerte" title="Ce n’est pas un audit de conformité">
            Ces résultats consolident des contrôles automatisés sur {summary.analysed} page(s). La majorité des critères RGAA demandent une vérification humaine.
          </Notice>

          <section aria-labelledby="synthese">
            <h2 id="synthese" className="text-xl font-bold text-bleu">
              Synthèse
            </h2>
            <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                [summary.analysed, 'page(s) analysée(s)'],
                [summary.totals.violations, 'non-conformité(s)'],
                [summary.totals.manual, 'point(s) à vérifier'],
                [summary.criteria.filter((c) => c.status === 'non-conforme').length, 'critère(s) non conforme(s) sur au moins une page'],
              ].map(([n, l]) => (
                <li key={l as string} className="card p-4">
                  <span className="block text-3xl font-extrabold text-bleu">{n}</span>
                  {l}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="problemes">
            <h2 id="problemes" className="text-xl font-bold text-bleu">
              Problèmes les plus répandus ({summary.problems.length})
            </h2>
            <div className="overflow-x-auto card mt-2">
              <table className="w-full text-sm">
                <caption className="visually-hidden">Problèmes regroupés par contrôle, du plus répandu au moins répandu</caption>
                <thead className="bg-fond text-left">
                  <tr>
                    <th scope="col" className="p-2">Problème</th>
                    <th scope="col" className="p-2">Statut</th>
                    <th scope="col" className="p-2">Critères</th>
                    <th scope="col" className="p-2">Pages</th>
                    <th scope="col" className="p-2">Occurrences</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.problems.map((p) => (
                    <tr key={`${p.ruleId}|${p.status}`} className="border-t border-bord align-top">
                      <th scope="row" className="p-2 text-left font-semibold">
                        {p.title}
                        <span className="block font-normal text-xs">
                          {themeLabel(p.theme)} · gravité {SEVERITY_LABEL[p.severity].toLowerCase()}
                        </span>
                      </th>
                      <td className="p-2">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="p-2">
                        {p.criteria.length
                          ? p.criteria.map((c, i) => (
                              <span key={c}>
                                {i > 0 && ', '}
                                <a href={criterionUrl(c)} className="text-bleu underline" target="_blank" rel="noopener noreferrer">
                                  {c}
                                  <span className="visually-hidden"> (nouvelle fenêtre)</span>
                                </a>
                              </span>
                            ))
                          : '–'}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {p.pages.length} / {summary.analysed}
                      </td>
                      <td className="p-2">
                        {p.occurrences}
                        {p.repeated > 0 && <span className="block text-xs">dont {p.repeated} sur des éléments communs</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {summary.repeated.length > 0 && (
            <section aria-labelledby="communs">
              <h2 id="communs" className="text-xl font-bold text-bleu">
                Éléments communs à plusieurs pages ({summary.repeated.length})
              </h2>
              <p className="mt-1">
                Même problème, même code, sur au moins la moitié des pages : il vient probablement du thème, d’un menu, d’un bloc ou du pied de page. Une seule correction dans Drupal le règle partout.
              </p>
              <ul className="mt-2 space-y-2">
                {summary.repeated.slice(0, 30).map((r, i) => (
                  <li key={i} className="card p-3">
                    <p className="font-semibold flex flex-wrap items-center gap-2">
                      {r.title} <StatusBadge status={r.status} /> <Badge tone="info" icon={false}>{r.pages} page(s)</Badge>
                    </p>
                    <pre className="mt-2 text-xs bg-fond p-2 rounded overflow-x-auto whitespace-pre-wrap break-all">{r.snippet}</pre>
                  </li>
                ))}
              </ul>
              {summary.repeated.length > 30 && <p className="mt-2 text-sm">Les {summary.repeated.length - 30} autres figurent dans le rapport HTML.</p>}
            </section>
          )}
        </>
      )}

      <section aria-labelledby="pages">
        <h2 id="pages" className="text-xl font-bold text-bleu">
          Pages ({total})
        </h2>
        <div className="overflow-x-auto card mt-2">
          <table className="w-full text-sm">
            <caption className="visually-hidden">État et résultats de chaque page</caption>
            <thead className="bg-fond text-left">
              <tr>
                <th scope="col" className="p-2">Page</th>
                <th scope="col" className="p-2">État</th>
                <th scope="col" className="p-2">Résultats</th>
              </tr>
            </thead>
            <tbody>
              {site.pages.map((p) => (
                <tr key={p.url} className="border-t border-bord align-top">
                  <th scope="row" className="p-2 text-left font-normal">
                    {p.analysisId ? (
                      <a href={`#/analyse/${p.analysisId}`} className="text-bleu underline font-semibold">
                        {p.title || p.url}
                      </a>
                    ) : (
                      <span className="font-semibold">{p.title || p.url}</span>
                    )}
                    <span className="block text-xs break-all">{p.url}</span>
                  </th>
                  <td className="p-2">
                    <Badge tone={PAGE_STATUS[p.status].tone}>{PAGE_STATUS[p.status].label}</Badge>
                    {p.error && p.status === 'erreur' && <span className="block text-xs mt-1">{p.error}</span>}
                  </td>
                  <td className="p-2">
                    {p.status === 'ok' ? (
                      <>
                        <span className="block">{p.violations} non-conformité(s)</span>
                        <span className="block">{p.manual} à vérifier</span>
                      </>
                    ) : (
                      '–'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {summary && summary.analysed > 0 && (
        <details className="card p-4">
          <summary className="font-bold text-bleu cursor-pointer">État des 106 critères sur l’ensemble des pages</summary>
          <p className="mt-2 text-sm">Statut le plus défavorable rencontré, puis le nombre de pages par statut.</p>
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-sm">
              <caption className="visually-hidden">Statut consolidé de chaque critère</caption>
              <thead className="bg-fond text-left">
                <tr>
                  <th scope="col" className="p-2">Critère</th>
                  <th scope="col" className="p-2">Statut</th>
                  <th scope="col" className="p-2">Pages</th>
                </tr>
              </thead>
              <tbody>
                {summary.criteria.map((c) => (
                  <tr key={c.id} className="border-t border-bord align-top">
                    <th scope="row" className="p-2 text-left font-normal">
                      <span className="font-semibold">{c.id}</span> {c.title}
                    </th>
                    <td className="p-2">
                      <CriterionBadge status={c.status} />
                    </td>
                    <td className="p-2 text-xs">
                      {(Object.keys(c.counts) as (keyof typeof c.counts)[])
                        .filter((k) => c.counts[k])
                        .map((k) => `${CRITERION_STATUS_LABEL[k]} : ${c.counts[k]}`)
                        .join(' ; ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <p className="text-sm">
        Statuts : {FINDING_STATUS_LABEL.violation} = erreur détectée automatiquement ; {FINDING_STATUS_LABEL.manual} = point qu’une personne doit juger.
      </p>
    </div>
  );
}
