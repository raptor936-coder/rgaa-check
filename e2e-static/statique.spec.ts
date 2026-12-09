// Version statique (GitHub Pages) : analyse HTML dans le navigateur, isolement du contenu sans en-têtes
// HTTP, analyses serveur masquées et intégration dans un site Drupal d'une autre origine.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const fixture = (name: string) => new URL(`../fixtures/${name}`, import.meta.url).pathname;
const PARENT = 'http://127.0.0.1:8793/';

async function setCode(page: Page, code: string) {
  await page.goto('#/html');
  const editor = page.getByRole('textbox', { name: 'Code HTML à analyser' });
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(code);
}

async function analyse(page: Page) {
  await page.getByRole('button', { name: 'Analyser le HTML' }).click();
  await page.waitForURL(/#\/analyse\//, { timeout: 40_000 });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Résultats');
}

test('analyse du HTML dans un sous-dossier, sans serveur', async ({ page }) => {
  // Politique de sécurité de l'application en <meta> (pas d'en-têtes sur GitHub Pages), sans violation.
  // Les blocages du cadre isolé (images du contenu analysé, sans 'self') sont voulus et ignorés.
  const violations: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && /Content.Security.Policy/i.test(m.text()) && m.text().includes("'self'")) violations.push(m.text());
  });
  await page.goto('#/html');
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content', /script-src 'self'/);
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
  await page.getByRole('button', { name: 'Charger un exemple' }).click();
  await analyse(page);
  await expect(page.getByRole('main')).toContainText('non-conformité(s) détectée(s) automatiquement');
  await expect(page.getByRole('main')).not.toContainText('Analyse partielle');
  expect(violations).toEqual([]);
});

test('analyses serveur absentes de la navigation et expliquées', async ({ page }) => {
  await page.goto('');
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(nav.getByRole('link', { name: 'Analyser du HTML' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Analyser une URL' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Analyser un site' })).toHaveCount(0);
  await page.goto('#/url');
  await expect(page.getByRole('main')).toContainText('Disponible avec une installation de l’outil');
});

test('contenu malveillant : aucun script exécuté, aucune requête externe', async ({ page, context }) => {
  const external: string[] = [];
  const self = new URL(test.info().project.use.baseURL!).origin + '/';
  context.on('requestfinished', (r) => {
    if (!r.url().startsWith(self) && !r.url().startsWith('data:') && !r.url().startsWith('about:')) external.push(r.url());
  });
  let dialog = false;
  page.on('dialog', (d) => ((dialog = true), d.dismiss()));
  await setCode(page, readFileSync(fixture('14-securite.html'), 'utf8'));
  await analyse(page);
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
  expect(dialog).toBe(false);
  expect(external).toEqual([]);
  await expect(page.getByRole('main')).toContainText('non-conformité(s) détectée(s) automatiquement');
  await expect(page.getByRole('main')).not.toContainText('Analyse partielle');
});

test('bouton CKEditor : un site Drupal d’une autre origine affiche l’outil et reçoit le code corrigé', async ({ page }) => {
  await page.goto(PARENT);
  const outil = page.frameLocator('#outil');
  await expect(outil.getByRole('heading', { level: 1 })).toContainText('Résultats', { timeout: 40_000 });
  await expect(outil.getByRole('main')).toContainText('non-conformité(s) détectée(s) automatiquement');
  // Une correction acceptée puis renvoyée : le message ne part que vers le site Drupal.
  const titres = outil.locator('article', { hasText: /niveau de titre|hiérarchie/i }).first();
  await titres.getByRole('button', { name: 'Voir le détail et les corrections' }).click();
  await titres.getByRole('button', { name: 'Accepter cette correction' }).first().click();
  await outil.getByRole('tab', { name: /Correction/ }).click();
  await outil.getByRole('button', { name: 'Renvoyer le code corrigé dans CKEditor' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { recu: { type: string }[] }).recu.map((m) => m.type))).toContain('rgaa-drupal-apply');
});
