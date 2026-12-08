// Mode B – analyse d'une page publique, récupérée et rendue par le serveur (navigateur Chromium isolé).
import { useId, useState } from 'react';
import { Notice, Spinner } from '../components/ui.tsx';
import { newId, saveAnalysis } from '../engine/db.ts';
import { analyzeUrlRemote } from '../engine/url.ts';
import { navigate } from '../lib/router.ts';
import { announce } from '../lib/announce.ts';

export function UrlPage() {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = { url: useId(), help: useId(), err: useId() };

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    let parsed: URL;
    try {
      parsed = new URL(url.trim());
      if (!/^https?:$/.test(parsed.protocol)) throw new Error();
    } catch {
      setError('Saisissez une adresse complète commençant par http:// ou https:// (ex. https://www.esiee-it.fr/fr/formations).');
      return;
    }
    setBusy(true);
    announce('Récupération et analyse de la page en cours.');
    try {
      const { result, rendered } = await analyzeUrlRemote(parsed.href);
      const id = newId();
      await saveAnalysis({ id, createdAt: result.date, name: result.target.name, mode: 'url', scope: 'page', original: rendered, url: parsed.href, result, decisions: {}, corrected: null });
      announce(`Analyse terminée : ${result.stats.violations} non-conformité(s), ${result.stats.manual} point(s) à vérifier.`);
      navigate(`/analyse/${id}`);
    } catch (err) {
      setError((err as Error).message);
      announce('L’analyse de la page a échoué.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <h1 className="text-2xl font-bold text-bleu">Analyser une URL</h1>
      <form onSubmit={run} className="card p-5 space-y-3" noValidate>
        <label htmlFor={ids.url} className="label">
          Adresse de la page publique
        </label>
        <input
          id={ids.url}
          type="url"
          inputMode="url"
          autoComplete="url"
          className="field"
          placeholder="https://www.esiee-it.fr/fr/…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-describedby={`${ids.help}${error ? ` ${ids.err}` : ''}`}
          aria-invalid={error ? true : undefined}
          required
        />
        <button type="submit" className="btn btn-primary" disabled={busy || !url.trim()}>
          Analyser cette page
        </button>
        {busy && (
          <p className="text-bleu">
            <Spinner label="Chargement de la page dans un navigateur isolé, puis analyse (jusqu’à 30 secondes)…" />
          </p>
        )}
        {error && (
          <div id={ids.err} role="alert">
            <Notice tone="erreur" title="Analyse impossible">
              {error}
            </Notice>
          </div>
        )}
      </form>
      <div id={ids.help}>
        <Notice tone="info" title="Limites de la récupération">
          <ul className="list-disc pl-5 space-y-1">
            <li>Seules les pages publiques sont analysées (pas de connexion, pas d’intranet, pas d’adresse locale).</li>
            <li>La page est rendue par un navigateur sur le serveur : un bandeau cookies, une protection anti-robots ou un contenu chargé tardivement peuvent fausser ou empêcher l’analyse.</li>
            <li>Une seule page est analysée ici : pour plusieurs pages, utilisez <a href="#/site" className="text-bleu underline">Analyser un site</a>. Les vidéos et cadres externes ne sont pas analysés de l’intérieur.</li>
            <li>Les corrections proposées portent sur le HTML rendu : reportez-les dans Drupal (CKEditor).</li>
          </ul>
        </Notice>
      </div>
    </div>
  );
}
