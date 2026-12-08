// Éditeur de code (CodeMirror 6) avec coloration HTML et mise en évidence d'une zone.
// La touche Tab n'est pas capturée : la navigation au clavier reste possible.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { html } from '@codemirror/lang-html';
import { accessibleCode } from './codeTheme.ts';
import { EditorState, StateEffect, StateField, type Extension } from '@codemirror/state';
import { Decoration, type DecorationSet } from '@codemirror/view';

const setHighlight = StateEffect.define<{ from: number; to: number } | null>();
const highlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects)
      if (e.is(setHighlight)) deco = e.value ? Decoration.set([Decoration.mark({ class: 'cm-rgaa-highlight' }).range(e.value.from, e.value.to)]) : Decoration.none;
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export interface CodeEditorHandle {
  showRange(from: number, to: number): void;
  getValue(): string;
}

interface Props {
  value: string;
  onChange?: (v: string) => void;
  readOnly?: boolean;
  label: string;
  describedBy?: string;
  minHeight?: string;
  maxHeight?: string;
  id?: string;
}

export const CodeEditor = forwardRef<CodeEditorHandle, Props>(function CodeEditor(
  { value, onChange, readOnly, label, describedBy, minHeight = '320px', maxHeight = '600px', id },
  ref,
) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const attrs: Record<string, string> = { 'aria-label': label };
    if (describedBy) attrs['aria-describedby'] = describedBy;
    if (id) attrs.id = id;
    const extensions: Extension[] = [
      basicSetup,
      accessibleCode,
      html(),
      highlightField,
      EditorView.lineWrapping,
      EditorView.contentAttributes.of(attrs),
      EditorView.theme({ '&': { minHeight, maxHeight }, '.cm-scroller': { overflow: 'auto', minHeight } }),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) onChangeRef.current?.(u.state.doc.toString());
      }),
    ];
    if (readOnly) extensions.push(EditorState.readOnly.of(true), EditorView.editable.of(true));
    view.current = new EditorView({ parent: host.current!, state: EditorState.create({ doc: value, extensions }) });
    return () => view.current?.destroy();
    // L'éditeur est recréé seulement si son mode change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, label]);

  // Synchronisation si la valeur change de l'extérieur (chargement d'un fichier, exemple…).
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  useImperativeHandle(ref, () => ({
    showRange(from, to) {
      const v = view.current;
      if (!v) return;
      const len = v.state.doc.length;
      const a = Math.min(from, len), b = Math.min(Math.max(to, from), len);
      v.dispatch({ selection: { anchor: a, head: b }, effects: [setHighlight.of({ from: a, to: b }), EditorView.scrollIntoView(a, { y: 'center' })] });
      v.focus();
    },
    getValue: () => view.current?.state.doc.toString() ?? '',
  }));

  return <div ref={host} className="text-left" />;
});
