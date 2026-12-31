// A film rendered in Blender and played by the scroll (v0.19, D-060). No library and no WebGL: a 2D canvas.
//
// tools/blender/build_film.py renders a product scene frame by frame in Cycles, on a transparent background
// with the product's shadow, as numbered images in two shapes: wide, and tall for phones held upright. A film
// is a folder: film.json (frames, chapters, shapes) and the frames. This module reads film.json, loads the
// frames and draws the one for a position on a canvas.
//
// Loading: the chapter frames first (they are also the stills when less motion is asked for), then every
// 16th, 8th, 4th and 2nd frame and the rest, those nearest the current position first. Until a frame has
// loaded, the nearest loaded one is shown. Frames stay compressed and are decoded off the main thread just
// before they are drawn (img.decode()): 120 decoded 1600 x 900 frames would hold 690 MB.

const SETS = ['wide', 'tall'];
const EXTS = ['webp', 'avif', 'jpg', 'png'];
// Where a frame's edge lies inside the canvas, the frame fades out toward it (shares of its height or width), so
// a product the camera has come close to, or its shadow, does not end in a straight line in mid-air. Measured
// on the cylinder film: the close-up cuts the product at the bottom edge; at the other chapters the product
// stays 5.6% or more above that edge, and it never comes within 3% of the top or the sides.
const FADE = { top: 0.025, bottom: 0.06, side: 0.025 };
// How much is erased across a band: all of it at the edge, nothing at the band's inner end (a smoothstep).
const RAMP = [[0, 1], [0.25, 0.844], [0.5, 0.5], [0.75, 0.156], [1, 0]];

/**
 * @typedef {Object} Film
 * @property {string} base       Address of the film's folder, ending with "/" ('' for paths relative to it).
 * @property {number} frames
 * @property {string} ext
 * @property {number} digits     Frame numbers are zero-padded to this many digits.
 * @property {number[]} chapters Frame of each chapter, in order.
 * @property {Record<string, {w:number, h:number, path:string, bytes:number}>} sets  'wide' and/or 'tall'.
 */

/** A film's manifest, checked. Throws on anything a player could not use. @returns {Film} */
export function checkFilm(m, base = '') {
  const bad = (what) => { throw new Error(`film: ${what}`); };
  if (!m || typeof m !== 'object' || m.format !== 'studio-film' || m.version !== 1) bad('not a studio film (format, version)');
  const { frames, digits } = m;
  if (!Number.isInteger(frames) || frames < 2 || frames > 2000) bad('frames');
  if (!EXTS.includes(m.ext)) bad('ext');
  if (!Number.isInteger(digits) || digits < 1 || digits > 6 || String(frames - 1).length > digits) bad('digits');
  const sets = {};
  for (const k of SETS) {
    const s = m.sets && m.sets[k];
    if (!s) continue;
    const [w, h] = Array.isArray(s.size) ? s.size : [];
    if (![w, h].every((v) => Number.isInteger(v) && v > 0 && v <= 8192) || typeof s.path !== 'string' || !/^[\w-]+\/$/.test(s.path)) bad(`set ${k}`);
    sets[k] = { w, h, path: s.path, bytes: Number.isFinite(s.bytes) && s.bytes > 0 ? s.bytes : 0 };
  }
  if (!Object.keys(sets).length) bad('no wide or tall set');
  const marks = (Array.isArray(m.chapters) ? m.chapters : []).map((c) => c && c.frame).filter((f) => Number.isInteger(f) && f >= 0 && f < frames);
  const chapters = [...new Set(marks)].sort((a, b) => a - b);
  return { base, frames, ext: m.ext, digits, chapters: chapters.length >= 2 ? chapters : [0, frames - 1], sets };
}

// Films that are not in a folder on the server: the composer plays those kept in this browser (D-070).
let provider = null;
/** `fn(dir)` returns a promise of {manifest, url(name)} for a folder it holds, or null to let it be fetched. */
export function provideFilms(fn) { provider = fn; }

