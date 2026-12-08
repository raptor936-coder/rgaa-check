// Écran ouvert par le bouton « Vérifier l'accessibilité » de CKEditor 5 (module Drupal rgaa_check).
// Il reçoit le contenu de l'éditeur, l'analyse comme un fragment Drupal puis affiche les résultats.
import { useEffect, useState } from 'react';
import { Notice, Spinner } from '../components/ui.tsx';
import { analyzeHtml } from '../engine/analyze.ts';
import { newId, saveAnalysis } from '../engine/db.ts';
import { isEmbedded, setEmbedOrigin } from '../lib/embed.ts';
import { MAX_HTML_BYTES } from '../lib/files.ts';
import { navigate } from '../lib/router.ts';
import { STATIC } from '../lib/mode.ts';
import { announce } from '../lib/announce.ts';

const COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

interface ContentMessage {
  type: 'rgaa-drupal-content';
  html: string;
  name?: string;
  textColor?: string;
  backgroundColor?: string;
}

export function DrupalPage() {
  const [state, setState] = useState<'attente' | 'analyse' | 'erreur' | 'hors-drupal'>(isEmbedded() ? 'attente' : 'hors-drupal');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isEmbedded()) return;
    let origins: string[] = [];
    let done = false;
    async function onMessage(e: MessageEvent) {
      // Uniquement le site Drupal parent, et seulement s'il fait partie des sites autorisés (ou « * »).
      const any = origins.includes('*') && /^https?:\/\//.test(e.origin);
      if (done || e.source !== window.parent || !(any || origins.includes(e.origin))) return;
      const d = e.data as ContentMessage;
      if (!d || d.type !== 'rgaa-drupal-content' || typeof d.html !== 'string') return;
      done = true;
      if (new Blob([d.html]).size > MAX_HTML_BYTES) {
        setError(`Le contenu dépasse ${MAX_HTML_BYTES / 1024 / 1024} Mo : il est trop volumineux pour être analysé.`);
        setState('erreur');
        return;
      }
      setEmbedOrigin(e.origin);
      setState('analyse');
      announce('Analyse du contenu de l’éditeur en cours.');
      const name = `Contenu Drupal – ${String(d.name ?? '').trim().slice(0, 150) || 'sans titre'}`;
      const base = { baseTextColor: COLOR.test(d.textColor ?? '') ? d.textColor : undefined, baseBackground: COLOR.test(d.backgroundColor ?? '') ? d.backgroundColor : undefined };
      try {
        const result = await analyzeHtml(d.html, { name, scope: 'fragment', ...base });
        const id = newId();
        await saveAnalysis({ id, createdAt: result.date, name, mode: 'html', scope: 'fragment', original: d.html, ...base, result, decisions: {}, corrected: null, from: 'drupal' });
        navigate(`/analyse/${id}`);
      } catch (err) {
        setError((err as Error).message);
        setState('erreur');
      }
    }
    window.addEventListener('message', onMessage);
    // Version statique : aucun serveur pour fixer la liste des sites autorisés, tout site Drupal peut
    // afficher l'outil (« * »). Le contenu reste dans le navigateur et ne revient qu'au site qui l'a envoyé.
    (STATIC ? Promise.resolve({ drupalOrigins: ['*'] }) : fetch('/api/config').then((r) => (r.ok ? r.json() : { drupalOrigins: [] })))
      .catch(() => ({ drupalOrigins: [] }))
      .then((c: { drupalOrigins?: string[] }) => {
        origins = c.drupalOrigins ?? [];
        if (!origins.length) {
          setError("Aucun site Drupal n'est autorisé à utiliser l'outil (variable RGAA_DRUPAL_ORIGINS du serveur).");
          setState('erreur');
          return;
        }
        // Signal « prêt » envoyé uniquement aux sites autorisés (le navigateur ne le délivre qu'au bon).
        // Avec « * », le signal (sans contenu) part vers le site parent quel qu'il soit.
        for (const o of origins) window.parent.postMessage({ type: 'rgaa-drupal-ready', version: 1 }, o);
      });
    return () => window.removeEventListener('message', onMessage);
  }, []);

  return (
    <div className="space-y-4 max-w-3xl">
      <h1 className="text-2xl font-bold text-bleu">Vérification d’un contenu Drupal</h1>
      {state === 'hors-drupal' && (
        <Notice tone="info" title="Écran réservé à CKEditor">
          Cet écran s’ouvre depuis le bouton « Vérifier l’accessibilité » de l’éditeur de Drupal. Pour analyser un contenu ici, utilisez{' '}
          <a href="#/html" className="text-bleu underline">
            Analyser du HTML
          </a>
          .
        </Notice>
      )}
      {state === 'attente' && <Spinner label="Réception du contenu de l’éditeur…" />}
      {state === 'analyse' && <Spinner label="Analyse en cours (le contenu reste dans votre navigateur)…" />}
      {state === 'erreur' && (
        <div role="alert">
          <Notice tone="erreur" title="Vérification impossible">
            {error}
          </Notice>
        </div>
      )}
    </div>
  );
}
