// GIF and animated WebP (D-072).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { animatedWebp, animScale, GIF_FILTER, lighterGif, OUTPUTS, webpFrame } from '../lib/anim.mjs';
import { parseCli } from '../lib/args.mjs';

const chunk = (tag, d) => { const h = Buffer.alloc(8); h.write(tag); h.writeUInt32LE(d.length, 4); return Buffer.concat([h, d, Buffer.alloc(d.length & 1)]); };
/** The frame of a lossy WebP: enough of its header to be read, and a mark to tell frames apart. */
const still = (mark, w = 300, h = 200) => { const d = Buffer.alloc(13); d.writeUInt16LE(w, 6); d.writeUInt16LE(h, 8); d[12] = mark; return chunk('RIFF', Buffer.concat([Buffer.from('WEBP'), chunk('VP8 ', d)])); };
const chunks = (b) => { const out = []; for (let at = 12; at < b.length;) { const n = b.readUInt32LE(at + 4); out.push({ tag: b.toString('latin1', at, at + 4), d: b.subarray(at + 8, at + 8 + n) }); at += 8 + n + (n & 1); } return out; };

test('--output takes mp4, gif, webp or all; mp4 unless asked', () => {
  assert.deepEqual(parseCli(['s']).outputs, ['mp4']);
  assert.deepEqual(parseCli(['s', '--output', 'gif,webp']).outputs, ['gif', 'webp']);
  assert.deepEqual(parseCli(['s', '--output', 'all']).outputs, OUTPUTS);
  assert.throws(() => parseCli(['s', '--output', 'avi']), /avi/);
  assert.throws(() => parseCli(['s', '--studio', '--output', 'gif']), /--output/);
});

test('moving pictures are smaller than the video, and never larger than a draft', () => {
  assert.equal(Math.round(1080 * animScale('gif', 1080, 1920)), 400);
  assert.equal(Math.round(1080 * animScale('webp', 1920, 1080)), 600);
  assert.equal(animScale('webp', 1080, 1080, 0.25), 0.25);
  assert.deepEqual(lighterGif({ args: ['-filter_complex', 'split[v],palettegen,[v]paletteuse'] }), ['-filter_complex', GIF_FILTER]);
});

test('still WebPs are joined into one animation that loops for ever and keeps its length', () => {
  const frames = Array.from({ length: 30 }, (_, i) => still(i < 10 ? 0 : i));
  const out = animatedWebp(frames, 15);
  assert.equal(out.readUInt32LE(4), out.length - 8);
  const c = chunks(out);
  assert.deepEqual(c.slice(0, 3).map((x) => x.tag), ['VP8X', 'ANIM', 'ANMF']);
  assert.equal(c[0].d[0], 2);
  assert.deepEqual([c[0].d.readUIntLE(4, 3) + 1, c[0].d.readUIntLE(7, 3) + 1], [300, 200]);
  assert.equal(c[1].d.readUInt16LE(4), 0);
  const f = c.slice(2);
  assert.equal(f.length, 21, 'ten equal frames are one');
  assert.equal(f[0].d.readUIntLE(12, 3), 667);
  assert.equal(f.reduce((s, x) => s + x.d.readUIntLE(12, 3), 0), 2000);
});

test('what is not a WebP, or frames of two sizes, is refused', () => {
  assert.throws(() => webpFrame(Buffer.alloc(40)), /Not a WebP/);
  assert.throws(() => webpFrame(still(1).subarray(0, 24)), /cut short/);
  assert.throws(() => animatedWebp([still(1), still(2, 100, 100)]), /differ in size/);
  assert.throws(() => animatedWebp([]), /No frames/);
});
