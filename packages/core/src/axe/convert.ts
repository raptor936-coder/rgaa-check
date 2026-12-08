// Conversion des résultats bruts d'axe-core en constats rattachés au RGAA et au code source.
import type { Finding, Fix, RuleResult, RunnerNode, RunnerOutput, RunnerRule, Theme } from '../types.ts';
import type { ParsedSource, El } from '../html/parse.ts';
import { childElements, getAttr, isElement, nearestLoc, nodeIndex, snippetOf, attrLoc, textContent } from '../html/parse.ts';
import { getCriterion, parseRgaaTag } from '../referentiel/index.ts';
import { AXE_CRITERIA_FALLBACK, AXE_RECOMMENDATIONS, axeSeverity, axeTheme } from './config.ts';
import {
  editorialFix,
  inputAttrFix,
  insertBeforeEndInputFix,
  setAttrFix,
  wrapFix,
  VISUALLY_HIDDEN,
} from '../fix/fixes.ts';
import { BRAND_COLORS } from '../themes.ts';
import { contrastRatio, findColorDeclaration, lightness, nearestCompliantColor, parseColor } from '../color.ts';

export interface ElementMapping {
  exact: boolean;
  resolve(node: RunnerNode): El | null;
}

/** Relie les éléments vus par le navigateur aux éléments analysés par parse5. */
export function buildMapping(p: ParsedSource, out: RunnerOutput): ElementMapping {
  const seq = out.tagSequence || [];
  const els = p.elements;
  const exact = seq.length === els.length && seq.every((t, i) => t.toLowerCase() === els[i].tagName.toLowerCase());
  return {
    exact,
    resolve(node) {
      if (node.index === -1) return p.root;
      if (node.index == null) return null;
      const el = els[node.index];
      if (!el) return null;
      return el.tagName.toLowerCase() === (seq[node.index] || '').toLowerCase() ? el : null;
    },
  };
}

function rgaaRefs(rule: RunnerRule): { criteria: string[]; tests: string[] } {
  const criteria = new Set<string>();
  const tests = new Set<string>();
  for (const t of rule.tags) {
    const r = parseRgaaTag(t);
    if (r) {
      criteria.add(r.criterion);
      tests.add(r.test);
    }
  }
  if (!criteria.size) (AXE_CRITERIA_FALLBACK[rule.id] || []).forEach((c) => criteria.add(c));
  return { criteria: [...criteria].sort(cmpCrit), tests: [...tests].sort(cmpCrit) };
}

