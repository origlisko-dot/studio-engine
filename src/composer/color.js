// Colour maths for composed sites (D-035): parsing computed CSS colours, WCAG 2.0 relative
// luminance and contrast, and the accent variants that keep text readable whatever accent the
// owner picks. No dependencies.

/** Parse a computed CSS colour (rgb()/rgba(), color(srgb …), #rrggbb) to [r, g, b, a] (0–255, 0–1), or null. */
export function parseColor(s) {
  if (!s) return null;
  s = String(s).trim();
  if (s === 'transparent') return [0, 0, 0, 0];
  let m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const t = m[1].split(/[\s,/]+/).filter(Boolean);
    const num = (v, pct) => (v.endsWith('%') ? parseFloat(v) * pct : parseFloat(v));
    const p = [num(t[0] || '', 2.55), num(t[1] || '', 2.55), num(t[2] || '', 2.55), t[3] === undefined ? 1 : num(t[3], 0.01)];
    return p.every(Number.isFinite) ? p : null;
  }
  m = /^color\(srgb\s+([^)]+)\)$/i.exec(s);
  if (m) {
    const [rgb, a] = m[1].split('/');
    const p = rgb.trim().split(/\s+/).map(parseFloat);
    if (p.length < 3 || p.some((v) => !Number.isFinite(v))) return null;
    return [p[0] * 255, p[1] * 255, p[2] * 255, a === undefined ? 1 : parseFloat(a)];
  }
  m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (m) {
    const x = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
    return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16), 1];
  }
  return null;
}

/** fg drawn with its alpha over an opaque bg. */
export const over = (fg, bg) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat(1);

/** WCAG 2.0 relative luminance of [r, g, b] (0–255). */
export function luminance([r, g, b]) {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** WCAG contrast ratio of two opaque colours (1–21). */
export function contrast(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t);

/** Near-black or white, whichever reads better on `bg` (text on an accent-coloured button). */
export function inkOn(bg) {
  const dark = [17, 19, 18], light = [255, 255, 255];
  return hex(contrast(dark, bg) >= contrast(light, bg) ? dark : light);
}

/**
 * `fg` moved towards black or white just far enough to reach `min` contrast on `bg` (accent used as
 * text, e.g. small labels). Returns `fg` unchanged when it already passes.
 */
export function readable(fg, bg, min = 4.5) {
  if (contrast(fg, bg) >= min) return hex(fg);
  const target = luminance(bg) > 0.18 ? [0, 0, 0] : [255, 255, 255];
  for (let t = 0.05; t <= 1.0001; t += 0.05) { const c = mix(fg, target, t); if (contrast(c, bg) >= min) return hex(c); }
  return hex(target);
}

/**
 * CSS custom properties that carry the site accent to the page and its components:
 * --fe-accent / --accent (components read --accent), --cx-accent-text (accent as readable text on
 * the page background) and --fe-accent-ink (text colour on accent-coloured surfaces).
 */
export function accentVars(accentHex, bgColor) {
  const acc = parseColor(accentHex) || parseColor('#d8fc83');
  const bg = parseColor(bgColor) || [17, 19, 18, 1];
  // Accent text sits on the page and on cards and tinted sections, up to 6% of the text colour over the
  // page (D-044). It is made readable against that surface, so it passes on the page and on every card:
  // measured against the page alone, the feature numbers on a card came to 4.41:1 on the light studio page.
  const surface = mix(bg, luminance(bg) > 0.18 ? [0, 0, 0] : [255, 255, 255], 0.06);
  return { '--fe-accent': hex(acc), '--accent': hex(acc), '--cx-accent-text': readable(acc, surface), '--fe-accent-ink': inkOn(acc) };
}

/**
 * An accent-coloured band (D-057): its text colour (near-black or white, as on accent buttons) and its
 * background, the accent itself, or moved just far enough from the text colour for body text to reach
 * 4.5:1. For a mid-tone accent neither black nor white text gets there (at best about 4.3:1).
 */
export function bandVars(accentHex) {
  const acc = parseColor(accentHex) || parseColor('#d8fc83');
  const ink = inkOn(acc);
  return { '--cx-a-band': readable(acc, parseColor(ink)), '--cx-a-ink': ink };
}
