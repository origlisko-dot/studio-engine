// Colours as the browser reports them (hex, rgb() or rgba()), for the compositions (D-066).

/** [r, g, b, a] from "#rgb", "#rrggbb", "rgb(r, g, b)" or "rgba(r, g, b, a)", or null. */
export function parse(color) {
  const s = String(color || '').trim();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16)).concat(1);
  m = /^#([0-9a-f]{6})$/i.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(s);
  if (m) {
    const a = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return [+m[1], +m[2], +m[3], a];
  }
  return null;
}

/** The colour with alpha `a` (or the colour itself when it cannot be read). */
export function alpha(color, a) {
  const c = parse(color);
  return c ? `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})` : color;
}

const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
/** WCAG relative luminance (0 black to 1 white). */
export function luminance(color) {
  const c = parse(color) || [0, 0, 0, 1];
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}
/** WCAG contrast ratio between two colours. */
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** Near-black or white, whichever reads better on `bg`. */
export const inkOn = (bg) => (contrast(bg, '#111312') >= contrast(bg, '#ffffff') ? '#111312' : '#ffffff');
