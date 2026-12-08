// Proxy HTTP local, filtrant, par lequel passe TOUT le trafic du navigateur d'analyse.
// Il vérifie l'adresse IP réelle de chaque connexion (page, redirections, ressources) et se connecte
// lui-même à l'adresse vérifiée : impossible d'atteindre le réseau interne, même via une redirection
// ou un DNS qui change de réponse (« DNS rebinding »). Il compte aussi le volume téléchargé.
import http from 'node:http';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { config } from './config.ts';
import { BlockedError, resolveAllowed } from './ssrf.ts';

export interface ProxySession {
  id: string;
  secret: string;
  bytes: number;
  limit: number;
  exceeded: boolean;
  blocked: Set<string>;
}

export class FilteringProxy {
  private server: http.Server;
  private sessions = new Map<string, ProxySession>();
  port = 0;

  constructor() {
    this.server = http.createServer((req, res) => this.onRequest(req, res));
    this.server.on('connect', (req, socket, head) => this.onConnect(req, socket as net.Socket, head));
    // WebSocket et autres mises à niveau : refusées.
    this.server.on('upgrade', (_req, socket) => socket.destroy());
    this.server.on('clientError', (_e, socket) => socket.destroy());
  }

  async start(): Promise<number> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.port = (this.server.address() as AddressInfo).port;
    return this.port;
  }

  async stop() {
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  open(limit = config.maxTotalBytes): ProxySession {
    const s: ProxySession = { id: randomBytes(8).toString('hex'), secret: randomBytes(16).toString('hex'), bytes: 0, limit, exceeded: false, blocked: new Set() };
    this.sessions.set(s.id, s);
    return s;
  }

  close(s: ProxySession) {
    this.sessions.delete(s.id);
  }

  /** Seuls les contextes de navigateur créés par le serveur (identifiants aléatoires) peuvent l'utiliser. */
  private auth(req: http.IncomingMessage): ProxySession | null {
    const h = req.headers['proxy-authorization'];
    if (!h || !h.startsWith('Basic ')) return null;
    const [id, secret] = Buffer.from(h.slice(6), 'base64').toString().split(':');
    const s = this.sessions.get(id);
    return s && s.secret === secret ? s : null;
  }

  private count(s: ProxySession, n: number): boolean {
    s.bytes += n;
    if (s.bytes > s.limit) s.exceeded = true;
    return !s.exceeded;
  }

  private async onRequest(req: http.IncomingMessage, res: http.ServerResponse) {
    const s = this.auth(req);
    if (!s) {
      res.writeHead(407, { 'Proxy-Authenticate': 'Basic realm="rgaa"', 'Content-Length': '0' });
      return res.end();
    }
    let target: URL;
    try {
      target = new URL(req.url ?? '');
      if (target.protocol !== 'http:') throw new BlockedError('SCHEME', 'schéma refusé');
      const port = Number(target.port || 80);
      if (!config.allowedPorts.includes(port)) throw new BlockedError('PORT', 'port refusé');
      if (s.exceeded) throw new BlockedError('SIZE', 'volume maximal atteint');
      const ip = await resolveAllowed(target.hostname);
      const headers = { ...req.headers };
      delete headers['proxy-authorization'];
      delete headers['proxy-connection'];
      const up = http.request({ host: ip, port, path: target.pathname + target.search, method: req.method, headers, setHost: false, timeout: config.navigationTimeoutMs }, (upRes) => {
        res.writeHead(upRes.statusCode ?? 502, upRes.headers);
        upRes.on('data', (chunk: Buffer) => {
          if (!this.count(s, chunk.length)) {
            upRes.destroy();
            res.destroy();
          }
        });
        upRes.pipe(res);
      });
      up.on('timeout', () => up.destroy());
      up.on('error', () => {
        if (!res.headersSent) res.writeHead(502);
        res.end();
      });
      req.pipe(up);
    } catch (e) {
      s.blocked.add(`${req.url} (${(e as BlockedError).code ?? 'ERREUR'})`);
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'X-RGAA-Blocked': '1' });
      res.end('Bloqué par RGAA ESIEE-IT');
    }
  }

  private async onConnect(req: http.IncomingMessage, client: net.Socket, head: Buffer) {
    client.on('error', () => client.destroy());
    const s = this.auth(req);
    if (!s) {
      client.end('HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="rgaa"\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    const [host, portStr] = (req.url ?? '').split(/:(?=\d+$)/);
    const port = Number(portStr || 443);
    try {
      if (!config.allowedPorts.includes(port)) throw new BlockedError('PORT', 'port refusé');
      if (s.exceeded) throw new BlockedError('SIZE', 'volume maximal atteint');
      const ip = await resolveAllowed(host);
      const up = net.connect({ host: ip, port, timeout: config.navigationTimeoutMs }, () => {
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head.length) up.write(head);
        up.on('data', (chunk: Buffer) => {
          if (!this.count(s, chunk.length)) {
            up.destroy();
            client.destroy();
          }
        });
        up.pipe(client);
        client.pipe(up);
      });
      up.on('timeout', () => up.destroy());
      up.on('error', () => client.destroy());
      client.on('close', () => up.destroy());
    } catch (e) {
      s.blocked.add(`${req.url} (${(e as BlockedError).code ?? 'ERREUR'})`);
      client.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');
    }
  }
}
