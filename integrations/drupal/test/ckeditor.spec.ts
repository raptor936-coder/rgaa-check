// Parcours complet : contenu saisi dans CKEditor 5 → bouton « Vérifier l'accessibilité » → analyse
// dans l'outil (iframe) → correction acceptée → renvoi dans CKEditor → annulation avec Ctrl+Z.
import { expect, test } from '@playwright/test';

const USER = process.env.DRUPAL_USER ?? 'admin';
const PASS = process.env.DRUPAL_PASS ?? '';

test('vérification et correction d’un contenu depuis CKEditor 5', async ({ page }) => {
  test.skip(!PASS, 'DRUPAL_PASS non défini');
  // Boîte de confirmation du navigateur (changement de format de texte, Drupal) : acceptée.
  page.on('dialog', (d) => void d.accept());
  await page.goto('/user/login');
  await page.locator('#edit-name').fill(USER);
  await page.locator('#edit-pass').fill(PASS);
  await page.locator('#edit-submit').click();
  await expect(page).not.toHaveURL(/user\/login/);

  await page.goto('/node/add/page');
  await page.locator('#edit-title-0-value').fill('Page de test RGAA');
  await page.locator('select[data-drupal-selector="edit-body-0-format--2"], select[name="body[0][format]"]').first().selectOption('full_html');
  await expect(page.locator('.ck-editor__editable').first()).toBeVisible();

  // Contenu de départ : un texte gris peu contrasté et un lien ambigu.
  await page.evaluate(() => {
    const ed = [...(window as unknown as { Drupal: { CKEditor5Instances: Map<string, { setData(h: string): void }> } }).Drupal.CKEditor5Instances.values()][0];
    ed.setData('<h2>Formations</h2><p style="color:#999999">Texte gris peu lisible.</p><p><a href="/bts">En savoir plus</a></p>');
  });

  // Le bouton peut être dans le menu « Montrer plus d'éléments » si la barre d'outils est pleine.
  const check = page.getByRole('button', { name: "Vérifier l'accessibilité" });
  if (!(await check.isVisible())) await page.getByRole('button', { name: "Montrer plus d'éléments" }).click();
  await check.click();
  const dialog = page.getByRole('dialog', { name: /Vérification de l'accessibilité/ });
  await expect(dialog).toBeVisible();
  const tool = page.frameLocator('iframe.rgaa-check-dialog__frame');
  await expect(tool.getByRole('heading', { level: 1 })).toContainText('Résultats : Contenu Drupal – Page de test RGAA', { timeout: 40_000 });
  await expect(tool.getByText('Contenu reçu de CKEditor')).toBeVisible();

  const contraste = tool.locator('article', { hasText: /contraste/i }).first();
  await contraste.getByRole('button', { name: 'Voir le détail et les corrections' }).click();
  await contraste.getByRole('button', { name: 'Accepter cette correction' }).first().click();
  await tool.getByRole('tab', { name: /Correction/ }).click();

  await tool.getByRole('button', { name: 'Renvoyer le code corrigé dans CKEditor' }).click();
  // Confirmation dans une fenêtre du module (pas window.confirm) : le focus est sur « Annuler ».
  const confirm = page.getByRole('alertdialog', { name: 'Renvoyer le code corrigé' });
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText("Remplacer le contenu de l'éditeur");
  await expect(confirm.getByRole('button', { name: 'Annuler' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Remplacer le contenu' }).click();
  await expect(confirm).toBeHidden();
  await expect(dialog).toBeHidden();

  const data = () =>
    page.evaluate(() => [...(window as unknown as { Drupal: { CKEditor5Instances: Map<string, { getData(): string }> } }).Drupal.CKEditor5Instances.values()][0].getData());
  const after = await data();
  expect(after).not.toContain('#999999');
  expect(after).toMatch(/color:\s*#[0-9a-f]{6}/i);
  expect(after).toContain('En savoir plus');

  // Le remplacement est une seule étape annulable (commande « Annuler » de CKEditor, Ctrl+Z / Cmd+Z).
  // La commande est appelée directement : sous macOS, Playwright ne transmet pas Cmd+Z à l'éditeur.
  await page.evaluate(() => {
    const ed = [...(window as unknown as { Drupal: { CKEditor5Instances: Map<string, { commands: { get(n: string): { isEnabled: boolean } }; execute(n: string): void }> } }).Drupal.CKEditor5Instances.values()][0];
    if (!ed.commands.get('undo').isEnabled) throw new Error('annulation indisponible');
    ed.execute('undo');
  });
  expect(await data()).toContain('#999999');
});

test('page de réglages et configuration de la barre d’outils', async ({ page }) => {
  test.skip(!PASS, 'DRUPAL_PASS non défini');
  await page.goto('/user/login');
  await page.locator('#edit-name').fill(USER);
  await page.locator('#edit-pass').fill(PASS);
  await page.locator('#edit-submit').click();

  await page.goto('/admin/config/content/rgaa-check');
  const url = page.getByLabel("Adresse de l'outil RGAA");
  const initial = await url.inputValue();
  await url.fill('http://outil.exemple.fr');
  await page.getByLabel('Couleur du texte par défaut').fill('rouge');
  await page.getByRole('button', { name: 'Enregistrer la configuration' }).click();
  await expect(page.getByText('doit commencer par https://')).toBeVisible();
  await expect(page.getByText('Couleur invalide')).toBeVisible();
  await url.fill(initial);
  await page.getByLabel('Couleur du texte par défaut').fill('#1f2937');
  await page.getByRole('button', { name: 'Enregistrer la configuration' }).click();
  await expect(page.getByText('Les options de configuration ont été enregistrées.')).toBeVisible();

  // Le bouton apparaît dans la barre d'outils active du format « HTML complet ».
  await page.goto('/admin/config/content/formats/manage/full_html');
  await expect(page.locator('.ckeditor5-toolbar-active .ckeditor5-toolbar-button-rgaaCheck')).toBeVisible();
});
