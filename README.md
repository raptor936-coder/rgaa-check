# RGAA Check

Outil libre d'**audit et d'aide à la correction de l'accessibilité** des contenus web, selon le **RGAA 4.1.2**, pensé pour les sites Drupal 11 / CKEditor 5. Il a été développé par [ESIEE-IT](https://www.esiee-it.fr) pour ses propres contenus.

C'est l'outil d'analyse utilisé par le module Drupal [RGAA Check](https://www.drupal.org/project/rgaa_check), dont la **version stable 1.0.0** est publiée sur drupal.org.

> L'outil **ne délivre aucune attestation de conformité**. Il combine des contrôles automatiques (axe-core et règles propres à Drupal) avec la liste des vérifications humaines à mener. L'« indicateur » affiché est un score interne, pas un taux de conformité RGAA.

## Ce que fait l'outil

| Mode | Entrée | Où se fait l'analyse |
|---|---|---|
| **A – HTML** | Code collé depuis CKEditor (bouton « Source ») ou fichier `.html` | Entièrement **dans le navigateur** de l'utilisateur, dans un cadre isolé : le contenu n'est envoyé à aucun serveur |
| **B – URL** | Adresse d'une page **publique** | Sur le serveur, dans Chromium (DOM rendu après JavaScript), derrière un proxy anti-SSRF |
| **Site** | Plan du site, liens d'une page ou liste d'adresses | Comme le mode URL, page par page ; rapport consolidé (problèmes répandus, éléments communs du thème) |
| **CKEditor** | Bouton « Vérifier l'accessibilité » dans Drupal (module fourni) | Dans le navigateur du rédacteur ; le code corrigé revient dans l'éditeur |

Pour chaque résultat : critère RGAA et intitulé, élément et position (ligne, colonne), explication, gravité, recommandation, correction proposée et niveau de confiance. Les résultats sont classés en 5 catégories : **non-conformité**, **à vérifier manuellement**, **non testable automatiquement**, **réussi**, **non applicable**.

Corrections : **conservatrices**, une par une (Accepter / Ignorer), comparaison avant/après (diff), contrôle de préservation (classes, styles, liens, `data-*`, `<drupal-media>`), copie ou téléchargement du HTML corrigé et nouvelle analyse. L'outil **n'invente jamais** de texte alternatif et **ne change pas les couleurs de la charte** sans validation.

