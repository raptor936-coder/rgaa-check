// Serveur RGAA ESIEE-IT : API d'analyse d'URL + service de l'application web (en production).
import { existsSync } from 'node:fs';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import rateLimit from '@fastify/rate-limit';
import { TOOL_VERSION, frameCsp, safeOrigin } from '@rgaa/core';
import { config, UNLIMITED } from './config.ts';
import { analyzeUrl, shutdown } from './analyze-url.ts';
import { registerAccess } from './access.ts';
import { consumeJob, discoverPages, jobAllows, type DiscoverMode } from './discover.ts';

export async function buildServer() {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' }, bodyLimit: 16 * 1024, trustProxy: process.env.TRUST_PROXY === '1' });

  if (config.accessPassword) registerAccess(app, config.accessUser, config.accessPassword, config.accessMaxFailures);

  // En-têtes de sécurité. Aucun script inline ; 'unsafe-eval' n'est pas nécessaire à l'application
  // elle-même : axe-core s'exécute dans la page isolée /sandbox/frame.html, qui a sa propre politique.
  // « * » (RGAA_DRUPAL_ORIGINS) : n'importe quel site, en HTTPS ou en HTTP (recette interne).
  const ancestors = config.drupalOrigins.includes('*') ? ['https:', 'http:'] : config.drupalOrigins;
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    // Intégration dans CKEditor : seuls les sites Drupal configurés peuvent afficher l'outil.
    ancestors.length ? `frame-ancestors 'self' ${ancestors.join(' ')}` : "frame-ancestors 'none'",
  ].join('; ');
  const embeddable = config.drupalOrigins.length > 0;
  app.addHook('onSend', async (req, reply, payload) => {
    const origin = safeOrigin(`${config.forceHttps ? 'https' : req.protocol}://${req.host}`);
    if (req.url.split('?')[0] === '/sandbox/frame.html') {
      // Page d'analyse isolée : affichable uniquement dans l'application (même origine).
      // Origine douteuse : aucun script autorisé (l'analyse échouera proprement côté client).
      reply.header('Content-Security-Policy', origin ? frameCsp(origin, ancestors) : "sandbox; default-src 'none'");
      // X-Frame-Options ne sait pas autoriser un autre site : seule la CSP (frame-ancestors) s'applique alors.
      if (!embeddable) reply.header('X-Frame-Options', 'SAMEORIGIN');
    } else {
      reply.header('Content-Security-Policy', csp);
      if (!embeddable) reply.header('X-Frame-Options', 'DENY');
    }
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin');
    return payload;
  });

  // Limitation vérifiée après la lecture du corps : une page couverte par un jeton d'analyse groupée
  // (voir /api/site/discover) n'est pas comptée dans la limite par minute.
  await app.register(rateLimit, { global: false, hook: 'preHandler' });

  app.get('/api/health', async () => ({ ok: true, name: 'RGAA ESIEE-IT', version: TOOL_VERSION }));

  app.post(
    '/api/analyze-url',
    {
      config: {
        rateLimit: {
          max: config.rateLimitPerMinute,
          timeWindow: '1 minute',
          allowList: (req: { body?: unknown; ip: string }) => {
            const b = req.body as { url?: string; job?: string } | undefined;
            return jobAllows(b?.job, req.ip, b?.url);
          },
        },
      },
      schema: {
        body: {
          type: 'object',
          required: ['url'],
          additionalProperties: false,
          properties: { url: { type: 'string', minLength: 8, maxLength: 2048 }, job: { type: 'string', maxLength: 64 } },
        },
      },
    },
    async (req, reply) => {
      const { url, job } = req.body as { url: string; job?: string };
      if (job && jobAllows(job, req.ip, url)) consumeJob(job);
      const res = await analyzeUrl(url);
      // L'URL n'est pas journalisée en clair au-delà du nom d'hôte (pas de données personnelles dans les logs).
      req.log.info({ host: safeHost(url), ok: res.ok, code: res.ok ? undefined : res.code }, 'analyse d’URL');
      if (!res.ok) reply.code(res.code === 'BUSY' ? 503 : 422);
      return res;
    },
  );

  // Analyse de plusieurs pages : recherche des pages (plan du site, liens d'une page ou liste).
  app.post(
    '/api/site/discover',
    {
      config: { rateLimit: { max: config.discoverRateLimitPerMinute, timeWindow: '1 minute' } },
      schema: {
        body: {
          type: 'object',
          required: ['mode'],
          additionalProperties: false,
          properties: {
            mode: { type: 'string', enum: ['plan', 'liens', 'liste'] },
            url: { type: 'string', maxLength: 2048 },
            urls: { type: 'array', maxItems: UNLIMITED, items: { type: 'string', maxLength: 2048 } },
            max: { type: 'integer', minimum: 1, maximum: UNLIMITED },
          },
        },
      },
    },
    async (req, reply) => {
      const body = req.body as { mode: DiscoverMode; url?: string; urls?: string[]; max?: number };
      const res = await discoverPages(body, req.ip);
      req.log.info({ host: safeHost(body.url ?? body.urls?.[0] ?? ''), mode: body.mode, ok: res.ok, pages: res.ok ? res.urls.length : 0 }, 'recherche de pages');
      if (!res.ok) reply.code(res.code === 'BUSY' ? 503 : 422);
      return res;
    },
  );

  app.get('/api/config', async () => ({ siteMaxPages: config.siteMaxPages, drupalOrigins: config.drupalOrigins }));

  app.setErrorHandler((err: { statusCode?: number; validation?: unknown }, _req, reply) => {
    if (err.statusCode === 429) return reply.code(429).send({ ok: false, code: 'RATE_LIMIT', message: 'Trop de demandes : patientez une minute avant de relancer une analyse.' });
    if (err.validation) return reply.code(400).send({ ok: false, code: 'INVALID_URL', message: 'Requête invalide : vérifiez l’adresse ou les paramètres saisis.' });
    if (err.statusCode === 413) return reply.code(413).send({ ok: false, code: 'TOO_LARGE', message: 'Requête trop volumineuse : réduisez le nombre d’adresses.' });
    reply.log.error(err);
    return reply.code(500).send({ ok: false, code: 'ERROR', message: 'Erreur interne du serveur.' });
  });

  // Application web compilée (npm run build).
  if (existsSync(config.staticDir)) {
    // Fichiers versionnés (assets/*-hash.js) : cache long. index.html et /sandbox/* : revalidés à
    // chaque fois, pour qu'une mise à jour de l'outil soit prise en compte immédiatement.
    await app.register(fastifyStatic, {
      root: config.staticDir,
      index: ['index.html'],
      cacheControl: false,
      setHeaders: (res, path) => {
        res.header('Cache-Control', /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
  } else {
    app.get('/', async () => ({ ok: true, message: "Application web non compilée : lancez « npm run build », ou « npm run dev » pour l'interface de développement." }));
  }

  app.addHook('onClose', async () => shutdown());
  return app;
}

function safeHost(u: string) {
  try {
    return new URL(u).hostname;
  } catch {
    return 'invalide';
  }
}

if ((import.meta as { main?: boolean }).main ?? process.argv[1] === new URL(import.meta.url).pathname) {
  const app = await buildServer();
  await app.listen({ host: config.host, port: config.port });
  const stop = async () => {
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
