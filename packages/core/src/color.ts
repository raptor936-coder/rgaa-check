// Calculs de contraste (formule WCAG 2.x) et recherche d'une couleur proche conforme.
export type RGB = [number, number, number];

const NAMED: Record<string, string> = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', gray: '#808080',
  grey: '#808080', silver: '#c0c0c0', orange: '#ffa500', yellow: '#ffff00', navy: '#000080', purple: '#800080',
};

export function parseColor(input: string): RGB | null {
  let s = input.trim().toLowerCase();
  if (NAMED[s]) s = NAMED[s];
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split('').map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(s);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])].map((v) => Math.max(0, Math.min(255, Math.round(v)))) as RGB;
  return null;
}

export const toHex = (c: RGB) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

function channel(v: number) {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
export const luminance = (c: RGB) => 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);

export function contrastRatio(a: RGB, b: RGB): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslToRgb([h, s, l]: [number, number, number]): RGB {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

/** Luminosité HSL (0 à 1). */
export const lightness = (c: RGB) => rgbToHsl(c)[2];

/**
 * Couleur la plus proche (même teinte, même saturation, luminosité ajustée) atteignant le
 * rapport demandé face à l'autre couleur. Les deux sens (plus clair / plus foncé) sont essayés
 * et le plus petit changement est retenu. Retourne null si aucun ajustement ne suffit.
 */
export function nearestCompliantColor(color: RGB, other: RGB, target: number): string | null {
  const [h, s, l] = rgbToHsl(color);
  const at = (x: number) => hslToRgb([h, s, x]).map(Math.round) as RGB;
  const ok = (x: number) => contrastRatio(at(x), other) >= target + 0.01;
  const candidates: number[] = [];
  // Plus foncé : recherche de la luminosité la plus haute (<= l) qui convient.
  if (ok(0)) {
    let lo = 0, hi = l;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
    candidates.push(lo);
  }
  // Plus clair : luminosité la plus basse (>= l) qui convient.
  if (ok(1)) {
    let lo = l, hi = 1;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
    candidates.push(hi);
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => Math.abs(a - l) - Math.abs(b - l));
  const rgb = at(candidates[0]);
  return contrastRatio(rgb, other) >= target ? toHex(rgb) : null;
}

/** Repère la dernière déclaration `color:` (ou `background-color:` / `background:`) d'un attribut style. */
export function findColorDeclaration(style: string, prop: 'color' | 'background' = 'color'): { valueStart: number; valueEnd: number; value: string } | null {
  const name = prop === 'color' ? 'color' : 'background(?:-color)?';
  const re = new RegExp(`(^|;)\\s*${name}\\s*:\\s*([^;!]+?)\\s*(!important\\s*)?(?=;|$)`, 'gi');
  let m: RegExpExecArray | null;
  let last: { valueStart: number; valueEnd: number; value: string } | null = null;
  while ((m = re.exec(style))) {
    const value = m[2];
    const valueStart = m.index + m[0].indexOf(value, m[0].indexOf(':') + 1);
    last = { valueStart, valueEnd: valueStart + value.length, value };
  }
  return last;
}
