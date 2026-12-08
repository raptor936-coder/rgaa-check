// Tests de bout en bout de l'application web, sur la version de production (build + serveur Fastify).
import { defineConfig, devices } from '@playwright/test';

const PORT = 8790;
/**
 * Adresse du serveur testé. Par défaut 127.0.0.1 ; E2E_HOST=<adresse réseau du poste> vérifie
 * l'outil sur une adresse « non sécurisée » (http hors localhost), comme lors d'un test en réseau local.
 */
const HOST = process.env.E2E_HOST ?? '127.0.0.1';
/** E2E_PASSWORD : vérifie l'outil protégé par un mot de passe d'accès (séance de test sur Internet). */
const PASSWORD = process.env.E2E_PASSWORD;
/** Petit site de test (plan du site + 3 pages) pour l'analyse de plusieurs pages. */
const SITE_PORT = 8791;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://${HOST}:${PORT}`,
    locale: 'fr-FR',
    trace: 'retain-on-failure',
    ...(PASSWORD ? { httpCredentials: { username: 'testeur', password: PASSWORD } } : {}),
  },
  webServer: [
    {
      command: `npm run build && npm start`,
      url: `http://${HOST}:${PORT}/api/health`,
      // Seul « localhost » (le site de test) est autorisé en plus des adresses publiques.
      env: { HOST, PORT: String(PORT), ...(PASSWORD ? { RGAA_ACCESS_PASSWORD: PASSWORD } : {}), LOG_LEVEL: 'warn', RGAA_ALLOWED_PRIVATE_HOSTS: 'localhost', RGAA_ALLOWED_PORTS: `80,443,${SITE_PORT}` },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    { command: `node e2e/site-de-test.mjs`, url: `http://127.0.0.1:${SITE_PORT}/health`, env: { SITE_PORT: String(SITE_PORT) }, reuseExistingServer: false },
  ],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Parcours principal sur les autres moteurs (bac à sable, correction, exports).
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, grep: /@multi/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, grep: /@multi/ },
  ],
});
