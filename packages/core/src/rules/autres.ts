// Thématiques G – Formulaires (RGAA 11), H – Médias (RGAA 2 et 4),
// I – Navigation et interactions (RGAA 7, 10.7, 12) et présentation (RGAA 10).
import type { EsieeRule } from './framework.ts';
import { makeFinding, norm } from './framework.ts';
import type { El } from '../html/parse.ts';
import { childElements, closest, getAttr, hasAttr, textContent } from '../html/parse.ts';

const FIELD_TYPES_EXCLUDED = new Set(['hidden', 'submit', 'reset', 'button', 'image']);
const fields = (els: El[]) =>
  els.filter((e) => (e.tagName === 'input' && !FIELD_TYPES_EXCLUDED.has((getAttr(e, 'type') ?? 'text').toLowerCase())) || e.tagName === 'textarea' || e.tagName === 'select');

/** Étiquette visible associée (label for / label englobant). */
function labelOf(field: El, els: El[]): El | null {
  const id = getAttr(field, 'id');
  if (id) {
    const l = els.find((e) => e.tagName === 'label' && getAttr(e, 'for') === id);
    if (l) return l;
  }
  return closest(field, (e) => e.tagName === 'label');
}

const MEDIA_HOSTS = /(youtube\.com|youtube-nocookie\.com|youtu\.be|vimeo\.com|dailymotion\.com|dai\.ly|soundcloud\.com|spotify\.com|deezer\.com|ausha\.co|acast\.com|tiktok\.com|instagram\.com|facebook\.com\/plugins\/video|canva\.com|genial\.ly)/i;
const GENERIC_FRAME_TITLES = new Set(['iframe', 'frame', 'video', 'youtube video player', 'youtube', 'vimeo', 'embedded content', 'contenu integre', 'lecteur', 'player', 'media', 'carte', 'map', 'widget']);

export const formRules: EsieeRule[] = [
  {
    id: 'esiee-champ-placeholder-seul',
    title: 'Champ identifié uniquement par son texte indicatif (placeholder)',
    theme: 'formulaires',
    criteria: ['11.1'],
    status: 'violation',
    severity: 'majeure',
    confidence: 'elevee',
    explanation:
      "Ce champ n'a pas d'étiquette : seul le texte indicatif (placeholder) le décrit. Ce texte disparaît pendant la saisie, a souvent un contraste faible et n'est pas une étiquette au sens du RGAA.",
    recommendation: 'Ajoutez une étiquette visible associée au champ : <label for="id-du-champ">Intitulé</label>.',
    inapplicable: 'Aucun champ de formulaire.',
    run(ctx) {
      const fs = fields(ctx.els);
      return {
        applicable: fs.length > 0,
        findings: fs
          .filter(
            (f) =>
              (getAttr(f, 'placeholder') ?? '').trim() &&
              !labelOf(f, ctx.els) &&
              !hasAttr(f, 'aria-labelledby') &&
              !(getAttr(f, 'aria-label') ?? '').trim() &&
              !(getAttr(f, 'title') ?? '').trim(),
          )
          .map((f) => makeFinding(ctx, this, f)),
      };
    },
  },
  {
    id: 'esiee-champ-obligatoire',
    title: 'Champ obligatoire non signalé dans l’étiquette',
    theme: 'formulaires',
    criteria: ['11.10'],
    status: 'manual',
    severity: 'moderee',
    confidence: 'moyenne',
    explanation:
      "Ce champ est obligatoire (attribut required ou aria-required) mais son étiquette ne l'indique pas (ni astérisque, ni mention « obligatoire »).",
    recommendation: "Signalez le caractère obligatoire dans l'étiquette (« Nom (obligatoire) » ou « Nom * » avec une phrase d'explication de l'astérisque en début de formulaire).",
    inapplicable: 'Aucun champ obligatoire.',
    run(ctx) {
      const req = fields(ctx.els).filter((f) => hasAttr(f, 'required') || getAttr(f, 'aria-required') === 'true');
      return {
        applicable: req.length > 0,
        findings: req
          .filter((f) => {
            const label = labelOf(f, ctx.els);
            const txt = (label ? textContent(label) : '') + ' ' + (getAttr(f, 'aria-label') ?? '');
            return !/\*|obligatoire|requis|required/i.test(txt);
          })
          .map((f) => makeFinding(ctx, this, f)),
      };
    },
  },
  {
    id: 'esiee-groupe-champs',
    title: 'Boutons radio ou cases à cocher non regroupés',
    theme: 'formulaires',
    criteria: ['11.5', '11.6'],
    status: 'manual',
    severity: 'moderee',
    confidence: 'moyenne',
    explanation: 'Plusieurs boutons radio ou cases à cocher partagent le nom « {name} » sans être regroupés dans un <fieldset> avec une <legend> (ou role="group"/"radiogroup").',
    recommendation: 'Regroupez les options dans <fieldset><legend>Question posée</legend>…</fieldset>.',
    inapplicable: 'Aucun groupe de boutons radio ou de cases à cocher.',
    run(ctx) {
      const opts = ctx.els.filter((e) => e.tagName === 'input' && ['radio', 'checkbox'].includes((getAttr(e, 'type') ?? '').toLowerCase()) && getAttr(e, 'name'));
      const groups = new Map<string, El[]>();
      for (const o of opts) {
        const k = getAttr(o, 'name')!;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k)!.push(o);
      }
      const multi = [...groups.entries()].filter(([, g]) => g.length > 1);
      const findings = multi
        .filter(([, g]) => !closest(g[0], (e) => (e.tagName === 'fieldset' && childElements(e).some((c) => c.tagName === 'legend')) || ['group', 'radiogroup'].includes(getAttr(e, 'role') ?? '')))
        .map(([name, g]) => makeFinding(ctx, this, g[0], { explanation: this.explanation.replace('{name}', name) }));
      return { applicable: multi.length > 0, findings };
    },
  },
];

