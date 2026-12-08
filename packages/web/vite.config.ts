import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { frameCsp, parseOrigins, safeOrigin } from '../core/src/html/frame-csp.ts';
import tailwindcss from '@tailwindcss/vite';

const require = createRequire(import.meta.url);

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
      for (const [fileName, path] of Object.entries(files)) this.emitFile({ type: 'asset', fileName, source: readFileSync(path) });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), sandboxAssets()],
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
