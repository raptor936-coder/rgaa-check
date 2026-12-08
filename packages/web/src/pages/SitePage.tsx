// Analyse de plusieurs pages d'un site : recherche des pages, choix, puis lancement.
import { useEffect, useId, useState } from 'react';
import { Notice, Spinner } from '../components/ui.tsx';
import { postJson } from '../engine/url.ts';
import { startSite } from '../engine/siteRunner.ts';
import { navigate } from '../lib/router.ts';
import { announce } from '../lib/announce.ts';

type Mode = 'plan' | 'liens' | 'liste';
interface Found {
  mode: Mode;
  urls: string[];
  found: number;
  notes: string[];
}

const MODES: { v: Mode; label: string; help: string }[] = [
  { v: 'plan', label: 'Plan du site (sitemap.xml)', help: 'Pages listées dans le plan du site (module Simple XML Sitemap de Drupal, par exemple).' },
  { v: 'liens', label: 'Liens d’une page', help: 'La page indiquée et les pages du même site vers lesquelles elle pointe (menu, liens du contenu).' },
  { v: 'liste', label: 'Liste d’adresses', help: 'Une adresse par ligne.' },
];

export function SitePage() {
  const [mode, setMode] = useState<Mode>('plan');
  const [url, setUrl] = useState('');
  const [list, setList] = useState('');
  const [limit, setLimit] = useState(20);
  const [maxPages, setMaxPages] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const ids = { url: useId(), list: useId(), limit: useId(), err: useId(), help: useId() };

  useEffect(() => {
    fetch('/api/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((c: { siteMaxPages?: number } | null) => {
        if (c?.siteMaxPages) {
          setMaxPages(c.siteMaxPages);
          setLimit((l) => Math.min(l, c.siteMaxPages!));
        }
      })
      .catch(() => {});
  }, []);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFound(null);
    const urls = list.split(/\s+/).map((u) => u.trim()).filter(Boolean);
    if (mode === 'liste' ? !urls.length : !/^https?:\/\/\S+$/i.test(url.trim())) {
      setError(mode === 'liste' ? 'Saisissez au moins une adresse (une par ligne).' : 'Saisissez une adresse complète commençant par http:// ou https://.');
      return;
    }
    setBusy(true);
    announce('Recherche des pages en cours.');
    try {
      const res = await postJson<Found>('/api/site/discover', mode === 'liste' ? { mode, urls, max: limit } : { mode, url: url.trim(), max: limit });
      setFound(res);
      setSelected(new Set(res.urls));
      announce(`${res.urls.length} page(s) trouvée(s).`);
    } catch (err) {
      setError((err as Error).message);
      announce('La recherche des pages a échoué.');
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    if (!found) return;
    const urls = found.urls.filter((u) => selected.has(u));
    if (!urls.length) return;
    const first = new URL(urls[0]);
    const id = await startSite({ name: first.hostname, mode: found.mode, start: mode === 'liste' ? undefined : url.trim(), urls, notes: found.notes });
    announce(`Analyse de ${urls.length} page(s) lancée.`);
    navigate(`/site/${id}`);
  }

  const toggle = (u: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(u)) n.delete(u);
      else n.add(u);
      return n;
    });

  return (
    <div className="space-y-5 max-w-4xl">
      <h1 className="text-2xl font-bold text-bleu">Analyser un site</h1>
      <p>Analysez plusieurs pages publiées d’un même site en une fois. Chaque page est analysée comme dans « Analyser une URL », puis un rapport consolidé regroupe les problèmes communs.</p>

      <form onSubmit={search} className="card p-5 space-y-4" noValidate>
        <fieldset className="space-y-1">
          <legend className="label">Pages à analyser</legend>
          {MODES.map((m) => (
            <label key={m.v} className="flex items-start gap-2">
              <input type="radio" name="mode" value={m.v} checked={mode === m.v} onChange={() => setMode(m.v)} className="mt-1" />
              <span>
                {m.label}
                <span className="block text-sm text-texte-fort">{m.help}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {mode === 'liste' ? (
          <div>
            <label htmlFor={ids.list} className="label">
              Adresses des pages (une par ligne)
            </label>
            <textarea id={ids.list} className="field font-mono text-sm" rows={6} value={list} onChange={(e) => setList(e.target.value)} aria-describedby={error ? ids.err : undefined} aria-invalid={error ? true : undefined} />
          </div>
        ) : (
          <div>
            <label htmlFor={ids.url} className="label">
              {mode === 'plan' ? 'Adresse du site ou du plan du site' : 'Adresse de la page de départ'}
            </label>
            <input
              id={ids.url}
              type="url"
              inputMode="url"
              autoComplete="url"
              className="field"
              placeholder={mode === 'plan' ? 'https://www.esiee-it.fr/' : 'https://www.esiee-it.fr/fr/formations'}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-describedby={error ? ids.err : undefined}
              aria-invalid={error ? true : undefined}
            />
          </div>
        )}

        <div className="max-w-xs">
          <label htmlFor={ids.limit} className="label">
            Nombre maximal de pages{maxPages < 1_000_000 ? ` (1 à ${maxPages})` : ''}
          </label>
          <input id={ids.limit} type="number" min={1} max={maxPages} className="field" value={limit} onChange={(e) => setLimit(Math.max(1, Math.min(maxPages, Number(e.target.value) || 1)))} />
        </div>

        <button type="submit" className="btn btn-primary" disabled={busy}>
          Rechercher les pages
        </button>
        {busy && (
          <p className="text-bleu">
            <Spinner label="Recherche des pages (jusqu’à 45 secondes)…" />
          </p>
        )}
        {error && (
          <div id={ids.err} role="alert">
            <Notice tone="erreur" title="Recherche impossible">
              {error}
            </Notice>
          </div>
        )}
      </form>

      {found && (
        <section aria-labelledby="pages-trouvees" className="card p-5 space-y-3">
          <h2 id="pages-trouvees" className="text-xl font-bold text-bleu">
            {found.urls.length} page(s) trouvée(s)
          </h2>
          {found.notes.length > 0 && (
            <Notice tone="info">
              <ul className="list-disc pl-5">
                {found.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </Notice>
          )}
          <fieldset>
            <legend className="label">
              Pages sélectionnées : {selected.size} sur {found.urls.length}
            </legend>
            <div className="flex flex-wrap gap-2 mb-2">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected(new Set(found.urls))}>
                Tout sélectionner
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected(new Set())}>
                Tout désélectionner
              </button>
            </div>
            <ul className="space-y-1 max-h-96 overflow-y-auto border border-bord rounded-lg p-2">
              {found.urls.map((u) => (
                <li key={u}>
                  <label className="flex items-start gap-2 break-all">
                    <input type="checkbox" checked={selected.has(u)} onChange={() => toggle(u)} className="mt-1" />
                    <span>{u}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <p className="text-sm">Durée estimée : environ {Math.max(1, Math.ceil((selected.size * 1.5) / 60))} minute(s). Vous pouvez changer d’écran pendant l’analyse, mais gardez cet onglet ouvert.</p>
          <button type="button" className="btn btn-primary" disabled={!selected.size} onClick={start}>
            Analyser {selected.size} page(s)
          </button>
        </section>
      )}

      <div id={ids.help}>
        <Notice tone="info" title="Bon à savoir">
          <ul className="list-disc pl-5 space-y-1">
            <li>Seules les pages publiques du site sont retenues : les documents (PDF…), les pages de connexion et d’administration sont écartés.</li>
            <li>Les pages sont analysées deux à la fois, pour ne pas surcharger le site analysé ni le serveur de l’outil.</li>
            <li>Les résultats sont enregistrés dans l’historique de ce navigateur, avec un rapport consolidé.</li>
          </ul>
        </Notice>
      </div>
    </div>
  );
}
