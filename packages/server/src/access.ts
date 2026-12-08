// Mot de passe d'accès facultatif (authentification HTTP « Basic »), pour une séance de test
// ouverte sur Internet (lien temporaire). Sans RGAA_ACCESS_PASSWORD, l'outil est ouvert à tous
// ceux qui peuvent joindre le serveur, comme avant.
import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest();

/** Tentatives refusées par adresse IP (fenêtre de 10 minutes). */
const failures = new Map<string, { count: number; since: number }>();
const WINDOW_MS = 10 * 60 * 1000;

export function registerAccess(app: FastifyInstance, user: string, password: string, maxFailures = 20) {
  if (password.length < 12) throw new Error('RGAA_ACCESS_PASSWORD doit contenir au moins 12 caractères.');
  const expected = digest(`${user}:${password}`);
  app.addHook('onRequest', async (req, reply) => {
    // Contrôle de santé (supervision) : aucune donnée, toujours accessible.
    if (req.url === '/api/health') return;
    const now = Date.now();
    const f = failures.get(req.ip);
    if (f && now - f.since > WINDOW_MS) failures.delete(req.ip);
    if ((failures.get(req.ip)?.count ?? 0) >= maxFailures) {
      return reply.code(429).type('text/plain; charset=utf-8').send('Trop de tentatives. Réessayez dans quelques minutes.');
    }
    const header = req.headers.authorization ?? '';
    if (header.startsWith('Basic ')) {
      const given = Buffer.from(header.slice(6), 'base64').toString('utf8');
      if (timingSafeEqual(digest(given), expected)) return;
      const cur = failures.get(req.ip) ?? { count: 0, since: now };
      cur.count++;
      failures.set(req.ip, cur);
    }
    return reply
      .code(401)
      .header('WWW-Authenticate', 'Basic realm="RGAA ESIEE-IT (test)", charset="UTF-8"')
      .type('text/plain; charset=utf-8')
      .send('Accès réservé aux testeurs : identifiant et mot de passe requis.');
  });
}
