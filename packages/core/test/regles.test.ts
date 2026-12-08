// Contrôles sur le code source (sans navigateur).
import { describe, expect, it } from 'vitest';
import { buildAnalysis, parseSource, CRITERIA } from '../src/index.ts';
import { fixture } from './harness.ts';

const run = (name: string, scope: 'fragment' | 'page' = 'fragment') =>
  buildAnalysis({ source: fixture(name), runner: null, options: { mode: 'html', scope, name } });
const ids = (r: ReturnType<typeof run>) => r.findings.map((f) => f.ruleId);

describe('règles RGAA Check', () => {
  it('le référentiel contient les 106 critères du RGAA 4.1.2', () => {
    expect(CRITERIA).toHaveLength(106);
    expect(CRITERIA.find((c) => c.id === '3.2')?.title).toMatch(/contraste/);
  });

  it('contenu correct : aucune anomalie des règles maison', () => {
    expect(run('01-contenu-correct.html').findings).toEqual([]);
  });

  it('alternatives génériques ou nom de fichier', () => {
    const r = run('02-image-sans-alt.html');
    expect(ids(r).filter((i) => i === 'esiee-img-alt-generique')).toHaveLength(2);
  });

  it('image décorative avec title', () => {
    const r = run('03-image-decorative.html');
    expect(ids(r)).toContain('esiee-img-decorative-titre');
    // L'image décorative correcte (alt="" sans title) n'est pas signalée.
    expect(r.findings.filter((f) => f.ruleId.startsWith('esiee-img'))).toHaveLength(1);
  });

  it('liens ambigus, nouvelle fenêtre, documents', () => {
    const r = run('05-lien-ambigu.html');
    expect(ids(r).filter((i) => i === 'esiee-lien-ambigu')).toHaveLength(3);
    expect(ids(r)).toContain('esiee-lien-nouvelle-fenetre');
    expect(ids(r)).toContain('esiee-document-telechargeable');
    const amb = r.findings.find((f) => f.ruleId === 'esiee-lien-ambigu')!;
    // La suggestion reprend le titre de section existant (rien n'est inventé).
    expect(amb.fixes[0].input?.suggestion).toBe(': BTS Services informatiques aux organisations');
  });

  it('hiérarchie des titres, faux titre, h1 dans un fragment', () => {
    const r = run('06-titres-hierarchie.html');
    const saut = r.findings.find((f) => f.ruleId === 'esiee-titres-hierarchie')!;
    expect(saut.status).toBe('violation');
    expect(saut.element.location?.startLine).toBe(3);
    expect(saut.fixes[0].label).toContain('<h3>');
    expect(ids(r)).toContain('esiee-faux-titre');
    expect(ids(r)).toContain('esiee-h1-fragment');
  });

  it('pas de h1 exigé pour un fragment', () => {
    const r = run('01-contenu-correct.html');
    const c91 = r.criteria.find((c) => c.id === '9.1')!;
    expect(c91.status).not.toBe('non-conforme');
  });

  it('tableau sans en-tête et attributs de présentation', () => {
    const r = run('07-tableau-sans-entete.html');
    expect(ids(r)).toContain('esiee-tableau-sans-entete');
    expect(ids(r)).toContain('esiee-presentation-html');
  });

  it('formulaire : placeholder seul, obligatoire, groupe', () => {
    const r = run('08-formulaire-sans-label.html');
    expect(ids(r)).toEqual(expect.arrayContaining(['esiee-champ-placeholder-seul', 'esiee-champ-obligatoire', 'esiee-groupe-champs']));
  });

  it('fausse liste à puces', () => {
    const r = run('10-liste-mal-structuree.html');
    const f = r.findings.find((x) => x.ruleId === 'esiee-fausse-liste')!;
    expect(f.data?.paragraphes).toBe(3);
    expect(f.fixes[0].patches[0].text).toContain('<li>Être titulaire du baccalauréat</li>');
  });

  it('élément cliquable non natif', () => {
    expect(ids(run('11-bouton-sans-nom.html'))).toContain('esiee-clic-non-natif');
  });

  it('médias Drupal et lecteur intégré', () => {
    const r = run('12-drupal-media.html');
    expect(r.findings.filter((f) => f.ruleId === 'esiee-drupal-media')).toHaveLength(1); // le second a un alt
    expect(ids(r)).toEqual(expect.arrayContaining(['esiee-media-integre', 'esiee-lecture-auto']));
  });

  it('positions exactes dans le code source (lignes et colonnes)', () => {
    const src = fixture('06-titres-hierarchie.html');
    const r = run('06-titres-hierarchie.html');
    const h4 = r.findings.find((f) => f.ruleId === 'esiee-titres-hierarchie')!.element.location!;
    expect(src.slice(h4.startOffset, h4.startOffset + 4)).toBe('<h4 ');
    expect(h4.startCol).toBe(1);
  });

  it('les critères non couverts sont « non vérifiables », jamais « conformes »', () => {
    const r = run('01-contenu-correct.html');
    expect(r.criteria.some((c) => c.status === 'non-verifiable')).toBe(true);
    expect(JSON.stringify(r)).not.toMatch(/"conforme"/);
    expect(r.complete).toBe(false); // sans axe-core, l'analyse est déclarée partielle
  });

  it('critères non applicables justifiés (aucun tableau, aucun formulaire)', () => {
    const r = run('02-image-sans-alt.html');
    const c51 = r.criteria.find((c) => c.id === '5.1')!;
    expect(c51.status).toBe('non-applicable');
    expect(c51.justification).toMatch(/Aucun tableau/);
  });

  it('document complet détecté comme page', () => {
    const p = parseSource(fixture('15-page-complete.html'), 'page');
    expect(p.root.tagName).toBe('html');
  });
});
