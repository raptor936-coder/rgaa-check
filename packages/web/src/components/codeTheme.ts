// Coloration syntaxique accessible : chaque couleur a un contraste d'au moins 4,5:1 sur le fond
// de l'éditeur (blanc) et sur celui de la ligne active (#F3F7FC). Le thème par défaut de CodeMirror
// utilise des couleurs trop claires (contraste insuffisant, critère 3.2).
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

const style = HighlightStyle.define([
  { tag: [t.tagName, t.typeName], color: '#1B4A8F' },
  { tag: t.attributeName, color: '#7A3E00' },
  { tag: [t.attributeValue, t.string], color: '#0F6B2F' },
  { tag: [t.comment, t.meta], color: '#5B5B5B', fontStyle: 'italic' },
  { tag: [t.keyword, t.documentMeta, t.processingInstruction], color: '#6B2C91' },
  { tag: [t.angleBracket, t.punctuation, t.operator], color: '#404040' },
  { tag: [t.character, t.number, t.atom], color: '#8A1C4A' },
  { tag: t.invalid, color: '#B00020' },
]);

export const accessibleCode = [
  syntaxHighlighting(style),
  EditorView.theme({
    '.cm-activeLine': { backgroundColor: '#F3F7FC' },
    '.cm-activeLineGutter': { backgroundColor: '#DCE7F5' },
    '.cm-gutters': { backgroundColor: '#F7F7F7', color: '#5B5B5B', borderRight: '1px solid #DCE7F5' },
  }),
];
