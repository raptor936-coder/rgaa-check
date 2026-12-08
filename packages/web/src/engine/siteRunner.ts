// Exécution d'une analyse de site : les pages sont analysées deux à la fois par le serveur, chaque
// résultat est enregistré dans l'historique local. L'exécution continue si l'on change d'écran
// dans l'application ; elle peut être annulée, puis reprise plus tard.
import { db, newId, saveAnalysis, saveSite, type StoredSite, type StoredSitePage } from './db.ts';
import { analyzeUrlRemote, postJson, UrlError } from './url.ts';

/** Pages analysées simultanément. */
const CONCURRENCY = 2;

type Listener = (site: StoredSite) => void;
const listeners = new Map<string, Set<Listener>>();
const running = new Map<string, AbortController>();

export const isRunning = (id: string) => running.has(id);

export function subscribe(id: string, fn: Listener): () => void {
  const set = listeners.get(id) ?? new Set();
  set.add(fn);
  listeners.set(id, set);
  return () => set.delete(fn);
}

async function update(site: StoredSite) {
  await saveSite(site);
  listeners.get(site.id)?.forEach((fn) => fn(structuredClone(site)));
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => (clearTimeout(t), reject(new DOMException('Annulé', 'AbortError'))), { once: true });
  });

/** Lance (ou reprend) l'analyse des pages en attente d'un site. */
export async function runSite(id: string): Promise<void> {
  if (running.has(id)) return;
  const site = await db.sites.get(id);
  if (!site) return;
  const ctrl = new AbortController();
  running.set(id, ctrl);
  try {
    // Pages interrompues (rechargement de l'application) : de nouveau en attente.
    for (const p of site.pages) if (p.status === 'en-cours' || p.status === 'annulee') p.status = 'attente';
    site.finished = false;
    await update(site);
    const todo = site.pages.filter((p) => p.status === 'attente');
    if (!todo.length) return;

    // Jeton d'analyse groupée pour les pages restantes (évite la limite de débit par minute).
    const { job } = await postJson<{ job: string }>('/api/site/discover', { mode: 'liste', urls: todo.map((p) => p.url), max: todo.length }, ctrl.signal);

    // Deux pages à la fois : le serveur en traite deux simultanément par défaut. Au-delà, on ne
    // ferait qu'attendre dans sa file, et on chargerait davantage le site analysé.
    const queue = [...todo];
    const worker = async () => {
      for (let page = queue.shift(); page && !ctrl.signal.aborted; page = queue.shift()) await analyzePage(page);
    };
    const analyzePage = async (page: StoredSitePage) => {
      page.status = 'en-cours';
      await update(site);
      let attempts = 0;
      for (;;) {
        try {
          const { result, rendered, url } = await analyzeUrlRemote(page.url, { job, signal: ctrl.signal });
          const analysisId = newId();
          await saveAnalysis({ id: analysisId, createdAt: result.date, name: result.target.name, mode: 'url', scope: 'page', original: rendered, url, result, decisions: {}, corrected: null, siteId: id });
          Object.assign(page, { status: 'ok', analysisId, title: result.target.name, violations: result.stats.violations, manual: result.stats.manual, error: undefined });
          break;
        } catch (e) {
          if ((e as Error).name === 'AbortError') throw e;
          const code = e instanceof UrlError ? e.code : 'ERROR';
          // Service momentanément saturé : on patiente puis on réessaie (au plus 4 fois).
          if ((code === 'BUSY' || code === 'RATE_LIMIT') && attempts < 4) {
            attempts++;
            await sleep(code === 'BUSY' ? 15_000 : 60_000, ctrl.signal);
            continue;
          }
          Object.assign(page, { status: 'erreur', error: (e as Error).message });
          break;
        }
      }
      await update(site);
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, todo.length) }, worker));
  } catch (e) {
    if ((e as Error).name !== 'AbortError') {
      // Échec global (serveur indisponible…) : les pages restantes sont marquées en erreur.
      for (const p of site.pages) if (p.status === 'attente' || p.status === 'en-cours') Object.assign(p, { status: 'erreur', error: (e as Error).message });
    }
  } finally {
    for (const p of site.pages) if (p.status === 'attente' || p.status === 'en-cours') p.status = 'annulee';
    site.finished = site.pages.every((p) => p.status === 'ok' || p.status === 'erreur');
    running.delete(id);
    await update(site);
  }
}

export function cancelSite(id: string) {
  running.get(id)?.abort();
}

/** Crée une analyse de site à partir des pages choisies et la lance. */
export async function startSite(input: { name: string; mode: StoredSite['mode']; start?: string; urls: string[]; notes: string[] }): Promise<string> {
  const id = newId();
  await saveSite({
    id,
    createdAt: new Date().toISOString(),
    name: input.name,
    mode: input.mode,
    start: input.start,
    pages: input.urls.map((url) => ({ url, status: 'attente' })),
    finished: false,
    notes: input.notes,
  });
  void runSite(id);
  return id;
}
