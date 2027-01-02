// A kept film as a clip to send (v0.28, D-075): a video, a GIF or an animated WebP, made in the browser from
// the film's own frames. Nothing is rendered in 3D again.
import { checkFilm, frameName } from '../render/film.js';
import { webmFile } from '../render/webm.js';
import { animatedWebp, gifWriter, mp4File, paletteBuilder } from './encode.js';

export const KINDS = ['video', 'gif', 'webp'];
export const SHAPES = { square: [1, 1], wide: [16, 9], tall: [9, 16] };
/** Frames a second, and the shorter side in px. */
export const SPEC = { video: { fps: 30, side: 720 }, gif: { fps: 12, side: 360 }, webp: { fps: 15, side: 480 } };
export const LENGTHS = [4, 6, 10];
export const LOOPS = ['bounce', 'once'];
export const GROUNDS = { dark: '#1b1d1c', light: '#e9e6de', clear: '' };
const fail = (code) => Object.assign(new Error(`clip: ${code}`), { code });
const tick = () => new Promise((r) => setTimeout(r, 0));

/** The clip's size in even px. */
export function clipSize(kind, shape) {
  const [a, b] = SHAPES[shape] || SHAPES.square, k = SPEC[kind].side / Math.min(a, b), even = (v) => 2 * Math.round((v * k) / 2);
  return [even(a), even(b)];
}
/** Whether the film's first and last frames show the same view, as after a full turn. */
export function loopsItself(recipe) {
  const s = recipe && recipe.shots; if (!s || s.length < 2) return false;
  const a = s[0], b = s[s.length - 1], turn = (((b.az - a.az) % 360) + 360) % 360;
  return turn === 0 && a.el === b.el && a.dist === b.dist && a.ty === b.ty && a.explode === b.explode && (a.light || recipe.lighting) === (b.light || recipe.lighting) && a.gain === b.gain;
}
/**
 * Where in the film (0..frames-1, fractional) each of `n` clip frames is. 'bounce' goes there and back, so the
 * clip loops without a jump; 'once' goes forward and rests briefly at the end, unless the film loops by itself.
 */
export function clipPath(frames, n, loop, seamless = false) {
  const end = frames - 1;
  if (loop === 'bounce') return Array.from({ length: n }, (_, i) => { const x = (2 * i) / n; return (x <= 1 ? x : 2 - x) * end; });
  if (seamless) return Array.from({ length: n }, (_, i) => (i / n) * end);
  const run = Math.max(1, Math.round(n * 0.88));
  return Array.from({ length: n }, (_, i) => Math.min(1, i / run) * end);
}
/** The shape of the film a clip of this shape is made from. */
export const clipSet = (film, shape) => (shape === 'tall' ? (film.sets.tall ? 'tall' : 'wide') : (film.sets.wide ? 'wide' : 'tall'));

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const toBlob = (c, type, q) => new Promise((r) => c.toBlob(r, type, q));

/** The extent of the product in each of several frames, as shares of the frame: {x0, y0, x1, y1}. */
async function extents(rec, film, set) {
  const s = film.sets[set], W = 160, H = Math.max(1, Math.round((160 * s.h) / s.w)), g = canvas(W, H).getContext('2d', { willReadFrequently: true });
  const picks = new Set([...film.chapters, ...Array.from({ length: 13 }, (_, i) => Math.round((i / 12) * (film.frames - 1)))]), out = [];
  for (const f of picks) {
    const b = await createImageBitmap(rec.frames[frameName(film, set, f)]);
    g.clearRect(0, 0, W, H); g.drawImage(b, 0, 0, W, H); b.close();
    const d = g.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 >= 0) out.push({ x0: x0 / W, y0: y0 / H, x1: (x1 + 1) / W, y1: (y1 + 1) / H });
  }
  return out;
}

/**
 * Where a film's sw x sh frame goes in a w x h clip. The product fills most of the clip, framed between its
 * usual size and its largest. An edge of the frame that the product runs off is kept at the clip's edge.
 * @returns {{x:number, y:number, w:number, h:number}}
 */
