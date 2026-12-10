import { describe, expect, it } from 'vitest';
import { applyPatches, patchesFromTemplates } from '../src/index.ts';

describe('moteur de patchs', () => {
  it('applique des remplacements et insertions sans toucher au reste', () => {
    const src = '<img src="a.png"><p class="x">Bonjour</p>';
    const r = applyPatches(src, [
      { start: 4, end: 4, text: ' alt=""' },
      { start: 18, end: 19, text: 'h2' },
    ]);
    expect(r.output).toBe('<img alt="" src="a.png"><h2 class="x">Bonjour</p>');
    expect(r.conflicts).toHaveLength(0);
  });

  it('refuse un patch qui chevauche un remplacement déjà retenu', () => {
    const r = applyPatches('abcdef', [
      { start: 1, end: 4, text: 'X' },
      { start: 2, end: 3, text: 'Y' },
    ]);
    expect(r.output).toBe('aXef');
    expect(r.conflicts).toHaveLength(1);
  });

  it('conserve l’ordre de deux insertions au même endroit', () => {
    const r = applyPatches('ab', [
      { start: 1, end: 1, text: '1' },
      { start: 1, end: 1, text: '2' },
    ]);
    expect(r.output).toBe('a12b');
  });

  it('échappe les saisies de l’utilisateur', () => {
    const [attr] = patchesFromTemplates([{ start: 0, end: 0, text: ' alt="{value}"', escape: 'attr' }], 'Logo "Exemple" <b>');
    expect(attr.text).toBe(' alt="Logo &quot;Exemple&quot; &lt;b>"');
    const [txt] = patchesFromTemplates([{ start: 0, end: 0, text: '<span>{value}</span>', escape: 'text' }], 'a<script>');
    expect(txt.text).toBe('<span>a&lt;script&gt;</span>');
  });

  it('ne modifie jamais la chaîne d’origine', () => {
    const src = '<p>texte</p>';
    applyPatches(src, [{ start: 0, end: 3, text: '<h2>' }]);
    expect(src).toBe('<p>texte</p>');
  });
});
