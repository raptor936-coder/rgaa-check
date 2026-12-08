// Serveurs de test de la version statique (GitHub Pages) :
// - STATIC_PORT : fichiers de packages/web/dist servis sous /rgaa-check/, sans aucun en-tête de sécurité
//   (comme GitHub Pages) ;
// - PARENT_PORT : faux site Drupal (autre origine) qui affiche l'outil dans une iframe, comme le module.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../packages/web/dist/', import.meta.url));
const STATIC_PORT = Number(process.env.STATIC_PORT ?? 8792);
const PARENT_PORT = Number(process.env.PARENT_PORT ?? 8793);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };

createServer(async (req, res) => {
  const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (path === '/health') return res.end('ok');
  if (!path.startsWith('/rgaa-check/')) return res.writeHead(404).end();
  let rel = normalize(path.slice('/rgaa-check/'.length));
  if (rel.startsWith('..')) return res.writeHead(404).end();
  if (rel === '.' || rel.endsWith('/')) rel = join(rel, 'index.html');
  try {
    const body = await readFile(join(DIST, rel));
    res.writeHead(200, { 'Content-Type': TYPES[extname(rel)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(STATIC_PORT, '127.0.0.1');

const TOOL = `http://127.0.0.1:${STATIC_PORT}/rgaa-check`;
const PARENT = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Faux Drupal</title></head><body>
<iframe id="outil" title="Outil" src="${TOOL}/#/drupal" style="width:1200px;height:800px"></iframe>
<script>
  window.recu = [];
  addEventListener('message', (e) => {
    if (e.origin !== ${JSON.stringify(new URL(TOOL).origin)}) return;
    window.recu.push(e.data);
    if (e.data && e.data.type === 'rgaa-drupal-ready') {
      document.getElementById('outil').contentWindow.postMessage({ type: 'rgaa-drupal-content', html: '<h2>Titre</h2><p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></p><h4>Saut</h4>', name: 'Article de test' }, ${JSON.stringify(new URL(TOOL).origin)});
    }
  });
</script></body></html>`;
createServer((req, res) => {
  if (req.url === '/health') return res.end('ok');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PARENT);
}).listen(PARENT_PORT, '127.0.0.1');
