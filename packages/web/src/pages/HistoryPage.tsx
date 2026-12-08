// Historique local des analyses (IndexedDB) : consultation et suppression.
import { useEffect, useState } from 'react';
import { db, deleteSite, type StoredAnalysis, type StoredSite } from '../engine/db.ts';
import { announce } from '../lib/announce.ts';
import { formatDate } from '../lib/files.ts';
import { Badge, Notice } from '../components/ui.tsx';

type Row = Pick<StoredAnalysis, 'id' | 'name' | 'createdAt' | 'mode' | 'url' | 'parentId'> & { violations: number; manual: number; fixes: number; complete: boolean };

export function HistoryPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sites, setSites] = useState<StoredSite[]>([]);
  const [confirmAll, setConfirmAll] = useState(false);

  async function load() {
    // Les pages d'une analyse de site sont consultées depuis le rapport du site.
    const all = (await db.analyses.orderBy('createdAt').reverse().toArray()).filter((a) => !a.siteId);
    setSites(await db.sites.orderBy('createdAt').reverse().toArray());
    setRows(
      all.map((a) => ({
        id: a.id,
        name: a.name,
        createdAt: a.createdAt,
        mode: a.mode,
        url: a.url,
        parentId: a.parentId,
        violations: a.result.stats.violations,
        manual: a.result.stats.manual,
        fixes: Object.values(a.decisions).filter((d) => d.state === 'accepted').length,
        complete: a.result.complete,
      })),
    );
  }
  useEffect(() => {
    load();
  }, []);

  async function remove(r: Row) {
    if (!window.confirm(`Supprimer définitivement l’analyse « ${r.name} » de cet historique ?`)) return;
    await db.analyses.delete(r.id);
    announce('Analyse supprimée.');
    load();
  }
  async function removeSite(s: StoredSite) {
    if (!window.confirm(`Supprimer définitivement l’analyse du site « ${s.name} » et les analyses de ses ${s.pages.length} pages ?`)) return;
    await deleteSite(s.id);
    announce('Analyse de site supprimée.');
    load();
  }
  async function removeAll() {
    await db.analyses.clear();
    await db.sites.clear();
    setConfirmAll(false);
    announce('Historique supprimé.');
    load();
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-bleu">Historique des analyses</h1>
      <p>Les analyses sont conservées uniquement dans ce navigateur, sur ce poste. Elles ne sont envoyées à aucun service.</p>
      {rows === null ? (
        <p>Chargement…</p>
      ) : rows.length === 0 && sites.length === 0 ? (
        <Notice>
          Aucune analyse pour l’instant.{' '}
          <a href="#/html" className="text-bleu underline">
            Lancer une analyse HTML
          </a>
        </Notice>
      ) : (
        <>
          {sites.length > 0 && (
            <section aria-labelledby="hist-sites" className="space-y-2">
              <h2 id="hist-sites" className="text-xl font-bold text-bleu">
                Analyses de sites ({sites.length})
              </h2>
              <ul className="space-y-2">
                {sites.map((s) => {
                  const ok = s.pages.filter((p) => p.status === 'ok').length;
                  return (
                    <li key={s.id} className="card p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <a href={`#/site/${s.id}`} className="text-bleu underline font-semibold">
                          {s.name}
                        </a>{' '}
                        <span className="text-sm">
                          · {formatDate(s.createdAt)} · {ok} page(s) analysée(s) sur {s.pages.length}
                        </span>
                        {!s.finished && (
                          <>
                            {' '}
                            <Badge tone="alerte">Inachevée</Badge>
                          </>
                        )}
                      </div>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => removeSite(s)}>
                        Supprimer<span className="visually-hidden"> l’analyse du site {s.name}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {rows.length > 0 && <h2 className="text-xl font-bold text-bleu">Analyses de pages ({rows.length})</h2>}
          {rows.length > 0 && (
            <div className="overflow-x-auto card">
              <table className="w-full text-sm">
                <caption className="visually-hidden">{rows.length} analyse(s) enregistrée(s)</caption>
                <thead className="bg-fond text-left">
                  <tr>
                    <th scope="col" className="p-2">
                      Analyse
                    </th>
                    <th scope="col" className="p-2">
                      Date
                    </th>
                    <th scope="col" className="p-2">
                      Type
                    </th>
                    <th scope="col" className="p-2">
                      Résultats
                    </th>
                    <th scope="col" className="p-2">
                      Corrections acceptées
                    </th>
                    <th scope="col" className="p-2">
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-t border-bord align-top">
                      <th scope="row" className="p-2 text-left font-normal">
                        <a href={`#/analyse/${r.id}`} className="text-bleu underline font-semibold">
                          {r.name}
                        </a>
                        {r.url && <div className="text-xs break-all">{r.url}</div>}
                        {r.parentId && <div className="text-xs">Analyse d’un code corrigé</div>}
                      </th>
                      <td className="p-2 whitespace-nowrap">{formatDate(r.createdAt)}</td>
                      <td className="p-2">{r.mode === 'html' ? 'HTML' : 'URL'}</td>
                      <td className="p-2 space-y-1">
                        <div>{r.violations} non-conformité(s)</div>
                        <div>{r.manual} à vérifier</div>
                        {!r.complete && <Badge tone="alerte">Analyse partielle</Badge>}
                      </td>
                      <td className="p-2">{r.fixes}</td>
                      <td className="p-2">
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(r)}>
                          Supprimer<span className="visually-hidden"> l’analyse {r.name}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {confirmAll ? (
            <div role="alertdialog" aria-labelledby="conf-all" className="card p-4 border-erreur space-y-2">
              <p id="conf-all" className="font-semibold">
                Supprimer définitivement tout l’historique ({rows.length} analyse(s) de page{sites.length ? ` et ${sites.length} analyse(s) de site` : ''}) ? Cette action est irréversible.
              </p>
              <div className="flex gap-2">
                <button type="button" className="btn btn-danger" onClick={removeAll} autoFocus>
                  Oui, tout supprimer
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setConfirmAll(false)}>
                  Annuler
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmAll(true)}>
              Supprimer tout l’historique
            </button>
          )}
        </>
      )}
    </div>
  );
}
