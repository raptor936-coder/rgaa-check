// L'outil doit lui-même être accessible : axe-core sur chaque écran, clavier, petits écrans.
import { expect, test } from '@playwright/test';
import { analyse, axeViolations } from './helpers.ts';

test.use({ bypassCSP: true }); // uniquement pour injecter axe-core dans l'application testée

for (const [name, path] of [
  ['accueil', '/#/'],
  ['analyse HTML', '/#/html'],
  ['analyse URL', '/#/url'],
  ['historique', '/#/historique'],
] as const) {
  test(`aucune erreur axe-core : ${name}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });
}

test('aucune erreur axe-core : résultats (tous les onglets)', async ({ page }) => {
  await page.goto('/#/html');
  await page.getByRole('button', { name: 'Charger un exemple' }).click();
  await analyse(page);
  // Une correction acceptée : la comparaison (diff) est aussi contrôlée dans l'onglet Correction.
  const carte = page.locator('article', { hasText: /contraste/i }).first();
  await carte.getByRole('button', { name: 'Voir le détail et les corrections' }).click();
  await carte.getByRole('button', { name: 'Accepter cette correction' }).first().click();
  expect(await axeViolations(page)).toEqual([]);
  for (const tab of ['Critères RGAA', 'Code et aperçu', /Correction/, 'Rapport et exports'] as const) {
    await page.getByRole('tab', { name: tab }).click();
    expect(await axeViolations(page), `onglet ${tab}`).toEqual([]);
  }
});

test('clavier : lien d’évitement, navigation et onglets', async ({ page }) => {
  await page.goto('/#/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Aller au contenu' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator(':focus')).toHaveAttribute('id', 'contenu');

  // Le titre de la page reçoit le focus après un changement d'écran.
  await page.getByRole('link', { name: 'Analyser du HTML' }).first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Analyser du HTML' })).toBeFocused();

  await page.getByRole('button', { name: 'Charger un exemple' }).click();
  await analyse(page);
  await page.getByRole('tab', { name: /Résultats/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Critères RGAA' })).toBeFocused();
  await expect(page.getByRole('tab', { name: 'Critères RGAA' })).toHaveAttribute('aria-selected', 'true');
});

for (const width of [320, 768]) {
  test(`affichage sans défilement horizontal à ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/#/', '/#/html', '/#/url']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
    await page.goto('/#/html');
    await page.getByRole('button', { name: 'Charger un exemple' }).click();
    await analyse(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, 'résultats').toBeLessThanOrEqual(0);
  });
}
