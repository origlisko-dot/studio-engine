// Films made in the film studio (v0.26, D-070), kept in IndexedDB in this browser, like the composer's photos.
// A record is {id, name, made, bytes, manifest, frames: {name: Blob}, recipe?, model?}; `recipe` and `model`
// (a GLB Blob) are what it was made from, for editing it (D-073), and never go into an export; `manifest` is the film.json an export
// writes and each frame is named as there ("wide/0007.webp"). Nothing is uploaded. Composer and studio only.
import { checkFilm, filmFiles, provideFilms } from '../render/film.js';
import { FILM_ID_RE, filmOf } from './sections.js';
import { cleanRecipe } from '../filmstudio/plan.js';

const DB = 'studio-films', STORE = 'films', CHANNEL = 'studio-films';
export const LIMITS = { frames: 240, side: 2048, frameBytes: 4 * 1024 * 1024, bytes: 120 * 1024 * 1024, manifest: 64 * 1024, model: 60 * 1024 * 1024 };
const TYPES = { webp: 'image/webp', png: 'image/png' };
const fail = (code, cause) => Object.assign(new Error(`films: ${code}`), { code, cause });

let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(fail('store')); return; }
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

const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;
const listeners = new Set();
const heard = (gone) => { if (gone) forget(gone); listeners.forEach((f) => f()); };
if (channel) channel.onmessage = (e) => heard(e.data && e.data.gone);
const told = (gone = '') => { if (channel) channel.postMessage({ gone }); heard(gone); };
/** Call `fn` when a film was added or deleted, here or in another tab. */
export const onFilmsChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export const newFilmId = () => 'film-' + Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');
export const cleanName = (s) => Array.from(String(s ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 60).join('');

/** A studio film's manifest, rebuilt from the fields a player needs. Throws on anything else. */
export function cleanManifest(m) {
  const film = checkFilm(m);
  if (!TYPES[film.ext] || film.frames > LIMITS.frames) throw fail('bad');
  const sets = {};
  for (const [k, s] of Object.entries(film.sets)) {
    if (s.w > LIMITS.side || s.h > LIMITS.side) throw fail('bad');
    sets[k] = { size: [s.w, s.h], path: s.path, bytes: s.bytes };
  }
  if (sets.wide && sets.tall && sets.wide.path === sets.tall.path) throw fail('bad');
  return { format: 'studio-film', version: 1, generator: 'FORM film studio', name: cleanName(m.name), frames: film.frames, ext: film.ext, digits: film.digits,
    chapters: film.chapters.map((frame) => ({ frame })), sets };
}

/** What a film was made from, as a record keeps it: {} when there is nothing usable. */
function source(recipe, model) {
  const r = cleanRecipe(recipe);
  if (!r || (r.model && !(model instanceof Blob && model.size > 20 && model.size <= LIMITS.model))) return {};
  return r.model ? { recipe: r, model } : { recipe: r };
}

/** Keep a finished film. `frames`: {name: Blob} for every frame its manifest lists. An `id` already kept is replaced. Returns its id. */
export async function saveFilm({ id = newFilmId(), name, manifest, frames, recipe, model }) {
  const m = cleanManifest({ ...manifest, name });
  const names = filmFiles(checkFilm(m));
  let bytes = 0;
  const kept = {};
  for (const n of names) {
    if (!(frames[n] instanceof Blob)) throw fail('bad');
    kept[n] = frames[n]; bytes += frames[n].size;
  }
  for (const s of Object.values(m.sets)) s.bytes = names.filter((n) => n.startsWith(s.path)).reduce((a, n) => a + kept[n].size, 0);
  try { await run('readwrite', (s) => s.put({ id, name: m.name, made: Date.now(), bytes, manifest: m, frames: kept, ...source(recipe, model) })); } catch (e) { throw fail('store', e); }
  told(id);
  return id;
}
export async function getFilm(id) {
  if (!FILM_ID_RE.test(String(id))) return null;
  try { return (await run('readonly', (s) => s.get(id))) || null; } catch { return null; }
}
/** Every film kept here, newest first. */
export async function listFilms() {
  try { return ((await run('readonly', (s) => s.getAll())) || []).sort((a, b) => b.made - a.made); } catch { return []; }
}
export async function deleteFilm(id) {
  try { await run('readwrite', (s) => s.delete(id)); } catch (e) { throw fail('store', e); }
  told(id);
}

// Object URLs of the films being played, made when a frame is first asked for.
const open = new Map();
function forget(id) { const p = open.get(id); if (p) { open.delete(id); p.then((f) => f.drop(), () => {}); } }
/** A kept film ready to play: {manifest, url(name), drop()}. */
export function openFilm(rec) {
  const urls = new Map();
  return {
    manifest: rec.manifest,
    url(name) { if (!urls.has(name)) urls.set(name, URL.createObjectURL(rec.frames[name])); return urls.get(name); },
    drop() { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); },
  };
}
/** Let this page's 3D stories play the films kept in this browser. */
export function serveFilms() {
  provideFilms((dir) => {
    const m = /^assets\/films\/(film-[a-z0-9]{8,16})\/$/.exec(dir);
    if (!m) return null;
    if (!open.has(m[1])) {
      const p = getFilm(m[1]).then((rec) => { if (!rec) throw fail('missing'); return openFilm(rec); });
      p.catch(() => open.delete(m[1]));
      open.set(m[1], p);
    }
    return open.get(m[1]);
  });
}