export function clipFrame(boxes, sw, sh, w, h) {
  if (!boxes.length) boxes = [{ x0: 0, y0: 0, x1: 1, y1: 1 }];
  const med = (k) => { const v = boxes.map((b) => b[k]).sort((p, q) => p - q); return v[v.length >> 1]; };
  const mix = (k, all) => (med(k) + all) / 2;
  const U = { x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) };
  const cut = { x0: U.x0 < 0.01, y0: U.y0 < 0.01, x1: U.x1 > 0.99, y1: U.y1 > 0.99 };
  const B = Object.fromEntries(Object.keys(U).map((k) => [k, cut[k] ? U[k] : mix(k, U[k])]));
  let k = Math.min((w * 0.82) / ((B.x1 - B.x0) * sw), (h * 0.82) / ((B.y1 - B.y0) * sh));
  if (cut.x0 && cut.x1) k = Math.max(k, w / sw);
  if (cut.y0 && cut.y1) k = Math.max(k, h / sh);
  const axis = (size, full, a, b) => {
    let at = size / 2 - ((B[a] + B[b]) / 2) * full;
    if (cut[a]) at = Math.min(at, 0);
    if (cut[b]) at = Math.max(at, size - full);
    return at;
  };
  return { x: axis(w, sw * k, 'x0', 'x1'), y: axis(h, sh * k, 'y0', 'y1'), w: sw * k, h: sh * k };
}

/** Draws frames of the film into a w x h canvas. */
export async function composer(rec, w, h, shape) {
  const film = checkFilm(rec.manifest), set = clipSet(film, shape), s = film.sets[set];
  const { x: dx, y: dy, w: dw, h: dh } = clipFrame(await extents(rec, film, set), s.w, s.h, w, h);
  const out = canvas(w, h), g = out.getContext('2d', { willReadFrequently: true });
  const layer = canvas(w, h), l = layer.getContext('2d');
  l.imageSmoothingQuality = 'high';
  const held = new Map();
  const get = async (f) => {
    if (!held.has(f)) {
      held.set(f, await createImageBitmap(rec.frames[frameName(film, set, f)]));
      if (held.size > 3) { const [old, b] = held.entries().next().value; b.close(); held.delete(old); }
    }
    return held.get(f);
  };
  // Edges of the film's frame that fall inside the clip fade out, as on the site.
  const edges = [];
  const edge = (x0, y0, x1, y1, r) => { const gr = l.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); edges.push([gr, r]); };
  const m = Math.min(dw, dh) * 0.06;
  if (dx > 0) edge(dx, 0, dx + m, 0, [dx - 1, dy - 1, m + 1, dh + 2]);
  if (dx + dw < w) edge(dx + dw, 0, dx + dw - m, 0, [dx + dw - m, dy - 1, m + 1, dh + 2]);
  if (dy > 0) edge(0, dy, 0, dy + m, [dx - 1, dy - 1, dw + 2, m + 1]);
  if (dy + dh < h) edge(0, dy + dh, 0, dy + dh - m, [dx - 1, dy + dh - m, dw + 2, m + 1]);
  return {
    canvas: out, g, film,
    /** Draw position `at` over `ground` (a colour, or '' for none). Between two frames the two are mixed. */
    async draw(at, ground) {
      const a = Math.min(film.frames - 1, Math.floor(at + 1e-6)), b = Math.min(film.frames - 1, a + 1), t = b === a ? 0 : at - a;
      l.globalCompositeOperation = 'source-over'; l.globalAlpha = 1; l.clearRect(0, 0, w, h);
      if (t < 0.08 || t > 0.92) l.drawImage(await get(t < 0.5 ? a : b), dx, dy, dw, dh);
      else {
        const A = await get(a), B = await get(b);
        // Added in proportion, so what both frames cover stays opaque.
        l.globalCompositeOperation = 'lighter';
        l.globalAlpha = 1 - t; l.drawImage(A, dx, dy, dw, dh);
        l.globalAlpha = t; l.drawImage(B, dx, dy, dw, dh);
      }
      l.globalAlpha = 1; l.globalCompositeOperation = 'destination-out';
      for (const [gr, r] of edges) { l.fillStyle = gr; l.fillRect(...r); }
      g.clearRect(0, 0, w, h);
      if (ground) { g.fillStyle = ground; g.fillRect(0, 0, w, h); }
      g.drawImage(layer, 0, 0);
    },
    close() { held.forEach((b) => b.close()); held.clear(); },
  };
}

