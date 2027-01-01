// The product's film as a scene of its own (D-071): which film an exported site has, and how the video plays it.
// The frames are the site's own files; nothing is photographed again.
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { filmOf } from '../../../src/composer/sections.js';
import { checkFilm, frameAt, frameName } from '../../../src/render/film.js';
import { FPS } from '../src/timeline.js';

export const PRODUCT = {
  full: { hold: 1.3, move: 1.1, max: 16 }, // seconds: the `product` style
  brief: { hold: 0.8, move: 0.7, max: 8 }, // before a tour (--with-product)
  lead: 10, // frames the product takes to arrive
};

const clean = (t) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim() : '');
const list = (v) => (Array.isArray(v) ? v : []);

/** A story's copy in `lang`, falling back to English field by field, as the site does. */
function copyIn(sec, lang) {
  const en = (sec.copy && sec.copy.en) || {}, cur = (sec.copy && sec.copy[lang]) || {}, out = { ...en };
  for (const [k, v] of Object.entries(cur)) if (v !== '' && v != null && !(Array.isArray(v) && !v.length)) out[k] = v;
  return out;
}

/**
 * The first product film of an exported site: on its home page, else on another page. Null when it has none,
 * or when the film's files are not all there.
 * @returns {Promise<null|{dir:string, film:Object, chapters:{title:string, body:string}[], label:string}>}
 *   dir: the film's folder in the site; chapters: the story's own, empty when it has only the built-in samples
 */
export async function findProduct(site, siteDir, lang = site.lang || 'en') {
  const all = [...list(site.sections), ...list(site.pages).flatMap((p) => list(p && p.sections))];
  for (const sec of all) {
    const known = sec && sec.type === 'story' && sec.params ? filmOf(sec.params.film) : null;
    if (!known) continue;
    try {
      const base = join(siteDir, ...known.src.split('/').filter(Boolean));
      const film = checkFilm(JSON.parse(await readFile(join(base, 'film.json'), 'utf8')));
      for (const set of Object.keys(film.sets)) {
        for (let f = 0; f < film.frames; f++) if (!(await stat(join(base, ...frameName(film, set, f).split('/')))).isFile()) throw new Error('missing');
      }
      const c = copyIn(sec, lang);
      return { dir: known.src, film, label: clean(c.sampleLabel), chapters: list(c.chapters).slice(0, 12).map((x) => ({ title: clean(x && x.title), body: clean(x && x.body) })) };
    } catch { /* a broken film: try the next */ }
  }
  return null;
}

const ease = (x) => x * x * (3 - 2 * x);

/** The film's frame for each stop of the scene: the story's chapters as on the site, else the film's own. */
export function productMarks(film, chapters) {
  const n = chapters.length > 1 ? chapters.length : Math.min(12, film.chapters.length);
  return Array.from({ length: n }, (_, i) => Math.round(frameAt(film, i, n)));
}

/**
 * How the video plays the film: it rests on each chapter and moves to the next. Longer than `max` seconds,
 * everything is shortened alike.
 * @returns {{map:number[], at:number[], holds:{from:number,to:number}[], words:Object[]}}  map: the film's frame
 *   per video frame; at: where between the chapters that frame is
 */
export function productPlan(film, chapters, t = PRODUCT.full) {
  const marks = productMarks(film, chapters), n = marks.length;
  const k = Math.min(1, t.max / (n * t.hold + (n - 1) * t.move));
  const hold = Math.max(8, Math.round(t.hold * k * FPS)), move = Math.max(6, Math.round(t.move * k * FPS));
  const map = [], at = [], holds = [], words = [];
  marks.forEach((m, i) => {
    if (i) for (let j = 1; j <= move; j++) { const e = ease(j / (move + 1)); map.push(Math.round(marks[i - 1] + (m - marks[i - 1]) * e)); at.push(+(i - 1 + e).toFixed(3)); }
    const from = map.length, len = hold + (i ? 0 : PRODUCT.lead) + (i === n - 1 ? 12 : 0);
    for (let j = 0; j < len; j++) { map.push(m); at.push(i); }
    holds.push({ from, to: map.length });
    const text = chapters.length > 1 ? chapters[i].title : '';
    if (text) words.push({ stop: i, count: n, from: i ? from - Math.round(move * 0.4) : 0, to: map.length + (i < n - 1 ? move - Math.round(move * 0.4) : 0), text });
  });
  return { map, at, holds, words };
}

/** The shape of the film for a video format: the tall one in tall formats, when the film has it. */
export const setFor = (film, w, h) => (film.sets.tall && (h > w * 1.1 || !film.sets.wide) ? 'tall' : 'wide');
const WHOLE = { x: 0, y: 0, w: 1, h: 1 };

/**
 * The part of the frame to fit at each chapter: halfway between that chapter's own extent and the extent of
 * all of them, so a far shot comes nearer and a close-up still feels close.
 */
export function framing(boxes) {
  const x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w)), y1 = Math.max(...boxes.map((b) => b.y + b.h));
  const r = (v) => Math.round(v * 1000) / 1000;
  return boxes.map((b) => ({ x: r((b.x + x0) / 2), y: r((b.y + y0) / 2), w: r((b.w + x1 - x0) / 2), h: r((b.h + y1 - y0) / 2) }));
}

/** What the composition needs for one format. `bounds`: per set, the product's extent at each chapter, 0..1. */
export function productProps({ dir, film, chapters, bounds = {} }, w, h, brief = false) {
  const set = setFor(film, w, h), s = film.sets[set], n = productMarks(film, chapters).length;
  const boxes = bounds[set] && bounds[set].length === n ? framing(bounds[set]) : Array(n).fill(WHOLE);
  return { dir: `site/${dir}`, w: s.w, h: s.h, boxes, files: Array.from({ length: film.frames }, (_, f) => frameName(film, set, f)),
    ...productPlan(film, chapters, brief ? PRODUCT.brief : PRODUCT.full) };
}

/** Runs in the page: for each frame, the extent of its opaque part as shares of the frame, with a margin. */
export async function measureBounds(urls) {
  const out = [];
  for (const u of urls) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    const img = new Image(); img.src = u; await img.decode();
    const W = 200, H = Math.max(1, Math.round((200 * img.naturalHeight) / img.naturalWidth));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (d[(y * W + x) * 4 + 3] < 128) continue; // the product itself; its faint shadow may reach further
      x0 = Math.min(x0, x / W); x1 = Math.max(x1, (x + 1) / W); y0 = Math.min(y0, y / H); y1 = Math.max(y1, (y + 1) / H);
    }
    if (x1 <= x0 || y1 <= y0) { out.push({ x: 0, y: 0, w: 1, h: 1 }); continue; }
    const m = 0.02, r = (v) => Math.round(v * 1000) / 1000;
    x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(1, x1 + m); y1 = Math.min(1, y1 + m);
    out.push({ x: r(x0), y: r(y0), w: r(x1 - x0), h: r(y1 - y0) });
  }
  return out;
}
