# Limites connues et suites possibles

## Limites de méthode

- **Pas d'audit de conformité.** Les tests automatiques couvrent une partie seulement des 106 critères RGAA. Beaucoup ne sont vérifiables que par un humain : pertinence des alternatives, ordre de lecture, compréhension, navigation au clavier, zoom, etc. Ils apparaissent comme « non testables automatiquement » ou « à vérifier ».
- **Score indicatif** : passés / (passés + échoués) sur les seuls contrôles automatiques. Il ne doit jamais être présenté comme un taux de conformité.
- **Fragments** : un corps de texte Drupal est analysé hors de son thème. Les contrastes des textes sans couleur explicite dépendent des couleurs du thème saisies (noir sur blanc par défaut). Les critères de niveau page sont « non applicables ».
- **Rendu** : 1280 × 900 px, état initial. Ne sont pas testés : menus ouverts, survol, focus, zoom, affichage mobile, contenus chargés après interaction.
- **Ressources externes non chargées en mode HTML** (sécurité) : les images n'ont pas leurs dimensions réelles et les polices du thème sont absentes. Un contraste sur fond d'image ne peut pas être calculé : il est marqué « à vérifier ».
- **Iframes** : leur contenu n'est jamais analysé, dans aucun des deux modes.
- **Positions dans le code** : si le navigateur a dû réparer un HTML invalide (balises mal imbriquées), certaines positions sont « non déterminées ». L'anomalie reste signalée.
- **Mode quirks** : en mode HTML, un document complet sans `<!DOCTYPE html>` est analysé en mode standard.

## Limites techniques

- **Navigateurs** : l'analyse HTML a besoin d'iframes isolées (`sandbox`). Elle a été testée avec Chromium, Google Chrome, Firefox et WebKit (Safari). Certains navigateurs intégrés ou certaines extensions bloquent ces iframes : l'outil affiche alors au bout de 8 secondes un message expliquant le blocage, au lieu de rester bloqué. C'est le cas du navigateur intégré à l'application Claude utilisée pendant le développement.
- **Très gros contenus** : les calculs de l'outil sont faits dans un Web Worker, mais axe-core s'exécute dans la page isolée. Sur 1,9 Mo de code très chargé en erreurs (plus de 100 000 éléments), axe-core prend environ 16 s, pendant lesquelles l'interface peut ralentir. Un contenu Drupal habituel (moins de 200 ko) est analysé en moins d'une seconde.
- **Historique** : il est local au navigateur, sans sauvegarde ni partage entre postes. Il stocke le code original et les décisions, et recalcule la version corrigée.
- **Analyse d'URL** : pages publiques uniquement, sans authentification ni cookies. Les bandeaux de consentement sont analysés tels quels et signalés. Les outils de mesure d'audience et de publicité (Google Tag Manager, Matomo, pixels…) sont bloqués : un composant qu'ils injecteraient dans la page n'est donc pas analysé. Le service doit être réservé au réseau interne (voir l'installation). Si le site analysé a une protection anti-robots (pare-feu applicatif, défi JavaScript), l'outil ne la contourne pas : un défi qu'un navigateur ordinaire franchit seul est accepté, sinon l'analyse s'arrête avec un message explicite (code `SITE_PROTECTION`). Le plan du site est souvent concerné : utilisez alors « Liens d'une page » ou une liste d'adresses, ou demandez à l'équipe du site d'autoriser l'outil.
- **Dockerfile** : non testé localement.
- **Analyse de site** : 30 pages par défaut (réglable, `RGAA_SITE_MAX_PAGES=0` pour ne pas limiter), analysées deux à la fois. Les plans de site compressés (`.gz`) ne sont pas lus. Le mode « Liens d'une page » ne suit qu'un niveau de liens. L'analyse s'arrête si l'onglet est fermé ; elle peut être reprise depuis l'historique.
- **Module Drupal** : testé avec Drupal 11.4.14 (PHP 8.5) sous Chromium et Firefox, sur un site de test local, et pas encore sur le site ESIEE-IT. Le raccourci Cmd+Z n'a pas pu être simulé par les tests sous macOS : la commande « Annuler » de CKEditor l'a été. Un format restreint doit autoriser `<span class="visually-hidden">`.
- **Commande `npm start` sous Windows** : fonctionne avec Node 22.18+. Les variables d'environnement se définissent avec `set` (cmd) ou `$env:` (PowerShell).

## Suites possibles

1. ~~Analyse de plusieurs pages~~ : faite (plan du site, liens, liste ; rapport consolidé et éléments communs).
2. ~~Intégration Drupal~~ : faite (module `rgaa_check`, bouton CKEditor 5).
3. ~~Web Worker~~ : fait.
4. **Exploration plus profonde** du site (plusieurs niveaux de liens) et analyse programmée (par exemple chaque semaine) avec comparaison dans le temps.
5. **RGAA 5** dès sa publication officielle : le référentiel est un fichier de données régénérable (`scripts/build-referentiel.mjs`).
6. **Assistance par IA (facultative)** : suggestions d'alternatives d'images, uniquement avec le consentement explicite de l'utilisateur, en dehors des contrôles essentiels, et sans service payant imposé.
7. Historique partagé (serveur) avec authentification de l'école, si le besoin d'un suivi collectif se confirme.
