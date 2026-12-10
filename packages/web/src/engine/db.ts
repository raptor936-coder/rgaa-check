// Historique local (IndexedDB, dans le navigateur uniquement : rien n'est envoyé à un serveur).
import Dexie, { type EntityTable } from 'dexie';
import type { AnalysisResult, Decision, Scope } from '@rgaa/core';

export interface StoredAnalysis {
  id: string;
  createdAt: string;
  name: string;
  mode: 'html' | 'url';
  scope: Scope;
  /** Code original (mode HTML) ou HTML rendu de la page (mode URL). Jamais modifié. */
  original: string;
  url?: string;
  baseTextColor?: string;
  baseBackground?: string;
  result: AnalysisResult;
  decisions: Record<string, Decision>;
  /** Dernière version corrigée et son analyse. */
  corrected?: { source: string; result: AnalysisResult; date: string } | null;
  parentId?: string;
  /** Contenu reçu du bouton « Vérifier l'accessibilité » de CKEditor (module Drupal). */
  from?: 'drupal';
  /** Analyse faisant partie d'une analyse de site (plusieurs pages). */
  siteId?: string;
  /**
   * Stockage compressé (gzip) de `original`, `result` et `corrected`. Quand il est présent, ces
   * champs ne contiennent qu'un résumé (statistiques pour l'historique) : lire l'analyse
   * complète avec `loadAnalysis`.
   */
  packed?: Uint8Array;
}

export type SitePageStatus = 'attente' | 'en-cours' | 'ok' | 'erreur' | 'annulee';

export interface StoredSitePage {
  url: string;
  status: SitePageStatus;
  analysisId?: string;
  title?: string;
  error?: string;
  violations?: number;
  manual?: number;
}

/** Analyse de plusieurs pages d'un site : liste des pages et lien vers l'analyse de chacune. */
export interface StoredSite {
  id: string;
  createdAt: string;
  name: string;
  mode: 'plan' | 'liens' | 'liste';
  start?: string;
  pages: StoredSitePage[];
  finished: boolean;
  notes: string[];
}

// Nom de base historique, conservé pour ne pas perdre l'historique déjà enregistré.
export const db = new Dexie('rgaa-esiee-it') as Dexie & {
  analyses: EntityTable<StoredAnalysis, 'id'>;
  sites: EntityTable<StoredSite, 'id'>;
};
db.version(1).stores({ analyses: 'id, createdAt, mode, name' });
db.version(2).stores({ analyses: 'id, createdAt, mode, name, siteId', sites: 'id, createdAt' });

export const saveSite = (s: StoredSite) => db.sites.put(structuredClone(s));

/** Supprime une analyse de site et les analyses de ses pages. */
export async function deleteSite(id: string) {
  await db.transaction('rw', db.analyses, db.sites, async () => {
    await db.analyses.where('siteId').equals(id).delete();
    await db.sites.delete(id);
  });
}

// getRandomValues plutôt que randomUUID : ce dernier n'existe que sur une adresse sécurisée
// (HTTPS ou localhost), et l'outil doit aussi fonctionner sur le réseau local en http.
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

// --- Compression -------------------------------------------------------------------------------
// Le HTML rendu d'une page et son résultat détaillé pèsent 300 à 500 Ko ; compressés, 8 à 10 fois
// moins. Le navigateur fait la compression lui-même (CompressionStream), sans bibliothèque.

type Packed = Pick<StoredAnalysis, 'original' | 'result' | 'corrected'>;
const canCompress = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

// Octets bruts plutôt qu'un Blob : Safari (WebKit) enregistre mal les Blob dans IndexedDB.
async function pack(data: Packed): Promise<Uint8Array> {
  const stream = new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unpack(bytes: Uint8Array): Promise<Packed> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text()) as Packed;
}

/** Résumé conservé en clair : ce dont l'historique a besoin pour sa liste. */
const slim = (r: AnalysisResult): AnalysisResult => ({ ...r, findings: [], rules: [], criteria: [], limitations: [] });

/** Analyse complète (décompressée si besoin). */
async function expand(a: StoredAnalysis | undefined): Promise<StoredAnalysis | undefined> {
  if (!a?.packed) return a;
  const { packed, ...rest } = a;
  return { ...rest, ...(await unpack(packed)) };
}

export const loadAnalysis = async (id: string) => expand(await db.analyses.get(id));
export const loadAnalyses = async (ids: string[]) => Promise.all((await db.analyses.bulkGet(ids)).map(expand));

// Écritures d'une même analyse mises en file : une décision rapide ne doit pas être écrasée par
// une compression plus lente lancée juste avant.
const queues = new Map<string, Promise<unknown>>();

async function write(a: StoredAnalysis) {
  if (!canCompress) return db.analyses.put(structuredClone(a));
  const { original, result, corrected, packed: _old, ...rest } = a;
  const packed = await pack({ original, result, corrected });
  return db.analyses.put({ ...structuredClone(rest), original: '', result: slim(result), corrected: null, packed });
}

/** Enregistre une analyse (compressée quand le navigateur le permet). */
export function saveAnalysis(a: StoredAnalysis): Promise<unknown> {
  // Copie immédiate : l'objet peut être modifié par l'appelant pendant l'attente.
  const copy = structuredClone(a);
  const next = (queues.get(a.id) ?? Promise.resolve()).catch(() => undefined).then(() => write(copy));
  queues.set(a.id, next);
  void next.finally(() => queues.get(a.id) === next && queues.delete(a.id));
  return next;
}
