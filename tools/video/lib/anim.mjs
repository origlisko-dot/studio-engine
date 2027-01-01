// Moving pictures for messages (D-072): GIF and animated WebP. Remotion's FFmpeg writes GIF but no WebP, so
// WebP frames are encoded by the browser and joined here into one animated file (the WebP container spec:
// RIFF, VP8X, ANIM, and one ANMF chunk per frame).
import { FPS } from '../src/timeline.js';

export const OUTPUTS = ['mp4', 'gif', 'webp'];
/** Every second frame (15 a second), and the shorter side at most this many px. */
export const ANIM = { every: 2, gif: { side: 400 }, webp: { side: 600, quality: 0.72 }, warnBytes: { gif: 15 * 2 ** 20, webp: 10 * 2 ** 20 } };

/** The scale at which a w x h video becomes a moving picture of `kind`. */
export const animScale = (kind, w, h, scale = 1) => Math.min(scale, ANIM[kind].side / Math.min(w, h));

// A lighter GIF than FFmpeg's default: 128 colours chosen for what moves, and ordered dithering, which keeps
// still areas still from frame to frame.
const GIF_DEFAULT = 'split[v],palettegen,[v]paletteuse';
export const GIF_FILTER = 'split[v],palettegen=max_colors=128:stats_mode=diff,[v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle';
export const lighterGif = ({ args }) => args.map((a) => (a === GIF_DEFAULT ? GIF_FILTER : a));

const u24 = (b, v, at) => b.writeUIntLE(v, at, 3);
function chunk(tag, data) {
  const head = Buffer.alloc(8); head.write(tag, 0, 'latin1'); head.writeUInt32LE(data.length, 4);
  return Buffer.concat([head, data, Buffer.alloc(data.length & 1)]);
}

/** The chunks of a still WebP that hold its picture, and its size. */
export function webpFrame(buf) {
  if (buf.length < 20 || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WEBP') throw new Error('Not a WebP picture.');
  const parts = []; let w = 0, h = 0, alpha = false;
  for (let at = 12; at + 8 <= buf.length;) {
    const tag = buf.toString('latin1', at, at + 4), len = buf.readUInt32LE(at + 4), d = buf.subarray(at + 8, at + 8 + len);
    if (d.length < len) throw new Error('A WebP picture is cut short.');
    if (tag === 'ALPH') { parts.push(chunk(tag, d)); alpha = true; }
    else if (tag === 'VP8 ') { w = d.readUInt16LE(6) & 0x3fff; h = d.readUInt16LE(8) & 0x3fff; parts.push(chunk(tag, d)); }
    else if (tag === 'VP8L') { const v = d.readUInt32LE(1); w = (v & 0x3fff) + 1; h = ((v >>> 14) & 0x3fff) + 1; alpha = !!((v >>> 28) & 1); parts.push(chunk(tag, d)); }
    at += 8 + len + (len & 1);
  }
  if (!w || !h) throw new Error('A WebP picture without an image.');
  return { w, h, alpha, data: Buffer.concat(parts) };
}

/**
 * One animated WebP from still WebPs of one size, each shown 1/`fps` s, looping for ever. A frame the same as
 * the one before only lengthens it.
 */
export function animatedWebp(frames, fps = FPS / ANIM.every) {
  if (!frames.length) throw new Error('No frames.');
  const list = [];
  frames.forEach((buf, i) => {
    const ms = Math.round(((i + 1) * 1000) / fps) - Math.round((i * 1000) / fps), last = list[list.length - 1];
    if (last && last.buf.equals(buf)) last.ms += ms; else list.push({ buf, ms, ...webpFrame(buf) });
  });
  const { w, h } = list[0];
  if (list.some((f) => f.w !== w || f.h !== h)) throw new Error('The frames differ in size.');
  const vp8x = Buffer.alloc(10); vp8x[0] = 0x02 | (list.some((f) => f.alpha) ? 0x10 : 0); u24(vp8x, w - 1, 4); u24(vp8x, h - 1, 7);
  const anim = Buffer.alloc(6); // background colour, then 0 loops: for ever
  const body = [Buffer.from('WEBP'), chunk('VP8X', vp8x), chunk('ANIM', anim), ...list.map((f) => {
    const head = Buffer.alloc(16); u24(head, w - 1, 6); u24(head, h - 1, 9); u24(head, f.ms, 12); head[15] = 0x02; // no blending
    return chunk('ANMF', Buffer.concat([head, f.data]));
  })];
  return chunk('RIFF', Buffer.concat(body));
}

/** Runs in the page: JPEG or PNG pictures (base64) as WebP (base64). */
export async function toWebp({ pics, quality }) {
  const out = [];
  for (const p of pics) {
    const bmp = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${p}`)).blob());
    const c = new OffscreenCanvas(bmp.width, bmp.height); c.getContext('2d').drawImage(bmp, 0, 0); bmp.close();
    const blob = await c.convertToBlob({ type: 'image/webp', quality });
    if (blob.type !== 'image/webp') throw new Error('This browser cannot write WebP.');
    const bytes = new Uint8Array(await blob.arrayBuffer()); let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    out.push(btoa(s));
  }
  return out;
}
