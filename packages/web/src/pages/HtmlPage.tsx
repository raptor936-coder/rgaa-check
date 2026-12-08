// Mode A – analyse d'un code HTML collé ou chargé depuis un fichier.
import { useEffect, useId, useRef, useState } from 'react';
import { looksLikeFullDocument, type Scope } from '@rgaa/core';
import { CodeEditor } from '../components/CodeEditor.tsx';
import { Notice, Spinner } from '../components/ui.tsx';
import { analyzeHtml } from '../engine/analyze.ts';
import { newId, saveAnalysis } from '../engine/db.ts';
import { navigate } from '../lib/router.ts';
import { announce } from '../lib/announce.ts';
import { MAX_HTML_BYTES, readHtmlFile } from '../lib/files.ts';

const DRAFT_KEY = 'rgaa-esiee-it:brouillon';
const EXAMPLE = `<div class="bloc-promo" style="background-color:#EEF4FC; padding:24px;">
  <h2 style="color:#2456A6;">Journées portes ouvertes</h2>
  <p style="color:#9a9a9a;">Venez découvrir nos formations en alternance le samedi 14 février.</p>
  <img src="/sites/default/files/jpo.jpg" class="img-fluid">
  <h4>Programme</h4>
  <p>- Visite du campus</p>
  <p>- Rencontre avec les équipes pédagogiques</p>
  <p><a href="/jpo" target="_blank">En savoir plus</a></p>
  <drupal-media data-entity-type="media" data-entity-uuid="7f3e2c1a-5b6d-4e8f-9a0b-1c2d3e4f5a6b" data-view-mode="large"></drupal-media>
</div>`;

interface Draft {
  code: string;
  name: string;
  scope: Scope | 'auto';
  text: string;
  bg: string;
}

function loadDraft(): Draft {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    if (d && typeof d.code === 'string') return { scope: 'auto', text: '', bg: '', name: '', ...d };
  } catch {
    /* brouillon illisible : ignoré */
  }
  return { code: '', name: '', scope: 'auto', text: '', bg: '' };
}

