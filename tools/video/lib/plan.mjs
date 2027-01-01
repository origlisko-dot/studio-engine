// What a promo video shows, and when (D-066): the parts of the site its tour stops at, where the page is scrolled
// on every frame, the words over each stop, the opening lines and the closing card. Plain functions of what the
// capture read from the page, so the tests can check them without a browser.
import { FPS, wordsOf } from '../src/timeline.js';

export const TIMING = {
  intro: 18, // frames: the phone or the page arrives while the first stop holds
  hold: 2.0, // seconds at each stop
  perChapter: 1.2, // seconds for each chapter of a 3D story the tour plays through
  scrubMin: 3.6, scrubMax: 8, // seconds, bounds of that play-through
  cutAt: 2.2, // screens: farther than this, the tour cross-fades instead of scrolling
  moveMin: 16, moveMax: 34, // frames for a scroll from one stop to the next
};

// What a part is worth when the tool chooses the stops. The opening comes first and a call to action last.
export const WORTH = { hero3d: 10, heroimage: 10, story: 9, phone: 9, laptop: 9, configurator: 8, cta: 8, compare: 7, gallery: 7, features: 6, counter: 6, contact: 6, statement: 5, specs: 5, image: 4, quote: 4, faq: 3, form: 2, text: 2 };
const OPENING = new Set(['hero3d', 'heroimage']);
const CLOSING = ['cta', 'contact', 'form'];

/** Whether the tool may choose to stop at a part. */
export const canStop = (s) => !!WORTH[s.type] && (OPENING.has(s.type) || !!s.hero || !!s.heading || !!s.text);

/**
 * The parts the tour stops at, in page order: `want` (types or ids) when given, else up to `max` chosen by worth.
 * @param {{uid:string, type:string, heading:string, text:string}[]} sections  in page order
 */
export function chooseStops(sections, { want = [], max = 5 } = {}) {
  if (want.length) {
    const picked = sections.filter((s) => want.includes(s.uid) || want.includes(s.type));
    if (!picked.length) throw new Error(`None of the parts asked for (${want.join(', ')}) is on the page. Its parts: ${sections.map((s) => `${s.type} (${s.uid})`).join(', ')}`);
    return picked;
  }
  const order = new Map(sections.map((s, i) => [s, i]));
  const opens = (s) => OPENING.has(s.type) || !!s.hero; // a 3D phone can be the opening too (D-069)
  const cands = sections.filter(canStop);
  const first = cands[0] && opens(cands[0]) ? cands[0] : null;
  let last = null;
  for (const type of CLOSING) { last = [...cands].reverse().find((s) => s.type === type && s !== first) || null; if (last) break; }
  const fixed = [first, last].filter(Boolean).slice(0, max);
  const rest = cands.filter((s) => s !== first && s !== last).sort((a, b) => WORTH[b.type] - WORTH[a.type] || order.get(a) - order.get(b));
  return [...fixed, ...rest.slice(0, Math.max(0, max - fixed.length))].sort((a, b) => order.get(a) - order.get(b));
}

const easeInOut = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
/** Speeds up over the first and last `a` of the way and is steady in between, as a visitor scrolls through a story. */
export function steady(x, a = 0.18) {
  const v = 1 / (1 - a);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x < a) return (v * x * x) / (2 * a);
  if (x <= 1 - a) return v * (a / 2) + v * (x - a);
  return 1 - (v * (1 - x) ** 2) / (2 * a);
}
export const moveFrames = (dist, vh, t = TIMING) => Math.round(Math.min(t.moveMax, Math.max(t.moveMin, t.moveMin + (12 * dist) / vh)));
/** Whether the tour plays through a part instead of holding still: a 3D story, or a 3D phone whose screens follow the scroll, much taller than the screen. */
export const playsThrough = (sec, vh) => (sec.type === 'story' || sec.type === 'phone' || sec.type === 'laptop') && sec.chapters > 1 && sec.height > 1.4 * vh;
const scrubFrames = (sec, t) => Math.round(Math.min(t.scrubMax, Math.max(t.scrubMin, sec.chapters * t.perChapter)) * FPS);

/**
 * Where the page is scrolled on each frame of the tour, for one device.
 * @param {{h:number, height:number, header:number, sections:Object[]}} device  h: the screen; height: the page;
 *   header: the height of a header that stays on screen
 * @param {{uid:string}[]} stops
 * @returns {{frames:{y:number, stop:number, scrub?:true}[], captions:{from:number, to:number, stop:number}[], cuts:number[],
 *   holds:{from:number, to:number}[]}}  cuts: frames where the tour cross-fades from the frame before; holds: per
 *   stop, the frames where the page rests on it (or plays through it)
 */
