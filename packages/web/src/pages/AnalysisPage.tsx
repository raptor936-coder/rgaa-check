// Résultats d'une analyse : tableau de bord, anomalies filtrables, critères, code, correction, exports.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Tab, TabList, TabPanel, Tabs, type Key } from 'react-aria-components';
import {
  SEVERITY_LABEL,
  SEVERITY_ORDER,
  THEMES,
  checkPreservation,
  correctionFromDecisions,
  getCriterion,
  renderReportHtml,
  type Decision,
  type Finding,
  type Severity,
  type Theme,
} from '@rgaa/core';
import { loadAnalysis, newId, saveAnalysis, type StoredAnalysis } from '../engine/db.ts';
import { analyzeHtml } from '../engine/analyze.ts';
import { Summary } from '../components/Summary.tsx';
import { CriteriaTable } from '../components/CriteriaTable.tsx';
import { FindingCard } from '../components/FindingCard.tsx';
import { CodeEditor, type CodeEditorHandle } from '../components/CodeEditor.tsx';
import { DiffView } from '../components/DiffView.tsx';
import { Preview } from '../components/Preview.tsx';
import { Badge, Notice, Spinner } from '../components/ui.tsx';
import { announce } from '../lib/announce.ts';
import { copyText, download, formatDate, slug } from '../lib/files.ts';
import { navigate } from '../lib/router.ts';
import { embedOrigin, sendToDrupal } from '../lib/embed.ts';

type Filters = { severity: Severity | ''; theme: Theme | ''; status: 'violation' | 'manual' | 'open' | 'decided' | ''; criterion: string };
const EMPTY: Filters = { severity: '', theme: '', status: '', criterion: '' };

export function AnalysisPage({ id }: { id: string }) {
  const [a, setA] = useState<StoredAnalysis | null | undefined>(undefined);
  useEffect(() => {
    loadAnalysis(id).then((x) => setA(x ?? null));
  }, [id]);

  if (a === undefined) return <p>Chargement de l’analyse…</p>;
  if (a === null)
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-bold text-bleu">Analyse introuvable</h1>
        <p>Cette analyse n’existe pas ou a été supprimée de l’historique de ce navigateur.</p>
        <a href="#/historique" className="text-bleu underline">
          Voir l’historique
        </a>
      </div>
    );
  return <AnalysisView key={a.id} initial={a} />;
}

