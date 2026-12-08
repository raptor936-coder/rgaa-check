import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, type Page } from '@playwright/test';

const require = createRequire(import.meta.url);
export const AXE_SOURCE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
export const fixture = (name: string) => new URL(`../fixtures/${name}`, import.meta.url).pathname;

/** Saisit du code dans l'éditeur CodeMirror (remplace le contenu). */
export async function setCode(page: Page, code: string) {
  await page.goto('/#/html');
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  const editor = page.getByRole('textbox', { name: 'Code HTML à analyser' });
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  // insertText : pas d'auto-fermeture des balises par l'éditeur.
  await page.keyboard.insertText(code);
}

/** Lance l'analyse et attend la page de résultats. */
export async function analyse(page: Page) {
  await page.getByRole('button', { name: 'Analyser le HTML' }).click();
  await page.waitForURL(/#\/analyse\//, { timeout: 40_000 });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Résultats');
}

/** Contrôle axe-core (WCAG 2.x A/AA) de la page courante de l'application elle-même. */
export async function axeViolations(page: Page) {
  await page.evaluate(AXE_SOURCE);
  return page.evaluate(async () => {
    const w = window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } };
    const r = await w.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  });
}
