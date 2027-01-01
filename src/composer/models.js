// 3D models chosen for a site's live 3D views (v0.28, D-076), kept in IndexedDB in this browser. A record is
// {id, name, made, bytes, triangles, parts: [name], glb: Blob, still: Blob}. `still` is a PNG of the model on a
// transparent ground. Composer only.
import { checkGlb, modelFiles, provideModels } from '../render/glb.js';
import { MODEL_ID_RE } from './sections.js';
import { cleanName } from './films.js';

const DB = 'studio-models', STORE = 'models';
/** Visitors download the model, so it is held smaller than a film studio's. */
export const MODEL_LIMITS = { bytes: 25 * 1024 * 1024, heavy: 8 * 1024 * 1024, heavyTriangles: 300000, still: 4 * 1024 * 1024, parts: 12 };
const fail = (code, cause) => Object.assign(new Error(`models: ${code}`), { code, cause });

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
const newId = () => 'model-' + Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');
const put = async (rec) => { try { await run('readwrite', (s) => s.put(rec)); } catch (e) { throw fail('store', e); } return rec; };

export async function getModel(id) {
  if (!MODEL_ID_RE.test(String(id))) return null;
  try { return (await run('readonly', (s) => s.get(id))) || null; } catch { return null; }
}
export async function listModels() {
  try { return ((await run('readonly', (s) => s.getAll())) || []).sort((a, b) => b.made - a.made); } catch { return []; }
}
export async function deleteModel(id) {
  try { await run('readwrite', (s) => s.delete(id)); } catch (e) { throw fail('store', e); }
  const u = urls.get(id); if (u) { urls.delete(id); u.then((m) => { if (m) { URL.revokeObjectURL(m.glb); URL.revokeObjectURL(m.still); } }); }
}

/** Read a model on a stage of its own: its weight, its parts and a picture of it. */
async function inspect(buf) {
  let stage;
  try {
    const { createStage } = await import('../render/stage.js');
    stage = createStage(document.createElement('div'), { alpha: true, enableZoom: false });
  } catch (e) { throw fail('nogl', e); }
  try {
    stage.setTone('agx', 1); stage.setMaxDpr(1);
    stage.setEffects({ ao: false, bloom: false, dof: false, vignette: false, contact: true });
    stage.resize(720, 720, true); stage.setTier('low');
    stage.setMaterial('satin', ''); stage.setLighting('softbox');
    let info;
    try { info = await stage.loadModel(buf, 'model.glb'); } catch (e) { throw fail('bad', e); }
    if (!info.triangles) throw fail('bad');
    stage.setCamera('threequarter', false);
    const still = await stage.capture({ samples: 4, type: 'image/png' });
    if (!still) throw fail('nogl');
    return { triangles: info.triangles, parts: info.parts.slice(0, MODEL_LIMITS.parts).map((p) => cleanName(p.name)), still };
  } finally { stage.dispose(); }
}

async function same(a, b) {
  if (a.size !== b.byteLength) return false;
  const x = new Uint8Array(await a.arrayBuffer()), y = new Uint8Array(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

/** Check and keep a GLB. The same file chosen twice is kept once. Rejects with a `code`: big, bad, outside, packed, nogl, store. */
export async function addModel(buf, name) {
  checkGlb(buf, MODEL_LIMITS.bytes);
  for (const r of await listModels()) if (await same(r.glb, buf)) return r;
  const info = await inspect(buf);
  return put({ id: newId(), name: cleanName(String(name || '').replace(/\.glb$/i, '')), made: Date.now(), bytes: buf.byteLength, ...info, glb: new Blob([buf], { type: 'model/gltf-binary' }) });
}

const urls = new Map();
/** Addresses for a kept model: {glb, still}, or null. */
export function modelUrls(id) {
  if (!urls.has(id)) {
    const p = getModel(id).then((r) => (r ? { glb: URL.createObjectURL(r.glb), still: URL.createObjectURL(r.still) } : null));
    p.then((m) => { if (!m) urls.delete(id); });
    urls.set(id, p);
  }
  return urls.get(id);
}
/** Let this page's 3D views show the models kept in this browser. */
export function serveModels() {
  provideModels((src) => { const m = /^assets\/models\/(model-[a-z0-9]{8,16})\.glb$/.exec(src); return m ? modelUrls(m[1]) : undefined; });
}

const facts = (r) => ({ name: r.name, triangles: r.triangles, parts: r.parts });
/** A kept model's files. `withFacts`, for project files, adds its name and parts. */
export async function modelEntries(rec, { withFacts = false } = {}) {
  const f = modelFiles(rec.id), b = async (x) => new Uint8Array(await x.arrayBuffer());
  const out = [{ name: f.glb, data: await b(rec.glb) }, { name: f.still, data: await b(rec.still) }];
  if (withFacts) out.push({ name: `assets/models/${rec.id}.json`, data: new TextEncoder().encode(JSON.stringify(facts(rec))) });
  return out;
}

/** Keep a model from a project file or an exported site. `read(ext, max)` gives 'glb', 'png' or 'json'. Returns its id. */
export async function importModel(id, read) {
  const raw = await read('glb', MODEL_LIMITS.bytes);
  if (!raw) throw fail('bad');
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  checkGlb(buf, MODEL_LIMITS.bytes);
  const have = await getModel(id);
  if (have && await same(have.glb, buf)) return id;
  let meta = null, still = null;
  try {
    meta = JSON.parse(new TextDecoder().decode(await read('json', 16384)));
    const png = await read('png', MODEL_LIMITS.still);
    if (png && png[0] === 0x89 && png[1] === 0x50 && png[2] === 0x4e && png[3] === 0x47) { still = new Blob([png], { type: 'image/png' }); (await createImageBitmap(still)).close(); }
  } catch { still = null; }
  const known = still && meta && Number.isInteger(meta.triangles) && meta.triangles > 0 && Array.isArray(meta.parts);
  const info = known ? { triangles: meta.triangles, parts: meta.parts.slice(0, MODEL_LIMITS.parts).map(cleanName), still } : await inspect(buf);
  const key = have || !MODEL_ID_RE.test(String(id)) ? newId() : id;
  await put({ id: key, name: known ? cleanName(meta.name) : '', made: Date.now(), bytes: buf.byteLength, ...info, glb: new Blob([buf], { type: 'model/gltf-binary' }) });
  return key;
}
