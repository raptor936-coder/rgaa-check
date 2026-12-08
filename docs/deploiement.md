# Mise à disposition sur le réseau de l'école

Ce guide décrit comment rendre l'outil accessible aux équipes. Il complète [l'installation](installation.md). Aucune de ces étapes n'a encore été réalisée.

## 1. Ce qu'il faut décider ou obtenir

| Élément | Exemple | Qui |
|---|---|---|
| Un serveur Linux interne (machine virtuelle suffisante : 2 processeurs, 2 Go de mémoire, 5 Go de disque) | VM Debian 12 ou Ubuntu 24.04 | Service informatique |
| Un nom d'hôte | `rgaa.esiee-it.fr` ou `rgaa.intra.esiee-it.fr` | Service informatique |
| Un certificat HTTPS | Let's Encrypt, ou le certificat interne de l'école | Service informatique |
| Une restriction d'accès | réseau interne ou VPN uniquement, ou authentification unique (SSO) de l'école devant le service | Service informatique / RSSI |
| Les sites Drupal autorisés à afficher l'outil (bouton CKEditor) | `https://www.esiee-it.fr`, `https://preprod.esiee-it.fr` | Équipe web |

Pourquoi restreindre l'accès : l'analyse d'URL fait charger des pages par le serveur. Elle est protégée contre l'accès au réseau interne (SSRF), limitée en débit et en volume, mais elle consomme des ressources. Le mode HTML et le bouton CKEditor ne transmettent aucun contenu au serveur.

## 2. Option A : machine virtuelle avec Node.js (la plus simple à maintenir)

Sur le serveur, en tant qu'administrateur :

```bash
sudo apt-get update && sudo apt-get install -y git curl nginx
```

Node.js 24 (paquet officiel NodeSource, ou gestionnaire de versions de l'école) :

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash - && sudo apt-get install -y nodejs
```

Utilisateur dédié, sans privilèges :

```bash
sudo useradd --system --create-home --home-dir /opt/rgaa rgaa
```

Récupération et compilation de l'outil (en tant que `rgaa`) :

```bash
sudo -u rgaa git clone <adresse-du-dépôt> /opt/rgaa/app
```

```bash
cd /opt/rgaa/app && sudo -u rgaa npm ci && sudo -u rgaa npm run build
```

Chromium et ses bibliothèques système (analyse d'URL) :

```bash
cd /opt/rgaa/app && sudo npx playwright install-deps chromium && sudo -u rgaa npx playwright install --only-shell chromium
```

Service `systemd` (`/etc/systemd/system/rgaa.service`) :

```ini
[Unit]
Description=RGAA ESIEE-IT
After=network.target

[Service]
User=rgaa
WorkingDirectory=/opt/rgaa/app
Environment=HOST=127.0.0.1
Environment=PORT=8787
Environment=TRUST_PROXY=1
Environment=LOG_LEVEL=info
Environment=RGAA_DRUPAL_ORIGINS=https://www.esiee-it.fr
ExecStart=/usr/bin/node packages/server/src/index.ts
Restart=on-failure
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/opt/rgaa /tmp
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now rgaa
```

Vérification :

```bash
curl -s http://127.0.0.1:8787/api/health
```

Réponse attendue : `{"ok":true,"name":"RGAA ESIEE-IT","version":"0.1.0"}`.

Ensuite, configurez le reverse proxy HTTPS (section 4).

## 3. Option B : Docker

Si l'école héberge déjà des conteneurs :

```bash
docker build -t rgaa-esiee-it .
```

```bash
docker run -d --name rgaa --restart unless-stopped --init --ipc=host -p 127.0.0.1:8787:8787 -e TRUST_PROXY=1 -e RGAA_DRUPAL_ORIGINS=https://www.esiee-it.fr rgaa-esiee-it
```

Le `Dockerfile` n'a pas encore été testé : sa première construction sur le serveur sert de validation. Le conteneur publie un contrôle de santé (`HEALTHCHECK`) sur `/api/health`.

## 4. Reverse proxy HTTPS (nginx)

`/etc/nginx/sites-available/rgaa` :

```nginx
server {
  listen 443 ssl;
  server_name rgaa.esiee-it.fr;
  ssl_certificate     /etc/ssl/certs/rgaa.esiee-it.fr.pem;
  ssl_certificate_key /etc/ssl/private/rgaa.esiee-it.fr.key;

  # Accès réservé au réseau de l'école (à adapter), ou authentification unique en amont.
  allow 10.0.0.0/8;
  deny all;

  client_max_body_size 64k;
  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 90s;
  }
}
server {
  listen 80;
  server_name rgaa.esiee-it.fr;
  return 301 https://$host$request_uri;
}
```

```bash
sudo ln -s /etc/nginx/sites-available/rgaa /etc/nginx/sites-enabled/ && sudo nginx -t && sudo systemctl reload nginx
```

Remarques :

- Si le bouton CKEditor doit fonctionner hors du réseau interne (rédacteurs en télétravail sans VPN), la restriction par adresse IP l'empêchera. Préférez alors l'authentification unique de l'école.
- Le nom d'hôte transmis (`Host`) doit être celui que voient les navigateurs : il sert à la politique de sécurité de la page d'analyse isolée.

## 5. Brancher Drupal (bouton CKEditor)

1. Sur l'outil : `RGAA_DRUPAL_ORIGINS` contient l'adresse du ou des sites Drupal (voir ci-dessus), puis redémarrez le service.
2. Dans Drupal : installez le module `integrations/drupal/rgaa_check` (archive : `npm run package:drupal`). Renseignez l'adresse de l'outil, puis ajoutez le bouton aux formats de texte. Le [README du module](../integrations/drupal/rgaa_check/README.md) détaille ces étapes.
3. Commencez par la **préproduction**, puis passez en production après validation.

## 6. Mises à jour

```bash
cd /opt/rgaa/app && sudo -u rgaa git pull && sudo -u rgaa npm ci && sudo -u rgaa npm run build && sudo systemctl restart rgaa
```

Après une mise à jour de Playwright, réinstallez Chromium (commande de la section 2). Les historiques des utilisateurs sont conservés : ils sont stockés dans leurs navigateurs.

## 7. Liste de contrôle avant ouverture

- [ ] `https://rgaa.esiee-it.fr/api/health` répond `ok` depuis le réseau interne, et l'outil est inaccessible depuis l'extérieur (ou derrière le SSO).
- [ ] Mode HTML : « Charger un exemple », puis « Analyser » donne des résultats en quelques secondes.
- [ ] Mode URL : une page publique du site s'analyse, et `http://127.0.0.1/` est refusée.
- [ ] Analyse de site : le plan du site `https://www.esiee-it.fr/sitemap.xml` est trouvé.
- [ ] Bouton CKEditor en préproduction : le contenu est analysé, et le code corrigé revient dans l'éditeur.
- [ ] Les journaux (`journalctl -u rgaa`) ne contiennent que des noms d'hôtes, aucun contenu.
