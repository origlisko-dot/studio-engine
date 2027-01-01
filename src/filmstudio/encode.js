// File writers for clips made from a film (v0.28, D-075): GIF, animated WebP and MP4. Plain functions on
// bytes, with no page and no dependency.

const cat = (parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));

/** A growing byte buffer. */
function bytes(size = 1 << 16) {
  let b = new Uint8Array(size), n = 0;
  const room = (k) => { if (n + k > b.length) { const c = new Uint8Array(Math.max(b.length * 2, n + k)); c.set(b.subarray(0, n)); b = c; } };
  return {
    put(...v) { room(v.length); for (const x of v) b[n++] = x; },
    u16(v) { room(2); b[n++] = v & 255; b[n++] = (v >> 8) & 255; },
    all(a) { room(a.length); b.set(a, n); n += a.length; },
    done: () => b.slice(0, n),
  };
}

// ---------------------------------------------------------------- GIF
const key15 = (d, i) => ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);

/**
 * Collects the colours of several frames and picks up to `max` of them (median cut over 5 bits a channel).
 * @returns {{add(rgba:Uint8ClampedArray):void, palette(max?:number):Uint8Array}}
 */
export function paletteBuilder() {
  const count = new Uint32Array(32768), sum = new Float64Array(32768 * 3);
  return {
    add(d) {
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue;
        const k = key15(d, i); count[k]++; sum[k * 3] += d[i]; sum[k * 3 + 1] += d[i + 1]; sum[k * 3 + 2] += d[i + 2];
      }
    },
    palette(max = 256) {
      const all = []; for (let k = 0; k < 32768; k++) if (count[k]) all.push(k);
      if (!all.length) all.push(0);
      const ch = (k, c) => (k >> (10 - 5 * c)) & 31;
      const box = (keys) => {
        const lo = [31, 31, 31], hi = [0, 0, 0]; let n = 0;
        for (const k of keys) { n += count[k]; for (let c = 0; c < 3; c++) { const v = ch(k, c); if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } }
        const span = [0, 1, 2].map((c) => hi[c] - lo[c]), c = span.indexOf(Math.max(...span));
        return { keys, n, c, score: keys.length > 1 ? (span[c] + 1) * Math.sqrt(n) : 0 };
      };
      const boxes = [box(all)];
      while (boxes.length < max) {
        let best = boxes[0]; for (const b of boxes) if (b.score > best.score) best = b;
        if (!best.score) break;
        const keys = best.keys.sort((a, b) => ch(a, best.c) - ch(b, best.c));
        let acc = 0, cut = 0;
        while (cut < keys.length - 1 && (acc += count[keys[cut]]) < best.n / 2) cut++;
        cut = Math.max(1, Math.min(keys.length - 1, cut + (cut === 0 ? 1 : 0)));
        boxes.splice(boxes.indexOf(best), 1, box(keys.slice(0, cut)), box(keys.slice(cut)));
      }
      const pal = new Uint8Array(boxes.length * 3);
      boxes.forEach((b, i) => {
        for (let c = 0; c < 3; c++) { let s = 0; for (const k of b.keys) s += sum[k * 3 + c]; pal[i * 3 + c] = b.n ? Math.round(s / b.n) : 0; }
      });
      return pal;
    },
  };
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function lzw(idx, out) {
  out.put(8);
  const block = new Uint8Array(255); let bn = 0, acc = 0, bits = 0;
  const flush = () => { if (bn) { out.put(bn); out.all(block.subarray(0, bn)); bn = 0; } };
  let size = 9, next = 258;
  const emit = (code) => { acc |= code << bits; bits += size; while (bits >= 8) { block[bn++] = acc & 255; acc >>>= 8; bits -= 8; if (bn === 255) flush(); } };
  const table = new Map();
  emit(256);
  let cur = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i], key = (cur << 8) | k, hit = table.get(key);
    if (hit !== undefined) { cur = hit; continue; }
    emit(cur);
    if (next === 4096) { emit(256); table.clear(); next = 258; size = 9; }
    else { if (next >= 1 << size) size++; table.set(key, next++); }
    cur = k;
  }
  emit(cur); emit(257);
  if (bits) block[bn++] = acc & 255;
  flush(); out.put(0);
}