/** The video encoder this browser has: H.264 for an MP4, else VP9 or VP8 for a WebM, else null. */
export async function videoConfig(width, height, fps = SPEC.video.fps) {
  if (typeof VideoEncoder !== 'function' || typeof VideoFrame !== 'function') return null;
  const base = { width, height, framerate: fps, bitrate: Math.round(width * height * fps * 0.15) };
  const tries = [
    ...['avc1.640028', 'avc1.4d0028', 'avc1.42002a'].map((codec) => ({ ...base, codec, avc: { format: 'avc' }, latencyMode: 'realtime' })),
    { ...base, codec: 'vp09.00.40.08', latencyMode: 'realtime' }, { ...base, codec: 'vp8', latencyMode: 'realtime' },
  ];
  for (const c of tries) { try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch { /* the next */ } }
  return null;
}
export const videoExt = (config) => (!config ? '' : config.codec.startsWith('avc') ? 'mp4' : 'webm');
let webpOk = null;
/** Whether this browser writes WebP. */
export const canWebp = () => (webpOk ||= toBlob(canvas(2, 2), 'image/webp').then((b) => !!b && b.type === 'image/webp'));

/**
 * Make the clip. o: {kind, shape, seconds, loop, ground ('' = transparent), side?}.
 * @returns {Promise<{blob:Blob, ext:string, width:number, height:number, frames:number, fps:number}>}
 */
export async function makeClip(rec, { kind, shape, seconds, loop, ground, side }, { signal, onFrame = () => {} } = {}) {
  const stop = () => { if (signal && signal.aborted) throw fail('stopped'); };
  const fps = SPEC[kind].fps, n = Math.max(2, Math.round(seconds * fps));
  let [w, h] = clipSize(kind, shape);
  if (side) { const k = side / Math.min(w, h); w = 2 * Math.round((w * k) / 2); h = 2 * Math.round((h * k) / 2); }
  if (kind === 'video' && !ground) ground = GROUNDS.dark;
  const config = kind === 'video' ? await videoConfig(w, h, fps) : null;
  if (kind === 'video' && !config) throw fail('novideo');
  const c = await composer(rec, w, h, shape), path = clipPath(c.film.frames, n, loop, loopsItself(rec.recipe));
  const span = (i, per) => Math.round(((i + 1) * per) / fps) - Math.round((i * per) / fps);
  const pixels = () => c.g.getImageData(0, 0, w, h).data;
  const done = (blob, ext) => ({ blob, ext, width: w, height: h, frames: n, fps });
  try {
    if (kind === 'gif') {
      const pb = paletteBuilder(), clear = !ground;
      for (let i = 0; i < 12; i++) { stop(); await c.draw((i / 11) * (c.film.frames - 1), ground); pb.add(pixels()); }
      const gif = gifWriter(w, h, pb.palette(255), { clear });
      for (let i = 0; i < n; i++) { stop(); await c.draw(path[i], ground); gif.add(pixels(), span(i, 100)); onFrame(i + 1, n); await tick(); }
      return done(new Blob([gif.done()], { type: 'image/gif' }), 'gif');
    }
    if (kind === 'webp') {
      const list = [];
      for (let i = 0; i < n; i++) {
        stop(); await c.draw(path[i], ground);
        const b = await toBlob(c.canvas, 'image/webp', 0.75);
        if (!b || b.type !== 'image/webp') throw fail('nowebp');
        list.push({ data: new Uint8Array(await b.arrayBuffer()), ms: span(i, 1000) }); onFrame(i + 1, n);
      }
      return done(new Blob([animatedWebp(list)], { type: 'image/webp' }), 'webp');
    }
    const frames = []; let failure = null, avcC = null;
    const enc = new VideoEncoder({
      output: (chunk, meta) => {
        const d = meta && meta.decoderConfig && meta.decoderConfig.description;
        if (d && !avcC) avcC = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)) : new Uint8Array(d.slice(0));
        const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); frames.push({ data, timestamp: chunk.timestamp, key: chunk.type === 'key' });
      },
      error: (e) => { failure = failure || e; },
    });
    try {
      enc.configure(config);
      for (let i = 0; i < n; i++) {
        stop(); if (failure) throw failure;
        await c.draw(path[i], ground);
        const f = new VideoFrame(c.canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
        enc.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close();
        onFrame(i + 1, n);
        while (enc.encodeQueueSize > 3 && !failure) await tick();
      }
      await enc.flush();
      if (failure) throw failure;
    } finally { if (enc.state !== 'closed') enc.close(); }
    if (!frames.length || frames.some((x, i) => i && x.timestamp <= frames[i - 1].timestamp)) throw fail('novideo');
    if (videoExt(config) === 'mp4') return done(new Blob([mp4File({ width: w, height: h, fps, avcC, frames })], { type: 'video/mp4' }), 'mp4');
    return done(webmFile({ codec: config.codec === 'vp8' ? 'vp8' : 'vp9', width: w, height: h, fps, frames }), 'webm');
  } finally { c.close(); }
}
