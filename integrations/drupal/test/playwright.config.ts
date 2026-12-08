// Test d'intégration du module Drupal (à lancer contre un Drupal de test, voir ../README.md).
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: process.env.DRUPAL_URL ?? 'http://127.0.0.1:8888', locale: 'fr-FR', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
