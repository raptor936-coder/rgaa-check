// Petit site de test pour l'analyse de plusieurs pages (tests e2e) : plan du site + 3 pages
// construites à partir des exemples, avec un pied de page commun qui contient un lien ambigu.
import http from 'node:http';
import { readFileSync } from 'node:fs';

const PORT = Number(process.env.SITE_PORT ?? 8791);
const fx = (n) => readFileSync(new URL(`../fixtures/${n}`, import.meta.url), 'utf8');
const footer = '<footer><p>ESIEE-IT · <a href="/plan">Cliquez ici</a></p></footer>';
const page = (title, body) =>
  `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${title}</title></head><body><main><h1>${title}</h1>${body}</main>${footer}</body></html>`;
const pages = {
  '/': page('Accueil', fx('01-contenu-correct.html')),
  '/images': page('Images', fx('02-image-sans-alt.html')),
  '/liens': page('Liens', fx('05-lien-ambigu.html')),
};

http
  .createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    if (path === '/sitemap.xml') {
      res.writeHead(200, { 'Content-Type': 'application/xml' });
      return res.end(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...Object.keys(pages), '/documents/brochure.pdf']
          .map((p) => `<url><loc>http://localhost:${PORT}${p}</loc></url>`)
          .join('')}</urlset>`,
      );
    }
    if (pages[path]) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(pages[path]);
    }
    if (path === '/health') return res.end('ok');
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!DOCTYPE html><title>Introuvable</title>');
  })
  .listen(PORT);
