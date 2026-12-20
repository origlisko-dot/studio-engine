// The composer's image store (v0.14, D-049). A chosen photo is resized in the browser (at most 1600 px
// wide and 2400 px tall, plus an 800 px wide copy for phones when it is wider than that), encoded as WebP
// (JPEG where the browser cannot encode WebP), and kept in IndexedDB on this device. Nothing is uploaded.
// Images stay stored when a section is removed, so Undo can bring them back. Composer only: exported
// pages read the files from assets/. v0.16 (D-054): photos also arrive in project files (importImage).
import { imageRef, IMG_ID_RE, SMALL_WIDTH } from './imageref.js';

const DB = 'studio-composer-images', STORE = 'images';
const MAX_WIDTH = 1600, MAX_HEIGHT = 2400, MAX_BYTES = 40 * 1024 * 1024;

/** An error the composer can explain: code 'big' (file too large), 'decode' (not an image it can read) or 'store'. */
const fail = (code, cause) => Object.assign(new Error(code), { code, cause });

let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => { dbp = null; reject(r.error); };
    });
  }
  return dbp;
}
async function run(mode, op) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode), req = op(t.objectStore(STORE));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

// 'from-image' turns a phone photo the way it was taken; a browser that does not know the option reads it without.
async function bitmap(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) { if (e && e.name === 'TypeError') return createImageBitmap(file); throw e; }
}
function surface(w, h) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
}
const toBlob = (cv, type, quality) => (cv.convertToBlob ? cv.convertToBlob({ type, quality }) : new Promise((resolve) => cv.toBlob(resolve, type, quality)));

/** The bitmap at w × h as WebP, or as `type` when given (the phone copy matches the full image). */
async function encode(bmp, w, h, type) {
  const cv = surface(w, h), g = cv.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h);
  let blob = type === 'image/jpeg' ? null : await toBlob(cv, 'image/webp', 0.82);
  // A browser that cannot encode WebP returns PNG instead; JPEG is far smaller for photos. JPEG has no
  // transparency, so transparent parts get a white background rather than black.
  if (!blob || blob.type !== 'image/webp') {
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    blob = await toBlob(cv, 'image/jpeg', 0.85);
  }
  if (!blob) throw fail('decode');
  return blob;
}

const newId = () => 'img-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('');
const smallHeight = (w, h) => Math.max(1, Math.round((h * SMALL_WIDTH) / w));
async function put(rec) {
  try { await run('readwrite', (s) => s.put({ ...rec, added: Date.now() })); } catch (e) { throw fail('store', e); }
}

/** Resize a decoded image to the limits, encode it and store it under a new id. Returns its reference. */
async function storeBitmap(bmp, name) {
  const k = Math.min(1, MAX_WIDTH / bmp.width, MAX_HEIGHT / bmp.height);
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const full = await encode(bmp, w, h);
  // Exactly 800 px wide, so its width in srcset is true; a narrower image needs no second copy.
  const small = w > SMALL_WIDTH ? await encode(bmp, SMALL_WIDTH, smallHeight(w, h), full.type) : null;
  const ext = full.type === 'image/webp' ? 'webp' : 'jpg', id = newId();
  await put({ id, ext, w, h, full, small, name });
  return { id, w, h, ext };
}

/** Resize and store a chosen file. Returns its reference {id, w, h, ext}; throws an error with a `code` (see fail). */
export async function addImage(file) {
  if (file && file.size > MAX_BYTES) throw fail('big');
  let bmp;
  try { bmp = await bitmap(file); } catch (e) { throw fail('decode', e); }
  try { return await storeBitmap(bmp, String((file && file.name) || '').slice(0, 120)); }
  finally { if (bmp.close) bmp.close(); }
}

