# Règles de correction

## Principes

1. **Le code d'origine n'est jamais modifié** : les corrections acceptées produisent une version corrigée, à côté.
2. **Une correction = un patch minimal** : seule la plage de texte concernée est remplacée (un attribut ajouté, une balise renommée). Indentation, classes, styles en ligne, attributs `data-*`, liens et `<drupal-media>` sont préservés. Un **contrôle de préservation** le vérifie après chaque correction.
3. **Rien n'est appliqué sans accord** : chaque correction est acceptée ou ignorée individuellement.
4. **Aucun texte n'est inventé** : les alternatives d'images, intitulés de liens, titres de cadres et légendes de tableaux sont saisis par l'utilisateur. Une **suggestion** n'est proposée que si elle provient du contenu lui-même (ex. le `title` existant d'une image, le titre de section qui précède un lien « En savoir plus »).
5. **Les couleurs de la charte** ESIEE-IT (#2456A6, #3979C9, #EEF4FC, #DCE7F5, #5b5b5b, #FFFFFF) sont signalées « validation requise ».
6. Les textes saisis sont **échappés** avant insertion : impossible d'injecter du HTML par ce biais.

## Types de correction

| Type | Signification | Exemples |
|---|---|---|
| **Sûre** | Applicable sans risque de changer le sens | `scope="col"` / `scope="row"` sur des en-têtes de tableau |
| **À valider** | Modification probable, à confirmer par l'auteur | `alt=""` pour une image décorative, paragraphes « - … » transformés en liste, niveau de titre corrigé, couleur de texte assombrie |
| **Éditoriale** | Nécessite un texte saisi par l'auteur | Alternative d'image, intitulé de lien ou de bouton, titre d'iframe, légende de tableau |

## Corrections proposées

| Problème | Critère | Correction | Type |
|---|---|---|---|
| Image sans attribut `alt` | 1.1 | Saisir l'alternative **ou** déclarer l'image décorative (`alt=""`) | Éditoriale / à valider |
| Image décorative avec `title` | 1.2 | Supprimer le `title`, ou reprendre le `title` dans `alt` si l'image est informative | À valider |
| SVG sans alternative | 1.1 | `aria-label` saisi, ou `aria-hidden="true"` si décoratif | Éditoriale / à valider |
| Lien image sans alternative | 6.2 | Saisir l'alternative de l'image | Éditoriale |
| Lien ou bouton sans intitulé | 6.2 / 11.9 | Texte **visuellement masqué** (`<span class="visually-hidden">`) saisi | Éditoriale |
| Lien ambigu (« En savoir plus ») | 6.1 | Complément visuellement masqué, suggestion tirée du titre précédent | Éditoriale |
| Lien vers une nouvelle fenêtre non signalé | 6.1 | « (nouvelle fenêtre) » ajouté à l'`aria-label` ou en texte masqué | À valider |
| Iframe sans titre | 2.1 | Saisir le `title` | Éditoriale |
| Contraste insuffisant | 3.2 | Couleur la plus proche qui atteint 4,5:1 (ou 3:1 pour les grands textes), même teinte, en éclaircissant ou en assombrissant selon le plus petit changement. Couleur du texte **ou** du fond, au choix | À valider |
| Paragraphes « - … » / « 1. … » | 9.3 | Transformation en `<ul>` / `<ol>` | À valider |
| Puce seule dans son propre paragraphe (`<p>✓</p>`) au-dessus de chaque élément | 9.3 | Paragraphes de puce supprimés, paragraphes de texte transformés en `<li>` (attributs conservés) | À valider |
| `<li>` hors liste | 9.3 | Regroupement dans `<ul>` | À valider |
| Saut de niveau de titre | 9.1 | Renommer la balise (ex. `<h4>` → `<h3>`) | À valider |
| `<h1>` dans un fragment | 9.1 | `<h1>` → `<h2>` | À valider |
| Paragraphe en gras utilisé comme titre | 9.1 | Transformation en titre du niveau attendu | À valider |
| Tableau de données sans en-têtes | 5.6 / 5.3 | Première ligne en `<th scope="col">` | À valider |
| Tableau sans titre | 5.4 | `<caption>` saisie | Éditoriale |
| `<th>` sans `scope` | 5.7 | `scope` ajouté | Sûre |

**Symbole seul** (`✓`, `★`, flèche…) : axe-core ne calcule pas le contraste d'un symbole et le signale « à vérifier ». L'outil remplace ce message générique par une fiche dédiée, de gravité mineure. Si ce symbole sert de puce dans une fausse liste, la fiche est retirée : la correction de la liste le supprime.

Les autres anomalies (champ sans étiquette, titre vide, média sans sous-titres, lecture automatique, focus masqué, contenu de script, etc.) donnent une **recommandation** sans correction automatique : leur correction dépend du contexte ou dépasse le contenu éditorial (thème, module Drupal).

## Classe `visually-hidden`

Les textes visuellement masqués utilisent la classe `visually-hidden`, que Drupal fournit en standard (module System) et que Bootstrap 5 définit aussi. Si le thème du site ne la charge pas, ajoutez :

```css
.visually-hidden {
  position: absolute !important; width: 1px !important; height: 1px !important;
  padding: 0 !important; margin: -1px !important; overflow: hidden !important;
  clip: rect(0, 0, 0, 0) !important; white-space: nowrap !important; border: 0 !important;
}
```

Vérifiez aussi que le format de texte CKEditor conserve l'élément `<span class="visually-hidden">` : la liste des balises et classes autorisées du format doit l'inclure, sinon Drupal le supprimera à l'enregistrement.
