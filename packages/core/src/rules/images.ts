// Thématique A – Images (RGAA thématique 1).
import type { EsieeRule } from './framework.ts';
import { makeFinding, norm } from './framework.ts';
import { getAttr, hasAttr, closest, childElements, textContent } from '../html/parse.ts';
import { inputAttrFix, removeAttrFix, setAttrFix } from '../fix/fixes.ts';
import type { El } from '../html/parse.ts';

const GENERIC_ALTS = new Set([
  'image', 'images', 'img', 'photo', 'photos', 'photographie', 'picture', 'illustration', 'visuel', 'icone', 'icon',
  'logo', 'banniere', 'banner', 'graphique', 'dessin', 'capture', 'capture d\'ecran', 'screenshot', 'media', 'alt',
  'texte alternatif', 'sans titre', 'untitled', 'default', 'placeholder', 'vignette', 'thumbnail', 'image 1', 'photo 1',
]);
const FILE_LIKE = /(\.(jpe?g|png|gif|webp|svg|avif|bmp|tiff?)$)|^(img|dsc|dscn|image|photo|screenshot|capture)[-_ ]?\d+/i;
const TEXT_HINTS = /(affiche|flyer|infographi|banniere|banner|programme|planning|calendrier|citation|quote|schema|organigramme|tableau|texte|slogan|carton|invitation|bandeau)/i;

const isDecorativeMarked = (el: El) =>
  getAttr(el, 'alt') === '' || getAttr(el, 'role') === 'presentation' || getAttr(el, 'role') === 'none' || getAttr(el, 'aria-hidden') === 'true';

