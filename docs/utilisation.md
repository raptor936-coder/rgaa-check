# Guide d'utilisation

## 1. Analyser un contenu Drupal (mode HTML)

1. Dans Drupal, ouvrez le contenu en modification. Dans CKEditor 5, cliquez sur **Source**, sélectionnez tout (Ctrl+A), puis copiez (Ctrl+C).
2. Dans l'outil, ouvrez **Analyser du HTML** et collez le code dans l'éditeur. Vous pouvez aussi **charger un fichier HTML** (2 Mo au maximum, encodé en UTF-8).
3. Choisissez le **type de contenu** :
   - **Fragment de contenu Drupal** (détecté automatiquement) : le corps de texte est placé sous le titre `<h1>` de la page Drupal. Les critères qui portent sur la page entière (titre de la page, langue, structure globale) sont alors « non applicables ».
   - **Page HTML complète** : document avec `<html>`, `<head>` et `<body>`.
4. Facultatif : sous **Couleurs du thème**, indiquez la couleur du texte et du fond par défaut du thème. Elles servent à calculer les contrastes des textes qui n'ont pas de couleur explicite.
5. Cliquez sur **Analyser le HTML**. L'analyse prend en général une à deux secondes. Le code reste sur votre poste.

## 2. Analyser une page publiée (mode URL)

Ouvrez **Analyser une URL**, saisissez l'adresse complète (`https://…`) puis lancez l'analyse. La page est chargée par un navigateur sur le serveur, avec JavaScript, dans son état initial.

Seules les **pages publiques** peuvent être analysées. Sont refusées : les adresses internes ou privées, les ports inhabituels, les pages protégées par mot de passe et les contenus qui ne sont pas du HTML. Les corrections proposées portent alors sur le HTML rendu : reportez-les dans CKEditor.

## 3. Analyser plusieurs pages d'un site

Ouvrez **Analyser un site** et choisissez comment trouver les pages :

- **Plan du site** : saisissez l'adresse du site (le plan `sitemap.xml` et ceux annoncés dans `robots.txt` sont lus) ou celle du plan lui-même ;
- **Liens d'une page** : la page indiquée et les pages du même site vers lesquelles elle pointe (menu, liens du contenu) ;
- **Liste d'adresses** : une adresse par ligne.

Indiquez le nombre maximal de pages, puis cliquez sur **Rechercher les pages**. Les documents (PDF…), les pages de connexion et d'administration et les autres sites sont écartés. Décochez les pages inutiles, puis lancez l'analyse.

Les pages sont analysées deux à la fois (quelques secondes chacune). Vous pouvez changer d'écran, mais gardez l'onglet ouvert. Vous pouvez aussi **arrêter** l'analyse, puis la **reprendre** plus tard depuis l'historique.

Le rapport consolidé présente :

- les **problèmes les plus répandus**, avec le nombre de pages concernées ;
- les **éléments communs à plusieurs pages** : même problème et même code sur au moins la moitié des pages. Ils viennent probablement du thème, du menu ou du pied de page, et **une seule correction dans Drupal les règle partout** ;
- le résultat de chaque page, avec un lien vers son analyse détaillée (et ses corrections) ;
- l'état des 106 critères sur l'ensemble des pages.

Il s'exporte en HTML (imprimable en PDF) et en JSON.

## 4. Vérifier depuis CKEditor (Drupal)

Si le module Drupal `rgaa_check` est installé, le bouton **Vérifier l'accessibilité** de la barre d'outils de CKEditor ouvre l'outil sur le contenu en cours de rédaction :

1. acceptez les corrections utiles ;
2. dans l'onglet **Correction**, cliquez sur **Renvoyer le code corrigé dans CKEditor** et confirmez ;
3. enregistrez le contenu dans Drupal. Le remplacement peut être annulé avec Ctrl+Z.

Le contenu reste dans votre navigateur : il n'est envoyé à aucun serveur.

## 5. Lire les résultats

- **Synthèse** : nombre de non-conformités, de vérifications manuelles, de contrôles réussis et de critères non vérifiables automatiquement. Elle donne aussi la répartition par thématique et un **score indicatif interne**, qui **n'est pas un taux de conformité**.
- **Résultats** : une fiche par anomalie. Les anomalies identiques sont regroupées, trois sont affichées puis « Afficher les N autres ». Vous pouvez filtrer par gravité, thématique, statut ou critère RGAA.
  - **Non-conformité** : erreur détectée avec certitude ou forte probabilité.
  - **À vérifier** : l'outil a repéré un point qu'un humain doit juger (pertinence d'une alternative, d'un intitulé de lien…).
- **Critères RGAA** : statut de chacun des 106 critères (non conforme, à vérifier, non testable automatiquement, réussi, non applicable).
- **Code et aperçu** : le code avec la zone concernée surlignée (bouton « Voir dans le code » sur chaque fiche) et un aperçu visuel sans aucun script.

Chaque fiche indique le niveau de **confiance** de la détection (élevée, moyenne, faible) et le contrôle d'origine (axe-core ou règle RGAA Check).

## 6. Corriger

1. Sur une fiche, cliquez sur **Voir le détail et les corrections**.
2. Selon le type de correction :
   - **Sûre** : s'applique telle quelle (ex. ajouter `scope="col"` à un en-tête de tableau).
   - **À valider** : modification probable mais à confirmer (ex. transformer des paragraphes « - … » en liste).
   - **Éditoriale** : vous devez saisir le texte (ex. alternative d'une image). L'outil peut proposer une **suggestion** issue du contenu, sans jamais inventer.
3. Cliquez sur **Accepter cette correction**, ou sur **Ignorer** si le point ne s'applique pas.
4. L'onglet **Correction** montre le diff entre l'original et la version corrigée. Il donne aussi le **contrôle de préservation** (classes, styles, liens, `data-*`, `<drupal-media>`) et la liste des corrections appliquées.
5. **Copier le HTML corrigé** puis recollez-le dans CKEditor (mode Source). Vous pouvez aussi le télécharger.
6. **Relancer l'analyse sur le code corrigé** compare l'avant et l'après. Le code corrigé n'est pas garanti conforme pour autant.

Les couleurs de la charte ESIEE-IT (#2456A6, #3979C9…) sont signalées par un badge « validation requise » : ne les modifiez qu'avec l'accord du service communication.

## 7. Exporter

Dans l'onglet **Rapport et exports** :

- **Rapport HTML** : fichier autonome et accessible, à transmettre ou archiver ;
- **PDF** : ouvre la boîte d'impression, puis choisissez « Enregistrer au format PDF » ;
- **JSON** : données complètes (analyse, décisions, code original et corrigé), pour un traitement ultérieur.

## 8. Historique

Les analyses sont enregistrées **dans ce navigateur, sur ce poste** (IndexedDB). Elles ne sont ni synchronisées ni envoyées à un serveur. L'écran **Historique** permet de les rouvrir ou de les supprimer, une à une ou en totalité (action irréversible, confirmation demandée). Les analyses de sites y apparaissent à part : supprimer une analyse de site supprime aussi les analyses de ses pages. Vider les données du navigateur efface aussi l'historique.

## Bonnes pratiques

- Analysez le contenu **avant publication**, puis la page publiée (mode URL), pour voir le contenu dans son thème.
- Traitez d'abord les non-conformités **critiques** et **majeures**.
- Les vérifications manuelles ne sont pas optionnelles : elles couvrent la majorité des critères RGAA.
