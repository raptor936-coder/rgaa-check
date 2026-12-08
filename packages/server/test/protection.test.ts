// Reconnaissance des réponses de protection anti-robots.
import { describe, expect, it } from 'vitest';
import { isBotChallenge } from '../src/protection.ts';

describe('protection anti-robots', () => {
  it('reconnaît les défis courants', () => {
    expect(isBotChallenge(202, { 'content-length': '0' })).toBe(true);
    expect(isBotChallenge(200, { 'x-amzn-waf-action': 'challenge' })).toBe(true);
    expect(isBotChallenge(403, { 'cf-mitigated': 'challenge' })).toBe(true);
    expect(isBotChallenge(403, { server: 'cloudflare' })).toBe(true);
    expect(isBotChallenge(429, {})).toBe(true);
  });
  it('laisse passer les réponses ordinaires', () => {
    expect(isBotChallenge(200, { 'content-type': 'text/html' })).toBe(false);
    expect(isBotChallenge(202, { 'content-length': '120' })).toBe(false);
    expect(isBotChallenge(403, { server: 'nginx' })).toBe(false);
    expect(isBotChallenge(404, {})).toBe(false);
  });
});