const TYPES = { webp: 'image/webp', jpg: 'image/jpeg' };
/** 'webp' or 'jpg' from a file's first bytes, or '' for anything else (an SVG, a PNG, a page). */
function sniff(b) {
  if (!b || b.length < 12) return '';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  const tag = (i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  return tag(0) === 'RIFF' && tag(8) === 'WEBP' ? 'webp' : '';
}
/** The blob when it decodes to exactly w × h, else null. */
async function sized(blob, w, h) {
  try { const b = await createImageBitmap(blob); const ok = b.width === w && b.height === h; if (b.close) b.close(); return ok ? blob : null; }
  catch { return null; }
}
async function sameBytes(blob, bytes) {
  if (!blob || blob.size !== bytes.length) return false;
  const a = new Uint8Array(await blob.arrayBuffer());
  for (let i = 0; i < a.length; i++) if (a[i] !== bytes[i]) return false;
  return true;
}

/**
 * Store a photo that comes in a project file or an exported site (v0.16, D-054). Its bytes are checked:
 * WebP or JPEG by their first bytes, a full decode, and the limits of addImage. A photo within the limits is
 * kept byte for byte, so it loses nothing each time it travels; a larger one is resized like a new photo.
 * A phone copy that is missing or has the wrong size is made again. The id is kept, unless this device
 * has a different photo under it: then the photo gets a new id and never replaces the other one.
 * @param {{id:string, full:Uint8Array, small?:Uint8Array|null, name?:string}} f
 * @returns {Promise<{id:string, w:number, h:number, ext:string}>}  throws an error with a `code` (see fail)
 */
export async function importImage({ id, full, small = null, name = '' }) {
  const ext = sniff(full);
  if (!ext) throw fail('decode');
  if (full.length > MAX_BYTES) throw fail('big');
  const label = String(name || '').slice(0, 120), blob = new Blob([full], { type: TYPES[ext] });
  let bmp;
  try { bmp = await bitmap(blob); } catch (e) { throw fail('decode', e); }
  try {
    if (bmp.width > MAX_WIDTH || bmp.height > MAX_HEIGHT) return await storeBitmap(bmp, label);
    const w = bmp.width, h = bmp.height;
    let phone = null;
    if (w > SMALL_WIDTH) {
      phone = small && sniff(small) === ext ? await sized(new Blob([small], { type: TYPES[ext] }), SMALL_WIDTH, smallHeight(w, h)) : null;
      if (!phone) phone = await encode(bmp, SMALL_WIDTH, smallHeight(w, h), TYPES[ext]);
      // Both files share one extension (imageref.js); a browser that cannot write this type re-encodes both.
      if (phone.type !== TYPES[ext]) return await storeBitmap(bmp, label);
    }
    let key = IMG_ID_RE.test(String(id)) ? id : newId();
    const have = await getImage(key);
    if (have) {
      if (await sameBytes(have.full, full)) return { id: key, w: have.w, h: have.h, ext: have.ext };
      key = newId();
    }
    await put({ id: key, ext, w, h, full: blob, small: phone, name: label });
    return { id: key, w, h, ext };
  } finally { if (bmp.close) bmp.close(); }
}

/** The stored record of an image ({full, small} blobs, size, ext, name), or null when it is not on this device. */
export async function getImage(id) {
  if (!IMG_ID_RE.test(String(id))) return null;
  try { return (await run('readonly', (s) => s.get(id))) || null; } catch { return null; }
}

/**
 * Every photo kept on this device (v0.20, D-062), without reading the files: id, size, extension, name, when it
 * was added, and the bytes of both copies.
 * @returns {Promise<{id:string, w:number, h:number, ext:string, name:string, added:number, bytes:number}[]>}
 */
export async function listImages() {
  const all = await run('readonly', (s) => s.getAll());
  return (all || []).filter((r) => r && IMG_ID_RE.test(String(r.id))).map((r) => ({
    id: r.id, w: r.w, h: r.h, ext: r.ext, name: r.name || '', added: Number(r.added) || 0,
    bytes: (r.full ? r.full.size : 0) + (r.small ? r.small.size : 0),
  }));
}

/** Delete stored photos by id (D-062), and the preview's object URLs for them. Returns how many were deleted. */
export async function deleteImages(ids) {
  const list = [...new Set(ids)].filter((id) => IMG_ID_RE.test(String(id)));
  if (!list.length) return 0;
  await run('readwrite', (s) => { for (const id of list) s.delete(id); return null; });
  for (const id of list) {
    const u = urls.get(id); urls.delete(id);
    if (u) u.then((x) => { if (x) { URL.revokeObjectURL(x.src); if (x.small) URL.revokeObjectURL(x.small); } });
  }
  return list.length;
}

const urls = new Map();
/** Object URLs for the composer preview ({src, srcset, name}), or null when the image is not on this device. */
export function imageUrls(value) {
  const ref = imageRef(value);
  if (!ref) return Promise.resolve(null);
  if (!urls.has(ref.id)) {
    urls.set(ref.id, getImage(ref.id).then((rec) => {
      if (!rec) { urls.delete(ref.id); return null; }
      const full = URL.createObjectURL(rec.full), small = rec.small ? URL.createObjectURL(rec.small) : null;
      return { src: full, small, srcset: small ? `${small} ${SMALL_WIDTH}w, ${full} ${rec.w}w` : `${full} ${rec.w}w`, name: rec.name || '' };
    }));
  }
  return urls.get(ref.id);
}