/**
 * A kept film's files, as an export or a project file holds them: [{name, data:Uint8Array}]. `withSource`, for
 * project files only, adds what the film was made from.
 */
export async function filmEntries(rec, { withSource = false } = {}) {
  const dir = filmOf(rec.id).src;
  const out = [{ name: `${dir}film.json`, data: new TextEncoder().encode(JSON.stringify(rec.manifest, null, 1)) }];
  for (const n of filmFiles(checkFilm(rec.manifest))) out.push({ name: dir + n, data: new Uint8Array(await rec.frames[n].arrayBuffer()) });
  const src = withSource ? source(rec.recipe, rec.model) : {};
  if (src.recipe) out.push({ name: `${dir}studio.json`, data: new TextEncoder().encode(JSON.stringify(src.recipe, null, 1)) });
  if (src.model) out.push({ name: `${dir}model.glb`, data: new Uint8Array(await src.model.arrayBuffer()) });
  return out;
}
/** The source files of a film in a project file. A missing or broken one only means the film cannot be edited. */
async function readSource(read) {
  try {
    const raw = await read('studio.json', LIMITS.manifest);
    const recipe = raw && cleanRecipe(JSON.parse(new TextDecoder().decode(raw)));
    if (!recipe) return {};
    const glb = recipe.model ? await read('model.glb', LIMITS.model) : null;
    if (glb && String.fromCharCode(...glb.subarray(0, 4)) !== 'glTF') return {};
    return source(recipe, glb ? new Blob([glb], { type: 'model/gltf-binary' }) : null);
  } catch { return {}; }
}

function sniff(b) {
  if (!b || b.length < 12) return '';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  const tag = (i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  return tag(0) === 'RIFF' && tag(8) === 'WEBP' ? 'webp' : '';
}
async function same(a, b) {
  if (a.size !== b.length) return false;
  const x = new Uint8Array(await a.arrayBuffer());
  for (let i = 0; i < x.length; i++) if (x[i] !== b[i]) return false;
  return true;
}
/**
 * Keep a film that comes in a project file or an exported site. `read(name, max)` gives a file's bytes by its
 * name in the film's folder, or null. Every frame must be there and be of the manifest's type; the first and
 * last of each shape are decoded to check their size. The id is kept unless another film has it here.
 * @returns {Promise<string>} the id it is kept under
 */
export async function importFilm(id, read) {
  const raw = await read('film.json', LIMITS.manifest);
  if (!raw) throw fail('bad');
  const m = cleanManifest(JSON.parse(new TextDecoder().decode(raw))), film = checkFilm(m);
  const frames = {}, have = await getFilm(id);
  let total = 0, equal = !!have && JSON.stringify(have.manifest.sets) === JSON.stringify(m.sets) && have.manifest.frames === m.frames;
  for (const s of Object.values(film.sets)) {
    for (let f = 0; f < film.frames; f++) {
      const n = `${s.path}${String(f).padStart(film.digits, '0')}.${film.ext}`;
      const b = await read(n, LIMITS.frameBytes);
      if (!b || sniff(b) !== film.ext) throw fail('bad');
      total += b.length;
      if (total > LIMITS.bytes) throw fail('big');
      frames[n] = new Blob([b], { type: TYPES[film.ext] });
      if (f === 0 || f === film.frames - 1) {
        const bmp = await createImageBitmap(frames[n]);
        const ok = bmp.width === s.w && bmp.height === s.h; bmp.close();
        if (!ok) throw fail('bad');
      }
      if (equal && !(have.frames[n] && await same(have.frames[n], b))) equal = false;
    }
  }
  if (equal) {
    if (!have.recipe) { const src = await readSource(read); if (src.recipe) await run('readwrite', (s) => s.put({ ...have, ...src })).then(() => told(), () => {}); }
    return id;
  }
  return saveFilm({ id: have || !FILM_ID_RE.test(String(id)) ? newFilmId() : id, name: m.name, manifest: m, frames, ...(await readSource(read)) });
}
