// Génère packages/core/src/referentiel/rgaa-4.1.2.json à partir du fichier officiel
// de la DINUM (dépôt DISIC/accessibilite.numerique.gouv.fr, RGAA/criteres.json,
// Licence Ouverte Etalab 2.0). Usage : node scripts/build-referentiel.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const src = JSON.parse(readFileSync(new URL('../packages/core/data/criteres-dinum.json', import.meta.url), 'utf8'));

// Nettoie le markdown du référentiel : [texte](#ancre) -> texte, `code` -> code.
const clean = (s) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/`/g, '').replace(/\s+/g, ' ').trim();

// Thématique de l'outil (regroupement demandé par ESIEE-IT) pour chaque thématique RGAA.
const TOPIC_TO_THEME = {
  1: 'images', 2: 'medias', 3: 'couleurs', 4: 'medias', 5: 'tableaux', 6: 'liens', 7: 'navigation',
  8: 'structure', 9: 'structure', 10: 'presentation', 11: 'formulaires', 12: 'navigation', 13: 'consultation',
};
const OVERRIDES = { '9.3': 'listes', '10.7': 'navigation' };

// Critères qui portent sur la page entière (non applicables à un fragment intégré dans Drupal).
const PAGE_LEVEL = new Set(['8.1', '8.3', '8.5', '8.6', '9.2', '10.4', '10.11', '12.1', '12.2', '12.3', '12.4', '12.5', '12.6', '12.7', '13.9']);

const criteria = [];
for (const topic of src.topics) {
  for (const { criterium: c } of topic.criteria) {
    const id = `${topic.number}.${c.number}`;
    const wcag = (c.references || []).flatMap((r) => r.wcag || []);
    criteria.push({
      id,
      topic: topic.number,
      topicTitle: topic.topic,
      theme: OVERRIDES[id] || TOPIC_TO_THEME[topic.number],
      title: clean(c.title),
      wcag,
      pageLevel: PAGE_LEVEL.has(id),
      tests: Object.entries(c.tests).map(([n, lines]) => ({ id: `${id}.${n}`, text: lines.map(clean).join(' ') })),
    });
  }
}

const out = {
  version: '4.1.2',
  source: 'DINUM – https://github.com/DISIC/accessibilite.numerique.gouv.fr (RGAA/criteres.json), Licence Ouverte 2.0',
  wcagVersion: src.wcag?.version,
  topics: src.topics.map((t) => ({ number: t.number, title: t.topic })),
  criteria,
};
writeFileSync(new URL('../packages/core/src/referentiel/rgaa-4.1.2.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(`${criteria.length} critères écrits.`);
