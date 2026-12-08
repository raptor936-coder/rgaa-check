// Protection contre les attaques SSRF : seules les adresses IP publiques (unicast) sont joignables.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { config } from './config.ts';

export class BlockedError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/** Une adresse est autorisée uniquement si elle est publique (pas privée, locale, réservée…). */
export function isPublicAddress(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  let addr = ipaddr.parse(address);
  if (addr.kind() === 'ipv6' && (addr as ipaddr.IPv6).isIPv4MappedAddress()) addr = (addr as ipaddr.IPv6).toIPv4Address();
  return addr.range() === 'unicast';
}

const BLOCKED_NAMES = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain|home\.arpa)$/i;

/** Valide une URL fournie par l'utilisateur (schéma, identifiants, port). */
export function validateUrlSyntax(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new BlockedError('INVALID_URL', 'Adresse invalide : saisissez une URL complète (https://…).');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new BlockedError('SCHEME', 'Seules les adresses http:// et https:// sont acceptées.');
  if (u.username || u.password) throw new BlockedError('CREDENTIALS', 'Les adresses contenant un identifiant ou un mot de passe ne sont pas acceptées.');
  const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
  if (!config.allowedPorts.includes(port)) throw new BlockedError('PORT', `Le port ${port} n'est pas autorisé.`);
  if (raw.length > 2048) throw new BlockedError('INVALID_URL', 'Adresse trop longue.');
  return u;
}

/**
 * Résout le nom d'hôte et vérifie TOUTES les adresses obtenues. Renvoie l'adresse à utiliser
 * pour la connexion (le proxy se connecte à cette adresse précise : pas de « DNS rebinding »).
 */
export async function resolveAllowed(hostname: string): Promise<string> {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
  const allowedPrivate = config.allowedPrivateHosts.includes(host);
  if (!allowedPrivate && BLOCKED_NAMES.test(host)) throw new BlockedError('BLOCKED_HOST', `L'adresse « ${host} » désigne un réseau local ou interne : elle ne peut pas être analysée.`);
  let addresses: string[];
  if (isIP(host)) addresses = [host];
  else {
    try {
      addresses = (await lookup(host, { all: true, verbatim: true })).map((a) => a.address);
    } catch {
      throw new BlockedError('DNS', `Le nom de domaine « ${host} » est introuvable.`);
    }
  }
  if (!addresses.length) throw new BlockedError('DNS', `Le nom de domaine « ${host} » est introuvable.`);
  if (!allowedPrivate && addresses.some((a) => !isPublicAddress(a)))
    throw new BlockedError('BLOCKED_HOST', `L'adresse « ${host} » pointe vers un réseau privé ou local : elle ne peut pas être analysée.`);
  return addresses[0];
}
