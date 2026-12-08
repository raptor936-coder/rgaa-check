// Historique compressé : les analyses sont stockées en gzip, et les anciennes (en clair) s'ouvrent encore.
import { expect, test } from '@playwright/test';
import { analyse } from './helpers.ts';

/** Lit un enregistrement de l'historique directement dans IndexedDB. */
const readRecord = (page: import('@playwright/test').Page, id: string) =>
  page.evaluate(
    (id) =>
      new Promise<{ original: string; findings: number; packed: number; corrected: unknown }>((resolve, reject) => {
        const req = indexedDB.open('rgaa-esiee-it');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('analyses').objectStore('analyses').get(id);
          get.onsuccess = () => {
            const r = get.result;
            resolve({ original: r.original, findings: r.result.findings.length, packed: r.packed?.byteLength ?? 0, corrected: r.corrected });
            req.result.close();
          };
        };
      }),
    id,
  );

test('analyse stockée compressée, puis rouverte depuis l’historique @multi', async ({ page }) => {
  await page.goto('/#/html');
  // Avec E2E_HOST (adresse réseau en http), la page n'est pas un « contexte sécurisé » : l'outil doit fonctionner quand même.
  if (process.env.E2E_HOST) expect(await page.evaluate(() => window.isSecureContext)).toBe(false);
  await page.getByRole('button', { name: 'Charger un exemple' }).click();
  await analyse(page);
  const id = page.url().split('/').pop()!;
  const main = page.getByRole('main');
  const tuile = main.getByText('non-conformité(s) détectée(s) automatiquement').first().locator('..');
  const n = (await tuile.innerText()).match(/\d+/)![0];

  // Une décision, enregistrée elle aussi (file d'écriture : elle n'est pas écrasée).
  await page.locator('article').first().getByRole('button', { name: 'Ignorer', exact: true }).click();

  await expect.poll(async () => (await readRecord(page, id)).packed).toBeGreaterThan(0);
  const rec = await readRecord(page, id);
  expect(rec.original).toBe('');
  expect(rec.findings).toBe(0);

  // Réouverture : résultats et décision complets.
  await page.goto('/#/historique');
  await page.reload();
  // La liste de l'historique lit le résumé conservé en clair.
  const ligne = page.locator('tr', { has: page.locator(`a[href="#/analyse/${id}"]`) });
  await expect(ligne).toContainText(`${n} non-conformité(s)`);
  await ligne.getByRole('link').first().click();
  await expect(tuile).toContainText(n);
  await expect(main.getByRole('button', { name: 'Ne plus ignorer' })).toHaveCount(1);
});

test('une analyse enregistrée en clair (version précédente) s’ouvre toujours', async ({ page }) => {
  await page.goto('/#/html');
  await page.getByRole('button', { name: 'Charger un exemple' }).click();
  await analyse(page);
  const id = page.url().split('/').pop()!;
  await expect.poll(async () => (await readRecord(page, id)).packed).toBeGreaterThan(0);

  // Réécrit l'enregistrement au format de la version précédente (sans compression).
  await page.evaluate(
    (id) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('rgaa-esiee-it');
        req.onsuccess = () => {
          const store = req.result.transaction('analyses', 'readwrite').objectStore('analyses');
          const get = store.get(id);
          get.onsuccess = async () => {
            const r = get.result;
            const stream = new Blob([r.packed]).stream().pipeThrough(new DecompressionStream('gzip'));
            const full = JSON.parse(await new Response(stream).text());
            const tx = req.result.transaction('analyses', 'readwrite');
            delete r.packed;
            tx.objectStore('analyses').put({ ...r, ...full, name: 'Ancien format' });
            tx.oncomplete = () => (req.result.close(), resolve());
            tx.onerror = () => reject(tx.error);
          };
        };
      }),
    id,
  );
  await page.goto('/#/historique');
  await page.reload();
  await page.locator(`a[href="#/analyse/${id}"]`).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ancien format');
  await expect(page.getByRole('main')).toContainText('non-conformité(s) détectée(s) automatiquement');
});
