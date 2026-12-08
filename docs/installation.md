# Installation

## Prérequis

| Élément | Version | Remarque |
|---|---|---|
| Node.js | 22.18 ou plus récent (24 recommandé) | Le serveur exécute directement le TypeScript (« type stripping » natif de Node) : pas d'étape de compilation côté serveur |
| npm | 10 ou plus | Fourni avec Node.js |
| Chromium (Playwright) | 1.65 | Uniquement pour l'analyse d'URL (mode B) et les tests |
| Système | macOS, Linux ou Windows | Pour un hébergement : Linux (voir Docker plus bas) |

Développé et testé avec Node.js 26.13.1, npm 11.20.0, sous macOS.

## Sans installation

La version en ligne, https://raptor936-coder.github.io/rgaa-check/, permet l'analyse de code HTML et l'utilisation du bouton CKEditor sans rien installer. Installez l'outil pour disposer aussi de l'analyse d'URL et de l'analyse de site.

## Installation depuis GitHub

Le code source est publié sur [github.com/raptor936-coder/rgaa-check](https://github.com/raptor936-coder/rgaa-check).

```bash
git clone https://github.com/raptor936-coder/rgaa-check.git
```

```bash
cd rgaa-check && npm install
```

Navigateur utilisé par le serveur pour l'analyse d'URL :

```bash
npx playwright install chromium
```

Sous Linux, ajoutez les bibliothèques système nécessaires à Chromium :

```bash
npx playwright install --with-deps chromium
```

Pour les tests de bout en bout sur les trois moteurs (facultatif) :

```bash
npx playwright install firefox webkit
```

Compilation de l'interface :

```bash
npm run build
```

Vérification :

```bash
npm run typecheck && npm test
```

Lancement :

```bash
npm start
```

L'outil est alors disponible sur http://127.0.0.1:8787. Pour le relier à Drupal, installez le module [RGAA Check](https://www.drupal.org/project/rgaa_check) et indiquez l'adresse de l'outil dans ses réglages (le bouton CKEditor exige une adresse en HTTPS, sauf pour `localhost`).

## Installation avec Docker

Le `Dockerfile` construit l'interface, installe Chromium et lance le serveur avec un utilisateur sans privilèges.

> Le Dockerfile n'a **pas encore été testé** par l'auteur : validez-le sur votre serveur avant toute mise en service.

```bash
docker build -t rgaa-check .
```

```bash
docker run --rm -p 8787:8787 --init --ipc=host rgaa-check
```

`--init` arrête proprement les processus Chromium et `--ipc=host` évite les plantages de Chromium liés à la mémoire partagée.

## Version statique (sans serveur)

Pour publier votre propre version statique (GitHub Pages, ou tout hébergement de fichiers en HTTPS), compilez-la avec son adresse publique :

```bash
RGAA_PUBLIC_URL=https://exemple.github.io/rgaa-check/ npm run build:static
```

Publiez ensuite le contenu de `packages/web/dist`. Cette version ne propose ni l'analyse d'URL ni l'analyse de site, et tout site Drupal peut l'afficher (bouton CKEditor). Sans en-têtes HTTP, la politique de sécurité de la page d'analyse isolée est placée dans une balise `<meta>`, et l'isolement repose sur l'attribut `sandbox` de l'iframe.

## Mise derrière un reverse proxy (HTTPS)

En production, placez le service derrière un reverse proxy (nginx, Apache, Traefik), en HTTPS, et **réservez-le à votre réseau ou à des utilisateurs authentifiés** : l'analyse d'URL consomme des ressources serveur. Définissez `TRUST_PROXY=1` pour que l'adresse du client et le protocole (`X-Forwarded-*`) soient pris en compte (limitation de débit, en-têtes de sécurité).

Exemple nginx :

```nginx
location / {
  proxy_pass http://127.0.0.1:8787;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_read_timeout 90s;
}
```

Le nom d'hôte transmis (`Host`) doit être celui utilisé par les navigateurs : il sert à construire la politique de sécurité (CSP) de la page d'analyse isolée.

Pour autoriser un site Drupal à afficher l'outil (bouton CKEditor), ajoutez son adresse à `RGAA_DRUPAL_ORIGINS` (voir [Lancement et configuration](lancement.md)).
