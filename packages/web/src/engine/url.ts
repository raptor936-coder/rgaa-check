// Analyse d'une page publique par le serveur (navigateur isolé), puis assemblage dans le worker.
import type { AnalysisResult, RunnerOutput } from '@rgaa/core';
import { buildInWorker } from './compute.ts';

interface ApiSuccess {
  ok: true;
  url: string;
  finalUrl: string;
  rendered: string;
  runner: RunnerOutput;
  limitations: string[];
  partial: boolean;
  status: number;
  title?: string;
}
interface ApiError {
  ok: false;
  code: string;
  message: string;
}

/** Erreur d'analyse d'URL, avec son code (BUSY, RATE_LIMIT, HTTP_404…). */
export class UrlError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/** Appel JSON au serveur avec des messages d'erreur compréhensibles. */
export async function postJson<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal }).catch((e: Error) => {
    if (e.name === 'AbortError') throw e;
    return null;
  });
  if (!res) throw new UrlError('OFFLINE', "Le service d'analyse ne répond pas. Vérifiez que le serveur de l'application est démarré (npm start).");
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json'))
    throw new UrlError('OFFLINE', res.status === 404 ? "Le service d'analyse d'URL n'est pas disponible sur cette installation (serveur non démarré)." : `Réponse inattendue du serveur (${res.status}).`);
  const data = (await res.json()) as T | ApiError;
  if ((data as ApiError).ok === false) throw new UrlError((data as ApiError).code, (data as ApiError).message);
  return data as T;
}

export async function analyzeUrlRemote(url: string, opts: { job?: string; signal?: AbortSignal } = {}): Promise<{ result: AnalysisResult; rendered: string; url: string }> {
  const data = await postJson<ApiSuccess>('/api/analyze-url', opts.job ? { url, job: opts.job } : { url }, opts.signal);
  const result = await buildInWorker({
    source: data.rendered,
    runner: data.runner,
    options: { mode: 'url', scope: 'page', name: data.title?.trim() || data.finalUrl, url: data.url, finalUrl: data.finalUrl },
    limitations: data.limitations,
    incomplete: data.partial,
  });
  return { result, rendered: data.rendered, url: data.url };
}