export const mediaRules: EsieeRule[] = [
  {
    id: 'esiee-video-sous-titres',
    title: 'Vidéo : sous-titres et transcription à vérifier',
    theme: 'medias',
    criteria: ['4.1', '4.3'],
    status: 'manual',
    severity: 'majeure',
    confidence: 'moyenne',
    explanation: "Cette vidéo n'a pas de piste de sous-titres (<track kind=\"captions\">) déclarée dans le code. Une vidéo avec du son doit avoir des sous-titres synchronisés et, selon le cas, une transcription.",
    recommendation: 'Ajoutez des sous-titres (fichier WebVTT) et une transcription textuelle à proximité de la vidéo. Si la vidéo est muette et purement décorative, indiquez-le.',
    inapplicable: 'Aucune vidéo <video>.',
    run(ctx) {
      const vids = ctx.byTag('video');
      return {
        applicable: vids.length > 0,
        findings: vids
          .filter((v) => !childElements(v).some((t) => t.tagName === 'track' && ['captions', 'subtitles'].includes((getAttr(t, 'kind') ?? 'subtitles').toLowerCase())))
          .map((v) => makeFinding(ctx, this, v)),
      };
    },
  },
  {
    id: 'esiee-audio-transcription',
    title: 'Audio : transcription à vérifier',
    theme: 'medias',
    criteria: ['4.1'],
    status: 'manual',
    severity: 'majeure',
    confidence: 'moyenne',
    explanation: 'Un contenu audio doit disposer d’une transcription textuelle accessible à proximité.',
    recommendation: 'Ajoutez la transcription sous le lecteur ou un lien adjacent vers celle-ci.',
    inapplicable: 'Aucun élément <audio>.',
    run(ctx) {
      const a = ctx.byTag('audio');
      return { applicable: a.length > 0, findings: a.map((x) => makeFinding(ctx, this, x)) };
    },
  },
  {
    id: 'esiee-media-integre',
    title: 'Média intégré (YouTube, Vimeo…) à vérifier',
    theme: 'medias',
    criteria: ['4.1', '4.3', '4.11'],
    status: 'manual',
    severity: 'majeure',
    confidence: 'moyenne',
    explanation:
      "Ce lecteur externe ({host}) n'est pas chargé pendant l'analyse (sécurité). Les sous-titres, la transcription et l'utilisation au clavier du lecteur ne peuvent pas être contrôlés automatiquement.",
    recommendation: 'Vérifiez que la vidéo a des sous-titres synchronisés (activés sur la plateforme), ajoutez une transcription dans la page et donnez un title explicite à l’iframe.',
    inapplicable: 'Aucun lecteur multimédia intégré.',
    run(ctx) {
      const frames = ctx.els.filter((e) => ['iframe', 'embed', 'object'].includes(e.tagName) && MEDIA_HOSTS.test(getAttr(e, 'src') ?? getAttr(e, 'data') ?? ''));
      return {
        applicable: frames.length > 0,
        findings: frames.map((f) => makeFinding(ctx, this, f, { explanation: this.explanation.replace('{host}', MEDIA_HOSTS.exec(getAttr(f, 'src') ?? getAttr(f, 'data') ?? '')![1]) })),
      };
    },
  },
  {
    id: 'esiee-iframe-titre-generique',
    title: "Titre d'iframe non pertinent",
    theme: 'medias',
    criteria: ['2.2'],
    status: 'manual',
    severity: 'moderee',
    confidence: 'moyenne',
    explanation: "Le titre « {title} » ne décrit pas le contenu du cadre.",
    recommendation: "Remplacez le titre par une description du contenu (ex. « Vidéo : témoignages d'alternants »).",
    inapplicable: 'Aucune iframe avec titre.',
    run(ctx) {
      const frames = ctx.byTag('iframe').filter((f) => (getAttr(f, 'title') ?? '').trim());
      return {
        applicable: frames.length > 0,
        findings: frames.filter((f) => GENERIC_FRAME_TITLES.has(norm(getAttr(f, 'title')!))).map((f) => makeFinding(ctx, this, f, { explanation: this.explanation.replace('{title}', getAttr(f, 'title')!) })),
      };
    },
  },
  {
    id: 'esiee-lecture-auto',
    title: 'Lecture automatique',
    theme: 'medias',
    criteria: ['4.10', '13.8'],
    status: 'manual',
    severity: 'majeure',
    confidence: 'elevee',
    explanation: 'Ce média démarre automatiquement (autoplay). Un son déclenché automatiquement doit pouvoir être arrêté ; un contenu en mouvement doit pouvoir être mis en pause.',
    recommendation: 'Évitez la lecture automatique, ou assurez-vous que le média est muet et dispose d’un bouton pause accessible au clavier.',
    inapplicable: 'Aucun média en lecture automatique.',
    run(ctx) {
      const auto = ctx.els.filter((e) => (['video', 'audio'].includes(e.tagName) && hasAttr(e, 'autoplay')) || (e.tagName === 'iframe' && /[?&](autoplay|auto_play)=(1|true)/i.test(getAttr(e, 'src') ?? '')));
      return { applicable: auto.length > 0, findings: auto.map((e) => makeFinding(ctx, this, e)) };
    },
  },
];

