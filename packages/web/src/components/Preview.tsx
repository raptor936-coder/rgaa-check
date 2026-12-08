// Aperçu du rendu : iframe sandbox="" (aucun script, origine opaque) + CSP sans aucune ressource externe.
import { useMemo } from 'react';
import { buildPreviewDocument, parseSource, type Scope } from '@rgaa/core';

export function Preview({ source, scope, title, base }: { source: string; scope: Scope; title: string; base?: { text?: string; background?: string } }) {
  const doc = useMemo(() => buildPreviewDocument(parseSource(source, scope), base), [source, scope, base?.text, base?.background]);
  return <iframe sandbox="" srcDoc={doc} title={title} className="w-full h-[480px] border border-bord rounded-lg bg-white" />;
}
