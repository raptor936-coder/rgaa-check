// Thématiques E – Listes (RGAA 9.3) et F – Tableaux (RGAA 5).
import type { EsieeRule } from './framework.ts';
import { makeFinding } from './framework.ts';
import type { El } from '../html/parse.ts';
import { childElements, childNodes, closest, getAttr, hasAttr, isElement, nodeIndex, startTagLoc, endTagLoc, textContent, afterTagNameOffset } from '../html/parse.ts';
import { insertAfterStartInputFix, renameTagFix } from '../fix/fixes.ts';
import type { Fix, Patch } from '../types.ts';
import type { ParsedSource } from '../html/parse.ts';

const BULLET = /^((?:\s|&nbsp;|&#160;)*)([-•–—*·▪►✓✔→]|\d{1,2}[.)]|[a-z][)])((?:\s|&nbsp;|&#160;)+)/i;
const BULLET_TEXT = /^\s*([-•–—*·▪►✓✔→]|\d{1,2}[.)]|[a-z][)])\s+\S/i;

/** Suites d'au moins deux paragraphes frères commençant par une puce ou un numéro. */
function fakeListRuns(els: El[]): El[][] {
  const runs: El[][] = [];
  const done = new Set<El>();
  for (const p of els) {
    if (p.tagName !== 'p' || done.has(p) || !BULLET_TEXT.test(textContent(p))) continue;
    const parent = p.parentNode as El;
    const sibs = childNodes(parent);
    const run: El[] = [];
    for (let i = nodeIndex(p); i < sibs.length; i++) {
      const n = sibs[i];
      if (n.nodeName === '#text' && !(n as { value: string }).value.trim()) continue;
      if (isElement(n) && n.tagName === 'p' && BULLET_TEXT.test(textContent(n))) run.push(n);
      else break;
    }
    run.forEach((x) => done.add(x));
    if (run.length >= 2) runs.push(run);
  }
  return runs;
}

/** Paragraphe qui ne contient qu'une puce ou un numéro (ex. <p>✓</p>), utilisé comme séparateur. */
const MARKER_ONLY = /^([-•–—*·▪►✓✔→☑✅➜➤◆■●○★]|\d{1,2}[.)])$/;
const isMarkerOnly = (n: El) => n.tagName === 'p' && MARKER_ONLY.test(textContent(n).replace(/\u00a0/g, ' ').trim());
const isContentParagraph = (n: El) => n.tagName === 'p' && !isMarkerOnly(n) && textContent(n).trim().length > 0;

/**
 * Suites « puce seule, paragraphe, puce seule, paragraphe… » : la puce est tapée dans son propre
 * paragraphe, au-dessus du texte qu'elle annonce. Au moins deux paires.
 */
function separatorListRuns(els: El[]): { marker: El; content: El }[][] {
  const runs: { marker: El; content: El }[][] = [];
  const done = new Set<El>();
  for (const m of els) {
    if (done.has(m) || !isMarkerOnly(m)) continue;
    const sibs = childNodes(m.parentNode as El);
    const pairs: { marker: El; content: El }[] = [];
    let pending: El | null = null;
    for (let i = nodeIndex(m); i < sibs.length; i++) {
      const n = sibs[i];
      if (n.nodeName === '#text' && !(n as { value: string }).value.trim()) continue;
      if (!isElement(n)) break;
      if (!pending && isMarkerOnly(n)) pending = n;
      else if (pending && isContentParagraph(n)) {
        pairs.push({ marker: pending, content: n });
        pending = null;
      } else break;
    }
    pairs.forEach((x) => (done.add(x.marker), done.add(x.content)));
    if (pairs.length >= 2) runs.push(pairs);
  }
  return runs;
}

/** Remplace les paires « puce seule + paragraphe » par une liste : les puces seules sont supprimées. */
function separatorListFix(ps: ParsedSource, run: { marker: El; content: El }[]): Fix | null {
  const ordered = /^\d/.test(textContent(run[0].marker).trim());
  const items: string[] = [];
  for (const { marker, content } of run) {
    const s = startTagLoc(ps, content);
    const e = endTagLoc(ps, content);
    const after = afterTagNameOffset(ps, content);
    if (!s || !e || after === undefined || !startTagLoc(ps, marker) || !endTagLoc(ps, marker)) return null;
    items.push(`<li${ps.source.slice(after, s.endOffset - 1)}>${ps.source.slice(s.endOffset, e.startOffset)}</li>`);
  }
  const first = startTagLoc(ps, run[0].marker)!;
  const last = endTagLoc(ps, run[run.length - 1].content)!;
  const tag = ordered ? 'ol' : 'ul';
  return {
    id: `fix-list-sep-${first.startOffset}`,
    kind: 'a-valider',
    label: `Transformer ces ${run.length} éléments en liste <${tag}> (puces seules supprimées)`,
    explanation:
      `Les ${run.length} paragraphes qui ne contiennent qu'une puce sont supprimés ; chaque paragraphe de texte devient un élément <li> avec ses attributs (classes, styles) et son contenu. Pour garder un symbole comme puce (ex. ✓), demandez-le au thème Drupal (CSS list-style) plutôt que de le taper. Vérifiez l’aperçu.`,
    patches: [{ start: first.startOffset, end: last.endOffset, text: `<${tag}>\n  ${items.join('\n  ')}\n</${tag}>` }],
  };
}

