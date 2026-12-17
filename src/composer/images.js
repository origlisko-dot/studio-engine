// The composer's image store (v0.14, D-049). A chosen photo is resized in the browser (at most 1600 px
// wide and 2400 px tall, plus an 800 px wide copy for phones when it is wider than that), encoded as WebP
// (JPEG where the browser cannot encode WebP), and kept in IndexedDB on this device. Nothing is uploaded.
// Images stay stored when a section is removed, so Undo can bring them back. Composer only: exported
// pages read the files from assets/.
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

/** Resize and store a chosen file. Returns its reference {id, w, h, ext}; throws an error with a `code` (see fail). */
export async function addImage(file) {
  if (file && file.size > MAX_BYTES) throw fail('big');
  let bmp;
  try { bmp = await bitmap(file); } catch (e) { throw fail('decode', e); }
  try {
    const k = Math.min(1, MAX_WIDTH / bmp.width, MAX_HEIGHT / bmp.height);
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const full = await encode(bmp, w, h);
    // Exactly 800 px wide, so its width in srcset is true; a narrower image needs no second copy.
    const small = w > SMALL_WIDTH ? await encode(bmp, SMALL_WIDTH, Math.max(1, Math.round((h * SMALL_WIDTH) / w)), full.type) : null;
    const ext = full.type === 'image/webp' ? 'webp' : 'jpg';
    const id = 'img-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('');
    try { await run('readwrite', (s) => s.put({ id, ext, w, h, full, small, name: String((file && file.name) || '').slice(0, 120), added: Date.now() })); }
    catch (e) { throw fail('store', e); }
    return { id, w, h, ext };
  } finally { if (bmp.close) bmp.close(); }
}

/** The stored record of an image ({full, small} blobs, size, ext, name), or null when it is not on this device. */
export async function getImage(id) {
  if (!IMG_ID_RE.test(String(id))) return null;
  try { return (await run('readonly', (s) => s.get(id))) || null; } catch { return null; }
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
      return { src: full, srcset: small ? `${small} ${SMALL_WIDTH}w, ${full} ${rec.w}w` : `${full} ${rec.w}w`, name: rec.name || '' };
    }));
  }
  return urls.get(ref.id);
}
