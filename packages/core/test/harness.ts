// Exécute l'analyse exactement comme l'application web : document isolé dans une iframe
// sandbox="allow-scripts" (origine opaque), résultats reçus par postMessage.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium, type Browser, type Page } from 'playwright';
import { buildAnalysis, buildAnalysisDocument, disabledRules, parseSource, looksLikeFullDocument } from '../src/index.ts';
import type { AnalysisResult, RunnerOutput, Scope } from '../src/index.ts';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const locale = JSON.parse(readFileSync(require.resolve('axe-core/locales/fr.json'), 'utf8'));
const runnerSource = readFileSync(new URL('../src/axe/runner.js', import.meta.url), 'utf8');

export const fixture = (name: string) => readFileSync(new URL(`../../../fixtures/${name}`, import.meta.url), 'utf8');

let browser: Browser | null = null;
export async function getPage(): Promise<Page> {
  browser ??= await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<!DOCTYPE html><html><body><main id="app">Application</main></body></html>');
  return page;
}
export async function closeBrowser() {
  await browser?.close();
  browser = null;
}

export async function runInSandbox(page: Page, source: string, scope: Scope): Promise<RunnerOutput> {
  const p = parseSource(source, scope);
  const token = 't' + Math.random().toString(36).slice(2);
  const doc = buildAnalysisDocument(p, {
    axeSource,
    runnerSource,
    runOptions: { root: scope === 'fragment' ? 'body' : 'document', disableRules: disabledRules(scope), locale },
    token,
    nonce: 'n' + Math.random().toString(36).slice(2),
  });
  return page.evaluate(
    ({ doc, token }) =>
      new Promise<RunnerOutput>((resolve, reject) => {
        const f = document.createElement('iframe');
        f.setAttribute('sandbox', 'allow-scripts');
        f.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:900px;border:0;opacity:0;pointer-events:none;z-index:-1';
        const timer = setTimeout(() => reject(new Error('timeout')), 30000);
        window.addEventListener('message', function on(e) {
          if (e.source !== f.contentWindow || !e.data || e.data.token !== token) return;
          window.removeEventListener('message', on);
          clearTimeout(timer);
          f.remove();
          resolve(e.data.result);
        });
        f.srcdoc = doc;
        document.body.appendChild(f);
      }),
    { doc, token },
  );
}

export async function analyze(page: Page, source: string, name = 'test', scope?: Scope): Promise<AnalysisResult> {
  const sc: Scope = scope ?? (looksLikeFullDocument(source) ? 'page' : 'fragment');
  const runner = await runInSandbox(page, source, sc);
  return buildAnalysis({ source, runner, options: { mode: 'html', scope: sc, name } });
}
