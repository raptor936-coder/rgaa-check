// Comparaison côte à côte du code original et du code corrigé (lecture seule).
import { useEffect, useRef } from 'react';
import { MergeView } from '@codemirror/merge';
import { EditorView, basicSetup } from 'codemirror';
import { html } from '@codemirror/lang-html';
import { accessibleCode } from './codeTheme.ts';
import { EditorState } from '@codemirror/state';

export function DiffView({ original, corrected }: { original: string; corrected: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ext = (label: string) => [
      basicSetup,
      accessibleCode,
      html(),
      EditorView.lineWrapping,
      EditorState.readOnly.of(true),
      EditorView.contentAttributes.of({ 'aria-label': label }),
    ];
    const mv = new MergeView({
      a: { doc: original, extensions: ext('Code original (lecture seule)') },
      b: { doc: corrected, extensions: ext('Code corrigé (lecture seule)') },
      parent: host.current!,
      highlightChanges: true,
      gutter: true,
      collapseUnchanged: { margin: 3, minSize: 6 },
    });
    return () => mv.destroy();
  }, [original, corrected]);
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 text-sm font-semibold text-texte-fort mb-1" aria-hidden="true">
        <span>Code original</span>
        <span>Code corrigé</span>
      </div>
      <div ref={host} className="border border-bord rounded-lg overflow-hidden max-h-[600px] overflow-y-auto" />
    </div>
  );
}
