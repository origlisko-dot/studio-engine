// A render that has not finished (v0.27, D-073): its settings and each frame as it is made, kept in IndexedDB
// so that a stopped render, or one whose tab was closed, can go on. One at a time. Studio only.
const DB = 'studio-film-draft', JOB = 'job', FRAMES = 'frames', KEY = 'now';

let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('draft: no store')); return; }
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(JOB); r.result.createObjectStore(FRAMES); };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => { dbp = null; reject(r.error); };
    });
  }
  return dbp;
}
async function run(mode, op) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction([JOB, FRAMES], mode), out = op(t.objectStore(JOB), t.objectStore(FRAMES));
    t.oncomplete = () => resolve(out);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

/** Start keeping a render: {key, recipe, model, name, editing, total}. Whatever was kept before is dropped. Returns its token. */
export async function startDraft(job) {
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  await run('readwrite', (j, f) => { f.clear(); j.put({ ...job, token }, KEY); });
  return token;
}
// Only while the kept render is still this one: another tab may have started its own.
const mine = (token, op) => run('readwrite', (j, f) => { const r = j.get(KEY); r.onsuccess = () => { if (r.result && r.result.token === token) op(j, f); }; });
/** Keep frame `n` of the run. */
export const keepFrame = (token, n, blob) => mine(token, (j, f) => f.put(blob, n));
export const dropDraft = (token) => mine(token, (j, f) => { j.clear(); f.clear(); }).catch(() => {});
/** The unfinished render with its `frames` (Map n → Blob), or null. */
export async function readDraft() {
  try {
    const r = await run('readonly', (j, f) => ({ job: j.get(KEY), keys: f.getAllKeys(), blobs: f.getAll() }));
    const job = r.job.result;
    if (!job || !r.keys.result.length) return null;
    return { ...job, frames: new Map(r.keys.result.map((k, i) => [k, r.blobs.result[i]])) };
  } catch { return null; }
}
