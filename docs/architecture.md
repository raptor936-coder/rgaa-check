# Architecture et sécurité

## Vue d'ensemble

Monorepo npm (workspaces), en TypeScript, sans étape de compilation côté serveur :

```
packages/
  core/     moteur d'analyse, partagé par le navigateur et le serveur
  web/      interface React (Vite), analyse HTML dans le navigateur
  server/   Fastify : API d'analyse d'URL et de site + service de l'interface compilée
integrations/drupal/
  rgaa_check/  module Drupal 10.3/11 : bouton « Vérifier l'accessibilité » de CKEditor 5
  test/           test Playwright du module contre un Drupal de test
fixtures/   16 fichiers HTML de test (dont 14-securite.html, contenu piégé)
e2e/        tests de bout en bout Playwright (dont un petit site de test pour l'analyse de site)
scripts/    génération du référentiel RGAA à partir des données DINUM
```

### `packages/core`

| Module | Rôle |
|---|---|
| `referentiel/` | 106 critères RGAA 4.1.2 (titre, thématique, niveau page ou contenu, lien officiel) |
| `html/parse.ts` | Analyse du code avec parse5 en conservant la **position exacte** de chaque élément et attribut |
| `html/sandbox.ts` | Construction des documents isolés (analyse, aperçu) ; neutralisation des `on*`, `<meta http-equiv>`, `<base href>` sans changer la longueur du texte |
| `axe/runner.js` | Script exécuté dans le document analysé : lance axe-core et repère chaque élément par son rang dans l'arbre |
| `axe/convert.ts` | Conversion des résultats axe en fiches (critères, gravité, explications en français, corrections) |
| `rules/` | Une trentaine de règles RGAA Check propres à Drupal/CKEditor (fausses listes, faux titres, `<drupal-media>`, liens ambigus…) |
| `fix/` | Corrections sous forme de **patchs texte** (début, fin, texte) appliqués au code d'origine ; contrôle de préservation |
| `analyze.ts` | Assemblage : statut des critères, non-applicabilité justifiée, score, limites |
| `report/html.ts` | Rapport HTML autonome (également utilisé pour le PDF) |
| `site.ts` | Analyse de plusieurs pages : problèmes regroupés, éléments communs à plusieurs pages, critères consolidés, rapport HTML |

**Rattachement au code source** : axe-core travaille sur le DOM, les corrections sur le texte d'origine. Chaque élément porte son rang dans la liste ordonnée des éléments (`getElementsByTagName('*')`), comparée à celle de parse5. La séquence des noms de balises sert de contrôle : si elle diffère (HTML réparé par le navigateur), les positions sont marquées « non déterminées » plutôt que fausses.

**Performances** : les contrôles évitent les parcours répétés. Les rangs des éléments frères et les titres précédents sont indexés une seule fois. Un contenu de 2 Mo est assemblé en 0,1 à 0,3 s (contre plus de 20 s avant optimisation). Un test de non-régression le vérifie (`packages/core/test/performance.test.ts`).

**Corrections non destructives** : une correction ne réécrit jamais le document. Elle remplace une plage précise du texte d'origine, ce qui garde intacts l'indentation, les classes, les styles, les attributs `data-*` et les `<drupal-media>`. Deux corrections qui touchent la même zone sont signalées en conflit, au lieu d'être fusionnées.

### `packages/web`

React 19, Tailwind 4, react-aria-components (onglets accessibles), CodeMirror 6 (éditeur et diff), Dexie (IndexedDB). Dans l'historique, le code analysé, les résultats détaillés et la version corrigée sont compressés (gzip, `CompressionStream` du navigateur) : environ 40 ko par page publiée au lieu de 300 à 500 ko. Un résumé reste en clair pour la liste de l'historique ; les analyses enregistrées sans compression par une version précédente s'ouvrent toujours. Les écrans lourds sont chargés à la demande : environ 230 ko de JavaScript au premier affichage. Navigation par ancre (`#/html`…), titre de page mis à jour, focus placé sur le titre `<h1>` à chaque changement d'écran, et une région `aria-live` pour les annonces.

**Web Worker** : l'analyse syntaxique (parse5), le document isolé, les règles RGAA Check et l'assemblage des résultats s'exécutent dans un Web Worker (`engine/worker.ts`). L'interface reste réactive pendant l'analyse d'un gros contenu. Si le navigateur ne peut pas démarrer le worker, le calcul se fait dans le fil principal.

**Analyse HTML dans le navigateur** :

1. L'application ouvre une iframe `sandbox="allow-scripts"`, **sans** `allow-same-origin`. Elle pointe vers `/sandbox/frame.html`, une page servie avec sa propre CSP : `sandbox allow-scripts`, `default-src 'none'`, scripts limités à `axe.min.js` et `runner.js`.
2. La page signale qu'elle est prête (`rgaa-ready`). L'application lui envoie le document à analyser par `postMessage`, avec un jeton aléatoire.
3. Le document est construit avec `DOMParser`, ce qui ne laisse aucun script exécutable, puis substitué au document de la page. axe-core s'exécute et renvoie le résultat avec le jeton.
4. L'application n'accepte que le message de **sa** fenêtre d'iframe portant **le bon jeton**.

### `packages/server`

Fastify 5. Un seul Chromium partagé (Playwright), une file d'attente (2 analyses simultanées par défaut) et une limitation de débit par IP.

**Analyse de plusieurs pages** :

