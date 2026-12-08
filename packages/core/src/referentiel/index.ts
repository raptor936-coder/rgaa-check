import data from './rgaa-4.1.2.json' with { type: 'json' };
import type { Theme } from '../types.ts';

export interface Criterion {
  id: string;
  topic: number;
  topicTitle: string;
  theme: Theme;
  title: string;
  wcag: string[];
  pageLevel: boolean;
  tests: { id: string; text: string }[];
}

export const REFERENTIEL_VERSION = `RGAA ${data.version}`;
export const CRITERIA = data.criteria as Criterion[];
export const TOPICS = data.topics as { number: number; title: string }[];

const byId = new Map(CRITERIA.map((c) => [c.id, c]));
export const getCriterion = (id: string): Criterion | undefined => byId.get(id);

/** « RGAA-3.2.1 » -> { criterion: '3.2', test: '3.2.1' } */
export function parseRgaaTag(tag: string): { criterion: string; test: string } | null {
  const m = /^RGAA-(\d+)\.(\d+)\.(\d+)$/.exec(tag);
  if (!m) return null;
  return { criterion: `${m[1]}.${m[2]}`, test: `${m[1]}.${m[2]}.${m[3]}` };
}

export const RGAA_URL = 'https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/';
export const criterionUrl = (id: string): string => `${RGAA_URL}#${id}`;
