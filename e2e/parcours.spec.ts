// Parcours principal : analyse du HTML, correction acceptée, comparaison, nouvelle analyse, exports.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { analyse, fixture, setCode } from './helpers.ts';

test('analyse, correction, nouvelle analyse et exports @multi', async ({ page }) => {
  // Les calculs (parse5, règles, assemblage) tournent dans un Web Worker, pas dans l'interface.
  const workers: string[] = [];
  page.on('worker', (w) => workers.push(w.url()));
  await page.goto('/#/html');
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'Charger un exemple' }).click();
  await analyse(page);

  const main = page.getByRole('main');
  await expect(main).toContainText('non-conformité(s) détectée(s) automatiquement');
  await expect(main).not.toContainText('Analyse partielle');
  expect(workers.some((u) => /\/assets\/worker-[\w-]+\.js$/.test(u))).toBe(true);

  // Contraste insuffisant détecté (le rendu isolé fonctionne : visibilité et couleurs calculées).
  const contraste = page.locator('article', { hasText: /contraste/i }).first();
  await expect(contraste).toBeVisible();
  await contraste.getByRole('button', { name: 'Voir le détail et les corrections' }).click();
  await contraste.getByRole('button', { name: 'Accepter cette correction' }).first().click();
  await expect(contraste).toContainText('Correction acceptée');
  // Plus de bouton « mettre à jour » sans effet : un message indique que la correction est appliquée.
  await expect(contraste).toContainText('elle est appliquée au code corrigé');
  await expect(contraste.getByRole('button', { name: /mettre à jour/i })).toHaveCount(0);

  await page.getByRole('tab', { name: /Correction/ }).click();
  await expect(main).toContainText('1 correction(s) appliquée(s)');
  await expect(main).toContainText('Contrôle de préservation');

  // Téléchargement du HTML corrigé : la structure Drupal est conservée.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger le HTML corrigé' }).click()]);
  const corrected = readFileSync((await dl.path())!, 'utf8');
  expect(corrected).toContain('data-entity-uuid="7f3e2c1a-5b6d-4e8f-9a0b-1c2d3e4f5a6b"');
  expect(corrected).toContain('class="bloc-promo"');
  expect(corrected).not.toContain('color:#9a9a9a');

  // Nouvelle analyse du code corrigé : une non-conformité de moins.
  await page.getByRole('button', { name: 'Relancer l’analyse sur le code corrigé' }).click();
  const apres = page.getByRole('table', { name: 'Comparaison avant et après correction' });
  await expect(apres).toBeVisible({ timeout: 40_000 });
  const cells = await apres.locator('tbody tr').first().locator('td').allInnerTexts();
  expect(Number(cells[1])).toBe(Number(cells[0]) - 1);

  // Exports.
  await page.getByRole('tab', { name: 'Rapport et exports' }).click();
  const [rep] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter le rapport (HTML)' }).click()]);
  const report = readFileSync((await rep.path())!, 'utf8');
  expect(report).toContain('<html lang="fr"');
  expect(report).toContain('RGAA 4.1.2');
  expect(report).not.toMatch(/<script/i);
  const [js] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter les données (JSON)' }).click()]);
  const data = JSON.parse(readFileSync((await js.path())!, 'utf8'));
  expect(data.analyse.schema).toBe(1);
  expect(data.corrige).toContain('<drupal-media');
});

test('contenu malveillant : aucun script exécuté, aucune requête externe @multi', async ({ page, context }) => {
  const external: string[] = [];
  // Requêtes réellement parties (celles bloquées par la CSP de la page isolée échouent sans être émises).
  const self = `${new URL(test.info().project.use.baseURL!).origin}/`;
  context.on('requestfinished', (r) => {
    if (!r.url().startsWith(self) && !r.url().startsWith('data:') && !r.url().startsWith('about:')) external.push(r.url());
  });
  let dialog = false;
  page.on('dialog', (d) => ((dialog = true), d.dismiss()));
  await setCode(page, readFileSync(fixture('14-securite.html'), 'utf8'));
  await analyse(page);
  await expect(page).toHaveTitle(/RGAA Check/);
  // L'application est intacte (le code piégé n'apparaît que comme texte dans les extraits).
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
  expect(await page.evaluate(() => document.body.innerHTML === 'PWNED')).toBe(false);
  expect(dialog).toBe(false);
  expect(external).toEqual([]);
  // Le faux message « rgaa-result » du contenu est ignoré : l'analyse est complète et réelle.
  await expect(page.getByRole('main')).toContainText('non-conformité(s) détectée(s) automatiquement');
  await expect(page.getByRole('main')).not.toContainText('Analyse partielle');
  // La balise <meta http-equiv="refresh"> du contenu est bien signalée (et neutralisée au rendu).
  await expect(page.getByRole('main')).toContainText(/Redirection ou rafra/);
});

test('historique : analyse enregistrée, rouverte puis supprimée', async ({ page }) => {
  await setCode(page, '<h2>Historique test</h2><p>Texte</p>');
  await page.getByLabel('Nom de l’analyse').fill('Analyse historique e2e');
  await analyse(page);
  await page.getByRole('link', { name: 'Historique' }).click();
  const row = page.getByRole('row', { name: /Analyse historique e2e/ });
  await expect(row).toBeVisible();
  page.once('dialog', (d) => d.accept());
  await row.getByRole('button', { name: /Supprimer/ }).click();
  await expect(page.getByRole('row', { name: /Analyse historique e2e/ })).toHaveCount(0);
});

test('analyse d’URL : adresse interne refusée avec un message clair', async ({ page }) => {
  await page.goto('/#/url');
  await page.getByRole('textbox').first().fill('http://127.0.0.1/admin');
  await page.getByRole('button', { name: /Analyser/ }).click();
  await expect(page.getByRole('alert')).toContainText(/réseau privé ou local/);
});
