// Where things go in each format (D-066): the words, the phone, the browser window, the opening's words and card,
// and the closing card. Words stay inside the format's safe area (formats.js); the phone, the window and the card
// carry no words of ours, so they may reach past it, and below the frame in the shorter formats.
import { FORMATS, safeArea } from './formats.js';

export const PHONE = { w: 390, h: 844 }; // CSS px of the phone the site is photographed on (capture.mjs)
export const DESKTOP = { w: 1440, h: 900 };
export const BEZEL = 0.034; // of the screen's width, each side
export const BAR = 0.032; // a browser window's top bar, of its width

/** A phone's screen of width `sw` with its top-left at (cx - body/2, top): its rect and its body's. */
function phoneAt(cx, top, sw) {
  const b = Math.round(sw * BEZEL), sh = Math.round((sw * PHONE.h) / PHONE.w);
  return { screen: { x: Math.round(cx - sw / 2), y: top + b, w: sw, h: sh }, body: { x: Math.round(cx - sw / 2) - b, y: top, w: sw + 2 * b, h: sh + 2 * b }, bezel: b };
}
/** A browser window of width `w` centred at (cx, cy): the page's rect, its top bar's and the whole window's. */
function windowAt(cx, cy, w) {
  const bar = Math.round(w * BAR), ph = Math.round((w * DESKTOP.h) / DESKTOP.w), h = ph + bar;
  const x = Math.round(cx - w / 2), y = Math.round(cy - h / 2);
  return { frame: { x, y, w, h }, bar: { x, y, w, h: bar }, page: { x, y: y + bar, w, h: ph } };
}

/**
 * Every rect a format needs, in px of that format. `dir`: in the wide format the words take the reading side.
 * `sample`: the top of the safe area is kept for the "Sample content" label.
 */
export function geometry(format, dir = 'ltr', { sample = false } = {}) {
  const g = place(format, dir), band = sample ? Math.round((84 * Math.min(g.W, g.H)) / 1080) : 0;
  if (!band) return g;
  const down = (r) => ({ ...r, y: r.y + band, h: r.h - band });
  return { ...g, words: down(g.words), hookWords: down(g.hookWords), end: [down(g.end[0]), ...g.end.slice(1)] };
}

function place(format, dir) {
  const f = FORMATS[format], s = safeArea(format), W = f.w, H = f.h;
  if (format === '16x9') {
    const split = Math.round(W * 0.44), rtl = dir === 'rtl';
    const words = { x: s.left, y: s.top, w: split - s.left - 40, h: H - s.top - s.bottom };
    const flip = (r) => (rtl ? { ...r, x: W - r.x - r.w } : r);
    const stageCx = rtl ? (W - split) / 2 : split + (W - split) / 2;
    return {
      W, H, safe: s, wide: true,
      words: flip(words), hookWords: flip(words),
      phone: phoneAt(stageCx, 60, Math.round((H - 120) / (PHONE.h / PHONE.w + 2 * BEZEL))),
      window: windowAt(rtl ? (W - split + 40) / 2 : split - 40 + (W - split + 40) / 2, H / 2, W - split - 20),
      hookCard: { cx: stageCx, y: 150, w: 400 },
      end: [{ x: s.left, y: s.top, w: W - s.left - s.right, h: H - s.top - s.bottom }],
    };
  }
  const k = W / 1080, r = (v) => Math.round(v * k);
  const vertical = format === '9x16' || format === 'status';
  const wordsH = r(vertical ? 300 : format === '4x5' ? 230 : 200);
  const words = { x: s.left, y: s.top, w: W - s.left - s.right, h: wordsH };
  const stageTop = s.top + wordsH + r(30);
  // Tall formats show the whole phone; the others a larger phone whose foot leaves the frame.
  const sw = vertical ? Math.floor((H - stageTop - r(70)) / (PHONE.h / PHONE.w + 2 * BEZEL)) : r(format === '4x5' ? 500 : 460);
  // In the tall formats the window is a little wider than the frame, as if the camera were close to it, and sits
  // between the words and the apps' lower band rather than in it.
  const winW = vertical ? Math.round(W * 1.08) : r(960);
  const winCy = vertical ? Math.round((stageTop + H - s.bottom + r(140)) / 2) : stageTop + (H - stageTop - r(70)) / 2 + r(60);
  const end = vertical
    ? [{ x: s.left, y: s.top, w: W - s.left - s.right, h: s.lowerFrom - s.top }, { x: s.lowerSide, y: s.lowerFrom, w: W - 2 * s.lowerSide, h: H - s.bottom - s.lowerFrom }]
    : [{ x: s.left, y: s.top, w: W - s.left - s.right, h: H - s.top - s.bottom }];
  return {
    W, H, safe: s, wide: false, words,
    hookWords: { x: s.left, y: s.top, w: W - s.left - s.right, h: vertical ? s.lowerFrom - s.top : r(format === '4x5' ? 520 : 440) },
    phone: phoneAt(W / 2, stageTop, sw),
    window: windowAt(W / 2, winCy, winW),
    hookCard: { cx: W / 2, y: s.top + r(vertical ? 660 : format === '4x5' ? 560 : 480), w: r(vertical ? 470 : 400) },
    end,
  };
}

