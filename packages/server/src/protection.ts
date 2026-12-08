// Détection des protections anti-robots des sites analysés.
/**
 * Réponse typique d'une protection anti-robots (pare-feu applicatif, défi JavaScript) : l'outil
 * ne cherche pas à la contourner, il le signale.
 */
export function isBotChallenge(status: number, headers: Record<string, string>): boolean {
  return (
    (status === 202 && headers['content-length'] === '0') ||
    status === 429 ||
    'x-amzn-waf-action' in headers ||
    'cf-mitigated' in headers ||
    (status === 403 && /cloudflare|akamai|incapsula|sucuri/i.test(headers['server'] ?? ''))
  );
}
