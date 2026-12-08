// Thématique C – Liens (RGAA 6) et documents en téléchargement (RGAA 13.3).
import type { EsieeRule } from './framework.ts';
import { makeFinding, norm } from './framework.ts';
import type { El } from '../html/parse.ts';
import { accessibleText, getAttr, hasAttr, textContent, attrLoc, escapeAttr } from '../html/parse.ts';
import { insertBeforeEndFix, insertBeforeEndInputFix, VISUALLY_HIDDEN } from '../fix/fixes.ts';
import { previousHeading } from './structure.ts';
import type { Fix } from '../types.ts';

const AMBIGUOUS = new Set([
  'cliquez ici', 'cliquer ici', 'ici', 'en savoir plus', 'savoir plus', 'lire la suite', 'la suite', 'suite', 'plus',
  'voir', 'voir plus', 'voir la suite', 'lien', 'ce lien', 'decouvrir', 'decouvrez', "plus d'infos", "plus d'informations",
  "plus d'info", 'details', 'detail', 'acceder', 'telecharger', 'consulter', 'go', 'ok', 'read more', 'click here', 'more',
  'learn more', 'here', 'link', '+', '>', '>>', 'lire', 'je decouvre', "j'en profite", 'en savoir +',
]);
const NEW_WINDOW = /(nouvelle fen[eê]tre|nouvel onglet|new window|new tab)/i;
const DOC_EXT = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|zip|csv)(\?|#|$)/i;

const links = (els: El[]) => els.filter((e) => e.tagName === 'a' && hasAttr(e, 'href'));

/** Texte complet annoncé : aria-label, aria-labelledby (non résolu), title en complément. */
const linkName = (a: El) => accessibleText(a);

export const linkRules: EsieeRule[] = [
  {
    id: 'esiee-lien-ambigu',
    title: 'Intitulé de lien ambigu',
    theme: 'liens',
    criteria: ['6.1'],
    status: 'manual',
    severity: 'majeure',
    confidence: 'moyenne',
    explanation:
      "L'intitulé « {text} » ne permet pas de comprendre la destination du lien hors contexte. Le RGAA accepte un contexte proche (phrase, paragraphe, titre…) : vérifiez s'il suffit.",
    recommendation:
      "Rendez l'intitulé explicite (ex. « Découvrir le BTS SIO » plutôt que « En savoir plus »), ou complétez-le par un texte visuellement masqué.",
    inapplicable: 'Aucun lien.',
    run(ctx) {
      const ls = links(ctx.els);
      const findings = [];
      for (const a of ls) {
        const text = linkName(a);
        if (!text || !AMBIGUOUS.has(norm(text))) continue;
        if (hasAttr(a, 'aria-labelledby')) continue;
        const title = getAttr(a, 'title')?.trim();
        if (title && norm(title) !== norm(text) && title.length > text.length + 3) continue; // title complète l'intitulé
        const prevH = previousHeading(ctx.els, a);
        const ctxTitle = prevH ? textContent(prevH) : '';
        findings.push(
          makeFinding(ctx, this, a, {
            explanation: this.explanation.replace('{text}', text),
            data: { intitule: text, contexte: ctxTitle || undefined },
            fixes: [
              insertBeforeEndInputFix(ctx.p, a, `<span class="${VISUALLY_HIDDEN}"> {value}</span>`, {
                kind: 'editoriale',
                label: "Compléter l'intitulé par un texte visuellement masqué",
                explanation: `Le complément est lu par les lecteurs d'écran, sans changer l'affichage (classe ${VISUALLY_HIDDEN} de Drupal). La suggestion reprend le titre de la section précédente : vérifiez qu'elle correspond bien à la destination.`,
                inputLabel: "Complément d'intitulé",
                help: 'Exemple : « sur le BTS SIO ».',
                suggestion: ctxTitle ? `: ${ctxTitle}` : undefined,
              }),
            ],
          }),
        );
      }
      return { applicable: ls.length > 0, findings };
    },
  },
  {
    id: 'esiee-lien-nouvelle-fenetre',
    title: "Ouverture dans une nouvelle fenêtre non signalée",
    theme: 'liens',
    criteria: ['6.1'],
    status: 'manual',
    severity: 'mineure',
    confidence: 'elevee',
    explanation:
      "Ce lien s'ouvre dans une nouvelle fenêtre ou un nouvel onglet (target=\"_blank\") sans que l'intitulé l'indique. Bonne pratique recommandée par le RGAA et le DSFR (WCAG 3.2.5).",
    recommendation: "Indiquez l'ouverture dans une nouvelle fenêtre dans l'intitulé (texte visible, icône avec alternative ou texte masqué).",
    inapplicable: 'Aucun lien ouvert dans une nouvelle fenêtre.',
    run(ctx) {
      const ls = links(ctx.els).filter((a) => (getAttr(a, 'target') ?? '').toLowerCase() === '_blank');
      const findings = ls
        .filter((a) => !NEW_WINDOW.test(linkName(a)) && !NEW_WINDOW.test(getAttr(a, 'title') ?? ''))
        .map((a) => {
          const fixes: (Fix | null)[] = [];
          const label = getAttr(a, 'aria-label');
          const l = attrLoc(ctx.p, a, 'aria-label');
          if (label !== undefined && l) {
            fixes.push({
              id: `fix-nw-${l.startOffset}`,
              kind: 'a-valider',
              label: 'Ajouter « (nouvelle fenêtre) » à l’aria-label',
              explanation: "L'attribut aria-label existant est complété ; l'affichage ne change pas.",
              patches: [{ start: l.startOffset, end: l.endOffset, text: `aria-label="${escapeAttr(label.trim() + ' (nouvelle fenêtre)')}"` }],
            });
          } else
            fixes.push(
              insertBeforeEndFix(ctx.p, a, `<span class="${VISUALLY_HIDDEN}"> (nouvelle fenêtre)</span>`, {
                kind: 'a-valider',
                label: 'Ajouter « (nouvelle fenêtre) » en texte visuellement masqué',
                explanation: `Ajout d'un <span class="${VISUALLY_HIDDEN}"> dans le lien : invisible à l'écran si le thème Drupal charge la classe ${VISUALLY_HIDDEN} (cas par défaut). Vérifiez l'aperçu.`,
              }),
            );
          return makeFinding(ctx, this, a, { fixes });
        });
      return { applicable: ls.length > 0, findings };
    },
  },
  {
    id: 'esiee-liens-identiques',
    title: 'Même intitulé pour des destinations différentes',
    theme: 'liens',
    criteria: ['6.1'],
    status: 'manual',
    severity: 'mineure',
    confidence: 'faible',
    explanation: "Plusieurs liens portent l'intitulé « {text} » mais mènent à des adresses différentes. Hors contexte (liste des liens d'un lecteur d'écran), ils sont indiscernables.",
    recommendation: 'Différenciez les intitulés, ou vérifiez que le contexte de chaque lien suffit à le distinguer.',
    inapplicable: 'Moins de deux liens.',
    run(ctx) {
      const ls = links(ctx.els);
      const seen = new Map<string, string>();
      const findings = [];
      for (const a of ls) {
        const text = norm(linkName(a));
        const href = (getAttr(a, 'href') ?? '').trim().replace(/\/$/, '');
        if (!text || href.startsWith('#')) continue;
        const prev = seen.get(text);
        if (prev === undefined) seen.set(text, href);
        else if (prev !== href) findings.push(makeFinding(ctx, this, a, { explanation: this.explanation.replace('{text}', linkName(a)) }));
      }
      return { applicable: ls.length > 1, findings };
    },
  },
  {
    id: 'esiee-lien-comme-bouton',
    title: 'Lien sans destination utilisé comme bouton',
    theme: 'navigation',
    criteria: ['7.1', '6.1'],
    status: 'manual',
    severity: 'moderee',
    confidence: 'moyenne',
    explanation: 'Ce lien pointe vers « # » ou « javascript: » : il déclenche probablement une action. Un lien doit mener à une ressource ; une action relève d’un bouton.',
    recommendation: "Si l'élément déclenche une action (ouvrir un panneau, afficher la suite), utilisez un <button type=\"button\">.",
    inapplicable: 'Aucun lien.',
    run(ctx) {
      const ls = links(ctx.els);
      return {
        applicable: ls.length > 0,
        findings: ls.filter((a) => /^\s*(#\s*$|javascript:)/i.test(getAttr(a, 'href') ?? '')).map((a) => makeFinding(ctx, this, a)),
      };
    },
  },
  {
    id: 'esiee-document-telechargeable',
    title: 'Document en téléchargement à vérifier',
    theme: 'consultation',
    criteria: ['13.3'],
    status: 'manual',
    severity: 'moderee',
    confidence: 'elevee',
    explanation:
      'Ce lien mène à un document bureautique ({ext}). Chaque document en téléchargement doit être accessible ou disposer d’une version accessible.',
    recommendation:
      "Vérifiez l'accessibilité du document (titres, alternatives, ordre de lecture) ou proposez une version HTML. Bonne pratique : indiquez le format et le poids dans l'intitulé (ex. « Brochure 2027 (PDF, 2 Mo) »).",
    inapplicable: 'Aucun lien vers un document bureautique.',
    run(ctx) {
      const docs = links(ctx.els).filter((a) => DOC_EXT.test(getAttr(a, 'href') ?? ''));
      return {
        applicable: docs.length > 0,
        findings: docs.map((a) => makeFinding(ctx, this, a, { explanation: this.explanation.replace('{ext}', DOC_EXT.exec(getAttr(a, 'href')!)![1].toUpperCase()) })),
      };
    },
  },
];
