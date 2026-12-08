// Accès au Web Worker de calcul, avec repli dans le fil principal si le navigateur ne peut pas
// le démarrer (ancien navigateur, politique de sécurité restrictive).
import { buildAnalysis, buildAnalysisDocument, parseSource, type AnalysisResult, type BuildInput, type ParsedSource, type Scope } from '@rgaa/core';
import type { WorkerRequest } from './worker.ts';

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };
let worker: Worker | null | undefined;
const pending = new Map<number, Pending>();
let seq = 0;

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'rgaa-calcul' });
    worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; value?: unknown; error?: string }>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.ok) p.resolve(e.data.value);
      else p.reject(new Error(e.data.error));
    };
    worker.onerror = (e) => {
      // Worker inutilisable (ex. refusé par la CSP) : on bascule définitivement sur le fil principal.
      e.preventDefault?.();
      worker?.terminate();
      worker = null;
      for (const [, p] of pending) p.reject(new Error('worker-indisponible'));
      pending.clear();
    };
  } catch {
    worker = null;
  }
  return worker;
}

function call<T>(req: WorkerRequest, fallback: () => T): Promise<T> {
  const w = getWorker();
  if (!w) return Promise.resolve().then(fallback);
  return new Promise<T>((resolve, reject) => {
    pending.set(req.id, { resolve: resolve as (v: unknown) => void, reject });
    w.postMessage(req);
  }).catch((e: Error) => {
    if (e.message === 'worker-indisponible') return fallback();
    throw e;
  });
}

/** Repli dans le fil principal : documents préparés conservés ici. */
const localParsed = new Map<number, ParsedSource>();

export interface Prepared {
  /** Document à charger dans la page d'analyse isolée. */
  doc: string;
  /** Référence du document analysé par parse5, réutilisée par buildInWorker. */
  ref: number;
}

/** Analyse le code (parse5) et construit le document isolé destiné à axe-core. */
export async function prepareInWorker(source: string, scope: Scope, base: { baseTextColor?: string; baseBackground?: string } = {}): Promise<Prepared> {
  const ref = ++seq;
  const doc = await call<string>({ id: ref, type: 'prepare', source, scope, ...base }, () => {
    const p = parseSource(source, scope);
    localParsed.set(ref, p);
    return buildAnalysisDocument(p, { external: true, ...base });
  });
  return { doc, ref };
}

/** Assemble l'analyse (règles RGAA Check + résultats axe-core + critères). */
export function buildInWorker(input: Omit<BuildInput, 'parsed'>, prepared?: number): Promise<AnalysisResult> {
  return call<AnalysisResult>({ id: ++seq, type: 'build', input, prepared }, () => {
    const p = prepared !== undefined ? localParsed.get(prepared) : undefined;
    if (prepared !== undefined) localParsed.delete(prepared);
    return buildAnalysis({ ...input, parsed: p?.source === input.source ? p : undefined });
  });
}