1. `POST /api/site/discover` trouve les pages, par le plan du site (`sitemap.xml`, index de plans, `robots.txt`), par les liens d'une page ou à partir d'une liste. La recherche passe par le même navigateur isolé et le même proxy filtrant que l'analyse d'une page. Seules les pages du même site sont retenues, sans documents ni pages techniques Drupal. Le nombre de pages est limité (`RGAA_SITE_MAX_PAGES`).
2. La réponse contient un **jeton** valable 2 heures, lié à l'adresse IP et à ces pages précises. Avec ce jeton, `POST /api/analyze-url` n'est pas soumis à la limite par minute, mais la file d'attente et la concurrence s'appliquent toujours.
3. L'interface analyse les pages deux à la fois (le serveur traite deux analyses simultanément par défaut). Chaque analyse est enregistrée dans l'historique local, puis la synthèse est calculée dans le navigateur (`aggregateSite`).

### Intégration Drupal (CKEditor 5)

Le module `rgaa_check` ajoute un bouton CKEditor 5. Ce bouton ouvre l'outil (`#/drupal`) dans une fenêtre modale (iframe), sans étape de compilation : il utilise `CKEditor5.dll`.

1. L'outil envoie `rgaa-drupal-ready` uniquement aux origines autorisées (`RGAA_DRUPAL_ORIGINS`, exposées par `/api/config`).
2. Drupal vérifie que le message vient de sa fenêtre d'outil et de l'adresse configurée, puis envoie le contenu de l'éditeur (`rgaa-drupal-content`).
3. L'outil vérifie la fenêtre parente et son origine, puis analyse le contenu comme un fragment, dans le navigateur.
4. Le code corrigé revient par `rgaa-drupal-apply`, envoyé uniquement à l'origine qui a transmis le contenu. Après confirmation, Drupal remplace le contenu en une seule étape annulable.

Quand `RGAA_DRUPAL_ORIGINS` est défini, la CSP de l'application et celle de la page d'analyse isolée autorisent ces sites dans `frame-ancestors`, et `X-Frame-Options` est retiré : il ne sait pas autoriser un autre site. Sinon, l'outil ne peut être affiché dans aucun autre site.

## Sécurité

### Le HTML de l'utilisateur n'est jamais exécuté dans l'application

- Il est rendu dans une iframe d'**origine opaque** : aucun accès aux cookies, au stockage ou au DOM de l'application.
- Les scripts du contenu sont bloqués à trois niveaux : `DOMParser` (scripts inertes), la CSP de la page isolée (aucun script en ligne, aucune autre URL) et la neutralisation des attributs `on*`.
- **Aucune requête sortante** depuis le contenu analysé : `default-src 'none'` et `img-src data:`. Une image de pistage (`background-image:url(https://…)`) est bloquée par la CSP, ce que vérifie un test e2e.
- L'aperçu visuel utilise une iframe `sandbox=""`, sans aucun script.
- Un faux message `rgaa-result` envoyé par le contenu est ignoré : il ne vient pas de la bonne fenêtre et n'a pas le jeton. C'est testé.

### Analyse d'URL : protection SSRF

Tout le trafic du Chromium d'analyse passe par un **proxy local filtrant** :

- chaque contexte de navigateur a ses propres identifiants aléatoires (authentification du proxy) ;
- pour **chaque** connexion (page, redirection, image, script, `fetch`…), le proxy résout le nom, vérifie que **toutes** les adresses sont publiques (IPv4, IPv6 et IPv4 encapsulées), puis se connecte **lui-même à l'adresse vérifiée**. Cela neutralise le « DNS rebinding » ;
- seuls les ports 80 et 443 sont autorisés ; les WebSocket et les autres mises à niveau sont refusés ;
- `--proxy-bypass-list=<-loopback>` empêche Chromium de contourner le proxy pour `localhost` ; WebRTC est limité au proxy ;
- côté Playwright, les schémas autres que http(s), data et blob sont refusés, les médias ne sont pas chargés, les fenêtres surgissantes et les boîtes de dialogue sont fermées, les service workers sont bloqués et les téléchargements refusés ;
- limites : volume téléchargé, taille du HTML rendu, délais, concurrence, débit ;
- les requêtes de mesure d'audience et de publicité sont bloquées (`packages/server/src/trackers.ts`) : l'analyse est plus rapide, ne fausse pas les statistiques du site et ne transmet rien à ces services. Le nombre de requêtes bloquées figure dans les limites de l'analyse.

Tests : redirection vers `localhost` bloquée, sous-ressources internes bloquées, adresses privées, locales et schémas non HTTP refusés (`packages/server/test/url.test.ts`).

### En-têtes de l'application

CSP stricte (`script-src 'self'`, aucun script en ligne, `frame-ancestors 'none'` ou les sites Drupal autorisés), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy` restrictive et `Cross-Origin-Opener-Policy: same-origin`. Les fichiers versionnés (`assets/*`) sont mis en cache un an, `index.html` et `/sandbox/*` sont revalidés à chaque visite.

### Données

- Mode HTML : rien ne quitte le poste.
- Mode URL et analyse de site : seules les adresses sont envoyées au serveur. Les journaux ne gardent que le nom d'hôte.
- Bouton CKEditor : le contenu passe de la page Drupal à l'outil dans le navigateur, sans serveur.
- Aucun service externe, aucune API payante, aucune intelligence artificielle.
