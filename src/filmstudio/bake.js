// The film studio's renderer (v0.26, D-070): the studio stage with a transparent ground, showing one product
// from the camera of a shot, and turning a list of shots into the frames of a film.
import { createStage } from '../render/stage.js';
import { frameName } from '../render/film.js';
import { AIM, PARTS, TALL_NEAR, TALL_UP, chapterFrames, lightAt, shotAt, timeAt } from './plan.js';

const DEG = Math.PI / 180;
const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render/i;
export const MAX_MODEL = 60 * 1024 * 1024;
const fail = (code) => Object.assign(new Error(`studio: ${code}`), { code });

/**
 * Check a GLB before it is read: its header, its size, and that it asks for nothing outside itself. A model
 * that names another file or address would make the browser fetch it.
 * @param {ArrayBuffer} buf
 */
export function checkGlb(buf) {
  if (buf.byteLength > MAX_MODEL) throw fail('big');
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

/** Open a stage in `box`. Throws when WebGL 2 is unavailable. */
export function openStage(box) {
  const stage = createStage(box, { alpha: true, cacheEnv: true, enableZoom: false });
  stage.setTone('agx', 1);
  stage.setEffects({ ao: true, bloom: false, dof: false, vignette: false, contact: true });
  stage.setMaxDpr(1);
  stage.resize(640, 360, true);
  const software = SOFTWARE_GL.test(stage.info().gpu);
  stage.setTier(software ? 'low' : 'medium');
  stage.controls.enabled = false;
  let look = { shape: '', model: null, material: '', color: '', lighting: '' }, lit = '';
  function light({ a, b, x, gain }) {
    const k = `${a}|${b}|${x}|${gain}`;
    if (k !== lit) { stage.mixLighting(a, b, x, gain); lit = k; }
  }
  const at = (shots, t) => { light(lightAt(shots, t, look.lighting)); pose(shotAt(shots, t)); };

  /** Show a product: {shape} or {model: ArrayBuffer, modelName}, with material ('' = the model's own), color, lighting. */
  async function setLook(next) {
    const prev = look;
    let info = null;
    if (next.model) {
      if (next.model !== prev.model) { info = await stage.loadModel(next.model, next.modelName || 'model.glb'); look = { ...prev, model: next.model, shape: '', material: null }; }
      if (next.material !== look.material || next.color !== look.color) {
        if (next.material) { stage.setMaterial(next.material, next.color); stage.dressModel(true); } else stage.dressModel(false);
      }
    } else {
      if (next.shape !== prev.shape || prev.model) { stage.setMaterial(next.material, next.color); stage.setShape(next.shape); }
      else if (next.material !== prev.material || next.color !== prev.color) stage.setMaterial(next.material, next.color);
    }
    if (next.lighting !== prev.lighting) { stage.mixLighting(next.lighting, next.lighting, 0, 1); lit = ''; }
    look = { ...next, shape: next.model ? '' : next.shape };
    return info;
  }
  function size(w, h) { stage.resize(w, h); }
  function pose(s) {
    const c = stage.canvas;
    stage.setExplode(!look.model && PARTS.includes(look.shape) ? s.explode : 0);
    // A tall frame fits the product's width, which leaves a tall product small: come closer there.
    const tall = c.height > c.width;
    stage.setOrbit({ az: s.az * DEG, el: s.el * DEG, dist: s.dist * (tall ? TALL_NEAR : 1), ty: s.ty * AIM, sy: tall ? TALL_UP : 0 });
  }
  return {
    canvas: stage.canvas, software, setLook, size,
    /** Draw the film `shots` at time `t` (in chapters). */
    show(shots, t) { at(shots, t); stage.renderOnce(); },
    /**
     * Render every frame of both shapes. `q`: one of QUALITIES. `have`: frames made earlier, by their number in
     * the whole run (the wide ones first); those are not drawn again (D-073). Resolves {manifest, frames};
     * rejects with code 'stopped' when `signal` aborts.
     */
    async bake(shots, q, { signal, have = new Map(), onFrame = () => {} } = {}) {
      const before = stage.tier, marks = chapterFrames(shots.length, q.frames), total = q.frames * 2;
      const film = { digits: 4, ext: 'webp', sets: { wide: { path: 'wide/' }, tall: { path: 'tall/' } } };
      const frames = {};
      let done = 0;
      const first = have.values().next().value;
      if (first && first.type === 'image/png') film.ext = 'png';
      try {
        stage.setTier(q.tier);
        for (const set of ['wide', 'tall']) {
          stage.resize(q[set][0], q[set][1], true);
          for (let f = 0; f < q.frames; f++) {
            if (signal && signal.aborted) throw fail('stopped');
            if (have.has(done)) { frames[frameName(film, set, f)] = have.get(done); done++; continue; }
            if (stage.renderer.getContext().isContextLost()) throw fail('lost');
            at(shots, timeAt(f, marks));
            const blob = await stage.capture({ samples: q.samples, type: film.ext === 'png' ? 'image/png' : 'image/webp', quality: 0.82 });
            if (!blob) throw fail('lost');
            // A browser that cannot write WebP writes PNG, which keeps the transparency too.
            if (!done && blob.type === 'image/png') film.ext = 'png';
            frames[frameName(film, set, f)] = blob;
            await onFrame(++done, total, blob);
            await new Promise((r) => setTimeout(r, 0));
          }
        }
        if (signal && signal.aborted) throw fail('stopped');
      } finally { stage.setTier(before); }
      const sets = Object.fromEntries(['wide', 'tall'].map((k) => [k, { size: q[k], path: `${k}/` }]));
      return { manifest: { format: 'studio-film', version: 1, frames: q.frames, ext: film.ext, digits: 4, chapters: marks.map((frame) => ({ frame })), sets }, frames };
    },
    dispose() { stage.dispose(); },
  };
}