export function cmpCrit(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

function themeFor(ruleId: string, criteria: string[]): Theme {
  const c = criteria.length ? getCriterion(criteria[0]) : undefined;
  return axeTheme(ruleId, c?.theme);
}

/** Textes d'une fiche « symbole seul » (contraste non calculable par axe-core). */
const SYMBOL_ONLY = (text: string) => {
  const sym = text.trim().slice(0, 8) || 'symbole';
  return {
    title: 'Symbole seul : contraste non calculé automatiquement',
    explanation: `Cet élément ne contient qu'un symbole (« ${sym} ») : axe-core ne calcule pas le contraste des symboles, d'où cette vérification. Si le symbole s'affiche dans la couleur du texte courant, son contraste est en général suffisant. Un symbole seul dans un paragraphe sert souvent de puce : dans ce cas, le vrai problème est la structure (voir « Liste non balisée comme une liste »).`,
    recommendation:
      "Si le symbole est décoratif ou sert de puce, aucun réglage de couleur n'est nécessaire : utilisez plutôt une vraie liste. S'il porte une information (statut, alerte), vérifiez qu'il est aussi lisible qu'un texte (4,5:1) et doublez-le d'un texte.",
  };
};

export function convertAxe(p: ParsedSource, out: RunnerOutput, mapping: ElementMapping) {
  const findings: Finding[] = [];
  const rules = new Map<string, RuleResult>();

  const handle = (rule: RunnerRule, status: 'violation' | 'manual') => {
    const { criteria, tests } = rgaaRefs(rule);
    const theme = themeFor(rule.id, criteria);
    const existing = rules.get(rule.id);
    rules.set(rule.id, {
      ruleId: rule.id,
      engine: 'axe',
      title: rule.help,
      theme,
      criteria,
      status: existing?.status === 'violation' ? 'violation' : status,
      count: (existing?.count ?? 0) + rule.nodes.length,
    });
    rule.nodes.forEach((node, i) => {
      const el = mapping.resolve(node);
      const loc = el ? nearestLoc(p, el) : undefined;
      const fixes = el ? axeFixes(rule.id, p, el, node, status) : [];
      const reco = AXE_RECOMMENDATIONS[rule.id] ?? rule.help;
      // Symbole seul (✓, flèche, étoile…) : axe-core ne calcule pas son contraste. Message dédié,
      // plus clair que le message générique, et gravité réduite.
      const symbol = rule.id === 'color-contrast' && node.data?.messageKey === 'nonBmp' ? SYMBOL_ONLY(el ? textContent(el) : '') : null;
      findings.push({
        id: `${rule.id}@${loc ? loc.startOffset : 'n' + i}${status === 'manual' ? '?' : ''}`,
        ruleId: rule.id,
        engine: 'axe',
        status,
        theme,
        criteria,
        tests,
        title: symbol?.title ?? rule.help,
        explanation:
          symbol?.explanation ??
          (status === 'manual' ? "Le contrôle automatique n'a pas pu conclure : une vérification humaine est nécessaire. " : '') +
            rule.description +
            (node.failureSummary ? `\n${node.failureSummary}` : ''),
        recommendation: symbol?.recommendation ?? reco,
        severity: symbol ? 'mineure' : axeSeverity(node.impact ?? rule.impact),
        confidence: symbol ? 'faible' : status === 'violation' ? 'elevee' : 'moyenne',
        element: {
          tag: el?.tagName ?? (/^<([a-z0-9-]+)/i.exec(node.html)?.[1]?.toLowerCase() ?? '?'),
          snippet: el ? snippetOf(p, el) : node.html,
          selector: node.target.join(' '),
          location: loc,
        },
        fixes,
        helpUrl: rule.helpUrl,
        data: node.data,
      });
    });
  };

  out.violations.forEach((r) => handle(r, 'violation'));
  out.incomplete.forEach((r) => handle(r, 'manual'));
  for (const r of out.passes) {
    if (rules.has(r.id)) continue;
    const { criteria } = rgaaRefs(r);
    rules.set(r.id, { ruleId: r.id, engine: 'axe', title: r.help, theme: themeFor(r.id, criteria), criteria, status: 'pass', count: 0 });
  }
  for (const r of out.inapplicable) {
    if (rules.has(r.id)) continue;
    const { criteria } = rgaaRefs(r);
    rules.set(r.id, {
      ruleId: r.id,
      engine: 'axe',
      title: r.help,
      theme: themeFor(r.id, criteria),
      criteria,
      status: 'inapplicable',
      count: 0,
      justification: 'Aucun élément concerné dans le contenu analysé.',
    });
  }
  return { findings, rules: [...rules.values()] };
}

/* ------------------------------ Corrections proposées ------------------------------ */

function axeFixes(ruleId: string, p: ParsedSource, el: El, node: RunnerNode, status: 'violation' | 'manual'): Fix[] {
  const fixes: (Fix | null)[] = [];
  switch (ruleId) {
    case 'image-alt':
    case 'input-image-alt':
    case 'area-alt':
      fixes.push(
        inputAttrFix(p, el, 'alt', {
          kind: 'editoriale',
          label: 'Saisir le texte alternatif',
          explanation: "L'outil n'invente jamais d'alternative : décrivez l'information portée par l'image dans son contexte.",
          inputLabel: 'Texte alternatif (attribut alt)',
          help: 'Quelques mots, sans « image de ». Exemple : « Logo ESIEE-IT ».',
        }),
      );
      if (ruleId === 'image-alt')
        fixes.push(
          setAttrFix(p, el, 'alt', '', {
            kind: 'a-valider',
            label: 'Image décorative : ajouter alt=""',
            explanation: "À choisir uniquement si l'image n'apporte aucune information (ornement, illustration d'ambiance).",
          }),
        );
      break;
    case 'svg-img-alt':
    case 'role-img-alt':
      fixes.push(
        inputAttrFix(p, el, 'aria-label', {
          kind: 'editoriale',
          label: 'Saisir une alternative (aria-label)',
          explanation: "Décrivez l'information portée par le graphique.",
          inputLabel: 'Alternative textuelle',
        }),
      );
      break;
    case 'link-name': {
      const img = findDescendant(el, (e) => e.tagName === 'img' && !getAttr(e, 'alt')?.trim());
      if (img)
        fixes.push(
          inputAttrFix(p, img, 'alt', {
            kind: 'editoriale',
            label: "Saisir l'alternative de l'image-lien",
            explanation: "L'alternative d'une image seule dans un lien doit indiquer la destination ou la fonction du lien.",
            inputLabel: 'Alternative (destination du lien)',
            help: 'Exemple : « Programme de la formation (PDF) ».',
          }),
        );
      else
        fixes.push(
          insertBeforeEndInputFix(p, el, `<span class="${VISUALLY_HIDDEN}">{value}</span>`, {
            kind: 'editoriale',
            label: 'Ajouter un intitulé visuellement masqué',
            explanation: `Le texte est ajouté dans un <span class="${VISUALLY_HIDDEN}"> (classe du cœur de Drupal) : invisible à l'écran, lu par les lecteurs d'écran.`,
            inputLabel: 'Intitulé du lien',
          }),
        );
      break;
    }
    case 'button-name':
      fixes.push(
        insertBeforeEndInputFix(p, el, `<span class="${VISUALLY_HIDDEN}">{value}</span>`, {
          kind: 'editoriale',
          label: 'Ajouter un intitulé visuellement masqué',
          explanation: `Texte ajouté dans un <span class="${VISUALLY_HIDDEN}">, lu par les lecteurs d'écran.`,
          inputLabel: 'Intitulé du bouton',
        }),
      );
      break;
    case 'frame-title':
      fixes.push(
        inputAttrFix(p, el, 'title', {
          kind: 'editoriale',
          label: "Saisir le titre de l'iframe",
          explanation: 'Le titre décrit le contenu intégré (ex. « Vidéo : visite du campus »).',
          inputLabel: 'Titre (attribut title)',
        }),
      );
      break;
    case 'listitem': {
      const group = orphanGroup(el);
      if (group && group[0] === el)
        fixes.push(
          wrapFix(p, group[0], group[group.length - 1], '<ul>', '</ul>', {
            kind: 'a-valider',
            label: `Placer ${group.length > 1 ? `les ${group.length} éléments <li>` : "l'élément <li>"} dans une liste <ul>`,
            explanation: 'Les éléments existants sont conservés tels quels. La liste peut ajouter un retrait (marge) selon le thème : vérifiez le rendu. Utilisez <ol> si l’ordre compte.',
          }),
        );
      break;
    }
    case 'color-contrast':
      if (status === 'violation') fixes.push(...contrastFixes(p, el, node));
      break;
    case 'empty-heading':
      fixes.push(editorialFix('Compléter ou supprimer le titre vide', 'Ajoutez un texte au titre, ou supprimez-le dans CKEditor s’il sert uniquement d’espacement.'));
      break;
    case 'label':
    case 'select-name':
      fixes.push(
        editorialFix(
          'Ajouter une étiquette visible',
          'Ajoutez <label for="id-du-champ">Intitulé</label> avant le champ (le champ doit avoir un attribut id). L’outil ne crée pas l’intitulé à votre place.',
        ),
      );
      break;
  }
  return fixes.filter((f): f is Fix => !!f);
}

function findDescendant(el: El, pred: (e: El) => boolean): El | null {
  for (const c of childElements(el)) {
    if (pred(c)) return c;
    const d = findDescendant(c, pred);
    if (d) return d;
  }
  return null;
}

/** Suite de <li> orphelins consécutifs contenant l'élément. */
function orphanGroup(el: El): El[] | null {
  const parent = el.parentNode;
  if (!parent || !isElement(parent as never)) return null;
  const sibs = (parent as El).childNodes;
  const idx = nodeIndex(el);
  const isBlankText = (n: unknown) => (n as { nodeName: string }).nodeName === '#text' && !(n as { value: string }).value.trim();
  let start = idx;
  for (let i = idx - 1; i >= 0; i--) {
    const n = sibs[i];
    if (isBlankText(n) || (n as { nodeName: string }).nodeName === '#comment') continue;
    if (isElement(n) && n.tagName === 'li') start = i;
    else break;
  }
  const group: El[] = [];
  for (let i = start; i < sibs.length; i++) {
    const n = sibs[i];
    if (isBlankText(n) || (n as { nodeName: string }).nodeName === '#comment') continue;
    if (isElement(n) && n.tagName === 'li') group.push(n);
    else break;
  }
  return group.length ? group : null;
}

/** Cherche une déclaration de couleur inline (élément ou ancêtre) égale à la couleur calculée. */
function inlineColorPatch(p: ParsedSource, el: El, prop: 'color' | 'background', expected: number[], replacement: string) {
  let cur: El | null = el;
  while (cur && isElement(cur)) {
    const style = getAttr(cur, 'style');
    const decl = style ? findColorDeclaration(style, prop) : null;
    if (decl) {
      const c = parseColor(decl.value);
      const l = attrLoc(p, cur, 'style');
      if (!c || !l || !sameColor(c, expected)) return null;
      const attrSrc = p.source.slice(l.startOffset, l.endOffset);
      const at = attrSrc.indexOf(style!);
      if (at < 0) return null; // valeur encodée (entités) : pas de patch automatique
      const start = l.startOffset + at + decl.valueStart;
      return { patch: { start, end: start + decl.value.length, text: replacement }, value: decl.value, onAncestor: cur !== el };
    }
    const parent: unknown = cur.parentNode;
    cur = parent && isElement(parent as never) ? (parent as El) : null;
  }
  return null;
}

/**
 * Propose une couleur de texte (et, si le fond est défini en ligne, une couleur de fond) proche
 * de l'originale et conforme. Les patchs ne sont produits que si la couleur vient d'un style inline.
 */
function contrastFixes(p: ParsedSource, el: El, node: RunnerNode): Fix[] {
  const d = node.data || {};
  const fg = parseColor(String(d.fgColor ?? ''));
  const bg = parseColor(String(d.bgColor ?? ''));
  const expected = parseFloat(String(d.expectedContrastRatio ?? '4.5'));
  if (!fg || !bg) return [];
  const fgHex = String(d.fgColor).toLowerCase();
  const bgHex = String(d.bgColor).toLowerCase();
  const intro = `Contraste actuel : ${fgHex} sur ${bgHex} = ${d.contrastRatio}:1 (minimum ${expected}:1).`;
  const fixes: (Fix & { delta: number })[] = [];
  let i = 0;
  for (const prop of ['color', 'background'] as const) {
    const current = prop === 'color' ? fg : bg;
    const other = prop === 'color' ? bg : fg;
    const hex = prop === 'color' ? fgHex : bgHex;
    const suggestion = nearestCompliantColor(current, other, expected);
    if (!suggestion) continue;
    // Écart de luminosité : au-delà de 0,5 la proposition inverserait le design (clair <-> foncé).
    const delta = Math.abs(lightness(parseColor(suggestion)!) - lightness(current));
    const ratio = contrastRatio(parseColor(suggestion)!, other).toFixed(2);
    const brand = BRAND_COLORS.includes(hex);
    const what = prop === 'color' ? 'du texte' : 'du fond';
    const text = `${intro} Couleur ${what} proposée : ${suggestion} (${ratio}:1), même teinte que ${hex}.${brand ? " Il s'agit d'une couleur de l'identité visuelle ESIEE-IT : ce changement doit être validé par la communication avant publication." : ''}`;
    const found = inlineColorPatch(p, el, prop, current, suggestion);
    if (found)
      fixes.push({
        id: `fix-contrast-${prop}-${found.patch.start}-${i++}`,
        kind: 'a-valider',
        label: `Couleur ${what} : remplacer ${found.value} par ${suggestion}`,
        explanation: text + (found.onAncestor ? ' La couleur est définie sur un élément parent : la modification s’applique à tout son contenu.' : ''),
        patches: [found.patch],
        brandColor: brand,
        delta,
      });
    else if (prop === 'color')
      fixes.push({
        ...editorialFix(`Couleur ${what} : utiliser ${suggestion} (dans le thème)`, text + ' La couleur ne provient pas d’un style inline : elle doit être corrigée dans le thème Drupal ou la classe CSS utilisée.'),
        brandColor: brand,
        delta,
      });
  }
  // Plus petit changement en premier ; les inversions clair/foncé ne sont gardées que faute de mieux.
  fixes.sort((a, b) => a.delta - b.delta);
  const mild = fixes.filter((f) => f.delta <= 0.5);
  return (mild.length ? mild : fixes.slice(0, 1)).map(({ delta: _d, ...f }) => f);
}

const sameColor = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) <= 1);
