// Analyse complète dans Chromium, dans les mêmes conditions que l'application (iframe sandbox).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Page } from 'playwright';
import { applyPatches } from '../src/index.ts';
import { analyze, closeBrowser, fixture, getPage } from './harness.ts';

let page: Page;
beforeAll(async () => {
  page = await getPage();
});
afterAll(closeBrowser);

const rule = (r: Awaited<ReturnType<typeof analyze>>, id: string) => r.findings.filter((f) => f.ruleId === id);

describe('analyse axe-core dans une iframe isolée', () => {
  it('contenu correct : aucune non-conformité, analyse complète', async () => {
    const r = await analyze(page, fixture('01-contenu-correct.html'));
    expect(r.complete).toBe(true);
    expect(r.stats.violations).toBe(0);
    expect(r.tool.axeVersion).toMatch(/^4\./);
    expect(r.mapping.exact).toBe(true);
  });

  it('image sans alternative : critère 1.1, ligne 3, deux corrections proposées', async () => {
    const r = await analyze(page, fixture('02-image-sans-alt.html'));
    const [f] = rule(r, 'image-alt');
    expect(f.criteria).toContain('1.1');
    expect(f.element.location?.startLine).toBe(3);
    expect(f.fixes.map((x) => x.kind)).toEqual(['editoriale', 'a-valider']);
    expect(f.title).toMatch(/alternative/i); // messages axe en français
  });

  it('liens vides détectés', async () => {
    const r = await analyze(page, fixture('04-lien-vide.html'));
    expect(rule(r, 'link-name')).toHaveLength(3);
  });

  it('formulaire sans étiquette', async () => {
    const r = await analyze(page, fixture('08-formulaire-sans-label.html'));
    expect(rule(r, 'label').length).toBeGreaterThan(0);
  });

  it('contraste insuffisant avec couleur proposée et alerte couleur de marque', async () => {
    const r = await analyze(page, fixture('09-contraste-insuffisant.html'));
    const fs = rule(r, 'color-contrast');
    expect(fs).toHaveLength(2);
    expect(fs.every((f) => f.status === 'violation')).toBe(true);
    expect(fs.flatMap((f) => f.fixes).some((x) => x.brandColor)).toBe(true);
    // Le texte #5b5b5b sur blanc (6,6:1) n'est pas signalé.
    expect(fs.some((f) => f.element.snippet.includes('#5b5b5b'))).toBe(false);
  });

  it('listes mal structurées', async () => {
    const r = await analyze(page, fixture('10-liste-mal-structuree.html'));
    expect(rule(r, 'listitem')).toHaveLength(2);
    expect(rule(r, 'list')).toHaveLength(1);
  });

  it('puces seules dans des paragraphes séparés : une fausse liste, sans fiche de contraste en doublon', async () => {
    const source = fixture('16-coches-separees.html');
    const r = await analyze(page, source);
    const [liste] = rule(r, 'esiee-fausse-liste');
    expect(liste.data).toMatchObject({ elements: 3 });
    expect(liste.confidence).toBe('elevee');
    // Les « ✓ » couverts par la liste ne donnent plus de fiche « contraste ».
    expect(rule(r, 'color-contrast')).toEqual([]);
    // Correction : les puces seules disparaissent, chaque paragraphe devient un <li> (attributs conservés).
    const { output } = applyPatches(source, liste.fixes[0].patches);
    expect(output).not.toContain('<p>✓</p>');
    expect(output).toContain('<ul>\n  <li><strong>Une expertise en ingénierie logicielle.</strong>');
    expect(output).toContain('<li class="avantage"><strong>Une formation professionnalisante.</strong>');
    expect(output).toContain('<p>Les candidatures sont ouvertes.</p>');
    expect(output.match(/<li/g)).toHaveLength(3);
    // Après correction, plus de fausse liste.
    const after = await analyze(page, output);
    expect(rule(after, 'esiee-fausse-liste')).toEqual([]);
  });

  it('symbole seul hors liste : fiche claire, gravité mineure', async () => {
    const r = await analyze(page, '<p>Statut : <span style="color:#2e7d32">✓</span> validé</p>');
    const [f] = rule(r, 'color-contrast');
    expect(f.title).toBe('Symbole seul : contraste non calculé automatiquement');
    expect(f.severity).toBe('mineure');
    expect(f.status).toBe('manual');
    expect(f.explanation).toContain('« ✓ »');
  });

  it('une seule paire « puce + paragraphe » n’est pas signalée comme liste', async () => {
    const r = await analyze(page, '<p>✓</p><p>Un seul avantage.</p><p>Texte suivant.</p>');
    expect(rule(r, 'esiee-fausse-liste')).toEqual([]);
  });

  it('bouton sans nom accessible', async () => {
    const r = await analyze(page, fixture('11-bouton-sans-nom.html'));
    expect(rule(r, 'button-name')).toHaveLength(1);
  });

  it('iframe sans titre et image Drupal sans alt', async () => {
    const r = await analyze(page, fixture('12-drupal-media.html'));
    expect(rule(r, 'frame-title')).toHaveLength(1);
    expect(rule(r, 'image-alt')).toHaveLength(1);
  });

  it('document complet : règles de niveau page actives', async () => {
    const r = await analyze(page, fixture('15-page-complete.html'));
    expect(r.scope).toBe('page');
    expect(rule(r, 'html-has-lang')).toHaveLength(1);
  });
});

describe('sécurité du bac à sable', () => {
  it('aucun script du contenu ne s’exécute et aucune ressource externe n’est chargée', async () => {
    const p = await getPage();
    const responses: string[] = [];
    const errors: string[] = [];
    p.on('response', (res) => responses.push(res.url()));
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const r = await analyze(p, fixture('14-securite.html'));
    expect(r.complete).toBe(true); // le faux message posté par le contenu a été ignoré
    expect(await p.evaluate(() => document.body.innerHTML)).not.toContain('PWNED');
    expect(await p.evaluate(() => document.title)).not.toBe('PWNED');
    expect(responses.filter((u) => u.includes('example.com'))).toEqual([]);
    expect(errors.some((e) => /Content Security Policy/.test(e))).toBe(true);
    await p.close();
  });
});
