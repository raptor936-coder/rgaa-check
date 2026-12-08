// RGAA_DRUPAL_ORIGINS=* : l'outil peut être affiché par n'importe quel site Drupal (installation libre du module).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

let app: Awaited<ReturnType<typeof import('../src/index.ts').buildServer>>;

beforeAll(async () => {
  process.env.LOG_LEVEL = 'silent';
  process.env.RGAA_DRUPAL_ORIGINS = ' * ';
  app = await (await import('../src/index.ts')).buildServer();
});
afterAll(() => app?.close());

describe('intégration dans n’importe quel site Drupal', () => {
  it('la configuration annonce « * »', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/config' });
    expect(r.json().drupalOrigins).toEqual(['*']);
  });

  it('tout site HTTP(S) peut afficher l’application, rien d’autre', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/health' });
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'self' https: http:");
    expect(r.headers['content-security-policy']).not.toContain('*');
    expect(r.headers['x-frame-options']).toBeUndefined();
  });

  it('la page d’analyse isolée garde sa CSP stricte', async () => {
    const r = await app.inject({ method: 'GET', url: '/sandbox/frame.html', headers: { host: 'rgaa.esiee-it.fr' } });
    const csp = String(r.headers['content-security-policy']);
    expect(csp).toContain('sandbox allow-scripts');
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain('frame-ancestors http://rgaa.esiee-it.fr https: http:');
  });
});
