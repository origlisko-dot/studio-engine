// GLB models on a page (v0.26, D-070; v0.28, D-076): checking one before it is read, and finding one that is
// kept in this browser. No 3D code here.

export const MAX_MODEL = 60 * 1024 * 1024;
const fail = (code) => Object.assign(new Error(`studio: ${code}`), { code });

/**
 * Check a GLB before it is read: its header, its size, and that it asks for nothing outside itself. A model
 * that names another file or address would make the browser fetch it.
 * @param {ArrayBuffer} buf
 */
export function checkGlb(buf, max = MAX_MODEL) {
  if (buf.byteLength > max) throw fail('big');
  if (buf.byteLength < 20) throw fail('bad');
  const v = new DataView(buf);
  if (v.getUint32(0, true) !== 0x46546c67 || v.getUint32(4, true) !== 2 || v.getUint32(16, true) !== 0x4e4f534a) throw fail('bad');
  const len = v.getUint32(12, true);
  if (20 + len > buf.byteLength) throw fail('bad');
  let json;
  try { json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len))); } catch { throw fail('bad'); }
  const outside = (list) => (Array.isArray(list) ? list : []).some((x) => x && typeof x.uri === 'string' && !x.uri.startsWith('data:'));
  if (!json || typeof json !== 'object') throw fail('bad');
  if (outside(json.buffers) || outside(json.images)) throw fail('outside');
  const needs = Array.isArray(json.extensionsRequired) ? json.extensionsRequired : [];
  if (needs.some((e) => ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'].includes(e))) throw fail('packed');
  if (!Array.isArray(json.meshes) || !json.meshes.length) throw fail('bad');
  return json;
}

/** The files of a model in an exported site. */
export const modelFiles = (id) => ({ glb: `assets/models/${id}.glb`, still: `assets/models/${id}.png` });

// Models that are not files on the server: the composer shows those kept in this browser.
let provider = null;
/** `fn(src)` returns a promise of {glb: string, still: string} (addresses) for a model it holds, null for one it lacks, or undefined to let it be fetched. */
export function provideModels(fn) { provider = fn; }
export const heldModel = (src) => (provider ? provider(String(src)) : undefined);
