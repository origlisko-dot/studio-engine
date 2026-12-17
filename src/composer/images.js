// The composer's image store (v0.14, D-049). A chosen photo is resized in the browser (at most 1600 px
// wide, plus an 800 px copy for phones), encoded as WebP (JPEG where the browser cannot encode WebP), and
// kept in IndexedDB on this device. Nothing is uploaded. Images stay stored when a section is removed, so
// Undo can bring them back. Composer only: exported pages read the files from assets/.
import { imageRef, IMG_ID_RE, SMALL_WIDTH } from './imageref.js';

const DB = 'studio-composer-images', STORE = 'images', MAX_WIDTH = 1600;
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

async function encode(bmp, width) {
  const k = Math.min(1, width / bmp.width), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const cv = new OffscreenCanvas(w, h);
  const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h);
  let blob = await cv.convertToBlob({ type: 'image/webp', quality: 0.82 });
  if (blob.type !== 'image/webp') blob = await cv.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  return { blob, w, h };
}

/** Resize and store a chosen file. Returns its reference {id, w, h, ext}; throws when the browser cannot read it as an image. */
export async function addImage(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const full = await encode(bmp, MAX_WIDTH), small = await encode(bmp, SMALL_WIDTH);
    const ext = full.blob.type === 'image/webp' ? 'webp' : 'jpg';
    const id = 'img-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('');
    await run('readwrite', (s) => s.put({ id, ext, w: full.w, h: full.h, full: full.blob, small: small.blob, name: String(file.name || '').slice(0, 120), added: Date.now() }));
    return { id, w: full.w, h: full.h, ext };
  } finally { bmp.close(); }
}

/** The stored record of an image ({full, small} blobs and sizes), or null when it is not on this device. */
export async function getImage(id) {
  if (!IMG_ID_RE.test(String(id))) return null;
  try { return (await run('readonly', (s) => s.get(id))) || null; } catch { return null; }
}

const urls = new Map();
/** Object URLs for the composer preview ({src, srcset}), or null when the image is not on this device. */
export function imageUrls(value) {
  const ref = imageRef(value);
  if (!ref) return Promise.resolve(null);
  if (!urls.has(ref.id)) {
    urls.set(ref.id, getImage(ref.id).then((rec) => {
      if (!rec) { urls.delete(ref.id); return null; }
      const full = URL.createObjectURL(rec.full), small = URL.createObjectURL(rec.small);
      return { src: full, srcset: `${small} ${Math.min(SMALL_WIDTH, rec.w)}w, ${full} ${rec.w}w` };
    }));
  }
  return urls.get(ref.id);
}