/**
 * A GIF that loops for ever. `palette` holds up to 255 colours. With `clear`, pixels under half opacity are
 * transparent; otherwise each frame stores only the pixels that changed.
 */
export function gifWriter(w, h, palette, { clear = false } = {}) {
  const n = Math.min(255, palette.length / 3), T = 255, out = bytes();
  out.all(ascii('GIF89a')); out.u16(w); out.u16(h); out.put(0xf7, T, 0);
  const table = new Uint8Array(768); table.set(palette.subarray(0, n * 3)); out.all(table);
  out.put(0x21, 0xff, 11); out.all(ascii('NETSCAPE2.0')); out.put(3, 1, 0, 0, 0);
  const near = new Int16Array(32768).fill(-1);
  const find = (r, g, b) => {
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    if (near[k] >= 0) return near[k];
    const R = (r & 0xf8) | 4, G = (g & 0xf8) | 4, B = (b & 0xf8) | 4; let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const x = palette[i * 3] - R, y = palette[i * 3 + 1] - G, z = palette[i * 3 + 2] - B, d = 2 * x * x + 4 * y * y + 3 * z * z; if (d < bd) { bd = d; best = i; } }
    return (near[k] = best);
  };
  const lim = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  let prev = null, held = null;
  const write = ({ idx, cs }) => {
    out.put(0x21, 0xf9, 4, clear ? 0x09 : 0x05); out.u16(cs); out.put(T, 0);
    out.put(0x2c); out.u16(0); out.u16(0); out.u16(w); out.u16(h); out.put(0);
    lzw(idx, out);
  };
  return {
    /** Add a frame shown for `cs` hundredths of a second. */
    add(d, cs) {
      const idx = new Uint8Array(w * h);
      for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p++) {
        const i = p * 4;
        if (clear && d[i + 3] < 128) { idx[p] = T; continue; }
        const o = (BAYER[((y & 3) << 2) | (x & 3)] - 7.5) * 0.8;
        idx[p] = find(lim(d[i] + o) | 0, lim(d[i + 1] + o) | 0, lim(d[i + 2] + o) | 0);
      }
      let shown = idx, same = !!prev;
      if (prev) {
        if (!clear) shown = new Uint8Array(w * h);
        for (let p = 0; p < idx.length; p++) { const eq = idx[p] === prev[p]; if (!eq) same = false; if (!clear) shown[p] = eq ? T : idx[p]; }
      }
      if (same) { held.cs += cs; return; }
      if (held) write(held);
      held = { idx: shown, cs }; prev = idx;
    },
    done() { if (held) write(held); held = null; out.put(0x3b); return out.done(); },
  };
}

// ---------------------------------------------------------------- animated WebP
const le = (v, n) => Uint8Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * i)) & 255);
const tag = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const riff = (t, d) => cat([ascii(t), le(d.length, 4), d, new Uint8Array(d.length & 1)]);

/** The chunks of a still WebP that hold its picture, and its size. */
export function webpFrame(b) {
  if (b.length < 20 || tag(b, 0) !== 'RIFF' || tag(b, 8) !== 'WEBP') throw new Error('webp: not a WebP');
  const parts = []; let w = 0, h = 0, alpha = false;
  for (let at = 12; at + 8 <= b.length;) {
    const t = tag(b, at), len = u32(b, at + 4), d = b.subarray(at + 8, at + 8 + len);
    if (d.length < len) throw new Error('webp: cut short');
    if (t === 'ALPH') { parts.push(riff(t, d)); alpha = true; }
    else if (t === 'VP8 ') { w = (d[6] | (d[7] << 8)) & 0x3fff; h = (d[8] | (d[9] << 8)) & 0x3fff; parts.push(riff(t, d)); }
    else if (t === 'VP8L') { const v = u32(d, 1); w = (v & 0x3fff) + 1; h = ((v >>> 14) & 0x3fff) + 1; alpha = !!((v >>> 28) & 1); parts.push(riff(t, d)); }
    at += 8 + len + (len & 1);
  }
  if (!w || !h) throw new Error('webp: no image');
  return { w, h, alpha, data: cat(parts) };
}
const equal = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

