# RGAA Check (module Drupal)

*English version: [README.md](README.md).*

Ajoute à CKEditor 5 un bouton **« Vérifier l'accessibilité »**. Le bouton ouvre l'outil RGAA dans une fenêtre, sur le contenu en cours de rédaction. Après les corrections, le code corrigé peut être renvoyé dans l'éditeur.

- Compatible Drupal 10.3 et 11. Testé avec Drupal 11.4.14 (PHP 8.5), sous Chromium et Firefox.
- **Outil d'analyse requis** : la version en ligne, prête à l'emploi, `https://raptor936-coder.github.io/rgaa-check` (site statique hébergé sur GitHub Pages, l'analyse se fait dans le navigateur du rédacteur), ou votre propre installation (Node.js), qui permet aussi l'analyse d'URL et de site. Code source et installation : [github.com/raptor936-coder/rgaa-check](https://github.com/raptor936-coder/rgaa-check) (AGPL-3.0 ou ultérieure).
- Aucune dépendance et aucune étape de compilation : le plugin utilise les paquets CKEditor 5 fournis par Drupal.
- **Confidentialité** : l'analyse se fait dans le navigateur du rédacteur. Le contenu passe de la page Drupal à l'outil par `postMessage`, sans être envoyé à aucun serveur.

## Fonctionnement

1. Le rédacteur clique sur **Vérifier l'accessibilité** dans la barre d'outils de CKEditor.
2. Une fenêtre modale affiche l'outil (adresse configurée), qui reçoit le contenu de l'éditeur. L'outil l'analyse comme un corps de texte Drupal (fragment) et affiche les résultats.
3. Le rédacteur accepte les corrections utiles. Dans l'onglet **Correction**, il clique sur **Renvoyer le code corrigé dans CKEditor**.
4. Drupal demande confirmation, puis remplace le contenu de l'éditeur. Ce remplacement est une seule étape, annulable avec **Ctrl+Z** (Cmd+Z sur Mac). Il faut ensuite enregistrer le contenu.

Sécurité des échanges :

- Confiance : la page de l'outil s'exécute dans le navigateur des rédacteurs et reçoit le contenu qu'ils rédigent. En réglant l'adresse de l'outil, le propriétaire du site fait confiance à tout ce que cette origine publie, aujourd'hui et lors des mises à jour futures. Avec la version en ligne, c'est faire confiance à son site GitHub Pages ; pour garder la maîtrise complète, hébergez votre propre installation (ou une copie de la version statique) et indiquez son adresse.
- Si le site envoie un en-tête Content-Security-Policy, l'origine de l'outil doit être autorisée dans `frame-src` (ou `child-src`), sinon la fenêtre reste vide.
- Drupal n'accepte que les messages de sa propre fenêtre d'outil, venant de l'adresse configurée.
- L'outil n'accepte que les messages de la page qui l'affiche, et seulement si son adresse figure dans `RGAA_DRUPAL_ORIGINS` (tous les sites pour la version en ligne).
- L'outil ne peut être affiché que dans les sites listés (en-tête CSP `frame-ancestors`), ou dans n'importe quel site avec `*`. Dans ce cas, un site quelconque peut afficher l'outil, lui envoyer un contenu et recevoir le code corrigé si le rédacteur clique sur « Renvoyer » : rien d'autre ne lui est transmis (l'historique de l'outil n'est pas partagé avec le site). C'est le cas de la version en ligne.

## Installation

1. Copiez le dossier `rgaa_check` dans `web/modules/custom/` (ou installez l'archive `rgaa_check.zip` produite par `npm run package:drupal`).
2. Activez le module : **Extensions**, ou `drush en rgaa_check`.
3. Ouvrez **Configuration > Rédaction de contenu > RGAA Check** (`/admin/config/content/rgaa-check`) :
   - **Adresse de l'outil** : `https://raptor936-coder.github.io/rgaa-check` pour la version en ligne, ou l'adresse de votre installation, par exemple `https://rgaa.example.org`. HTTPS est obligatoire, sauf pour `localhost`.
   - **Couleurs du thème** (facultatif) : couleur du texte et du fond par défaut du thème. Elles servent à calculer les contrastes.
4. Ouvrez **Configuration > Rédaction de contenu > Formats de texte et éditeurs**. Pour chaque format concerné (Basic HTML, Full HTML…), faites glisser le bouton **Vérifier l'accessibilité** dans la barre d'outils active, puis enregistrez.
5. Avec votre propre installation seulement (la version en ligne accepte tous les sites), autorisez ce site Drupal côté outil. Sur le serveur de l'outil, définissez la variable `RGAA_DRUPAL_ORIGINS` avec l'adresse exacte du site (schéma et nom, sans chemin), par exemple :

   ```bash
   RGAA_DRUPAL_ORIGINS=https://www.example.org,https://recette.example.org
   ```

   Redémarrez ensuite l'outil. Pour accepter n'importe quel site Drupal (module installé librement, adresses inconnues à l'avance), utilisez `RGAA_DRUPAL_ORIGINS=*`.

Permission : **Configurer RGAA Check** (`administer rgaa_check`) pour la page de réglages. Le bouton est disponible pour toute personne qui peut utiliser le format de texte.

## Points d'attention

- **Texte visuellement masqué** : certaines corrections ajoutent `<span class="visually-hidden">…</span>`, par exemple pour compléter un lien « En savoir plus ». Dans un format restreint (Basic HTML), ajoutez `<span class="visually-hidden">` aux **balises HTML modifiables manuellement** (réglages du plugin « Modification de la source »). Sinon, CKEditor le retirera.
- **Politique de sécurité du site Drupal** : si le site utilise un module de CSP (Content-Security-Policy), ajoutez l'adresse de l'outil à `frame-src`.
- **Barre d'outils pleine** : le bouton peut se retrouver dans le menu « Montrer plus d'éléments » (⋮) de CKEditor.
- Taille maximale du contenu vérifié : 2 Mo.

## Tests

`integrations/drupal/test/` contient un test Playwright :

- parcours complet : saisie, analyse, correction, renvoi dans CKEditor, annulation ;
- page de réglages : validation des adresses et des couleurs ;
- présence du bouton dans la configuration de la barre d'outils.

Il s'exécute contre un Drupal de test où le module est activé et le bouton ajouté au format « Full HTML ». L'outil doit tourner sur `http://127.0.0.1:8792` avec `RGAA_DRUPAL_ORIGINS=http://127.0.0.1:8888`.

```bash
DRUPAL_URL=http://127.0.0.1:8888 DRUPAL_PASS=… npx playwright test -c integrations/drupal/test/playwright.config.ts
```

## Mainteneurs

- Toufic Toufic - [toufic](https://www.drupal.org/u/toufic)

Organisation qui soutient le projet :

- [ESIEE-IT](https://www.esiee-it.fr) - développement et maintenance
