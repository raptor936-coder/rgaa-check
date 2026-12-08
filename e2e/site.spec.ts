// Analyse de plusieurs pages : plan du site, sélection, analyse, rapport consolidé, historique.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { axeViolations } from './helpers.ts';

test('analyse d’un site à partir de son plan, rapport consolidé et export', async ({ page }) => {
  await page.goto('/#/site');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Analyser un site');
  await page.getByLabel('Adresse du site ou du plan du site').fill('http://localhost:8791/');
  await page.getByRole('button', { name: 'Rechercher les pages' }).click();

  // Le PDF du plan du site est écarté : 3 pages.
  await expect(page.getByRole('heading', { name: '3 page(s) trouvée(s)' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('checkbox')).toHaveCount(3);
  await page.getByRole('checkbox', { name: 'http://localhost:8791/images' }).uncheck();
  await page.getByRole('checkbox', { name: 'http://localhost:8791/images' }).check();
  await page.getByRole('button', { name: 'Analyser 3 page(s)' }).click();

  await page.waitForURL(/#\/site\/\w+/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Analyse du site localhost');
  await expect(page.getByText('3 page(s) sur 3 analysée(s)', { exact: true })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole('button', { name: 'Arrêter l’analyse' })).toHaveCount(0);

  // Pied de page commun aux 3 pages : signalé comme élément commun.
  const communs = page.getByRole('region', { name: /Éléments communs à plusieurs pages/ });
  await expect(communs).toContainText('Cliquez ici');
  await expect(communs).toContainText('3 page(s)');
  await expect(page.getByRole('region', { name: /Problèmes les plus répandus/ })).toContainText(/alternative|Image/i);

  // Chaque page renvoie à son analyse détaillée.
  await expect(page.getByRole('link', { name: 'Images' })).toHaveAttribute('href', /#\/analyse\//);

  // Rapport HTML consolidé, sans script.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger le rapport HTML' }).click()]);
  const html = readFileSync((await dl.path())!, 'utf8');
  expect(html).toContain('Éléments communs à plusieurs pages');
  expect(html).not.toMatch(/<script/i);

  // L'historique présente l'analyse du site, sans y mélanger ses pages.
  await page.goto('/#/historique');
  await expect(page.getByRole('region', { name: /Analyses de sites/ })).toContainText('3 page(s) analysée(s) sur 3');
  await expect(page.getByRole('link', { name: 'Images' })).toHaveCount(0);
});

test.describe('accessibilité des écrans d’analyse de site', () => {
  test.use({ bypassCSP: true });
  test('aucune erreur axe-core : formulaire, liste des pages et rapport', async ({ page }) => {
    await page.goto('/#/site');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
    await page.getByLabel('Liste d’adresses').check();
    await page.getByLabel('Adresses des pages (une par ligne)').fill('http://localhost:8791/\nhttp://localhost:8791/liens');
    await page.getByRole('button', { name: 'Rechercher les pages' }).click();
    await expect(page.getByRole('heading', { name: '2 page(s) trouvée(s)' })).toBeVisible({ timeout: 30_000 });
    expect(await axeViolations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Analyser 2 page(s)' }).click();
    await expect(page.getByText('2 page(s) sur 2 analysée(s)', { exact: true })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole('button', { name: 'Télécharger le rapport HTML' })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
    await page.getByText('État des 106 critères sur l’ensemble des pages').click();
    expect(await axeViolations(page)).toEqual([]);
  });
});