/** Read a film's manifest from its folder (an address relative to the page, or absolute). @returns {Promise<Film>} */
export async function loadFilm(dir, { fetchFn = fetch, signal } = {}) {
  const held = provider ? provider(String(dir)) : null;
  if (held) {
    const { manifest, url } = await held;
    return { ...checkFilm(manifest, ''), url };
  }
  const base = new URL(String(dir).replace(/\/*$/, '/'), document.baseURI).href;
  const r = await fetchFn(new URL('film.json', base).href, signal ? { signal } : undefined);
  if (!r.ok) throw new Error(`film: ${base}film.json → HTTP ${r.status}`);
  return checkFilm(await r.json(), base);
}

/** Frame f of a set, relative to the film's folder ("wide/0007.webp"). */
export const frameName = (film, set, f) => `${film.sets[set].path}${String(f).padStart(film.digits, '0')}.${film.ext}`;
/** The address of frame f of a set. */
export const frameUrl = (film, set, f) => (film.url ? film.url(frameName(film, set, f)) : film.base + frameName(film, set, f));
/** Every frame of every set, relative to the film's folder (what an export ships besides film.json). */
export const filmFiles = (film) => Object.keys(film.sets).flatMap((set) => Array.from({ length: film.frames }, (_, f) => frameName(film, set, f)));

/** The shape for a box: tall when the box is taller than wide (when the film has it), else wide. */
export const pickSet = (film, w, h) => (film.sets.tall && (h > w || !film.sets.wide) ? 'tall' : 'wide');

/**
 * The frame (fractional) at a story's time t, 0 … n−1 for n chapters: the story's chapters land on the
 * film's when there are as many, else the story is spread evenly over the film.
 */
export function frameAt(film, t, n) {
  const c = film.chapters;
  if (n > 1 && c.length === n) {
    const i = Math.max(0, Math.min(n - 2, Math.floor(t))), f = Math.max(0, Math.min(1, t - i));
    return c[i] + (c[i + 1] - c[i]) * f;
  }
  return n > 1 ? Math.max(0, Math.min(1, t / (n - 1))) * (film.frames - 1) : 0;
}

/**
 * A canvas in `box` that shows the film. seek(frame) shows that frame, or the nearest one loaded so far.
 * The frame is fitted whole into the box (it is transparent around the product), moved by `place()`:
 * an offset in CSS pixels, read on resize. Its edges that lie inside the box fade out (FADE).
 * @param {HTMLElement} box
 * @param {Film} film
 * @param {{maxDpr?:number, parallel?:number, place?:()=>({x:number,y:number}), onDraw?:(f:number)=>void, onSet?:(name:string)=>void}} [o]
 */
export function createFilmPlayer(box, film, { maxDpr = 1.75, parallel = 4, place = null, onDraw = null, onSet = null } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'fe-film';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('film: no 2D canvas');
  box.append(canvas);
  const N = film.frames, isChapter = new Set(film.chapters);
  // The loading order: the chapters and the last frame, then every 16th, 8th, 4th, 2nd frame, then the rest.
  const level = Array.from({ length: N }, (_, f) => (isChapter.has(f) || f === N - 1 ? 0 : f % 16 === 0 ? 1 : f % 8 === 0 ? 2 : f % 4 === 0 ? 3 : f % 2 === 0 ? 4 : 5));
  // state per frame: 0 waiting, 1 loading, 2 loaded, 3 failed.
  let set = null, imgs = [], state = new Uint8Array(N), busy = 0, loaded = 0, failed = 0;
  let want = 0, shown = -1, decoding = -1, draws = 0, dead = false;
  let w = 0, h = 0, dpr = 1, off = { x: 0, y: 0 }, rect = [0, 0, 0, 0], bands = [];
  // Settles once the chapter frames of the shape in use have loaded or failed, with how many loaded.
  let settle = null, chaptersLeft = 0, chaptersOk = 0;
  const ready = new Promise((r) => { settle = r; });

  function drop() { for (const img of imgs) if (img) { img.onload = img.onerror = null; img.removeAttribute('src'); } }
  function useSet(name) {
    drop();
    set = name; imgs = new Array(N).fill(null); state = new Uint8Array(N);
    busy = 0; loaded = 0; failed = 0; shown = -1; decoding = -1;
    chaptersLeft = isChapter.size; chaptersOk = 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (onSet) onSet(name);
    pump();
  }
  function next() {
    let best = -1, bl = 9, bd = Infinity;
    for (let f = 0; f < N; f++) {
      if (state[f]) continue;
      const l = level[f], d = Math.abs(f - want);
      if (l < bl || (l === bl && d < bd)) { best = f; bl = l; bd = d; }
    }
    return best;
  }
  function pump() {
    while (!dead && set && busy < parallel) {
      const f = next();
      if (f < 0) return;
      state[f] = 1; busy++;
      const img = new Image();
      img.decoding = 'async';
      imgs[f] = img;
      img.onload = () => settled(f, img, true);
      img.onerror = () => settled(f, img, false);
      img.src = frameUrl(film, set, f);
    }
  }
  function settled(f, img, ok) {
    img.onload = img.onerror = null;
    if (dead || imgs[f] !== img) return;
    busy--; state[f] = ok ? 2 : 3;
    if (ok) loaded++; else { failed++; imgs[f] = null; }
    if (isChapter.has(f)) { chaptersLeft--; if (ok) chaptersOk++; if (!chaptersLeft && settle) { settle(chaptersOk); settle = null; } }
    show(); pump();
  }
  /** The loaded frame nearest to f, or -1. */
  function nearest(f) {
    for (let d = 0; f - d >= 0 || f + d < N; d++) {
      if (f - d >= 0 && state[f - d] === 2) return f - d;
      if (f + d < N && state[f + d] === 2) return f + d;
    }
    return -1;
  }
  // One decode at a time, always toward the frame asked for last: a fast scroll skips frames, never queues them.
  // The first frame shown is the chapter frame nearest the position (those load first), so the film does not
  // open on another chapter's frame that happened to arrive sooner.
  function show() {
    if (dead || !set || decoding >= 0 || !w) return;
    if (shown < 0) { const c = film.chapters.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)); if (state[c] < 2) return; }
    const f = nearest(want);
    if (f < 0 || f === shown) return;
    const img = imgs[f];
    decoding = f;
    const done = (ok) => {
      if (dead || imgs[f] !== img) return;
      decoding = -1;
      if (ok) draw(f); else { state[f] = 3; imgs[f] = null; loaded--; failed++; }
      show();
    };
    if (typeof img.decode === 'function') img.decode().then(() => done(true), () => done(false)); else done(true);
  }
  // Where the frame goes, and the bands where it fades out: only at its edges that lie inside the canvas.
  function layout() {
    const s = film.sets[set], k = Math.min(w / s.w, h / s.h), dw = s.w * k, dh = s.h * k;
    const x = (w - dw) / 2 + off.x, y = (h - dh) / 2 + off.y, t = dh * FADE.top, b = dh * FADE.bottom, sd = dw * FADE.side;
    rect = [x, y, dw, dh]; bands = [];
    const band = (edge, x0, y0, x1, y1, bx, by, bw, bh) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      for (const [at, a] of RAMP) g.addColorStop(at, `rgba(0,0,0,${a})`);
      bands.push({ edge, g, r: [bx, by, bw, bh] });
    };
    if (y > 1) band('top', 0, y, 0, y + t, x, y, dw, t);
    if (y + dh < h - 1) band('bottom', 0, y + dh, 0, y + dh - b, x, y + dh - b, dw, b);
    if (x > 1) band('left', x, 0, x + sd, 0, x, y, sd, dh);
    if (x + dw < w - 1) band('right', x + dw, 0, x + dw - sd, 0, x + dw - sd, y, sd, dh);
  }
  function draw(f) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imgs[f], ...rect);
    if (bands.length) {
      ctx.globalCompositeOperation = 'destination-out';
      for (const { g, r } of bands) { ctx.fillStyle = g; ctx.fillRect(...r); }
      ctx.globalCompositeOperation = 'source-over';
    }
    shown = f; draws++;
    if (onDraw) onDraw(f);
  }
  /** Fit the canvas to the box; picks the shape for it. Returns true when anything changed. */
  function resize() {
    if (dead) return false;
    const r = box.getBoundingClientRect(), nw = Math.round(r.width), nh = Math.round(r.height);
    if (!nw || !nh) return false;
    const nd = Math.max(0.5, Math.min(window.devicePixelRatio || 1, maxDpr));
    const sized = nw !== w || nh !== h || nd !== dpr;
    if (sized) { w = nw; h = nh; dpr = nd; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const o = (place && place()) || { x: 0, y: 0 }, moved = o.x !== off.x || o.y !== off.y;
    off = o;
    const name = pickSet(film, w, h);
    if (name !== set) { useSet(name); layout(); show(); return true; }
    if (sized || moved) { layout(); if (shown >= 0 && imgs[shown]) draw(shown); }
    return sized || moved;
  }

  resize();
  return {
    canvas, film, ready, resize,
    /** Show frame `frame` (rounded), or the nearest loaded one until it loads. */
    seek(frame) {
      const f = Math.max(0, Math.min(N - 1, Math.round(frame)));
      if (f === want && (shown === f || decoding >= 0)) return;
      want = f; show();
    },
    info: () => ({ set, frames: N, loaded, failed, loading: busy, want, shown, draws, size: set ? [film.sets[set].w, film.sets[set].h] : null, bytes: set ? film.sets[set].bytes : 0, canvas: [canvas.width, canvas.height], dpr, offset: off, rect: rect.map((v) => Math.round(v * 10) / 10), fade: bands.map((b) => b.edge) }),
    dispose() {
      if (dead) return;
      dead = true; drop(); imgs = [];
      canvas.width = canvas.height = 0; canvas.remove();
      if (settle) { settle(0); settle = null; }
    },
  };
}
