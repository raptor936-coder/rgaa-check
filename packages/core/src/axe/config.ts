// Paramétrage d'axe-core : règles désactivées selon le périmètre, thématiques, recommandations.
import type { Scope, Severity, Theme } from '../types.ts';

/** Règles qui n'ont pas de sens pour un fragment intégré dans une page Drupal. */
const FRAGMENT_DISABLED = [
  'region',
  'landmark-one-main',
  'page-has-heading-one',
  'document-title',
  'html-has-lang',
  'html-lang-valid',
  'html-xml-lang-mismatch',
  'bypass',
  'meta-viewport',
  'meta-viewport-large',
  'landmark-no-duplicate-main',
  'landmark-no-duplicate-banner',
  'landmark-no-duplicate-contentinfo',
];

/** Règles toujours désactivées : remplacées par une règle RGAA Check plus précise, ou hors RGAA 4.1.2. */
const ALWAYS_DISABLED = [
  'heading-order', // remplacée par esiee-titres-hierarchie (avec position et correction)
  'frame-tested', // les contenus des iframes ne sont jamais chargés (sécurité)
  'target-size', // WCAG 2.2, hors RGAA 4.1.2
  'color-contrast-enhanced', // niveau AAA
  'meta-refresh', // les <meta http-equiv> sont neutralisés : contrôle fait par esiee-meta-refresh
  'meta-refresh-no-exceptions',
  'duplicate-id', // obsolète dans axe : remplacée par esiee-id-duplique
  'duplicate-id-active',
  'duplicate-id-aria',
];

export function disabledRules(scope: Scope): string[] {
  return scope === 'fragment' ? [...ALWAYS_DISABLED, ...FRAGMENT_DISABLED] : [...ALWAYS_DISABLED];
}

/** Critères RGAA pour les règles axe qui n'ont pas d'étiquette RGAA. */
export const AXE_CRITERIA_FALLBACK: Record<string, string[]> = {
  'empty-heading': ['9.1'],
  'empty-table-header': ['5.6'],
  'image-redundant-alt': ['1.3'],
  'label-title-only': ['11.2'],
  'page-has-heading-one': ['9.1'],
  'landmark-one-main': ['12.6'],
  'landmark-unique': ['12.6'],
  'landmark-no-duplicate-main': ['12.6'],
  'scope-attr-valid': ['5.7'],
  tabindex: ['12.8'],
  accesskeys: ['12.10'],
  'aria-allowed-role': ['7.1'],
  'aria-dialog-name': ['7.1'],
  'aria-text': ['7.1'],
  'aria-treeitem-name': ['7.1'],
  'presentation-role-conflict': ['7.1'],
  'identical-links-same-purpose': ['6.1'],
  'summary-name': ['7.1'],
  'aria-tooltip-name': ['7.1'],
  'avoid-inline-spacing': ['10.12'],
};

const PREFIX_THEMES: [RegExp, Theme][] = [
  [/^(image|svg|area|role-img|input-image|object-alt|server-side-image-map)/, 'images'],
  [/^color-contrast|^link-in-text-block/, 'couleurs'],
  [/^(link|identical-links)/, 'liens'],
  [/^(list|listitem|definition-list|dlitem)/, 'listes'],
  [/^(table|td-|th-|scope|empty-table-header|layout-table)/, 'tableaux'],
  [/^(label|select-name|input-button|autocomplete|form-field|aria-input-field|aria-toggle-field)/, 'formulaires'],
  [/^(video|audio|frame|object|no-autoplay|blink|marquee)/, 'medias'],
  [/^(heading|empty-heading|p-as-heading|page-has|landmark|region|document-title|html-|valid-lang|duplicate-id)/, 'structure'],
  [/^(meta-viewport|avoid-inline-spacing|css-orientation)/, 'presentation'],
];