export function tourPlan(device, stops, t = TIMING) {
  const vh = device.h, maxY = Math.max(0, device.height - vh), header = device.header || 0;
  const clampY = (v) => Math.max(0, Math.min(maxY, Math.round(v)));
  const hold = Math.round(t.hold * FPS);
  const frames = [], captions = [], cuts = [], holds = [];
  let y = null;
  stops.forEach((s, i) => {
    const sec = device.sections.find((x) => x.uid === s.uid);
    if (!sec) throw new Error(`The part ${s.uid} is not on the ${device.name || 'page'}.`);
    const scrub = playsThrough(sec, vh);
    const at = i === 0 && sec.top <= header + 2 ? 0 : clampY(sec.top - header);
    const end = scrub ? clampY(sec.top + sec.height - vh) : at;
    let capFrom = frames.length;
    if (y !== null && at !== y) {
      const dist = Math.abs(at - y);
      if (dist > t.cutAt * vh) cuts.push(frames.length);
      else {
        const n = moveFrames(dist, vh, t);
        for (let k = 1; k <= n; k++) frames.push({ y: Math.round(y + (at - y) * easeInOut(k / n)), stop: i });
        capFrom = frames.length - Math.round(n * 0.4);
      }
    }
    const n = (i === 0 ? t.intro : 0) + (scrub ? scrubFrames(sec, t) : hold);
    const from = frames.length;
    for (let k = 0; k < n; k++) frames.push(scrub ? { y: Math.round(at + (end - at) * steady(k / Math.max(1, n - 1))), stop: i, scrub: true } : { y: at, stop: i });
    captions.push({ from: capFrom, to: frames.length, stop: i });
    holds.push({ from, to: frames.length });
    y = end;
  });
  return { frames, captions, cuts, holds };
}

const MIN_WORDS_FRAMES = 20;
/**
 * The words over the tour: each stop's heading; through a 3D story, the title of the chapter on screen (from the
 * page, frame by frame), with chapters seen for less than MIN_WORDS_FRAMES folded into their neighbour.
 * @param {(null|{index:number, title:string})[]} chapters  per frame of the tour
 */
export function tourWords(plan, stops, chapters = []) {
  const out = [];
  for (const c of plan.captions) {
    const s = stops[c.stop], base = { stop: c.stop, count: stops.length };
    if (!plan.frames[c.to - 1].scrub) {
      if (s.heading) out.push({ ...base, from: c.from, to: c.to, text: s.heading });
      continue;
    }
    const segs = [];
    for (let k = c.from; k < c.to; k++) {
      const ch = chapters[k], text = (ch && ch.title) || s.heading || '';
      const cur = segs[segs.length - 1];
      if (cur && cur.text === text) cur.to = k + 1;
      else segs.push({ ...base, from: k, to: k + 1, text });
    }
    for (let j = 0; j < segs.length; j++) {
      if (segs.length > 1 && segs[j].to - segs[j].from < MIN_WORDS_FRAMES) {
        const into = j > 0 ? segs[j - 1] : segs[j + 1];
        into.from = Math.min(into.from, segs[j].from); into.to = Math.max(into.to, segs[j].to);
        segs.splice(j, 1); j = -1;
      }
    }
    out.push(...segs.filter((x) => x.text));
  }
  return out;
}

const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
/**
 * Opening lines for the hook, from the site's own words: its main heading, its statement lines, then the headings
 * of the parts. Each 2 to 10 words. Up to `n`; at least the main heading (or the page title).
 */
export function hookLines(info, n = 1) {
  const fit = (t) => { const w = wordsOf(t).length; return w >= 2 && w <= 10 && t.length <= 72; };
  const cands = [info.look.h1, ...info.sections.filter((s) => s.type === 'statement').map((s) => s.text),
    ...info.sections.filter((s) => s.type === 'cta').map((s) => s.heading), ...info.sections.map((s) => s.heading)].map(clean).filter(fit);
  const seen = new Set(), out = [];
  for (const c of cands) { const k = c.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(c); } }
  if (!out.length) out.push(clean(info.look.h1) || clean(info.title) || '');
  return out.slice(0, Math.max(1, n));
}

/** The site's address as words for the screen: host and path, no "https://" and no last "/". */
export function shownUrl(url) {
  try {
    const u = new URL(String(url || '').trim());
    if (!/^https?:$/.test(u.protocol)) return '';
    return (u.host.replace(/^www\./, '') + u.pathname.replace(/\/(index\.html?)?$/i, '')).slice(0, 60);
  } catch { return ''; }
}
