// Mot de passe d'accès (séance de test ouverte sur Internet).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

let app: Awaited<ReturnType<typeof import('../src/index.ts').buildServer>>;
const auth = (u: string, p: string) => ({ authorization: `Basic ${Buffer.from(`${u}:${p}`).toString('base64')}` });

beforeAll(async () => {
  process.env.RGAA_ACCESS_PASSWORD = 'motdepasse-de-test-123';
  process.env.RGAA_FORCE_HTTPS = '1';
  process.env.LOG_LEVEL = 'silent';
  app = await (await import('../src/index.ts')).buildServer();
});
afterAll(async () => {
  await app?.close();
  delete process.env.RGAA_ACCESS_PASSWORD;
  delete process.env.RGAA_FORCE_HTTPS;
});

describe('mot de passe d’accès', () => {
  it('refuse sans identifiants, avec le bon défi d’authentification', async () => {
    const r = await app.inject({ method: 'GET', url: '/' });
    expect(r.statusCode).toBe(401);
    expect(r.headers['www-authenticate']).toMatch(/^Basic /);
    expect((await app.inject({ method: 'POST', url: '/api/site/discover', payload: { mode: 'liste', urls: ['https://exemple.org/'] } })).statusCode).toBe(401);
  });

  it('accepte le bon mot de passe, laisse le contrôle de santé ouvert', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/config', headers: auth('testeur', 'motdepasse-de-test-123') })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200);
  });

  it('bloque après trop de tentatives erronées', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 21; i++) codes.push((await app.inject({ method: 'GET', url: '/api/config', headers: auth('testeur', `faux-${i}`), remoteAddress: '203.0.113.9' })).statusCode);
    expect(codes.slice(0, 20).every((c) => c === 401)).toBe(true);
    expect(codes[20]).toBe(429);
  });
});

describe('servi en HTTPS par un tunnel (RGAA_FORCE_HTTPS)', () => {
  it('la page isolée n’autorise que les scripts de l’origine https', async () => {
    const r = await app.inject({ method: 'GET', url: '/sandbox/frame.html', headers: { host: 'outil.exemple.org', ...auth('testeur', 'motdepasse-de-test-123') } });
    expect(r.headers['content-security-policy']).toContain('script-src https://outil.exemple.org/sandbox/');
    expect(r.headers['content-security-policy']).not.toContain('http://outil.exemple.org');
  });
});
