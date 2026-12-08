// Non-régression de performance : un contenu « plat » de taille maximale (2 Mo) doit être traité
// en quelques centaines de millisecondes. Avant correction, certains contrôles étaient quadratiques
// (plus de 20 s sur des milliers de liens « En savoir plus » placés directement dans le corps).
import { describe, expect, it } from 'vitest';
import { buildAnalysis } from '../src/index.ts';
import { fixture } from './harness.ts';

const grow = (name: string) => {
  const part = fixture(name);
  let s = '';
  while (s.length < 1.9e6) s += part;
  return s;
};

describe('performance', () => {
  for (const name of ['05-lien-ambigu.html', '06-titres-hierarchie.html', '10-liste-mal-structuree.html']) {
    it(`${name} répété jusqu'à 1,9 Mo : assemblage en moins de 3 s`, () => {
      const source = grow(name);
      const t = performance.now();
      const r = buildAnalysis({ source, runner: null, options: { mode: 'html', scope: 'fragment', name } });
      expect(r.findings.length).toBeGreaterThan(1000);
      expect(performance.now() - t).toBeLessThan(3000);
    }, 20_000);
  }

  it('le titre précédent proposé pour un lien ambigu reste le bon', () => {
    const source = '<h2>A</h2><p><a href="/a">En savoir plus</a></p><h3 aria-hidden="true">X</h3><h2>B</h2><p><a href="/b">En savoir plus</a></p>';
    const r = buildAnalysis({ source, runner: null, options: { mode: 'html', scope: 'fragment', name: 't' } });
    const ctx = r.findings.filter((f) => f.ruleId === 'esiee-lien-ambigu').map((f) => f.data?.contexte);
    expect(ctx).toEqual(['A', 'B']);
  });
});
