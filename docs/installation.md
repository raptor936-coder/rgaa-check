# Installation

## Prérequis

| Élément | Version | Remarque |
|---|---|---|
| Node.js | 22.18 ou plus récent (24 recommandé) | Le serveur exécute directement le TypeScript (« type stripping » natif de Node) : pas d'étape de compilation côté serveur |
| npm | 10 ou plus | Fourni avec Node.js |
| Chromium (Playwright) | 1.65 | Uniquement pour l'analyse d'URL (mode B) et les tests |
| Système | macOS, Linux ou Windows | Pour un hébergement : Linux (voir Docker plus bas) |

Développé et testé avec Node.js 26.13.1, npm 11.20.0, sous macOS.

## Installation locale

```bash
git clone <adresse-du-dépôt> rgaa-esiee-it
```

```bash
cd rgaa-esiee-it && npm install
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

## Installation avec Docker (hébergement interne)

Le `Dockerfile` construit l'interface, installe Chromium et lance le serveur avec un utilisateur sans privilèges.

> Le Dockerfile n'a **pas pu être testé** sur le poste de développement (Docker n'y est pas installé). Faites-le valider sur le serveur cible avant toute mise en service.

```bash
docker build -t rgaa-esiee-it .
```

```bash
docker run --rm -p 8787:8787 --init --ipc=host rgaa-esiee-it
```

`--init` arrête proprement les processus Chromium et `--ipc=host` évite les plantages de Chromium liés à la mémoire partagée.

## Mise derrière un reverse proxy (HTTPS)

En production, placez le service derrière le reverse proxy de l'école (nginx, Apache, Traefik), en HTTPS, et **réservez-le au réseau interne ou à des utilisateurs authentifiés** : l'analyse d'URL consomme des ressources serveur. Définissez `TRUST_PROXY=1` pour que l'adresse du client et le protocole (`X-Forwarded-*`) soient pris en compte (limitation de débit, en-têtes de sécurité).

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

Aucun déploiement public n'a été effectué : le choix de l'hébergement et sa mise en ligne restent à décider.