Rapports : HTML autonome, JSON, PDF (via l'impression du navigateur). Historique local (IndexedDB, sur le poste).

## Version en ligne

**https://raptor936-coder.github.io/rgaa-check/** : analyse de code HTML et bouton CKEditor du module Drupal, sans rien installer. C'est un site statique hébergé sur GitHub Pages : l'analyse se fait entièrement dans votre navigateur et aucun contenu n'est envoyé à un serveur. Il est republié automatiquement à chaque modification de la branche `main` (workflow `.github/workflows/pages.yml`).

L'analyse d'URL et l'analyse de site demandent un serveur (Chromium) : elles ne sont disponibles qu'avec une installation de l'outil, décrite ci-dessous.

## Module Drupal

Le module [RGAA Check](https://www.drupal.org/project/rgaa_check) ajoute un bouton « Vérifier l'accessibilité » à CKEditor 5. Version **1.0.0**, pour Drupal 10.3 ou 11.

```bash
composer require drupal/rgaa_check
```

```bash
drush en rgaa_check
```

Dans **Configuration > Rédaction de contenu > RGAA Check**, indiquez l'adresse de l'outil : `https://raptor936-coder.github.io/rgaa-check` pour la version en ligne, ou celle de votre propre installation. Ajoutez ensuite le bouton à la barre d'outils de chaque format de texte. Détails : [README du module](integrations/drupal/rgaa_check/README.fr.md).

Le dossier `integrations/drupal/rgaa_check` est une copie du module ; la version de référence est celle de drupal.org.

## Démarrage rapide

Prérequis : **Node.js 22.18 ou plus récent** (24 recommandé, voir `.nvmrc`).

```bash
git clone https://github.com/raptor936-coder/rgaa-check.git
```

```bash
cd rgaa-check && npm install
```

```bash
npx playwright install chromium
```

```bash
npm run build
```

```bash
npm start
```

Ouvrir ensuite http://127.0.0.1:8787.

Développement (rechargement à chaud) : `npm run dev:server` dans un terminal, `npm run dev` dans un autre, puis http://127.0.0.1:5173.

## Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | Interface en développement (Vite, port 5173, `/api` relayé vers 8787) |
| `npm run dev:server` | Serveur d'analyse d'URL en développement (port 8787) |
| `npm run build` | Compilation de l'interface dans `packages/web/dist` |
| `npm run build:static` | Compilation de la version statique, sans analyse d'URL ni de site (définir `RGAA_PUBLIC_URL`, ex. `https://exemple.github.io/rgaa-check/`) |
| `npm start` | Serveur de production : API + interface compilée (port 8787) |
| `npm run typecheck` | Vérification TypeScript des trois paquets |
| `npm test` | Tests unitaires et d'intégration (Vitest + Chromium) |
| `npm run test:e2e` | Tests de bout en bout (Playwright : Chromium, Firefox, WebKit) |
| `npm run test:static` | Tests de bout en bout de la version statique (sous-dossier, isolement, intégration Drupal) |
| `npm run test:drupal` | Test du module Drupal contre un Drupal de test |
| `npm run package:drupal` | Archive installable du module Drupal (`dist/rgaa_check.zip`) |

## Résultats des tests (version 1.0.0, 9 décembre 2026)

- `npm test` : **96 tests réussis** sur 13 fichiers : moteur, règles sur les 16 fichiers d'exemple, bac à sable, corrections et préservation, performance sur 2 Mo, analyse d'URL et protections SSRF, blocage de la mesure d'audience, protections anti-robots, recherche des pages d'un site et jeton d'analyse groupée, synthèse multi-pages, en-têtes de l'intégration Drupal.
- `npm run test:e2e` : **22 tests réussis** (dont l'historique compressé).
  - Le parcours complet (avec vérification du Web Worker) et le test de contenu malveillant passent sous Chromium, Firefox et WebKit.
  - L'analyse de site, les contrôles axe-core de l'outil lui-même (écrans d'analyse de site compris), le clavier et l'affichage à 320 et 768 px passent sous Chromium.
- `npm run test:static` : **4 tests réussis** (Chromium et Firefox), lancés aussi à chaque publication sur GitHub Pages : analyse dans un sous-dossier, navigation sans analyse d'URL ni de site, contenu malveillant, intégration CKEditor.
- `npm run test:drupal` : **4 tests réussis** (Chromium et Firefox) contre Drupal 11.4.14 avec le module 1.0.0 : parcours CKEditor complet (dont la fenêtre de confirmation du remplacement), réglages et barre d'outils.
- `npm run typecheck` : aucune erreur.

## Documentation

- [Installation](docs/installation.md)
- [Module Drupal (bouton CKEditor)](integrations/drupal/rgaa_check/README.fr.md) ([page du projet sur drupal.org](https://www.drupal.org/project/rgaa_check))
- [Lancement et configuration](docs/lancement.md)
- [Guide d'utilisation](docs/utilisation.md)
- [Architecture et sécurité](docs/architecture.md)
- [Règles de correction](docs/regles-de-correction.md)
- [Limites connues et suites possibles](docs/limites.md)

## Licences et sources

- Outil : [GNU AGPL 3.0 ou ultérieure](LICENSE). Si vous proposez une version modifiée de l'outil comme service en ligne, vous devez en publier le code source.
- Module Drupal (`integrations/drupal/rgaa_check`) : GPL 2.0 ou ultérieure, comme Drupal.
- Référentiel : critères RGAA 4.1.2 issus du dépôt officiel de la DINUM (`criteres.json`, Licence Ouverte 2.0), dans `packages/core/data/`.
- [axe-core](https://github.com/dequelabs/axe-core) 4.14.1 (MPL 2.0), avec sa traduction française.
- Aucun service payant ni aucune API d'intelligence artificielle n'est utilisé.
