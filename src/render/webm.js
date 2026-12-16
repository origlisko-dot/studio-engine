// Minimal WebM (Matroska) writer for one track of encoded VP8/VP9 video frames. No dependencies.
// The whole file is written at once from frames already in memory, so every element size is known:
// EBML header, then a Segment with Info (duration), Tracks, Cues (one per cluster, so players can
// seek) and Clusters of SimpleBlocks. A new cluster starts at every key frame. See D-033.

const utf8 = new TextEncoder();

/** EBML element data size (variable-length integer, 1–8 bytes; all-ones is reserved for "unknown"). */
function vsize(n) {
  let len = 1;
  while (len < 8 && n >= 2 ** (7 * len) - 1) len++;
  const out = new Uint8Array(len);
  for (let i = len - 1, v = n; i >= 0; i--, v = Math.floor(v / 256)) out[i] = v % 256;
  out[0] |= 0x80 >> (len - 1);
  return out;
}
function idBytes(id) { const b = []; for (let v = id; v > 0; v = Math.floor(v / 256)) b.unshift(v % 256); return Uint8Array.from(b); }
const sizeOf = (parts) => parts.reduce((n, p) => n + p.length, 0);
/** An element as a list of byte parts (frame data is referenced, never copied). */
const el = (id, parts) => [idBytes(id), vsize(sizeOf(parts)), ...parts];
function uint(id, n, width = 0) {
  let len = width || 1;
  if (!width) while (len < 8 && n >= 2 ** (8 * len)) len++;
  const b = new Uint8Array(len);
  for (let i = len - 1, v = n; i >= 0; i--, v = Math.floor(v / 256)) b[i] = v % 256;
  return el(id, [b]);
}
function float(id, x) { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, x); return el(id, [b]); }
const str = (id, s) => el(id, [utf8.encode(s)]);

/**
 * @param {{codec: 'vp8'|'vp9', width: number, height: number, fps: number,
 *          frames: {data: Uint8Array, timestamp: number, key: boolean}[], app?: string}} o
 *   frames in presentation order, timestamps in microseconds (as WebCodecs reports them)
 * @returns {Blob} a video/webm file
 */
export function webmFile({ codec, width, height, fps, frames, app = 'Studio Engine' }) {
  if (!frames.length) throw new Error('webm: no frames');
  // Cluster and block timestamps are in milliseconds (TimestampScale 1 ms); a block stores its
  // offset from the cluster as a signed 16-bit number, so clusters are also split every 30 s.
  const clusters = [];
  for (const f of frames) {
    const ms = Math.round(f.timestamp / 1000);
    let c = clusters[clusters.length - 1];
    if (!c || f.key || ms - c.time > 30000) { c = { time: ms, parts: [] }; clusters.push(c); }
    const rel = ms - c.time;
    // SimpleBlock: track number 1 (as a 1-byte vint), int16 offset, flags (0x80 = key frame), frame
    c.parts.push(...el(0xA3, [Uint8Array.of(0x81, (rel >> 8) & 0xff, rel & 0xff, f.key ? 0x80 : 0), f.data]));
  }
  const clusterEls = clusters.map((c) => el(0x1F43B675, [...uint(0xE7, c.time), ...c.parts]));
  const durationMs = (frames[frames.length - 1].timestamp + 1e6 / fps) / 1000;
  const info = el(0x1549A966, [...uint(0x2AD7B1, 1e6), ...str(0x4D80, app), ...str(0x5741, app), ...float(0x4489, durationMs)]);
  const tracks = el(0x1654AE6B, el(0xAE, [
    ...uint(0xD7, 1), ...uint(0x73C5, 1), ...uint(0x83, 1), ...uint(0x9C, 0),
    ...str(0x86, codec === 'vp9' ? 'V_VP9' : 'V_VP8'), ...uint(0x23E383, Math.round(1e9 / fps)),
    ...el(0xE0, [...uint(0xB0, width), ...uint(0xBA, height)]),
  ]));
  // Cue positions are offsets from the start of the Segment's data. They are written with a fixed
  // width (8 bytes), so the size of Cues does not depend on the positions it contains.
  const cues = (positions) => el(0x1C53BB6B, clusters.flatMap((c, i) => el(0xBB, [...uint(0xB3, c.time), ...el(0xB7, [...uint(0xF7, 1), ...uint(0xF1, positions[i], 8)])])));
  let pos = sizeOf(info) + sizeOf(tracks) + sizeOf(cues(clusters.map(() => 0)));
  const positions = clusterEls.map((c) => { const p = pos; pos += sizeOf(c); return p; });
  const header = el(0x1A45DFA3, [...uint(0x4286, 1), ...uint(0x42F7, 1), ...uint(0x42F2, 4), ...uint(0x42F3, 8), ...str(0x4282, 'webm'), ...uint(0x4287, 2), ...uint(0x4285, 2)]);
  const segment = el(0x18538067, [...info, ...tracks, ...cues(positions), ...clusterEls.flat()]);
  return new Blob([...header, ...segment], { type: 'video/webm' });
}
