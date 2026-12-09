import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { frameCsp, parseOrigins, safeOrigin } from '../core/src/html/frame-csp.ts';
import tailwindcss from '@tailwindcss/vite';

const require = createRequire(import.meta.url);

/** Adresse publique de la version statique (ex. https://exemple.github.io/rgaa-check/), avec la barre finale. */
const PUBLIC_URL = process.env.RGAA_PUBLIC_URL ? process.env.RGAA_PUBLIC_URL.replace(/\/*$/, '/') : '';
if (PUBLIC_URL && !/^https?:\/\/[a-z0-9.-]+(:\d+)?\/([\w.-]+\/)*$/i.test(PUBLIC_URL)) throw new Error(`RGAA_PUBLIC_URL invalide : ${PUBLIC_URL}`);

/** Même politique que l'en-tête du serveur, sans les directives impossibles dans une balise <meta> (sandbox, frame-ancestors). */
function staticFrameCsp(url: string): string {
  const csp = [
    "default-src 'none'",
    `script-src ${url}sandbox/axe.min.js ${url}sandbox/runner.js 'unsafe-eval'`,
    "style-src 'unsafe-inline'",
    'img-src data:',
    'font-src data:',
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ');
  return `<meta http-equiv="Content-Security-Policy" content="${csp}">`;
}

/**
 * Version statique : la politique de sécurité de l'application est placée dans une balise <meta>, puisque
 * GitHub Pages n'envoie pas d'en-têtes. Même politique que l'en-tête du serveur, sans frame-ancestors
 * (impossible en <meta> : l'outil doit de toute façon pouvoir s'afficher dans les sites Drupal).
 */
function staticAppSecurity(): Plugin {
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
  ].join('; ');
  return {
    name: 'rgaa-static-app-security',
    apply: 'build',
    transformIndexHtml(html) {
      if (process.env.VITE_RGAA_STATIC !== '1') return html;
      return html.replace(
        /<meta charset="UTF-8" \/>/i,
        (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />\n    <meta name="referrer" content="no-referrer" />`,
      );
    },
  };
}

/**
 * Page d'analyse isolée (/sandbox/frame.html) et ses scripts (axe-core, script d'analyse).
 * En développement, la page est servie avec la même CSP qu'en production (sandbox allow-scripts).
 */
function sandboxAssets(): Plugin {
  const files: Record<string, string> = {
    'sandbox/axe.min.js': require.resolve('axe-core/axe.min.js'),
    'sandbox/runner.js': fileURLToPath(new URL('../core/src/axe/runner.js', import.meta.url)),
    'sandbox/frame.html': fileURLToPath(new URL('../core/src/axe/frame.html', import.meta.url)),
  };
  return {
    name: 'rgaa-sandbox-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const key = (req.url ?? '').split('?')[0].replace(/^\//, '');
        if (!files[key]) return next();
        if (key.endsWith('.html')) {
          const origin = safeOrigin(`http://${req.headers.host}`);
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Content-Security-Policy', origin ? frameCsp(origin, parseOrigins(process.env.RGAA_DRUPAL_ORIGINS)) : "sandbox; default-src 'none'");
        } else res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.end(readFileSync(files[key]));
      });
    },
    generateBundle() {
      for (const [fileName, path] of Object.entries(files)) {
        let source: string | Buffer = readFileSync(path);
        // Version statique (GitHub Pages) : pas d'en-tête HTTP possible, la politique de sécurité de la
        // page isolée est placée dans une balise <meta> (l'isolement vient de l'attribut sandbox de l'iframe).
        if (fileName.endsWith('.html') && PUBLIC_URL) source = source.toString('utf-8').replace('<meta charset="utf-8">', `<meta charset="utf-8">\n${staticFrameCsp(PUBLIC_URL)}`);
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}

export default defineConfig({
  // Chemin de l'application : « / » par défaut, sous-dossier pour GitHub Pages (déduit de RGAA_PUBLIC_URL).
  base: PUBLIC_URL ? new URL(PUBLIC_URL).pathname : '/',
  plugins: [react(), tailwindcss(), sandboxAssets(), staticAppSecurity()],
  define: { __AXE_VERSION__: JSON.stringify(require('axe-core/package.json').version) },
  server: {
    port: 5173,
    // En développement, l'analyse d'URL est relayée vers le serveur local (npm run dev:server).
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  // Worker de calcul en module ES (même format que l'application, découpage du code autorisé).
  worker: { format: 'es' },
  build: { outDir: 'dist', sourcemap: false },
});
