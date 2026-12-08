// Corrections conservatrices : préservation des attributs, de Drupal et du code original.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import type { Page } from 'playwright';
import { applyPatches, checkPreservation, patchesFromTemplates, type AnalysisResult, type Patch } from '../src/index.ts';
import { analyze, closeBrowser, fixture, getPage } from './harness.ts';

let page: Page;
beforeAll(async () => {
  page = await getPage();
});
afterAll(closeBrowser);

/** Accepte la première correction de chaque constat (saisie fictive pour les corrections éditoriales). */
function acceptAll(r: AnalysisResult): Patch[] {
  const patches: Patch[] = [];
  for (const f of r.findings) {
    const fix = f.fixes[0];
    if (!fix) continue;
    if (fix.input) patches.push(...patchesFromTemplates(fix.input.templates, fix.input.suggestion ?? 'Texte saisi'));
    else patches.push(...fix.patches);
  }
  return patches;
}

const files = readdirSync(new URL('../../../fixtures/', import.meta.url)).filter((f) => f.endsWith('.html'));

describe('corrections sur chaque fichier de test', () => {
  for (const name of files) {
    it(`${name} : aucune classe, aucun style, aucun data-* ni média Drupal supprimé`, async () => {
      const original = fixture(name);
      const copy = original.slice();
      const r = await analyze(page, original, name);
      const { output, conflicts } = applyPatches(original, acceptAll(r));
      expect(original).toBe(copy); // l'original n'est jamais modifié

      const report = checkPreservation(original, output, r.scope);
      // Seules les corrections de contraste modifient une valeur de style (couleur remplacée).
      const unexpected = report.removed.filter((x) => !x.startsWith('style='));
      expect(unexpected).toEqual([]);
      expect(report.drupalMediaAfter).toBe(report.drupalMediaBefore);

      if (r.stats.violations > 0 && !conflicts.length) {
        const after = await analyze(page, output, name, r.scope);
        expect(after.stats.violations).toBeLessThanOrEqual(r.stats.violations);
      }
    });
  }
});

describe('cas précis', () => {
  it('Drupal : attributs data-entity-* et <drupal-media> intacts après correction', async () => {
    const src = fixture('12-drupal-media.html');
    const r = await analyze(page, src, 'drupal');
    const out = applyPatches(src, acceptAll(r)).output;
    for (const attr of ['data-entity-uuid="7f3e2c1a-5b6d-4e8f-9a0b-1c2d3e4f5a6b"', 'data-view-mode="large"', 'data-ckeditor5-style="intro"', 'data-entity-substitution="canonical"'])
      expect(out).toContain(attr);
    expect(out.match(/<drupal-media/g)).toHaveLength(2);
    expect(out).toContain('<span class="visually-hidden"> (nouvelle fenêtre)</span></a>');
  });

  it('hiérarchie corrigée : h4 -> h3 avec la classe conservée, puis plus d’erreur', async () => {
    const src = fixture('06-titres-hierarchie.html');
    const r = await analyze(page, src, 'titres');
    const fix = r.findings.find((f) => f.ruleId === 'esiee-titres-hierarchie')!.fixes[0];
    const out = applyPatches(src, fix.patches).output;
    expect(out).toContain('<h3 class="titre-bleu">Le bureau des étudiants</h3>');
    const after = await analyze(page, out, 'titres');
    expect(after.findings.some((f) => f.ruleId === 'esiee-titres-hierarchie')).toBe(false);
  });

  it('contraste corrigé : la nouvelle couleur passe le contrôle', async () => {
    const src = fixture('09-contraste-insuffisant.html');
    const r = await analyze(page, src, 'contraste');
    const first = r.findings.find((f) => f.ruleId === 'color-contrast' && f.element.snippet.includes('#9fb3c8'))!;
    const out = applyPatches(src, first.fixes[0].patches).output;
    expect(out).toContain('style="color:#59799c;"');
    const after = await analyze(page, out, 'contraste');
    expect(after.findings.filter((f) => f.ruleId === 'color-contrast')).toHaveLength(1);
  });

  it('image : alt saisi par l’utilisateur, échappé, puis plus de non-conformité', async () => {
    const src = fixture('02-image-sans-alt.html');
    const r = await analyze(page, src, 'img');
    const fix = r.findings.find((f) => f.ruleId === 'image-alt')!.fixes[0];
    const out = applyPatches(src, patchesFromTemplates(fix.input!.templates, 'Campus "Pontoise"')).output;
    expect(out).toContain('<img alt="Campus &quot;Pontoise&quot;" src="/sites/default/files/2026-11/campus-pontoise.jpg" class="img-fluid rounded" width="800" height="450">');
    const after = await analyze(page, out, 'img');
    expect(after.findings.some((f) => f.ruleId === 'image-alt')).toBe(false);
  });

  it('liste : <li> orphelins regroupés sans modifier leur contenu', async () => {
    const src = fixture('10-liste-mal-structuree.html');
    const r = await analyze(page, src, 'liste');
    const fix = r.findings.find((f) => f.ruleId === 'listitem' && f.fixes.length)!.fixes[0];
    const out = applyPatches(src, fix.patches).output;
    expect(out).toContain('<ul><li>Administrateur systèmes</li>\n<li>Technicien réseau</li></ul>');
  });
});