const PRESENTATIONAL_TAGS = new Set(['font', 'center', 'big', 'blink', 'marquee', 'strike', 'tt', 'basefont']);
const PRESENTATIONAL_ATTRS = ['align', 'alink', 'background', 'bgcolor', 'border', 'cellpadding', 'cellspacing', 'char', 'charoff', 'clear', 'compact', 'color', 'frameborder', 'hspace', 'link', 'marginheight', 'marginwidth', 'text', 'valign', 'vlink', 'vspace'];
const SIZE_OK = new Set(['img', 'object', 'embed', 'canvas', 'svg', 'video', 'iframe', 'input', 'source', 'col', 'colgroup']);
const INTERACTIVE = new Set(['a', 'button', 'input', 'select', 'textarea', 'summary', 'details', 'label', 'option']);

export const interactionRules: EsieeRule[] = [
  {
    id: 'esiee-clic-non-natif',
    title: 'Élément cliquable inaccessible au clavier',
    theme: 'navigation',
    criteria: ['7.1', '7.3'],
    status: 'violation',
    severity: 'critique',
    confidence: 'moyenne',
    explanation:
      "Cet élément <{tag}> réagit au clic (onclick) mais n'est ni un lien ni un bouton, et n'a pas de rôle ni de tabindex : il est inutilisable au clavier et non annoncé par les lecteurs d'écran.",
    recommendation: 'Utilisez un <button type="button"> (action) ou un lien <a href="…"> (navigation). C’est une modification de structure à faire avec l’équipe web.',
    inapplicable: 'Aucun gestionnaire de clic sur un élément non interactif.',
    run(ctx) {
      const clickable = ctx.els.filter((e) => !INTERACTIVE.has(e.tagName) && (hasAttr(e, 'onclick') || hasAttr(e, 'onmousedown') || hasAttr(e, 'onmouseup')));
      return {
        applicable: clickable.length > 0,
        findings: clickable
          .filter((e) => !hasAttr(e, 'role') || !hasAttr(e, 'tabindex'))
          .map((e) => makeFinding(ctx, this, e, { explanation: this.explanation.replace('{tag}', e.tagName) })),
      };
    },
  },
  {
    id: 'esiee-focus-masque',
    title: 'Indicateur de focus supprimé',
    theme: 'navigation',
    criteria: ['10.7'],
    status: 'manual',
    severity: 'majeure',
    confidence: 'moyenne',
    explanation: "Le style inline supprime le contour (outline) d'un élément focalisable : la personne qui navigue au clavier ne voit plus où elle se trouve.",
    recommendation: 'Retirez outline:none / outline:0, ou fournissez un indicateur de focus de remplacement bien visible (dans le thème).',
    inapplicable: 'Aucun élément focalisable avec style inline.',
    run(ctx) {
      const focusables = ctx.els.filter((e) => (INTERACTIVE.has(e.tagName) || hasAttr(e, 'tabindex')) && hasAttr(e, 'style'));
      return {
        applicable: focusables.length > 0,
        findings: focusables.filter((e) => /outline\s*:\s*(none|0)(\s|;|$)/i.test(getAttr(e, 'style')!)).map((e) => makeFinding(ctx, this, e)),
      };
    },
  },
  {
    id: 'esiee-script-contenu',
    title: 'Script présent dans le contenu',
    theme: 'navigation',
    criteria: ['7.1'],
    status: 'manual',
    severity: 'mineure',
    confidence: 'elevee',
    explanation: "Les scripts du contenu ne sont jamais exécutés pendant l'analyse (sécurité). Le comportement du composant qu'ils produisent n'est donc pas contrôlé.",
    recommendation: "Évitez les scripts dans le corps de texte. Pour contrôler leur effet, analysez l'URL de la page publiée.",
    inapplicable: 'Aucun script dans le contenu.',
    run(ctx) {
      const s = ctx.scope === 'fragment' ? ctx.byTag('script') : [];
      return { applicable: s.length > 0, findings: s.map((x) => makeFinding(ctx, this, x)) };
    },
  },
  {
    id: 'esiee-presentation-html',
    title: 'Balises ou attributs de présentation',
    theme: 'presentation',
    criteria: ['10.1'],
    status: 'violation',
    severity: 'mineure',
    confidence: 'elevee',
    explanation: "La mise en forme est faite en HTML ({detail}) au lieu de CSS. Le RGAA impose d'utiliser les feuilles de style pour la présentation.",
    recommendation: 'Remplacez ces balises/attributs par des classes ou styles CSS (ex. align="center" → style="text-align:center"). Pour les tableaux CKEditor, réglez bordures et marges dans le thème.',
    inapplicable: 'Aucune balise ou attribut de présentation.',
    run(ctx) {
      const findings = [];
      for (const e of ctx.els) {
        const bad: string[] = [];
        if (PRESENTATIONAL_TAGS.has(e.tagName)) bad.push(`<${e.tagName}>`);
        for (const a of e.attrs) {
          if (PRESENTATIONAL_ATTRS.includes(a.name) && !(a.name === 'color' && e.tagName === 'input')) bad.push(a.name);
          if ((a.name === 'width' || a.name === 'height') && !SIZE_OK.has(e.tagName)) bad.push(a.name);
          if (a.name === 'size' && !['select', 'input', 'font'].includes(e.tagName)) bad.push(a.name);
        }
        if (bad.length) findings.push(makeFinding(ctx, this, e, { explanation: this.explanation.replace('{detail}', bad.join(', ')), data: { presentation: bad } }));
      }
      return { applicable: true, findings };
    },
  },
  {
    id: 'esiee-espacement-vide',
    title: 'Paragraphes vides utilisés pour espacer',
    theme: 'presentation',
    criteria: ['10.1'],
    status: 'manual',
    severity: 'mineure',
    confidence: 'moyenne',
    explanation: "Des paragraphes vides (ou des sauts de ligne successifs) servent à créer de l'espace : certains lecteurs d'écran les annoncent comme « vide ».",
    recommendation: "Supprimez les paragraphes vides ; l'espacement doit être géré par le thème (CSS).",
    inapplicable: 'Aucun paragraphe.',
    run(ctx) {
      const ps = ctx.byTag('p');
      const empty = ps.filter((p) => !textContent(p).replace(/ /g, '').trim() && !childElements(p).some((c) => !['br'].includes(c.tagName)));
      // Un constat par groupe pour limiter le bruit.
      const findings = empty.slice(0, 1).map((p) => makeFinding(ctx, this, p, { data: { nombre: empty.length }, explanation: `${empty.length} paragraphe(s) vide(s) servent à créer de l'espace : certains lecteurs d'écran les annoncent comme « vide ».` }));
      return { applicable: ps.length > 0, findings };
    },
  },
];
