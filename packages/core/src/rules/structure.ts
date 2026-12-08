// Thématique B – Structure et titres (RGAA 8 et 9).
import type { EsieeRule } from './framework.ts';
import { makeFinding } from './framework.ts';
import type { El } from '../html/parse.ts';
import { childNodes, getAttr, isElement, textContent } from '../html/parse.ts';
import { renameTagFix } from '../fix/fixes.ts';

const HEADING = /^h[1-6]$/;
const levelOf = (el: El) => (HEADING.test(el.tagName) ? Number(el.tagName[1]) : getAttr(el, 'role') === 'heading' ? Number(getAttr(el, 'aria-level') ?? 2) : 0);

/** Titres du contenu, dans l'ordre du document. */
const headings = (els: El[]) => els.filter((e) => levelOf(e) > 0 && getAttr(e, 'aria-hidden') !== 'true');

/** Index des titres d'une liste d'éléments, calculé une fois par analyse. */
const headingIndex = new WeakMap<El[], { pos: Map<El, number>; hs: { at: number; el: El }[] }>();

/** Dernier titre placé avant l'élément dans le document (recherche dichotomique). */
export function previousHeading(els: El[], el: El): El | undefined {
  let idx = headingIndex.get(els);
  if (!idx) {
    const pos = new Map(els.map((e, i) => [e, i]));
    idx = { pos, hs: headings(els).map((h) => ({ at: pos.get(h)!, el: h })) };
    headingIndex.set(els, idx);
  }
  const at = idx.pos.get(el);
  if (at === undefined) return undefined;
  let lo = 0;
  let hi = idx.hs.length - 1;
  let found: El | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (idx.hs[mid].at < at) {
      found = idx.hs[mid].el;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

export const structureRules: EsieeRule[] = [
  {
    id: 'esiee-titres-hierarchie',
    title: 'Niveau de titre sauté',
    theme: 'structure',
    criteria: ['9.1'],
    status: 'violation',
    severity: 'moderee',
    confidence: 'elevee',
    explanation: 'La hiérarchie des titres saute un ou plusieurs niveaux (par exemple un <h4> directement après un <h2>).',
    recommendation:
      "Utilisez les niveaux de titres dans l'ordre (h2, puis h3, puis h4…). Si l'apparence ne convient pas, modifiez le style dans CKEditor plutôt que le niveau du titre.",
    inapplicable: 'Aucun titre dans le contenu analysé.',
    run(ctx) {
      const hs = headings(ctx.els).filter((h) => HEADING.test(h.tagName));
      const findings = [];
      let prev = ctx.scope === 'fragment' ? 1 : 0; // un fragment est placé sous le <h1> de la page Drupal
      for (const h of hs) {
        const lvl = levelOf(h);
        if (prev && lvl > prev + 1) {
          const target = prev + 1;
          findings.push(
            makeFinding(ctx, this, h, {
              explanation: `Ce titre de niveau ${lvl} suit un titre de niveau ${prev}${ctx.scope === 'fragment' && prev === 1 && h === hs[0] ? ' (le titre <h1> de la page Drupal)' : ''} : le niveau ${target} est sauté.`,
              fixes: [
                renameTagFix(ctx.p, h, `h${target}`, {
                  kind: 'a-valider',
                  label: `Transformer <h${lvl}> en <h${target}>`,
                  explanation:
                    "Les classes, styles et attributs sont conservés. L'apparence peut changer si le thème stylise différemment ce niveau de titre : vérifiez l'aperçu. Les titres suivants peuvent aussi nécessiter un ajustement (relancez l'analyse).",
                }),
              ],
            }),
          );
        }
        prev = lvl;
      }
      return { applicable: hs.length > 0, findings };
    },
  },
  {
    id: 'esiee-h1-fragment',
    title: 'Titre de niveau 1 dans un contenu intégré',
    theme: 'structure',
    criteria: ['9.1'],
    status: 'manual',
    severity: 'moderee',
    confidence: 'moyenne',
    explanation:
      "Dans Drupal, le titre du contenu est généralement déjà affiché en <h1> par le thème. Un <h1> dans le corps du texte crée souvent un second titre principal.",
    recommendation: 'Vérifiez sur la page publiée. En général, utilisez <h2> pour les sections du corps de texte.',
    inapplicable: 'Aucun <h1> dans le fragment.',
    run(ctx) {
      if (ctx.scope !== 'fragment') return { applicable: false, findings: [] };
      const h1 = ctx.byTag('h1');
      return {
        applicable: h1.length > 0,
        findings: h1.map((h) =>
          makeFinding(ctx, this, h, {
            fixes: [
              renameTagFix(ctx.p, h, 'h2', {
                kind: 'a-valider',
                label: 'Transformer <h1> en <h2>',
                explanation: 'À choisir si la page Drupal affiche déjà le titre principal. Classes et attributs conservés.',
              }),
            ],
          }),
        ),
      };
    },
  },
  {
    id: 'esiee-faux-titre',
    title: 'Paragraphe mis en forme comme un titre',
    theme: 'structure',
    criteria: ['9.1'],
    status: 'manual',
    severity: 'moderee',
    confidence: 'faible',
    explanation:
      "Ce paragraphe court, entièrement en gras ou en grande taille, ressemble visuellement à un titre mais n'en est pas un : il n'apparaît pas dans la navigation par titres des lecteurs d'écran.",
    recommendation: "S'il introduit une section, utilisez le format « Titre » de CKEditor (h2, h3…) au niveau adapté.",
    inapplicable: 'Aucun paragraphe.',
    run(ctx) {
      const ps = ctx.byTag('p');
      const findings = [];
      for (const p of ps) {
        const txt = textContent(p);
        if (txt.length < 3 || txt.length > 90 || /[.,;:!?…]$/.test(txt) || /^[-•–*·▪►✓✔]/.test(txt)) continue;
        const kids = childNodes(p).filter((n) => !(n.nodeName === '#text' && !(n as { value: string }).value.trim()));
        const onlyBold = kids.length === 1 && isElement(kids[0]) && ['strong', 'b'].includes(kids[0].tagName) && textContent(kids[0]) === txt;
        const style = (getAttr(p, 'style') ?? '').toLowerCase();
        const size = /font-size\s*:\s*(\d+(?:\.\d+)?)(px|rem|em)/.exec(style);
        const px = size ? Number(size[1]) * (size[2] === 'px' ? 1 : 16) : 0;
        const bigBold = px >= 18 && /font-weight\s*:\s*(bold|[6-9]00)/.test(style);
        if (!onlyBold && !bigBold) continue;
        // Niveau suggéré : sous le titre précédent.
        const prevH = previousHeading(ctx.els, p);
        const level = Math.min(6, prevH ? levelOf(prevH) + 1 : 2);
        findings.push(
          makeFinding(ctx, this, p, {
            confidence: onlyBold ? 'moyenne' : 'faible',
            fixes: [
              renameTagFix(ctx.p, p, `h${level}`, {
                kind: 'a-valider',
                label: `Transformer ce paragraphe en titre <h${level}>`,
                explanation:
                  "Le contenu (y compris le gras) et les attributs sont conservés. Le niveau proposé suit le titre précédent : ajustez-le si besoin. L'espacement peut changer selon le thème.",
              }),
            ],
          }),
        );
      }
      return { applicable: ps.length > 0, findings };
    },
  },
  {
    id: 'esiee-titre-long',
    title: 'Titre très long',
    theme: 'structure',
    criteria: ['9.1'],
    status: 'manual',
    severity: 'mineure',
    confidence: 'faible',
    explanation: "Ce titre dépasse 150 caractères : il s'agit peut-être d'un paragraphe balisé en titre pour son apparence.",
    recommendation: "Vérifiez que l'élément est bien un titre de section ; sinon, utilisez un paragraphe et une mise en forme CSS.",
    inapplicable: 'Aucun titre.',
    run(ctx) {
      const hs = headings(ctx.els);
      return { applicable: hs.length > 0, findings: hs.filter((h) => textContent(h).length > 150).map((h) => makeFinding(ctx, this, h)) };
    },
  },
  {
    id: 'esiee-id-duplique',
    title: 'Identifiant (id) utilisé plusieurs fois',
    theme: 'structure',
    criteria: ['8.2'],
    status: 'violation',
    severity: 'majeure',
    confidence: 'elevee',
    explanation:
      "Plusieurs éléments partagent le même attribut id. Les associations étiquette/champ, les ancres et les références ARIA peuvent pointer vers le mauvais élément.",
    recommendation: "Rendez chaque id unique dans la page (attention aux blocs copiés-collés dans CKEditor).",
    inapplicable: 'Aucun attribut id.',
    run(ctx) {
      const seen = new Map<string, El>();
      const findings = [];
      let any = false;
      for (const el of ctx.els) {
        const id = getAttr(el, 'id');
        if (id === undefined) continue;
        any = true;
        if (seen.has(id)) findings.push(makeFinding(ctx, this, el, { explanation: `L'identifiant « ${id} » est déjà utilisé plus haut dans le contenu.`, data: { id } }));
        else seen.set(id, el);
      }
      return { applicable: any, findings };
    },
  },
  {
    id: 'esiee-meta-refresh',
    title: 'Redirection ou rafraîchissement automatique',
    theme: 'consultation',
    criteria: ['13.1'],
    status: 'violation',
    severity: 'majeure',
    confidence: 'elevee',
    explanation: 'Une balise <meta http-equiv="refresh"> recharge ou redirige la page sans action de l’utilisateur. (Elle a été neutralisée pendant l’analyse.)',
    recommendation: 'Supprimez la redirection automatique ou remplacez-la par un lien ; une redirection serveur (HTTP 301) est préférable.',
    inapplicable: 'Aucune balise meta refresh.',
    run(ctx) {
      const all: El[] = [];
      const rec = (n: El) => { all.push(n); n.childNodes.forEach((c) => isElement(c) && rec(c)); };
      ctx.p.doc.childNodes.forEach((c) => isElement(c) && rec(c));
      const metas = all.filter((m) => m.tagName === 'meta' && (getAttr(m, 'http-equiv') ?? '').toLowerCase() === 'refresh');
      // En mode fragment, seules les meta du contenu (dans body) comptent.
      const scoped = ctx.scope === 'fragment' ? metas.filter((m) => ctx.els.includes(m)) : metas;
      return { applicable: scoped.length > 0, findings: scoped.map((m) => makeFinding(ctx, this, m)) };
    },
  },
  {
    id: 'esiee-composant-personnalise',
    title: 'Composant personnalisé à vérifier une fois rendu',
    theme: 'navigation',
    criteria: ['7.1'],
    status: 'manual',
    severity: 'mineure',
    confidence: 'faible',
    explanation:
      "Cet élément personnalisé (balise avec un tiret) est transformé par Drupal ou par un script lors de l'affichage : son accessibilité ne peut pas être évaluée sur le code source seul.",
    recommendation: "Analysez l'URL de la page publiée pour contrôler le rendu final de ce composant.",
    inapplicable: 'Aucun composant personnalisé.',
    run(ctx) {
      const custom = ctx.els.filter((e) => e.tagName.includes('-') && e.tagName !== 'drupal-media' && !['font-face', 'color-profile', 'missing-glyph', 'annotation-xml'].includes(e.tagName));
      return { applicable: custom.length > 0, findings: custom.map((e) => makeFinding(ctx, this, e)) };
    },
  },
];

// Utilisés par d'autres règles.
export { levelOf, headings };
