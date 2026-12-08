// Web Worker : analyse syntaxique (parse5), règles RGAA Check et assemblage des résultats hors du
// fil principal, pour que l'interface reste réactive pendant l'analyse d'un gros contenu.
// Le worker ne fait que du calcul sur du texte : il n'a accès ni au DOM ni au réseau de l'application.
import { buildAnalysis, buildAnalysisDocument, parseSource, type BuildInput, type ParsedSource, type Scope } from '@rgaa/core';

export type WorkerRequest =
  | { id: number; type: 'prepare'; source: string; scope: Scope; baseTextColor?: string; baseBackground?: string }
  | { id: number; type: 'build'; prepared?: number; input: Omit<BuildInput, 'parsed'> };

/** Documents déjà analysés par parse5 (étape « prepare »), réutilisés à l'assemblage. */
const parsed = new Map<number, ParsedSource>();

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const req = e.data;
  try {
    if (req.type === 'prepare') {
      const p = parseSource(req.source, req.scope);
      parsed.set(req.id, p);
      const doc = buildAnalysisDocument(p, { external: true, baseTextColor: req.baseTextColor, baseBackground: req.baseBackground });
      self.postMessage({ id: req.id, ok: true, value: doc });
    } else {
      const p = req.prepared !== undefined ? parsed.get(req.prepared) : undefined;
      if (req.prepared !== undefined) parsed.delete(req.prepared);
      const result = buildAnalysis({ ...req.input, parsed: p?.source === req.input.source ? p : undefined });
      self.postMessage({ id: req.id, ok: true, value: result });
    }
  } catch (err) {
    if (req.type === 'build' && req.prepared !== undefined) parsed.delete(req.prepared);
    self.postMessage({ id: req.id, ok: false, error: (err as Error).message ?? String(err) });
  }
};