/** Remplace une suite de <p>- …</p> par une liste en conservant attributs et contenu. */
function fakeListFix(ps: ParsedSource, run: El[]): Fix | null {
  const ordered = /^\s*\d/.test(textContent(run[0]));
  const items: string[] = [];
  for (const p of run) {
    const s = startTagLoc(ps, p);
    const e = endTagLoc(ps, p);
    const after = afterTagNameOffset(ps, p);
    if (!s || !e || after === undefined) return null;
    const attrs = ps.source.slice(after, s.endOffset - 1);
    const inner = ps.source.slice(s.endOffset, e.startOffset);
    const m = BULLET.exec(inner);
    if (!m) return null;
    items.push(`<li${attrs}>${inner.slice(m[0].length)}</li>`);
  }
  const first = startTagLoc(ps, run[0])!;
  const last = endTagLoc(ps, run[run.length - 1])!;
  const tag = ordered ? 'ol' : 'ul';
  const patch: Patch = { start: first.startOffset, end: last.endOffset, text: `<${tag}>\n  ${items.join('\n  ')}\n</${tag}>` };
  return {
    id: `fix-list-${first.startOffset}`,
    kind: 'a-valider',
    label: `Transformer ces ${run.length} paragraphes en liste <${tag}>`,
    explanation:
      'Chaque paragraphe devient un élément <li> avec les mêmes attributs (classes, styles) et le même contenu ; seule la puce tapée à la main est retirée, la liste affichant ses propres puces. Le rendu (retrait, espacement) peut changer : vérifiez l’aperçu.',
    patches: [patch],
  };
}

export const listRules: EsieeRule[] = [
  {
    id: 'esiee-fausse-liste',
    title: 'Liste non balisée comme une liste',
    theme: 'listes',
    criteria: ['9.3'],
    status: 'manual',
    severity: 'moderee',
    confidence: 'moyenne',
    explanation:
      "Ces paragraphes consécutifs commencent par une puce ou un numéro tapé à la main : visuellement c'est une liste, mais les lecteurs d'écran ne l'annoncent pas comme telle.",
    recommendation: 'Utilisez le bouton « Liste à puces » ou « Liste numérotée » de CKEditor.',
    inapplicable: 'Aucun paragraphe.',
    run(ctx) {
      const findings = fakeListRuns(ctx.els).map((run) =>
        makeFinding(ctx, this, run[0], { fixes: [fakeListFix(ctx.p, run)], data: { paragraphes: run.length } }),
      );
      // Puce seule dans son propre paragraphe, au-dessus de chaque élément.
      for (const run of separatorListRuns(ctx.els))
        findings.push(
          makeFinding(ctx, this, run[0].marker, {
            explanation: `Les puces (« ${textContent(run[0].marker).trim()} ») sont tapées seules dans des paragraphes séparés, au-dessus de chaque élément : visuellement c'est une liste de ${run.length} éléments, mais un lecteur d'écran annonce la puce seule (par exemple « coche »), puis un paragraphe sans lien avec elle.`,
            recommendation:
              'Supprimez les paragraphes qui ne contiennent que la puce, sélectionnez les paragraphes de texte et cliquez sur « Liste à puces » dans CKEditor. Pour une puce en forme de coche, faites-la ajouter par le thème (CSS).',
            confidence: 'elevee',
            fixes: [separatorListFix(ctx.p, run)],
            data: { elements: run.length, marqueurs: run.map((x) => startTagLoc(ctx.p, x.marker)?.startOffset).filter((o) => o !== undefined) },
          }),
        );
      // Puces séparées par des <br> dans un même paragraphe.
      for (const p of ctx.byTag('p')) {
        const brs = childElements(p).filter((c) => c.tagName === 'br').length;
        if (brs < 1) continue;
        const lines = ctx.p.source
          .slice(startTagLoc(ctx.p, p)?.endOffset ?? 0, endTagLoc(ctx.p, p)?.startOffset ?? 0)
          .split(/<br\s*\/?>/i)
          .map((l) => l.replace(/<[^>]+>/g, ''))
          .filter((l) => l.trim());
        if (lines.length >= 2 && lines.filter((l) => BULLET_TEXT.test(l.replace(/&nbsp;/g, ' '))).length >= 2)
          findings.push(
            makeFinding(ctx, this, p, {
              explanation: 'Ce paragraphe contient plusieurs lignes séparées par des retours à la ligne (<br>) et commençant par une puce : c’est une liste visuelle non balisée.',
            }),
          );
      }
      return { applicable: ctx.byTag('p').length > 0, findings };
    },
  },
];