function AnalysisView({ initial }: { initial: StoredAnalysis }) {
  const [a, setA] = useState(initial);
  const [tab, setTab] = useState<Key>('resultats');
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [pendingRange, setPendingRange] = useState<{ from: number; to: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const editor = useRef<CodeEditorHandle>(null);
  const r = a.result;
  const base = { text: a.baseTextColor, background: a.baseBackground };

  const persist = (next: StoredAnalysis) => {
    setA(next);
    saveAnalysis(next);
  };

  const decide = (f: Finding, d: Decision | null) => {
    const decisions = { ...a.decisions };
    if (d) decisions[f.id] = d;
    else delete decisions[f.id];
    const updated = d?.state === 'accepted' && a.decisions[f.id]?.state === 'accepted';
    persist({ ...a, decisions });
    announce(d ? (d.state === 'ignored' ? 'Point ignoré.' : updated ? 'Correction mise à jour.' : 'Correction acceptée.') : 'Décision annulée.');
  };

  // Analyse ouverte depuis CKEditor (module Drupal) : le code corrigé peut y être renvoyé.
  const fromDrupal = !!embedOrigin() && a.from === 'drupal';
  const correction = useMemo(() => correctionFromDecisions(a.original, r.findings, a.decisions), [a.original, r.findings, a.decisions]);
  const preservation = useMemo(() => (correction.changed ? checkPreservation(a.original, correction.output, a.scope) : null), [correction, a.original, a.scope]);
  const stale = !!a.corrected && a.corrected.source !== correction.output;

  const criteriaInFindings = useMemo(() => [...new Set(r.findings.flatMap((f) => f.criteria))].sort((x, y) => x.localeCompare(y, 'fr', { numeric: true })), [r.findings]);
  const shown = r.findings.filter(
    (f) =>
      (!filters.severity || f.severity === filters.severity) &&
      (!filters.theme || f.theme === filters.theme) &&
      (!filters.criterion || f.criteria.includes(filters.criterion)) &&
      (!filters.status ||
        (filters.status === 'violation' && f.status === 'violation') ||
        (filters.status === 'manual' && f.status === 'manual') ||
        (filters.status === 'open' && !a.decisions[f.id]) ||
        (filters.status === 'decided' && !!a.decisions[f.id])),
  );

  // « Voir dans le code » : bascule sur l'onglet Code puis sélectionne la zone.
  useEffect(() => {
    if (tab === 'code' && pendingRange) {
      const t = setTimeout(() => {
        editor.current?.showRange(pendingRange.from, pendingRange.to);
        setPendingRange(null);
      }, 50);
      return () => clearTimeout(t);
    }
  }, [tab, pendingRange]);

  const showInCode = (f: Finding) => {
    const l = f.element.location!;
    setPendingRange({ from: l.startOffset, to: l.endOffset });
    setTab('code');
  };

  async function reanalyze() {
    setBusy('Nouvelle analyse du code corrigé…');
    try {
      const result = await analyzeHtml(correction.output, { name: `${a.name} (corrigé)`, scope: a.scope, baseTextColor: a.baseTextColor, baseBackground: a.baseBackground });
      persist({ ...a, corrected: { source: correction.output, result, date: result.date } });
      announce(`Nouvelle analyse terminée : ${result.stats.violations} non-conformité(s), ${result.stats.manual} point(s) à vérifier.`);
    } finally {
      setBusy(null);
    }
  }

  async function openCorrectedAsNew() {
    if (!a.corrected) return;
    const id = newId();
    await saveAnalysis({
      id,
      createdAt: a.corrected.date,
      name: `${a.name} (corrigé)`,
      mode: 'html',
      scope: a.scope,
      original: a.corrected.source,
      baseTextColor: a.baseTextColor,
      baseBackground: a.baseBackground,
      result: a.corrected.result,
      decisions: {},
      corrected: null,
      parentId: a.id,
    });
    navigate(`/analyse/${id}`);
  }

  const flash = (m: string) => {
    setMsg(m);
    announce(m);
    setTimeout(() => setMsg(null), 4000);
  };

  const reportHtml = () => renderReportHtml(r, { appliedFixes: correction.applied, ignored: correction.ignored, afterCorrection: !stale ? a.corrected?.result : null });
  const fileBase = `rgaa-esiee-it-${slug(a.name)}-${r.date.slice(0, 10)}`;

  function exportPdf() {
    // Impression du rapport dans une iframe sans script : « Enregistrer au format PDF » dans la boîte d'impression.
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-10000px';
    f.setAttribute('aria-hidden', 'true');
    f.srcdoc = reportHtml();
    f.onload = () => {
      f.contentWindow?.focus();
      f.contentWindow?.print();
      setTimeout(() => f.remove(), 60_000);
    };
    document.body.appendChild(f);
  }

  const acceptedCount = Object.values(a.decisions).filter((d) => d.state === 'accepted').length;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-bleu">{a.mode === 'html' ? 'Analyse de code HTML' : 'Analyse d’URL'}</p>
        <h1 className="text-2xl font-bold text-bleu break-words">Résultats : {a.name}</h1>
        <p className="text-sm mt-1">
          {formatDate(r.date)} · {a.mode === 'html' ? (a.scope === 'fragment' ? 'Fragment de contenu Drupal' : 'Document HTML complet') : <span className="break-all">{r.target.finalUrl ?? r.target.url}</span>} ·{' '}
          {r.tool.referentiel} · axe-core {r.tool.axeVersion}
        </p>
      </div>
      {!r.complete && (
        <Notice tone="alerte" title="Analyse partielle">
          Une partie des contrôles n’a pas pu être réalisée (voir « Limites de l’analyse » dans l’onglet Rapport). Ces résultats ne couvrent pas l’ensemble des contrôles automatiques.
        </Notice>
      )}
      {fromDrupal && (
        <Notice tone="info" title="Contenu reçu de CKEditor">
          Acceptez les corrections utiles dans l’onglet « Résultats », puis, dans l’onglet « Correction », utilisez « Renvoyer le code corrigé dans CKEditor ». Le remplacement pourra être annulé
          dans l’éditeur avec Ctrl+Z.
        </Notice>
      )}
      <Notice tone="info">
        Ce rapport n’est pas un audit de conformité RGAA : il présente des contrôles automatisés et les vérifications humaines à mener. L’absence d’erreur ne signifie pas que le contenu est conforme.
      </Notice>

      <Tabs selectedKey={tab} onSelectionChange={setTab}>
        <TabList aria-label="Sections de l’analyse" className="tabs-list">
          <Tab id="resultats" className="tab">
            Résultats ({r.findings.length})
          </Tab>
          <Tab id="criteres" className="tab">
            Critères RGAA
          </Tab>
          <Tab id="code" className="tab">
            Code et aperçu
          </Tab>
          <Tab id="correction" className="tab">
            Correction ({acceptedCount})
          </Tab>
          <Tab id="rapport" className="tab">
            Rapport et exports
          </Tab>
        </TabList>

        <TabPanel id="resultats" className="pt-5 space-y-6 outline-none">
          <Summary r={r} />
          <section aria-labelledby="anomalies-titre" className="space-y-3">
            <h2 id="anomalies-titre" className="text-xl font-bold text-bleu">
              Anomalies et vérifications
            </h2>
            <div className="card p-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end" role="group" aria-label="Filtres des résultats">
              <Select label="Gravité" value={filters.severity} onChange={(v) => setFilters({ ...filters, severity: v as Severity | '' })} options={SEVERITY_ORDER.map((s) => [s, SEVERITY_LABEL[s]])} />
              <Select label="Thématique" value={filters.theme} onChange={(v) => setFilters({ ...filters, theme: v as Theme | '' })} options={THEMES.map((t) => [t.id, t.label])} />
              <Select
                label="Statut"
                value={filters.status}
                onChange={(v) => setFilters({ ...filters, status: v as Filters['status'] })}
                options={[
                  ['violation', 'Non-conformités'],
                  ['manual', 'À vérifier'],
                  ['open', 'Sans décision'],
                  ['decided', 'Acceptés ou ignorés'],
                ]}
              />
              <Select label="Critère RGAA" value={filters.criterion} onChange={(v) => setFilters({ ...filters, criterion: v })} options={criteriaInFindings.map((c) => [c, `${c} – ${getCriterion(c)?.title.slice(0, 60) ?? ''}…`])} />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFilters(EMPTY)} disabled={filters === EMPTY}>
                Réinitialiser les filtres
              </button>
            </div>
            <p aria-live="polite" className="font-semibold">
              {shown.length} résultat(s) affiché(s) sur {r.findings.length}
            </p>
            {r.findings.length === 0 && (
              <Notice tone="succes" title="Aucune anomalie détectée automatiquement">
                Les contrôles automatiques n’ont rien signalé. Les {r.stats.criteriaNotTestable} critères non vérifiables automatiquement restent à contrôler (onglet « Critères RGAA »).
              </Notice>
            )}
            <ul className="space-y-3">
              {groupFindings(shown).map((g) => (
                <li key={g.key}>
                  <FindingGroup group={g} render={(f) => <FindingCard finding={f} decision={a.decisions[f.id]} onDecide={(d) => decide(f, d)} onShowCode={() => showInCode(f)} canFix={true} />} />
                </li>
              ))}
            </ul>
          </section>
          <details className="card p-4">
            <summary className="font-semibold cursor-pointer">Contrôles automatiques réalisés ({r.rules.length})</summary>
            <ul className="mt-3 space-y-1 text-sm">
              {r.rules.map((x) => (
                <li key={x.ruleId}>
                  <Badge tone={x.status === 'pass' ? 'succes' : x.status === 'violation' ? 'erreur' : x.status === 'manual' ? 'alerte' : 'neutre'}>
                    {{ pass: 'Réussi', violation: 'Non-conformité', manual: 'À vérifier', inapplicable: 'Non applicable' }[x.status]}
                  </Badge>{' '}
                  {x.title} <span className="text-xs">({x.engine === 'axe' ? 'axe-core' : 'RGAA Check'} – {x.criteria.join(', ') || 'bonne pratique'})</span>
                  {x.justification && <span className="text-xs"> – {x.justification}</span>}
                </li>
              ))}
            </ul>
          </details>
        </TabPanel>

        <TabPanel id="criteres" className="pt-5 outline-none">
          <CriteriaTable r={r} />
        </TabPanel>

        <TabPanel id="code" className="pt-5 space-y-4 outline-none">
          <h2 className="text-xl font-bold text-bleu">{a.mode === 'html' ? 'Code original' : 'HTML rendu de la page (instantané)'}</h2>
          <p className="text-sm">Lecture seule. « Voir dans le code » sélectionne ici l’élément concerné.</p>
          <CodeEditor ref={editor} value={a.original} readOnly label={a.mode === 'html' ? 'Code original (lecture seule)' : 'HTML rendu (lecture seule)'} />
          {a.mode === 'html' && (
            <>
              <h2 className="text-xl font-bold text-bleu">Aperçu du rendu</h2>
              <p className="text-sm">Rendu sans script ni ressource externe (les images distantes ne s’affichent pas) : la mise en page réelle dépend du thème Drupal.</p>
              <Preview source={a.original} scope={a.scope} base={base} title="Aperçu du code original" />
            </>
          )}
        </TabPanel>

        <TabPanel id="correction" className="pt-5 space-y-4 outline-none">
          <h2 className="text-xl font-bold text-bleu">Correction assistée</h2>
          {a.mode === 'url' && (
            <Notice tone="alerte">Les corrections portent sur le HTML rendu de la page, pas sur le contenu Drupal : utilisez-les comme modèle à reporter dans CKEditor.</Notice>
          )}
          {!correction.changed ? (
            <Notice>
              Aucune correction acceptée pour l’instant. Dans l’onglet « Résultats », ouvrez le détail d’une anomalie puis cliquez sur « Accepter cette correction ». Votre code original reste toujours
              disponible.
            </Notice>
          ) : (
            <>
              <p>
                <strong>{correction.applied.length}</strong> correction(s) appliquée(s), <strong>{correction.ignored.length}</strong> point(s) ignoré(s). Le code original n’est pas modifié.
              </p>
              {correction.conflicts.length > 0 && (
                <Notice tone="alerte" title="Corrections non appliquées">
                  Ces corrections touchent la même zone qu’une autre correction acceptée : {correction.conflicts.map((c) => c.fixLabel).join(' ; ')}. Appliquez-les en deux temps (relancez l’analyse
                  sur le code corrigé).
                </Notice>
              )}
              {preservation && (
                <Notice tone={preservation.ok ? 'succes' : 'alerte'} title="Contrôle de préservation">
                  {preservation.ok
                    ? `Toutes les classes, styles, liens, attributs data-* et les ${preservation.drupalMediaBefore} élément(s) <drupal-media> sont conservés.`
                    : `Attributs modifiés par les corrections acceptées : ${preservation.removed.slice(0, 6).join(', ')}${preservation.removed.length > 6 ? '…' : ''}. Vérifiez qu'il s'agit bien des changements voulus (ex. couleur corrigée).`}
                </Notice>
              )}
              <ul className="list-disc pl-5 text-sm">
                {correction.applied.map((c, i) => (
                  <li key={i}>
                    <strong>{c.fixLabel}</strong> – {c.findingTitle}
                    {c.value ? ` (« ${c.value} »)` : ''}
                  </li>
                ))}
              </ul>
              <DiffView original={a.original} corrected={correction.output} />
              <div className="flex flex-wrap gap-2">
                {fromDrupal && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!correction.changed}
                    onClick={() => flash(sendToDrupal(correction.output) ? 'Code corrigé envoyé à CKEditor : confirmez le remplacement dans Drupal.' : 'L’envoi vers CKEditor a échoué.')}
                  >
                    Renvoyer le code corrigé dans CKEditor
                  </button>
                )}
                <button
                  type="button"
                  className={fromDrupal ? 'btn btn-secondary' : 'btn btn-primary'}
                  onClick={async () => flash((await copyText(correction.output)) ? 'HTML corrigé copié dans le presse-papiers.' : 'La copie a échoué.')}
                >
                  Copier le HTML corrigé
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => download(`${fileBase}-corrige.html`, correction.output, 'text/html')}>
                  Télécharger le HTML corrigé
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => download(`${fileBase}-original.html`, a.original, 'text/html')}>
                  Télécharger le HTML original
                </button>
                {a.mode === 'html' && (
                  <button type="button" className="btn btn-secondary" onClick={reanalyze} disabled={!!busy}>
                    Relancer l’analyse sur le code corrigé
                  </button>
                )}
              </div>
              {msg && <p className="text-succes font-semibold">{msg}</p>}
              {busy && <Spinner label={busy} />}
              {a.corrected && (
                <section className="card p-4 space-y-2" aria-labelledby="apres-titre">
                  <h3 id="apres-titre" className="font-bold text-bleu">
                    Résultat après correction {stale && <Badge tone="alerte">Corrections modifiées depuis : relancez l’analyse</Badge>}
                  </h3>
                  <table className="text-sm">
                    <caption className="visually-hidden">Comparaison avant et après correction</caption>
                    <thead>
                      <tr>
                        <td />
                        <th scope="col" className="px-3 text-left">Avant</th>
                        <th scope="col" className="px-3 text-left">Après</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope="row" className="text-left pr-3">Non-conformités</th>
                        <td className="px-3">{r.stats.violations}</td>
                        <td className="px-3">{a.corrected.result.stats.violations}</td>
                      </tr>
                      <tr>
                        <th scope="row" className="text-left pr-3">À vérifier</th>
                        <td className="px-3">{r.stats.manual}</td>
                        <td className="px-3">{a.corrected.result.stats.manual}</td>
                      </tr>
                      <tr>
                        <th scope="row" className="text-left pr-3">Score indicatif</th>
                        <td className="px-3">{r.score.value ?? '–'} %</td>
                        <td className="px-3">{a.corrected.result.score.value ?? '–'} %</td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="text-sm">Le code corrigé n’est pas garanti conforme : les vérifications humaines restent nécessaires.</p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={openCorrectedAsNew}>
                    Ouvrir l’analyse du code corrigé
                  </button>
                </section>
              )}
              {a.mode === 'html' && (
                <>
                  <h3 className="font-bold text-bleu">Aperçu du code corrigé</h3>
                  <Preview source={correction.output} scope={a.scope} base={base} title="Aperçu du code corrigé" />
                </>
              )}
            </>
          )}
        </TabPanel>

        <TabPanel id="rapport" className="pt-5 space-y-4 outline-none">
          <h2 className="text-xl font-bold text-bleu">Rapport et exports</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => download(`${fileBase}-rapport.html`, reportHtml(), 'text/html')}>
              Exporter le rapport (HTML)
            </button>
            <button type="button" className="btn btn-secondary" onClick={exportPdf}>
              Exporter en PDF (impression)
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                download(
                  `${fileBase}.json`,
                  JSON.stringify(
                    { analyse: r, decisions: a.decisions, original: a.original, corrige: correction.changed ? correction.output : null, analyseApresCorrection: stale ? null : a.corrected?.result ?? null },
                    null,
                    2,
                  ),
                  'application/json',
                )
              }
            >
              Exporter les données (JSON)
            </button>
          </div>
          <p className="text-sm">Pour le PDF, choisissez « Enregistrer au format PDF » comme imprimante dans la fenêtre d’impression.</p>
          <section aria-labelledby="limites-titre" className="card p-4">
            <h3 id="limites-titre" className="font-bold text-bleu">
              Limites de l’analyse
            </h3>
            <ul className="list-disc pl-5 mt-2 space-y-1">
              {r.limitations.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </section>
        </TabPanel>
      </Tabs>
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  const id = `f-${label.replace(/\W+/g, '-')}`;
  return (
    <div>
      <label htmlFor={id} className="label text-sm">
        {label}
      </label>
      <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Tous</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Regroupe les constats d'une même règle et d'un même statut (dans l'ordre d'apparition). */
function groupFindings(list: Finding[]): { key: string; items: Finding[] }[] {
  const map = new Map<string, Finding[]>();
  for (const f of list) {
    const k = `${f.ruleId}|${f.status}`;
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(f);
  }
  return [...map.entries()].map(([key, items]) => ({ key, items }));
}

const GROUP_PREVIEW = 3;

function FindingGroup({ group, render }: { group: { key: string; items: Finding[] }; render: (f: Finding) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  const { items } = group;
  if (items.length <= GROUP_PREVIEW) return <ul className="space-y-3">{items.map((f) => <li key={f.id}>{render(f)}</li>)}</ul>;
  const visible = all ? items : items.slice(0, GROUP_PREVIEW);
  return (
    <section className="rounded-xl bg-fond/60 border border-bord p-3 space-y-3" aria-label={`${items[0].title} : ${items.length} occurrences`}>
      <p className="font-semibold">
        {items[0].title} – <span className="text-bleu">{items.length} occurrences</span>
      </p>
      <ul className="space-y-3">{visible.map((f) => <li key={f.id}>{render(f)}</li>)}</ul>
      <button type="button" className="btn btn-secondary btn-sm" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? 'Réduire' : `Afficher les ${items.length - GROUP_PREVIEW} autres occurrences`}
      </button>
    </section>
  );
}
