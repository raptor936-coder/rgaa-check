// En-têtes de sécurité selon que l'intégration Drupal (RGAA_DRUPAL_ORIGINS) est activée ou non.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

let app: Awaited<ReturnType<typeof import('../src/index.ts').buildServer>>;

beforeAll(async () => {
  process.env.LOG_LEVEL = 'silent';
  process.env.RGAA_DRUPAL_ORIGINS = 'https://www.exemple.fr, https://preprod.exemple.fr/ ,javascript:alert(1), https://x.fr/chemin';
  app = await (await import('../src/index.ts')).buildServer();
});
afterAll(() => app?.close());

describe('intégration dans Drupal', () => {
  it('seules les origines valides sont retenues et exposées', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/config' });
    expect(r.json().drupalOrigins).toEqual(['https://www.exemple.fr', 'https://preprod.exemple.fr']);
  });

  it("l'application ne peut être affichée que par elle-même et les sites Drupal autorisés", async () => {
    const r = await app.inject({ method: 'GET', url: '/api/health' });
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'self' https://www.exemple.fr https://preprod.exemple.fr");
    expect(r.headers['x-frame-options']).toBeUndefined();
  });

  it('la page d’analyse isolée garde sa CSP stricte et accepte les mêmes parents', async () => {
    const r = await app.inject({ method: 'GET', url: '/sandbox/frame.html', headers: { host: 'rgaa.exemple.fr' } });
    const csp = String(r.headers['content-security-policy']);
    expect(csp).toContain('sandbox allow-scripts');
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain('frame-ancestors http://rgaa.exemple.fr https://www.exemple.fr https://preprod.exemple.fr');
  });
});
