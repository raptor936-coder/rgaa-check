# Lancement et configuration

## Production (un seul processus)

```bash
npm run build && npm start
```

Le serveur Fastify sert l'interface compilée (`packages/web/dist`) et l'API d'analyse d'URL sur http://127.0.0.1:8787. Il s'arrête proprement avec Ctrl+C (fermeture de Chromium et du proxy).

Contrôle de santé : `GET /api/health` → `{"ok":true,"name":"RGAA ESIEE-IT","version":"0.1.0"}`.

## Séance de test sur le réseau local

Pour faire essayer l'outil à quelques personnes avant son installation sur un serveur, un poste peut le servir aux autres postes du même réseau, le temps de la séance.

1. Compilez l'interface si ce n'est pas fait (`npm run build`), puis lancez l'outil en écoutant sur le réseau :

   ```bash
   HOST=0.0.0.0 npm start
   ```

2. Trouvez l'adresse du poste (macOS, Wi-Fi ou Ethernet principal) :

   ```bash
   ipconfig getifaddr en0
   ```

3. Les testeurs ouvrent `http://<cette adresse>:8787` dans leur navigateur. Si macOS demande d'accepter les connexions entrantes pour `node`, acceptez.
4. À la fin de la séance, arrêtez l'outil (Ctrl+C dans le Terminal).

Points d'attention :

- Pendant la séance, tout poste du réseau peut utiliser l'outil, y compris l'analyse d'URL. Les protections restent actives (adresses internes refusées, limites de débit et de volume), mais n'utilisez pas ce mode sur un réseau public et ne le laissez pas tourner.
- Le trafic est en `http` : les contenus collés ne quittent pas le navigateur du testeur, mais les adresses analysées circulent en clair sur le réseau.
- Chaque testeur garde ses analyses dans son propre navigateur.
- Le bouton CKEditor (module Drupal) n'est pas utilisable dans ce mode : il faut l'outil en HTTPS.
- L'outil fonctionne sur une adresse `http` autre que `localhost` (contexte « non sécurisé ») : `E2E_HOST=<adresse> npm run test:e2e` le vérifie.

## Séance de test avec des personnes extérieures (lien temporaire)

Pour des testeurs hors du réseau de l'école, un tunnel (par exemple Cloudflare Tunnel) donne à l'outil une adresse publique en `https://`, le temps de la séance. Vérifiez d'abord que la charte informatique de l'école l'autorise.

1. Lancez l'outil **sur l'adresse locale uniquement**, avec un mot de passe d'accès :

   ```bash
   HOST=127.0.0.1 TRUST_PROXY=1 RGAA_ACCESS_PASSWORD='<mot de passe long>' npm start
   ```

2. Dans un autre terminal, ouvrez le tunnel ; il affiche l'adresse publique (`https://….trycloudflare.com`) :

   ```bash
   cloudflared tunnel --url http://127.0.0.1:8787
   ```

   Autre possibilité, sans rien installer ni créer de compte : un tunnel SSH vers localhost.run, qui affiche une adresse en `https://….lhr.life`. Ce service n'envoie pas `X-Forwarded-Proto` : lancez alors l'outil avec `RGAA_FORCE_HTTPS=1` en plus. Son offre gratuite est ralentie quand le service est chargé, et son adresse change de temps en temps.

   ```bash
   ssh -T -o ServerAliveInterval=30 -R 80:127.0.0.1:8787 nokey@localhost.run
   ```

3. Envoyez l'adresse aux testeurs, et l'identifiant (`testeur`) avec le mot de passe par un autre canal.
4. À la fin de la séance, arrêtez le tunnel puis l'outil (Ctrl+C) : l'adresse cesse de fonctionner.

`HOST=127.0.0.1` est important : l'outil n'est alors joignable que par le tunnel, et `TRUST_PROXY=1` ne peut pas être détourné depuis le réseau local. Le bouton CKEditor peut être essayé dans ce mode (adresse HTTPS), à condition d'ajouter l'adresse du site Drupal à `RGAA_DRUPAL_ORIGINS`.

### Plusieurs testeurs derrière une même adresse IP

Dans les locaux d'une école, tous les postes sortent souvent sur Internet par la même adresse IP : les limites « par adresse IP » sont alors partagées par tout le monde. Pour une séance à plusieurs, relevez-les, par exemple :

```ini
RGAA_MAX_CONCURRENT=4
RGAA_MAX_QUEUE=16
RGAA_RATE_LIMIT=40
RGAA_DISCOVER_RATE_LIMIT=20
RGAA_JOBS_PER_IP=10
RGAA_ACCESS_MAX_FAILURES=60
```