/** One animated WebP, looping for ever, from [{data: Uint8Array of a still WebP, ms}]. */
export function animatedWebp(frames) {
  const list = [];
  for (const { data, ms } of frames) { const last = list[list.length - 1]; if (last && equal(last.src, data)) last.ms += ms; else list.push({ src: data, ms, ...webpFrame(data) }); }
  if (!list.length) throw new Error('webp: no frames');
  const { w, h } = list[0], zero = new Uint8Array(6);
  if (list.some((f) => f.w !== w || f.h !== h)) throw new Error('webp: sizes differ');
  const size = cat([le(w - 1, 3), le(h - 1, 3)]);
  return riff('RIFF', cat([ascii('WEBP'), riff('VP8X', cat([Uint8Array.of(0x02 | (list.some((f) => f.alpha) ? 0x10 : 0), 0, 0, 0), size])), riff('ANIM', zero),
    ...list.map((f) => riff('ANMF', cat([zero, size, le(f.ms, 3), Uint8Array.of(2), f.data])))]));
}

// ---------------------------------------------------------------- MP4
const be = (...v) => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint32(i * 4, x)); return b; };
const box = (t, ...parts) => { const body = cat(parts); return cat([be(body.length + 8), ascii(t), body]); };
const full = (t, flags, ...parts) => box(t, be(flags), ...parts);
const MATRIX = be(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
const zeros = (n) => new Uint8Array(n);

/**
 * An MP4 of one H.264 track at a constant frame rate, its index before its data so it plays while loading.
 * @param {{width:number, height:number, fps:number, avcC:Uint8Array, frames:{data:Uint8Array, key:boolean}[]}} o
 *   frames in order, each as WebCodecs gives it in 'avc' format; avcC is the encoder's description
 */
export function mp4File({ width, height, fps, avcC, frames }) {
  if (!frames.length || !avcC) throw new Error('mp4: no frames');
  const n = frames.length, scale = fps * 1000, dur = n * 1000, ms = Math.round((n * 1000) / fps);
  const ftyp = box('ftyp', ascii('isom'), be(512), ascii('isomiso2avc1mp41'));
  const keys = frames.flatMap((f, i) => (f.key ? [i + 1] : []));
  const moov = (offset) => box('moov',
    full('mvhd', 0, be(0, 0, 1000, ms, 0x10000, 0x01000000, 0, 0), MATRIX, zeros(24), be(2)),
    box('trak',
      full('tkhd', 3, be(0, 0, 1, 0, ms, 0, 0, 0, 0), MATRIX, be(width * 65536, height * 65536)),
      box('mdia',
        full('mdhd', 0, be(0, 0, scale, dur, 0x55c40000)),
        full('hdlr', 0, be(0), ascii('vide'), zeros(12), ascii('Video\0')),
        box('minf',
          full('vmhd', 1, zeros(8)),
          box('dinf', full('dref', 0, be(1), full('url ', 1))),
          box('stbl',
            full('stsd', 0, be(1), box('avc1', zeros(6), Uint8Array.of(0, 1), zeros(16), Uint8Array.of(width >> 8, width & 255, height >> 8, height & 255),
              be(0x480000, 0x480000, 0), Uint8Array.of(0, 1), zeros(32), Uint8Array.of(0, 0x18, 0xff, 0xff), box('avcC', avcC))),
            full('stts', 0, be(1, n, 1000)),
            full('stss', 0, be(keys.length, ...keys)),
            full('stsc', 0, be(1, 1, n, 1)),
            full('stsz', 0, be(0, n, ...frames.map((f) => f.data.length))),
            full('stco', 0, be(1, offset)))))));
  const head = moov(ftyp.length + moov(0).length + 8), size = frames.reduce((s, f) => s + f.data.length, 0);
  return cat([ftyp, head, be(size + 8), ascii('mdat'), ...frames.map((f) => f.data)]);
}