export const imageRules: EsieeRule[] = [
  {
    id: 'esiee-img-alt-generique',
    title: "Texte alternatif d'image générique ou insuffisant",
    theme: 'images',
    criteria: ['1.3'],
    status: 'manual',
    severity: 'majeure',
    confidence: 'moyenne',
    explanation: "L'alternative de cette image ne décrit pas l'information qu'elle porte (mot générique ou nom de fichier).",
    recommendation:
      "Remplacez l'alternative par la description de l'information utile dans son contexte (ex. « Étudiants en atelier de robotique »), ou utilisez alt=\"\" si l'image est décorative.",
    inapplicable: 'Aucune image avec texte alternatif.',
    run(ctx) {
      const imgs = [...ctx.byTag('img'), ...ctx.byTag('area'), ...ctx.byTag('input').filter((i) => getAttr(i, 'type') === 'image')];
      const withAlt = imgs.filter((i) => (getAttr(i, 'alt') ?? '').trim() !== '');
      const findings = withAlt
        .filter((img) => {
          const alt = getAttr(img, 'alt')!.trim();
          const n = norm(alt);
          const src = (getAttr(img, 'src') ?? '').split('/').pop() ?? '';
          return GENERIC_ALTS.has(n) || FILE_LIKE.test(alt) || (src && norm(alt) === norm(src)) || /^[\W\d_]+$/.test(alt);
        })
        .map((img) =>
          makeFinding(ctx, this, img, {
            confidence: FILE_LIKE.test(getAttr(img, 'alt')!) ? 'elevee' : 'moyenne',
            data: { alt: getAttr(img, 'alt') },
            fixes: [
              inputAttrFix(ctx.p, img, 'alt', {
                kind: 'editoriale',
                label: 'Saisir une alternative pertinente',
                explanation: "Décrivez l'information portée par l'image. L'outil ne propose pas de texte : il ne connaît pas le contexte.",
                inputLabel: 'Nouveau texte alternatif',
              }),
              setAttrFix(ctx.p, img, 'alt', '', {
                kind: 'a-valider',
                label: 'Image décorative : alt=""',
                explanation: "Uniquement si l'image n'apporte aucune information.",
              }),
            ],
          }),
        );
      return { applicable: withAlt.length > 0, findings };
    },
  },
  {
    id: 'esiee-img-alt-long',
    title: 'Texte alternatif très long',
    theme: 'images',
    criteria: ['1.3', '1.6'],
    status: 'manual',
    severity: 'mineure',
    confidence: 'faible',
    explanation: "L'alternative dépasse 120 caractères. Une alternative doit rester courte ; une image complexe (schéma, infographie) nécessite une description détaillée séparée.",
    recommendation:
      "Raccourcissez l'alternative et, si l'image est complexe, ajoutez une description détaillée dans le texte de la page (ou via un lien adjacent).",
    inapplicable: 'Aucune image avec texte alternatif.',
    run(ctx) {
      const imgs = ctx.byTag('img').filter((i) => (getAttr(i, 'alt') ?? '').trim() !== '');
      return {
        applicable: imgs.length > 0,
        findings: imgs.filter((i) => getAttr(i, 'alt')!.trim().length > 120).map((i) => makeFinding(ctx, this, i, { data: { longueur: getAttr(i, 'alt')!.length } })),
      };
    },
  },
  {
    id: 'esiee-img-decorative-titre',
    title: 'Image décorative avec un titre ou un nom accessible',
    theme: 'images',
    criteria: ['1.2'],
    status: 'violation',
    severity: 'moderee',
    confidence: 'elevee',
    explanation:
      "L'image est déclarée décorative (alt=\"\") mais possède un attribut title, aria-label ou aria-labelledby : elle doit être ignorée par les technologies d'assistance, ou bien être traitée comme porteuse d'information.",
    recommendation: "Choisissez : soit l'image est décorative (supprimez title), soit elle est informative (reportez le texte dans alt).",
    inapplicable: 'Aucune image décorative.',
    run(ctx) {
      const imgs = ctx.byTag('img').filter((i) => getAttr(i, 'alt') === '');
      const findings = imgs
        .filter((i) => ['title', 'aria-label', 'aria-labelledby'].some((a) => (getAttr(i, a) ?? '').trim()))
        .map((img) => {
          const title = getAttr(img, 'title')?.trim();
          return makeFinding(ctx, this, img, {
            fixes: title
              ? [
                  removeAttrFix(ctx.p, img, 'title', {
                    kind: 'a-valider',
                    label: "Image décorative : supprimer l'attribut title",
                    explanation: "Le texte du title n'est plus annoncé. Choisissez cette option si l'image est réellement décorative.",
                  }),
                  setAttrFix(ctx.p, img, 'alt', title, {
                    kind: 'a-valider',
                    label: `Image informative : reprendre le title dans alt (« ${title.slice(0, 60)} »)`,
                    explanation: "Le texte existant de l'attribut title est réutilisé tel quel : vérifiez qu'il décrit bien l'information.",
                  }),
                ]
              : [],
          });
        });
      return { applicable: imgs.length > 0, findings };
    },
  },
  {
    id: 'esiee-img-texte',
    title: 'Image contenant probablement du texte',
    theme: 'images',
    criteria: ['1.8', '1.3'],
    status: 'manual',
    severity: 'moderee',
    confidence: 'faible',
    explanation:
      "Le nom du fichier ou l'alternative suggère une image de texte (affiche, infographie, bannière…). Le texte présent dans une image doit être reproduit dans l'alternative ou, mieux, dans le contenu HTML.",
    recommendation:
      "Vérifiez l'image : si elle contient du texte, reproduisez ce texte dans l'alternative (si court) ou dans le contenu de la page, et évitez les images de texte lorsque le même rendu est possible en HTML/CSS.",
    inapplicable: 'Aucune image.',
    run(ctx) {
      const imgs = ctx.byTag('img').filter((i) => !isDecorativeMarked(i));
      return {
        applicable: ctx.byTag('img').length > 0,
        findings: imgs
          .filter((i) => TEXT_HINTS.test(getAttr(i, 'src') ?? '') || TEXT_HINTS.test(getAttr(i, 'alt') ?? ''))
          .map((i) => makeFinding(ctx, this, i)),
      };
    },
  },
  {
    id: 'esiee-drupal-media',
    title: 'Média Drupal : alternative à vérifier dans la médiathèque',
    theme: 'images',
    criteria: ['1.1', '1.3'],
    status: 'manual',
    severity: 'mineure',
    confidence: 'moyenne',
    explanation:
      "L'élément <drupal-media> est remplacé par Drupal au moment de l'affichage. Son texte alternatif est géré dans l'entité média (ou surchargé dans CKEditor) et n'est pas visible dans ce code.",
    recommendation:
      "Ouvrez le média dans la médiathèque Drupal et vérifiez son texte alternatif (ou laissez-le vide s'il est décoratif). Pour un contrôle complet, analysez l'URL de la page publiée.",
    inapplicable: 'Aucun élément <drupal-media>.',
    run(ctx) {
      const medias = ctx.byTag('drupal-media');
      return {
        applicable: medias.length > 0,
        findings: medias
          .filter((m) => !hasAttr(m, 'alt'))
          .map((m) => makeFinding(ctx, this, m, { data: { uuid: getAttr(m, 'data-entity-uuid'), type: getAttr(m, 'data-entity-type') } })),
      };
    },
  },
  {
    id: 'esiee-svg-alternative',
    title: 'Image SVG sans alternative ni masquage',
    theme: 'images',
    criteria: ['1.1', '1.2'],
    status: 'manual',
    severity: 'moderee',
    confidence: 'moyenne',
    explanation:
      "Ce SVG n'a ni role=\"img\" avec alternative, ni aria-hidden=\"true\". S'il porte une information, elle n'est pas restituée ; s'il est décoratif, il doit être masqué.",
    recommendation: 'SVG informatif : role="img" + aria-label (ou <title>). SVG décoratif : aria-hidden="true".',
    inapplicable: 'Aucun SVG.',
    run(ctx) {
      const svgs = ctx.byTag('svg').filter((s) => !closest(s, (e) => e.tagName === 'svg'));
      const findings = svgs
        .filter((s) => {
          if (getAttr(s, 'aria-hidden') === 'true') return false;
          if (getAttr(s, 'role') === 'img' && ((getAttr(s, 'aria-label') ?? '').trim() || hasAttr(s, 'aria-labelledby'))) return false;
          // Un SVG dans un lien ou bouton qui a déjà un intitulé textuel est traité par axe (link-name).
          const parent = closest(s, (e) => e.tagName === 'a' || e.tagName === 'button');
          if (parent && textContent(parent).trim()) return true;
          return !childElements(s).some((c) => c.tagName === 'title' && textContent(c));
        })
        .map((s) =>
          makeFinding(ctx, this, s, {
            fixes: [
              setAttrFix(ctx.p, s, 'aria-hidden', 'true', {
                kind: 'a-valider',
                label: 'SVG décoratif : ajouter aria-hidden="true"',
                explanation: "À choisir si le SVG n'apporte pas d'information (icône à côté d'un texte, ornement).",
              }),
            ],
          }),
        );
      return { applicable: svgs.length > 0, findings };
    },
  },
];