`RGAA_MAX_CONCURRENT=4` suppose un serveur d'au moins 4 processeurs et 4 Go de mémoire (environ 200 Mo par analyse en cours).

## Développement

Deux terminaux :

```bash
npm run dev:server
```

```bash
npm run dev
```

Interface : http://127.0.0.1:5173 (les appels `/api` sont relayés vers le port 8787). Le mode A (HTML) fonctionne sans le serveur ; seul le mode B (URL) en a besoin.

## Variables d'environnement

| Variable | Défaut | Rôle |
|---|---|---|
| `HOST` | `127.0.0.1` | Adresse d'écoute (`0.0.0.0` dans Docker) |
| `PORT` | `8787` | Port d'écoute |
| `TRUST_PROXY` | (vide) | `1` derrière un reverse proxy |
| `LOG_LEVEL` | `info` | Niveau des journaux (`warn`, `error`…). Les journaux ne contiennent que le nom d'hôte des URL analysées |
| `RGAA_ALLOWED_PORTS` | `80,443` | Ports autorisés pour les pages analysées et leurs ressources |
| `RGAA_ALLOWED_PRIVATE_HOSTS` | (vide) | Hôtes privés exceptionnellement autorisés (ex. une préproduction interne), séparés par des virgules. **À n'utiliser qu'en connaissance de cause** |
| `RGAA_NAV_TIMEOUT_MS` | `20000` | Délai de chargement de la page |
| `RGAA_TOTAL_TIMEOUT_MS` | `45000` | Durée maximale d'une analyse d'URL |
| `RGAA_MAX_TOTAL_BYTES` | 15 Mo | Volume maximal téléchargé par analyse (page + ressources) |
| `RGAA_MAX_HTML_BYTES` | 5 Mo | Taille maximale du HTML rendu |
| `RGAA_MAX_CONCURRENT` | `2` | Analyses d'URL simultanées |
| `RGAA_MAX_QUEUE` | `6` | Analyses en attente au-delà desquelles le service répond « très sollicité » |
| `RGAA_RATE_LIMIT` | `10` | Analyses d'URL par minute et par adresse IP (hors analyse de site, couverte par son jeton) |
| `RGAA_DISCOVER_RATE_LIMIT` | `5` | Recherches de pages (analyse de site) par minute et par adresse IP |
| `RGAA_JOBS_PER_IP` | `3` | Analyses de site menées en même temps depuis une même adresse IP |
| `RGAA_DISCOVER_CACHE_MIN` | `60` | Minutes pendant lesquelles la liste des pages d'un site (plan, liens) est réutilisée ; `0` pour désactiver |
| `RGAA_SITE_MAX_PAGES` | `30` | Nombre maximal de pages d'une analyse de site (`0` : sans limite) |
| `RGAA_DRUPAL_ORIGINS` | (vide) | Sites Drupal autorisés à afficher l'outil (bouton CKEditor), séparés par des virgules, ex. `https://www.esiee-it.fr`. `*` : n'importe quel site (HTTP ou HTTPS), utile quand le module est installé librement. Vide : l'outil ne peut être affiché dans aucun autre site |
| `RGAA_FORCE_HTTPS` | (vide) | `1` quand l'outil est servi en HTTPS par un intermédiaire qui n'envoie pas `X-Forwarded-Proto` (certains tunnels) |
| `RGAA_ACCESS_PASSWORD` | (vide) | Mot de passe d'accès à tout l'outil (authentification du navigateur), 12 caractères au moins. Vide : pas de mot de passe. Après 20 essais erronés en 10 minutes, une adresse IP est bloquée temporairement |
| `RGAA_ACCESS_MAX_FAILURES` | `20` | Mots de passe erronés tolérés par adresse IP sur 10 minutes |
| `RGAA_ACCESS_USER` | `testeur` | Identifiant associé au mot de passe d'accès |
| `RGAA_USER_AGENT` | `… RGAA-ESIEE-IT/0.1 …` | Identifiant du navigateur d'analyse |
| `RGAA_STATIC_DIR` | `packages/web/dist` | Dossier de l'interface compilée |

## Tests

```bash
npm test
```

```bash
npm run test:e2e
```

Les tests e2e compilent l'interface et démarrent leur propre serveur sur le port 8790, ainsi qu'un petit site de test sur le port 8791 (analyse de site). Le rapport HTML est produit dans `playwright-report/`.

Test du module Drupal (nécessite un Drupal de test, voir le [README du module](../integrations/drupal/rgaa_check/README.md)) :

```bash
npm run test:drupal
```

Archive du module Drupal (`dist/rgaa_check.zip`) :

```bash
npm run package:drupal
```
