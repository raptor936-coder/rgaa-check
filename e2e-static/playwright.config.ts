// Tests de bout en bout de la version statique (GitHub Pages) : compilée avec VITE_RGAA_STATIC=1 et
// servie sous /rgaa-check/, sans serveur d'analyse ni en-têtes de sécurité.
import { defineConfig, devices } from '@playwright/test';

const STATIC_PORT = 8792;
const PARENT_PORT = 8793;
const URL_OUTIL = `http://127.0.0.1:${STATIC_PORT}/rgaa-check/`;

export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: URL_OUTIL, locale: 'fr-FR' },
  webServer: {
    command: `npm run build && node e2e-static/serveur.mjs`,
    cwd: '..',
    url: `http://127.0.0.1:${STATIC_PORT}/health`,
    env: { VITE_RGAA_STATIC: '1', RGAA_PUBLIC_URL: URL_OUTIL, STATIC_PORT: String(STATIC_PORT), PARENT_PORT: String(PARENT_PORT) },
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
