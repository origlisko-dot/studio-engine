// Minimal ZIP writer (store method, no compression) and reader. No dependencies.
// The writer produces a standard archive that unzip / Finder / Explorer open: local headers, central
// directory, end record, CRC-32 per file, UTF-8 names (general purpose flag bit 11).

let CRC_TABLE = null;
function crcTable() {
  if (CRC_TABLE) return CRC_TABLE;
  CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_TABLE[n] = c >>> 0; }
  return CRC_TABLE;
}
/** CRC-32 (IEEE) of bytes. */
export function crc32(bytes) {
  const t = crcTable(); let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosTime(d) {
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}

/**
 * @param {{name:string, data:Uint8Array|string}[]} files  paths use '/' separators
 * @param {Date} [date]
 * @returns {Uint8Array}
 */
export function zipFiles(files, date = new Date()) {
  const enc = new TextEncoder();
  const { time, date: dd } = dosTime(date);
  const chunks = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name.replace(/^\/+/, ''));
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, time, true); lh.setUint16(12, dd, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    chunks.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, time, true); ch.setUint16(14, dd, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true); ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true);
    ch.setUint32(38, 0o100644 << 16 >>> 0, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let p = 0; for (const c of all) { out.set(c, p); p += c.length; }
  return out;
}

// Reading (v0.16, D-054), for project files: only what opening one needs. Entries are stored or deflated
// (a project zipped again by Explorer or Finder is deflated), and each is checked against its CRC-32.
// Encrypted, split and ZIP64 archives are refused. The file is read in slices, so a large project is
// never held in memory whole, and an entry is read only when it is asked for.
const zipError = (code = 'bad') => Object.assign(new Error(`zip: ${code}`), { code });

/**
 * The files in a ZIP archive, from its central directory (folders are left out). `read(max)` returns an
 * entry's bytes, or throws an error with code 'big' (larger than max), 'bad' (not readable) or 'damaged'.
 * @param {Blob} blob
 * @param {{maxEntries?: number}} [opts]
 * @returns {Promise<{name:string, size:number, read:(max?:number)=>Promise<Uint8Array>}[]>}
 */
export async function readZip(blob, { maxEntries = 5000 } = {}) {
  const tailLen = Math.min(blob.size, 22 + 0xffff);
  if (tailLen < 22) throw zipError();
  const tailAt = blob.size - tailLen, tail = new DataView(await blob.slice(tailAt).arrayBuffer());
  // The end record is the last 22 bytes, or earlier when the archive has a comment.
  let e = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw zipError();
  const count = tail.getUint16(e + 10, true), cdSize = tail.getUint32(e + 12, true), cdAt = tail.getUint32(e + 16, true);
  if (tail.getUint16(e + 4, true) || tail.getUint16(e + 6, true) || count === 0xffff || cdSize === 0xffffffff || cdAt === 0xffffffff) throw zipError();
  if (count > maxEntries || cdAt + cdSize > tailAt + e) throw zipError();
  const cd = new Uint8Array(await blob.slice(cdAt, cdAt + cdSize).arrayBuffer()), v = new DataView(cd.buffer);
  const dec = new TextDecoder(), out = [];
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > cd.length || v.getUint32(p, true) !== 0x02014b50) throw zipError();
    const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true);
    const csize = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true), at = v.getUint32(p + 42, true);
    const nlen = v.getUint16(p + 28, true), next = p + 46 + nlen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (next > cd.length) throw zipError();
    const name = dec.decode(cd.subarray(p + 46, p + 46 + nlen)).replace(/\\/g, '/');
    p = next;
    if (!name.endsWith('/')) out.push({ name, size, read: (max = Infinity) => readEntry(blob, { flags, method, crc, csize, size, at }, max) });
  }
  return out;
}

async function readEntry(blob, { flags, method, crc, csize, size, at }, max) {
  if (size > max) throw zipError('big');
  if (flags & 0x41 || (method !== 0 && method !== 8)) throw zipError(); // encrypted, or neither stored nor deflated
  const lh = new DataView(await blob.slice(at, at + 30).arrayBuffer());
  if (lh.byteLength < 30 || lh.getUint32(0, true) !== 0x04034b50) throw zipError();
  const start = at + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
  if (start + csize > blob.size) throw zipError('damaged');
  const part = blob.slice(start, start + csize);
  let data;
  if (method === 0) { if (csize !== size) throw zipError('damaged'); data = new Uint8Array(await part.arrayBuffer()); }
  else data = await inflate(part, size);
  if (crc32(data) !== crc) throw zipError('damaged');
  return data;
}

// A deflated entry may expand to its stated size and no further, so a small entry that would inflate to
// gigabytes (a "zip bomb") is stopped at once.
async function inflate(part, size) {
  if (typeof DecompressionStream !== 'function') throw zipError();
  const reader = part.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const out = new Uint8Array(size);
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (n + value.length > size) { await reader.cancel(); throw zipError('damaged'); }
      out.set(value, n); n += value.length;
    }
  } catch (e) { throw e && e.code ? e : zipError('damaged'); }
  if (n !== size) throw zipError('damaged');
  return out;
}