export function HtmlPage() {
  const [draft, setDraft] = useState<Draft>(loadDraft);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ids = { help: useId(), name: useId(), file: useId(), text: useId(), bg: useId() };

  // Le code saisi est conservé pendant la session (retour arrière, changement de page).
  useEffect(() => {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft]);

  const update = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const detected: Scope = looksLikeFullDocument(draft.code) ? 'page' : 'fragment';
  const scope: Scope = draft.scope === 'auto' ? detected : draft.scope;
  const size = new Blob([draft.code]).size;
  const tooBig = size > MAX_HTML_BYTES;

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const text = await readHtmlFile(file);
      update({ code: text, name: draft.name || file.name, scope: 'auto' });
      announce(`Fichier ${file.name} chargé.`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function run() {
    if (!draft.code.trim() || tooBig) return;
    setError(null);
    setBusy('Analyse en cours : rendu isolé du contenu, contrôles axe-core et contrôles RGAA Check…');
    announce('Analyse en cours.');
    try {
      const name = draft.name.trim() || `Contenu HTML du ${new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}`;
      const result = await analyzeHtml(draft.code, { name, scope, baseTextColor: draft.text || undefined, baseBackground: draft.bg || undefined });
      setBusy('Enregistrement dans l’historique…');
      const id = newId();
      await saveAnalysis({
        id,
        createdAt: result.date,
        name,
        mode: 'html',
        scope,
        original: draft.code,
        baseTextColor: draft.text || undefined,
        baseBackground: draft.bg || undefined,
        result,
        decisions: {},
        corrected: null,
      });
      announce(`Analyse terminée : ${result.stats.violations} non-conformité(s), ${result.stats.manual} point(s) à vérifier.`);
      navigate(`/analyse/${id}`);
    } catch (err) {
      setError(`L’analyse a échoué : ${(err as Error).message}`);
      announce('L’analyse a échoué.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-bleu">Analyser du HTML</h1>
      <p id={ids.help} className="max-w-3xl">
        Dans CKEditor, cliquez sur « Source », copiez tout le code et collez-le ci-dessous. Votre code d’origine est conservé tel quel : les corrections sont proposées à côté, jamais appliquées sans
        votre accord.
      </p>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>
              Charger un fichier HTML
            </button>
            <input ref={fileRef} id={ids.file} type="file" accept=".html,.htm,text/html" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={onFile} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => update({ code: EXAMPLE, name: 'Exemple – bloc portes ouvertes', scope: 'auto' })}>
              Charger un exemple
            </button>
            {draft.code && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => update({ code: '', name: '' })}>
                Vider l’éditeur
              </button>
            )}
            <span className={`text-sm ml-auto ${tooBig ? 'text-erreur font-semibold' : ''}`}>
              {(size / 1024).toFixed(1)} ko / {MAX_HTML_BYTES / 1024 / 1024} Mo
            </span>
          </div>
          <CodeEditor value={draft.code} onChange={(code) => update({ code })} label="Code HTML à analyser" describedBy={ids.help} />
        </div>

        <aside className="space-y-4" aria-label="Paramètres de l’analyse">
          <div>
            <label htmlFor={ids.name} className="label">
              Nom de l’analyse <span className="font-normal">(facultatif)</span>
            </label>
            <input id={ids.name} className="field" value={draft.name} onChange={(e) => update({ name: e.target.value })} placeholder="Ex. Page BTS SIO – bloc admissions" />
          </div>
          <fieldset className="space-y-1">
            <legend className="label">Type de contenu</legend>
            {(
              [
                ['auto', `Détection automatique (${detected === 'page' ? 'page complète' : 'fragment Drupal'})`],
                ['fragment', 'Fragment de contenu Drupal (corps de texte)'],
                ['page', 'Page HTML complète'],
              ] as const
            ).map(([v, l]) => (
              <label key={v} className="flex items-start gap-2">
                <input type="radio" name="scope" value={v} checked={draft.scope === v} onChange={() => update({ scope: v })} className="mt-1" />
                <span>{l}</span>
              </label>
            ))}
            <p className="text-sm">Un fragment est placé sous le titre &lt;h1&gt; de la page Drupal : les critères de niveau page ne sont pas évalués.</p>
          </fieldset>
          <details className="card p-3">
            <summary className="font-semibold cursor-pointer">Couleurs du thème (contrastes)</summary>
            <p className="text-sm mt-2">Couleurs héritées du thème Drupal, utilisées pour calculer les contrastes du texte sans couleur explicite.</p>
            <label htmlFor={ids.text} className="label mt-2">
              Couleur du texte par défaut
            </label>
            <input id={ids.text} className="field" value={draft.text} onChange={(e) => update({ text: e.target.value })} placeholder="#000000" pattern="#[0-9a-fA-F]{3,8}" />
            <label htmlFor={ids.bg} className="label mt-2">
              Couleur de fond par défaut
            </label>
            <input id={ids.bg} className="field" value={draft.bg} onChange={(e) => update({ bg: e.target.value })} placeholder="#ffffff" pattern="#[0-9a-fA-F]{3,8}" />
          </details>
          <button type="button" className="btn btn-primary w-full justify-center text-lg" onClick={run} disabled={!!busy || !draft.code.trim() || tooBig}>
            Analyser le HTML
          </button>
          {busy && (
            <div className="card p-3 text-bleu">
              <Spinner label={busy} />
            </div>
          )}
          {tooBig && <Notice tone="erreur">Le code dépasse la taille maximale autorisée.</Notice>}
        </aside>
      </div>
      {error && (
        <div role="alert">
          <Notice tone="erreur" title="Erreur">
            {error}
          </Notice>
        </div>
      )}
    </div>
  );
}