// The 3D phone's photographs (D-068): their size in px, and the share of their height the phone fills seen from
// the front. device.html frames the phone to match.
export const DEVICE_SHOT = { w: 700, h: 1300, fill: 0.88 };

/**
 * Where a photograph of the 3D phone goes so that the phone in it stands in `body` ({x, y, w, h}), centred on it.
 * A little smaller than `body`, so the near corner of a turned phone stays clear of the words above.
 */
export function deviceRect(body) {
  const h = Math.round((body.h * 0.95) / DEVICE_SHOT.fill), w = Math.round((h * DEVICE_SHOT.w) / DEVICE_SHOT.h);
  return { left: Math.round(body.x + body.w / 2 - w / 2), top: Math.round(body.y + body.h / 2 - h / 2), width: w, height: h };
}

// The 3D laptop's photographs (D-074): their size, and the share of it the laptop fills, turned up to `turn` degrees.
export const LAPTOP_SHOT = { w: 1400, h: 1050, fill: 0.94, turn: 20 };

/** Where the 3D laptop stands in a format: the whole of it below the words, or beside them in the wide format. */
export function laptopBody(g) {
  const ratio = LAPTOP_SHOT.h / LAPTOP_SHOT.w;
  const at = (cx, cy, w) => { const h = Math.round(w * ratio); return { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: Math.round(w), h }; };
  if (g.wide) {
    const b = g.phone.body, w = 1040, cx = b.x + b.w / 2;
    return at(Math.min(g.W - w / 2 - 30, Math.max(w / 2 + 30, cx)), g.H / 2, w);
  }
  const k = g.W / 1080, top = g.phone.body.y, tall = g.H / g.W > 1.5;
  const bottom = g.H - (tall ? 420 : 60) * k, w = Math.min(g.W - 70 * k, (bottom - top) / ratio);
  return at(g.W / 2, (top + bottom) / 2, w);
}
/** Where a photograph of the 3D laptop goes so that the laptop in it fills `body`. */
export function laptopRect(body) {
  const w = body.w / LAPTOP_SHOT.fill, h = (w * LAPTOP_SHOT.h) / LAPTOP_SHOT.w;
  return { left: Math.round(body.x + body.w / 2 - w / 2), top: Math.round(body.y + body.h / 2 - h / 2), width: Math.round(w), height: Math.round(h) };
}

/** The room a product's film has in a format (D-071): below the words, or beside them in the wide format. */
export function productArea(g) {
  if (g.wide) {
    const b = g.phone.body, cx = b.x + b.w / 2, w = Math.round(g.W * 0.5);
    return { x: Math.round(Math.min(g.W - w - 40, Math.max(40, cx - w / 2))), y: 70, w, h: g.H - 140 };
  }
  const k = g.W / 1080, top = g.phone.body.y + Math.round(20 * k), side = Math.round(90 * k);
  return { x: side, y: top + Math.round(20 * k), w: g.W - 2 * side, h: g.H - top - Math.round((g.H / g.W > 1.5 ? 300 : 110) * k) };
}
/** Where a film's frame goes at `at` (between chapters) so that the part its product uses fills `area`. */
export function productRect(p, area, at = 0) {
  const i = Math.min(p.boxes.length - 1, Math.floor(at)), a = p.boxes[i], b = p.boxes[Math.min(p.boxes.length - 1, i + 1)], t = at - i;
  const v = (k) => a[k] + (b[k] - a[k]) * t;
  const bw = v('w') * p.w, bh = v('h') * p.h, k = Math.min(area.w / bw, area.h / bh);
  return { left: Math.round(area.x + (area.w - bw * k) / 2 - v('x') * p.w * k), top: Math.round(area.y + (area.h - bh * k) / 2 - v('y') * p.h * k),
    width: Math.round(p.w * k), height: Math.round(p.h * k) };
}