/* --------------------------------- Tableaux --------------------------------- */

const isPresentation = (t: El) => ['presentation', 'none'].includes((getAttr(t, 'role') ?? '').toLowerCase());
const rowsOf = (t: El): El[] => {
  const out: El[] = [];
  const rec = (n: El) => {
    for (const c of childElements(n)) {
      if (c.tagName === 'table') continue; // tableaux imbriqués traités séparément
      if (c.tagName === 'tr') out.push(c);
      else if (['thead', 'tbody', 'tfoot'].includes(c.tagName)) rec(c);
    }
  };
  rec(t);
  return out;
};
const cellsOf = (tr: El) => childElements(tr).filter((c) => c.tagName === 'td' || c.tagName === 'th');
const hasCaption = (t: El) =>
  childElements(t).some((c) => c.tagName === 'caption' && textContent(c)) ||
  !!(getAttr(t, 'aria-label') ?? '').trim() ||
  hasAttr(t, 'aria-labelledby') ||
  !!(getAttr(t, 'title') ?? '').trim();

export const tableRules: EsieeRule[] = [
  {
    id: 'esiee-tableau-sans-entete',
    title: 'Tableau sans cellule d’en-tête',
    theme: 'tableaux',
    criteria: ['5.6', '5.3'],
    status: 'manual',
    severity: 'majeure',
    confidence: 'moyenne',
    explanation:
      "Ce tableau n'a aucune cellule d'en-tête (<th>). S'il présente des données, les lecteurs d'écran ne peuvent pas associer chaque cellule à son en-tête. S'il sert uniquement à la mise en page, il doit porter role=\"presentation\".",
    recommendation:
      "Tableau de données : dans CKEditor, définissez la première ligne (et/ou colonne) comme en-tête. Tableau de mise en page : préférez une mise en page CSS, ou ajoutez role=\"presentation\".",
    inapplicable: 'Aucun tableau.',
    run(ctx) {
      const tables = ctx.byTag('table');
      const findings = [];
      for (const t of tables) {
        if (isPresentation(t)) continue;
        const rows = rowsOf(t);
        if (rows.length < 2 || Math.max(...rows.map((r) => cellsOf(r).length)) < 2) continue;
        if (rows.some((r) => cellsOf(r).some((c) => c.tagName === 'th'))) continue;
        const firstCells = cellsOf(rows[0]);
        const patches: Patch[] = [];
        let ok = true;
        for (const c of firstCells) {
          const fix = renameTagFix(ctx.p, c, 'th', { kind: 'a-valider', label: '', explanation: '' });
          const at = afterTagNameOffset(ctx.p, c);
          if (!fix || at === undefined || hasAttr(c, 'scope')) { ok = false; break; }
          // Le renommage du nom de balise ouvrante et l'insertion de scope se font au même endroit : on combine.
          const [open, close] = fix.patches;
          patches.push({ start: open.start, end: open.end, text: 'th scope="col"' }, close);
        }
        findings.push(
          makeFinding(ctx, this, t, {
            fixes: [
              ok && patches.length
                ? {
                    id: `fix-th-${patches[0].start}`,
                    kind: 'a-valider',
                    label: 'Transformer la première ligne en en-têtes de colonnes (<th scope="col">)',
                    explanation:
                      "À choisir si la première ligne contient bien les intitulés des colonnes. Contenu et attributs des cellules conservés ; le texte peut s'afficher en gras et centré selon le thème.",
                    patches,
                  }
                : null,
            ],
          }),
        );
      }
      return { applicable: tables.length > 0, findings };
    },
  },
  {
    id: 'esiee-tableau-sans-titre',
    title: 'Tableau de données sans titre',
    theme: 'tableaux',
    criteria: ['5.4', '5.1'],
    status: 'manual',
    severity: 'mineure',
    confidence: 'faible',
    explanation: "Ce tableau de données n'a pas de titre (<caption>, aria-label…). Un titre est nécessaire lorsque le contexte ne suffit pas à comprendre le contenu du tableau.",
    recommendation: 'Ajoutez une légende (« Légende » dans CKEditor) qui résume le contenu du tableau, sauf si un titre juste au-dessus le décrit déjà clairement.',
    inapplicable: 'Aucun tableau de données.',
    run(ctx) {
      const data = ctx.byTag('table').filter((t) => !isPresentation(t) && rowsOf(t).some((r) => cellsOf(r).some((c) => c.tagName === 'th')));
      return {
        applicable: data.length > 0,
        findings: data
          .filter((t) => !hasCaption(t))
          .map((t) =>
            makeFinding(ctx, this, t, {
              fixes: [
                insertAfterStartInputFix(ctx.p, t, '<caption>{value}</caption>', {
                  kind: 'editoriale',
                  label: 'Ajouter une légende (<caption>)',
                  explanation: 'La légende est affichée au-dessus du tableau. Rédigez-la à partir du contenu réel.',
                  inputLabel: 'Titre du tableau',
                }),
              ],
            }),
          ),
      };
    },
  },
  {
    id: 'esiee-tableau-presentation',
    title: 'Tableau de mise en page avec des éléments de tableau de données',
    theme: 'tableaux',
    criteria: ['5.8'],
    status: 'violation',
    severity: 'majeure',
    confidence: 'elevee',
    explanation: 'Ce tableau est déclaré de mise en page (role="presentation") mais contient des éléments propres aux données (<th>, <caption>, <thead>, scope, headers).',
    recommendation: "Choisissez : tableau de données (retirez role=\"presentation\") ou de mise en page (remplacez <th> par <td>, retirez caption/thead/scope).",
    inapplicable: 'Aucun tableau de mise en page.',
    run(ctx) {
      const pres = ctx.byTag('table').filter(isPresentation);
      return {
        applicable: pres.length > 0,
        findings: pres
          .filter((t) => {
            const inner = ctx.els.filter((e) => closest(e, (x) => x.tagName === 'table') === t);
            return inner.some((e) => ['th', 'caption', 'thead', 'tfoot'].includes(e.tagName) || hasAttr(e, 'scope') || hasAttr(e, 'headers'));
          })
          .map((t) => makeFinding(ctx, this, t)),
      };
    },
  },
  {
    id: 'esiee-th-scope',
    title: 'En-têtes de lignes et de colonnes sans portée',
    theme: 'tableaux',
    criteria: ['5.7'],
    status: 'manual',
    severity: 'moderee',
    confidence: 'faible',
    explanation:
      "Ce tableau a des en-têtes en première ligne et en première colonne, sans attribut scope. L'association entre cellules et en-têtes peut être mal restituée.",
    recommendation: 'Ajoutez scope="col" aux en-têtes de colonnes et scope="row" aux en-têtes de lignes.',
    inapplicable: 'Aucun tableau avec en-têtes de lignes et de colonnes.',
    run(ctx) {
      const findings = [];
      let applicable = false;
      for (const t of ctx.byTag('table')) {
        if (isPresentation(t)) continue;
        const rows = rowsOf(t);
        if (rows.length < 2) continue;
        const colHeaders = cellsOf(rows[0]).filter((c) => c.tagName === 'th');
        const rowHeaders = rows.slice(1).map((r) => cellsOf(r)[0]).filter((c) => c && c.tagName === 'th');
        if (!colHeaders.length || !rowHeaders.length) continue;
        applicable = true;
        const missing = [...colHeaders.map((c) => [c, 'col'] as const), ...rowHeaders.map((c) => [c, 'row'] as const)].filter(([c]) => !hasAttr(c, 'scope') && !hasAttr(c, 'id'));
        if (!missing.length) continue;
        const patches: Patch[] = [];
        for (const [c, scope] of missing) {
          const at = afterTagNameOffset(ctx.p, c);
          if (at !== undefined) patches.push({ start: at, end: at, text: ` scope="${scope}"` });
        }
        findings.push(
          makeFinding(ctx, this, t, {
            fixes: [
              patches.length === missing.length
                ? {
                    id: `fix-scope-${patches[0].start}`,
                    kind: 'sure',
                    label: `Ajouter scope="col"/"row" aux ${missing.length} en-têtes`,
                    explanation: "Première ligne : scope=\"col\" ; première cellule des lignes suivantes : scope=\"row\". Aucun effet visuel. Vérifiez qu'il s'agit bien des en-têtes.",
                    patches,
                  }
                : null,
            ],
          }),
        );
      }
      return { applicable, findings };
    },
  },
];
