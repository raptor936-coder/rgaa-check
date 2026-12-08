// Synthèse consolidée de plusieurs pages.
import { describe, expect, it } from 'vitest';
import { aggregateSite, buildAnalysis, renderSiteReportHtml } from '../src/index.ts';

const page = (name: string, body: string) =>
  buildAnalysis({ source: body, runner: null, options: { mode: 'url', scope: 'fragment', name, url: `https://exemple.fr/${name}` } });

// Pied de page commun (lien ambigu répété) + contenu propre à chaque page.
const footer = '<footer><p><a href="/contact">Cliquez ici</a></p></footer>';
const pages = [
  { url: 'https://exemple.fr/a', result: page('a', `<h2>A</h2><p><a href="/x">En savoir plus</a></p>${footer}`) },
  { url: 'https://exemple.fr/b', result: page('b', `<h2>B</h2><h4>Saut</h4>${footer}`) },
  { url: 'https://exemple.fr/c', result: page('c', `<h2>C</h2>${footer}`) },
  { url: 'https://exemple.fr/d', error: 'La page est introuvable (404).' },
];

describe('analyse de plusieurs pages', () => {
  const s = aggregateSite(pages);

  it('compte les pages analysées et en échec', () => {
    expect(s.analysed).toBe(3);
    expect(s.failed).toBe(1);
    expect(s.pages.find((p) => p.url.endsWith('/d'))).toMatchObject({ ok: false, error: 'La page est introuvable (404).' });
  });

  it('regroupe un même problème présent sur toutes les pages et le signale comme élément commun', () => {
    const footerIssue = s.repeated.find((r) => r.snippet.includes('/contact'));
    expect(footerIssue?.pages).toBe(3);
    const pb = s.problems.find((p) => p.ruleId === footerIssue!.ruleId && p.status === footerIssue!.status)!;
    expect(pb.pages).toHaveLength(3);
    expect(pb.repeated).toBeGreaterThanOrEqual(3);
    // Un problème présent sur une seule page n'est pas « commun ».
    expect(s.repeated.some((r) => r.ruleId === 'esiee-titres-hierarchie')).toBe(false);
    expect(s.problems.find((p) => p.ruleId === 'esiee-titres-hierarchie')?.pages).toEqual(['https://exemple.fr/b']);
  });

  it('statut consolidé d’un critère : le plus défavorable', () => {
    const c91 = s.criteria.find((c) => c.id === '9.1')!;
    expect(c91.status).toBe('non-conforme');
    expect(c91.counts['non-conforme']).toBe(1);
    expect(s.criteria).toHaveLength(106);
  });

  it('rapport HTML autonome, sans script, en français', () => {
    const html = renderSiteReportHtml({ name: 'exemple.fr', date: '2026-12-07T10:00:00Z', mode: 'liste' }, s);
    expect(html).toMatch(/^<!DOCTYPE html>\n<html lang="fr">/);
    expect(html).not.toMatch(/<script/i);
    expect(html).toContain('Éléments communs à plusieurs pages');
    expect(html).toContain('La page est introuvable (404).');
  });
});