export function axeTheme(ruleId: string, criteriaTheme: Theme | undefined): Theme {
  if (criteriaTheme) return criteriaTheme;
  for (const [re, t] of PREFIX_THEMES) if (re.test(ruleId)) return t;
  return 'navigation';
}

export function axeSeverity(impact: string | null | undefined): Severity {
  switch (impact) {
    case 'critical':
      return 'critique';
    case 'serious':
      return 'majeure';
    case 'minor':
      return 'mineure';
    default:
      return 'moderee';
  }
}

/** Recommandations rédigées pour les équipes éditoriales (règles les plus fréquentes). */
export const AXE_RECOMMENDATIONS: Record<string, string> = {
  'image-alt':
    "Ajoutez un attribut alt. Si l'image apporte une information, décrivez cette information en quelques mots (sans « image de »). Si elle est purement décorative, utilisez alt=\"\". Dans Drupal, renseignez le champ « Texte alternatif » du média ou de l'image.",
  'role-img-alt': "Donnez un nom accessible (aria-label ou aria-labelledby) à l'élément role=\"img\", ou masquez-le s'il est décoratif.",
  'svg-img-alt': 'Ajoutez un élément <title> ou un attribut aria-label au SVG porteur d’information.',
  'link-name':
    "Le lien doit avoir un intitulé : du texte visible, ou une alternative sur l'image qu'il contient. Si le lien ne contient qu'une icône, ajoutez un texte visuellement masqué (classe visually-hidden).",
  'button-name': "Le bouton doit avoir un intitulé : texte visible, ou texte visuellement masqué s'il ne contient qu'une icône.",
  label:
    "Associez chaque champ à une étiquette visible : <label for=\"identifiant-du-champ\">…</label>. Le texte indicatif (placeholder) ne remplace pas une étiquette.",
  'select-name': 'Associez la liste déroulante à une étiquette <label for="…">.',
  'color-contrast':
    "Augmentez le contraste entre le texte et son arrière-plan : 4,5:1 au minimum pour un texte courant, 3:1 pour un texte de grande taille (24 px, ou 18,5 px en gras). Ne modifiez pas une couleur de l'identité ESIEE-IT sans validation de la communication.",
  list: 'Une liste <ul> ou <ol> ne doit contenir que des éléments <li> (ou <script>/<template>).',
  listitem: 'Un élément <li> doit être placé dans une liste <ul> ou <ol>.',
  'definition-list': 'Une liste de définitions <dl> ne doit contenir que des groupes <dt>/<dd>.',
  dlitem: 'Les éléments <dt> et <dd> doivent être placés dans une liste <dl>.',
  'frame-title': "Donnez à l'iframe un attribut title qui décrit son contenu (ex. « Vidéo : présentation du campus »).",
  'empty-heading': 'Supprimez le titre vide ou ajoutez-lui un texte : un titre vide est annoncé par les lecteurs d’écran.',
  'td-headers-attr': "Vérifiez que l'attribut headers de chaque cellule fait référence à des en-têtes du même tableau.",
  'th-has-data-cells': 'Chaque en-tête <th> doit se rapporter à des cellules de données.',
  'aria-allowed-attr': "Retirez l'attribut ARIA non autorisé pour ce rôle : privilégiez le HTML natif.",
  'aria-valid-attr-value': "Corrigez la valeur de l'attribut ARIA (référence vers un identifiant existant, valeur autorisée).",
  'aria-hidden-focus': "Un élément masqué aux technologies d'assistance (aria-hidden=\"true\") ne doit pas contenir d'élément focalisable.",
  'nested-interactive': "N'imbriquez pas d'éléments interactifs (ex. un bouton dans un lien).",
  tabindex: 'Évitez tabindex supérieur à 0 : il perturbe l’ordre de tabulation naturel.',
  'valid-lang': 'Utilisez un code de langue valide (ex. lang="en" pour un passage en anglais).',
  'image-redundant-alt': "L'alternative de l'image répète le texte voisin : utilisez alt=\"\" si l'image n'apporte rien de plus.",
};
