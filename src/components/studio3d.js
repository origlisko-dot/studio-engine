// form/studio3d — flagship product renderer: physically based materials, procedural
// studio lighting (image-based), soft + contact shadows, tone mapping, post-processing,
// GLB loading and a progressive "final render" mode. Uses the vendored Three.js build
// (vendor/three, MIT) through a lazy import; falls back to form/webgl's dependency-free
// renderer when Three.js or WebGL 2 is unavailable. See docs/decisions.md D-018.
import { createComponent, createRenderLoop, motion, coarsePointer, h } from '../core.js';
import { mount as mountBasic } from './webgl.js';
import { checkGlb, heldModel } from '../render/glb.js';

/**
 * @typedef {Object} Studio3dParams
 * @property {string} label            Accessible name of the 3D view.
 * @property {Object} ui               UI strings (see meta.params default) — merge-overridden key by key.
 * @property {string} shape            'cylinder' | 'bottle' | 'vase' | 'capsule' | 'torus' | 'knot' | 'sphere' | 'model'.
 * @property {string} material         Physically based preset.
 * @property {string} color            Hex colour overriding the material's base colour ('' = preset colour).
 * @property {string} lighting         'softbox' | 'threepoint' | 'rim' | 'gallery' | 'noir' | 'sunset' | 'room'.
 * @property {string} camera           'threequarter' | 'front' | 'hero' | 'high' | 'close'.
 * @property {boolean} enableZoom      Allow zoom by scroll, pinch and +/- keys.
 * @property {number} zoom             Initial zoom (0.6–1.8). 1 matches the camera preset.
 * @property {string} toneMapping      'agx' | 'aces' | 'neutral'.
 * @property {number} exposure         Tone-mapping exposure.
 * @property {string} quality          'auto' | 'low' | 'medium' | 'high' | 'ultra'.
 * @property {number} maxPixelRatio    Cap for devicePixelRatio.
 * @property {boolean} ao              Ambient occlusion (GTAO; high/ultra tiers).
 * @property {boolean} bloom           Soft bloom on highlights (medium and up).
 * @property {boolean} dof             Depth of field (high/ultra tiers).
 * @property {boolean} vignette        Lens vignette.
 * @property {boolean} contactShadow   Blurred contact shadow under the object.
 * @property {boolean} turntable       Rotate the object on a turntable (not under reduced motion unless the user resumes it).
 * @property {number} turntableSpeed   Radians per millisecond.
 * @property {boolean} finalRender     Start in progressive final-render mode.
 * @property {number} samples          Samples accumulated by final render.
 * @property {number} videoSeconds     Length of the turntable video export (one full turn).
 * @property {number} videoFps         Frame rate of the turntable video export.
 * @property {string} modelSrc         URL of a .glb to show (same origin); used when shape is 'model'.
 * @property {boolean} allowDrop       Accept a dropped / chosen .glb file.
 * @property {boolean} applyMaterialToModel  Replace a loaded model's materials with the chosen preset.
 * @property {string} modelUse         '' | 'own' | 'dress' | 'finish': how a site's own model is shown (D-076).
 * @property {number} modelPart        With 'finish': the part that takes the finish, -1 for all.
 * @property {string} still            Image of the model, shown while it loads and where 3D is unavailable.
 * @property {boolean} controls        Show the material / lighting / camera selectors.
 * @property {boolean} tools           Show the final-render, PNG and video export buttons (the pause button is always shown).
 * @property {string} engine           'auto' | 'three' | 'basic' — 'basic' skips Three.js; 'three' shows an error instead of falling back.
 * @property {Function} onModelLoad    Called with {name, triangles} after a GLB loads.
 * @property {Function} onRenderComplete  Called when final render reaches `samples`.
 */

const SHAPES = ['cylinder', 'bottle', 'vase', 'capsule', 'torus', 'knot', 'sphere', 'model'];
const MATERIALS = ['glass', 'frosted', 'metal', 'brushed', 'gold', 'carpaint', 'pearl', 'obsidian', 'ceramic', 'rubber', 'fabric', 'iridescent', 'satin', 'clay'];
const LIGHTINGS = ['softbox', 'threepoint', 'rim', 'gallery', 'noir', 'sunset', 'room'];
const CAMERAS = ['threequarter', 'front', 'hero', 'high', 'close'];
const QUALITY = ['auto', 'low', 'medium', 'high', 'ultra'];

export const UI_DEFAULT = {
  hud: 'DRAG TO ORBIT · SCROLL OR PINCH TO ZOOM',
  loading: 'Loading the studio renderer…',
  fallback: 'Showing the lightweight renderer',
  pause: 'Pause turntable', resume: 'Turntable',
  final: 'Final render', finalOn: 'Final render on', exportPng: 'Export PNG', exportVideo: 'Export video', recording: 'Recording turntable {pct}%', videoDone: 'Video saved: {s} s, {fps} fps', videoUnsupported: 'This browser cannot record video', videoFailed: 'Video export failed', load: 'Load .glb',
  stillOnly: 'A still picture: the 3D view is unavailable here.',
  drop: 'Drop a .glb file to view it', badFile: 'That file could not be read as a .glb model.', loaded: 'Model loaded',
  progress: 'Final render {n}/{total}', done: 'Final render complete ({total} samples)',
  material: 'Material', lighting: 'Lighting', camera: 'Camera', quality: 'Quality',
  m_glass: 'Glass', m_frosted: 'Frosted glass', m_pearl: 'Pearl', m_obsidian: 'Obsidian', m_metal: 'Polished metal', m_brushed: 'Brushed metal', m_gold: 'Gold', m_carpaint: 'Car paint', m_ceramic: 'Ceramic', m_rubber: 'Rubber', m_fabric: 'Fabric', m_iridescent: 'Iridescent', m_satin: 'Satin', m_clay: 'Clay',
  l_softbox: 'Softbox', l_threepoint: 'Three-point', l_rim: 'Rim', l_gallery: 'Gallery', l_noir: 'Noir', l_sunset: 'Sunset', l_room: 'Room',
  c_threequarter: 'Three-quarter', c_front: 'Front', c_hero: 'Hero (low)', c_high: 'High', c_close: 'Close-up',
  q_auto: 'Auto', q_low: 'Low', q_medium: 'Medium', q_high: 'High', q_ultra: 'Ultra',
};

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/studio3d',
  key: 'studio3d',
  rootClass: 'fe-studio3d',
  technology: 'Three.js r187 (vendored, MIT): WebGL 2, MeshPhysicalMaterial, PMREM image-based lighting, GTAO, bloom, depth of field, SMAA/FXAA, AgX/ACES tone mapping',
  interaction: 'Orbit with damping (drag, arrow keys), zoom (wheel, pinch, +/-), camera presets with eased moves, turntable, progressive final render, PNG export, GLB drag-and-drop',
  fallback: 'Three.js or WebGL 2 unavailable (or context lost) → form/webgl lightweight renderer → Canvas 2D → text',
  cleanup: 'Render loop, IntersectionObserver, ResizeObserver, OrbitControls listeners, drag-and-drop/keyboard listeners, motion subscription; disposes every geometry, material, texture, render target, PMREM environment and the WebGL context',
  limitation: 'Final render is progressive supersampling with a jittered key light (soft shadows), not path tracing; environments are procedural studio light rigs, not captured HDRIs; GLB loading supports embedded resources only (no Draco/KTX2)',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Interactive 3D product view', description: 'Accessible name of the 3D view.' },
    { name: 'ui', kind: 'object', type: 'object', default: {}, description: 'UI strings, merged key by key over the English defaults (hud, pause, resume, final, exportPng, exportVideo, recording, videoDone, load, drop, m_<material>, l_<lighting>, c_<camera> …).' },
    { name: 'shape', kind: 'enum', type: SHAPES.map((s) => `'${s}'`).join(' | '), values: SHAPES, default: 'cylinder', description: "Procedural high-poly product, or 'model' for modelSrc / a dropped GLB." },
    { name: 'material', kind: 'enum', type: MATERIALS.map((s) => `'${s}'`).join(' | '), values: MATERIALS, default: 'carpaint', description: 'Physically based preset (transmission glass, clearcoat car paint, anisotropic brushed metal, sheen fabric, iridescence …).' },
    { name: 'color', kind: 'string', type: 'string', default: '', description: "Hex colour (#rrggbb) for the material. Empty = the preset's colour." },
    { name: 'lighting', kind: 'enum', type: LIGHTINGS.map((s) => `'${s}'`).join(' | '), values: LIGHTINGS, default: 'softbox', description: 'Procedural studio light rig used as the environment (reflections and lighting) plus a shadow-casting key light.' },
    { name: 'camera', kind: 'enum', type: CAMERAS.map((s) => `'${s}'`).join(' | '), values: CAMERAS, default: 'threequarter', description: 'Camera preset; changing it eases the camera there.' },
    { name: 'enableZoom', kind: 'boolean', type: 'boolean', default: true, description: 'Allow zoom by scroll, pinch and the +/− keys. The 0 key resets to the camera preset at `zoom`.' },
    { name: 'zoom', kind: 'number', type: 'number', default: 1, min: 0.6, max: 1.8, step: 0.05, description: 'Initial zoom. 1 matches the camera preset; higher values move the camera closer.' },
    { name: 'toneMapping', kind: 'enum', type: "'agx' | 'aces' | 'neutral'", values: ['agx', 'aces', 'neutral'], default: 'aces', description: 'Filmic tone mapping curve.' },
    { name: 'exposure', kind: 'number', type: 'number', default: 1, min: 0.3, max: 2.5, step: 0.05, description: 'Tone-mapping exposure.' },
    { name: 'quality', kind: 'enum', type: QUALITY.map((s) => `'${s}'`).join(' | '), values: QUALITY, default: 'auto', description: "Render tier. 'auto' picks medium or high from the device and steps down when frames are slow; ultra is never picked automatically." },
    { name: 'maxPixelRatio', kind: 'number', type: 'number', default: 2, min: 1, max: 3, step: 0.25, description: 'Cap for devicePixelRatio (each tier also has its own cap).' },
    { name: 'ao', kind: 'boolean', type: 'boolean', default: true, description: 'Ground-truth ambient occlusion (high and ultra tiers).' },
    { name: 'bloom', kind: 'boolean', type: 'boolean', default: true, description: 'Subtle bloom on bright highlights (medium tier and up).' },
    { name: 'dof', kind: 'boolean', type: 'boolean', default: false, description: 'Depth of field focused on the object (high and ultra tiers).' },
    { name: 'vignette', kind: 'boolean', type: 'boolean', default: true, description: 'Lens vignette.' },
    { name: 'contactShadow', kind: 'boolean', type: 'boolean', default: true, description: 'Blurred contact shadow where the object meets the floor.' },
    { name: 'turntable', kind: 'boolean', type: 'boolean', default: true, description: 'Rotate the object slowly. Never under reduced motion unless the user presses the turntable button.' },
    { name: 'turntableSpeed', kind: 'number', type: 'number', default: 0.00025, min: 0, max: 0.003, step: 0.00005, description: 'Turntable speed in radians per millisecond.' },
    { name: 'finalRender', kind: 'boolean', type: 'boolean', default: false, description: 'Start in final-render mode (accumulates samples while the view is still; pauses the turntable).' },
    { name: 'samples', kind: 'number', type: 'number', default: 64, min: 4, max: 512, step: 4, description: 'Samples accumulated by final render.' },
    { name: 'videoSeconds', kind: 'number', type: 'number', default: 6, min: 1, max: 20, step: 1, description: 'Length of the turntable video export (one full turn).' },
    { name: 'videoFps', kind: 'number', type: 'number', default: 30, min: 12, max: 60, step: 1, description: 'Frame rate of the turntable video export. Every frame is rendered, so a higher rate takes longer to export on a slow GPU.' },
    { name: 'modelSrc', kind: 'string', type: 'string', default: '', description: "Same-origin URL of a .glb file, shown when shape is 'model'." },
    { name: 'allowDrop', kind: 'boolean', type: 'boolean', default: true, description: 'Accept a dropped or chosen .glb file (read locally, never uploaded).' },
    { name: 'applyMaterialToModel', kind: 'boolean', type: 'boolean', default: false, description: "Replace a loaded model's own materials with the chosen preset." },
    { name: 'modelUse', kind: 'enum', type: "'' | 'own' | 'dress' | 'finish'", values: ['', 'own', 'dress', 'finish'], default: '', description: "For a site's own model (modelSrc): it is checked before it is read, no other shape shows while it loads, and no file messages appear. 'own' keeps its materials, 'dress' puts the chosen preset on it, 'finish' lets setLook() change one part." },
    { name: 'modelPart', kind: 'number', type: 'number', default: -1, min: -1, max: 999, step: 1, description: "With modelUse 'finish': which of the model's materials takes the finish, the largest surface first. -1 = the whole model." },
    { name: 'still', kind: 'string', type: 'string', default: '', description: "With modelUse: URL of a picture of the model, shown while it loads and in place of the lightweight renderer." },
    { name: 'controls', kind: 'boolean', type: 'boolean', default: true, description: 'Show material, lighting and camera selectors.' },
    { name: 'tools', kind: 'boolean', type: 'boolean', default: true, description: 'Show the final-render, PNG and video export buttons. The turntable pause button is always shown (moving content must be pausable).' },
    { name: 'engine', kind: 'enum', type: "'auto' | 'three' | 'basic'", values: ['auto', 'three', 'basic'], default: 'auto', description: "'auto' uses Three.js and falls back to the lightweight renderer; 'basic' skips Three.js; 'three' never falls back (shows a message)." },
    { name: 'onModelLoad', kind: 'function', type: '(info: {name: string, triangles: number}) => void', default: null, description: 'Called after a GLB model loads.' },
    { name: 'onRenderComplete', kind: 'function', type: '(info: {samples: number}) => void', default: null, description: 'Called when final render reaches `samples`.' },
  ],
};

const BASIC_SHAPE = { cylinder: 'bottle', bottle: 'bottle', vase: 'vase', capsule: 'capsule', torus: 'torus', knot: 'torus', sphere: 'capsule', model: 'bottle' };
const BASIC_MAT = { glass: 'glass', frosted: 'glass', metal: 'metal', brushed: 'metal', gold: 'metal', iridescent: 'metal', obsidian: 'metal', carpaint: 'satin', pearl: 'satin', satin: 'satin', ceramic: 'clay', rubber: 'clay', fabric: 'clay', clay: 'clay' };

function autoTier() {
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  return coarsePointer() || cores <= 4 || mem <= 4 ? 'medium' : 'high';
}

export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const ui = { ...UI_DEFAULT, ...p.ui };
    const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => String(o[k]));
    let stage = null, basic = null, userOverride = false, turntableOn = p.turntable, finalOn = p.finalRender, completed = false;
    let tier = p.quality === 'auto' ? autoTier() : p.quality, slowFrames = 0, lastStep = 0;
    const cur = { material: p.material, lighting: p.lighting, camera: p.camera };
    let curColor = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(p.color || '') ? p.color : ''; // setLook() changes it (the configurator, D-042)
    let basicInner = null, basicArgs = null;
    // A site's own model (D-076).
    const siteModel = !!p.modelUse && !!p.modelSrc;
    let stillSrc = p.still, waiting = siteModel, finish = { material: '', color: '' }, settled = () => {};
    const modelReady = siteModel ? new Promise((r) => { settled = r; }) : Promise.resolve(true);
    const held = siteModel ? heldModel(p.modelSrc) : undefined;
    el.dataset.engine = 'loading';
    el.dataset.shape = p.shape; el.dataset.material = p.material; el.dataset.lighting = p.lighting; el.dataset.camera = p.camera; el.dataset.color = curColor;
    el.dataset.zoom = String(p.zoom); el.dataset.enableZoom = String(p.enableZoom);

    const stageBox = h('div', { class: 'fe-studio3d__stage' });
    const poster = h('div', { class: 'fe-studio3d__poster', role: 'status' }, h('span', {}, ui.loading));
    const hud = h('div', { class: 'fe-studio3d__hud', 'aria-hidden': 'true' }, ui.hud);
    const status = h('div', { class: 'fe-studio3d__status', role: 'status', 'aria-live': 'polite' });
    const orbitBtn = h('button', { type: 'button', class: 'fe-studio3d__orbit', 'aria-pressed': 'false' });
    const finalBtn = h('button', { type: 'button', class: 'fe-studio3d__final', 'aria-pressed': String(finalOn) }, ui.final);
    const exportBtn = h('button', { type: 'button', class: 'fe-studio3d__export' }, ui.exportPng);
    const videoBtn = h('button', { type: 'button', class: 'fe-studio3d__video' }, ui.exportVideo);
    const fileInput = h('input', { type: 'file', accept: '.glb,model/gltf-binary', class: 'fe-sr', tabindex: '-1', 'aria-hidden': 'true' });
    const loadBtn = h('button', { type: 'button', class: 'fe-studio3d__load' }, ui.load);
    const canRecord = typeof VideoEncoder === 'function' || typeof MediaRecorder === 'function';
    const tools = h('div', { class: 'fe-studio3d__tools' }, orbitBtn, ...(p.tools ? [finalBtn, exportBtn, ...(canRecord ? [videoBtn] : [])] : []), ...(p.allowDrop ? [loadBtn, fileInput] : []));
    const dropHint = h('div', { class: 'fe-studio3d__drop', 'aria-hidden': 'true' }, ui.drop);
    const select = (name, values, prefix, value) => {
      const s = h('select', { 'data-control': name, 'aria-label': ui[name] });
      for (const v of values) { const o = h('option', { value: v }, ui[prefix + v] || v); if (v === value) o.selected = true; s.append(o); }
      return h('label', { class: 'fe-studio3d__field' }, h('span', {}, ui[name]), s);
    };
    const bar = h('div', { class: 'fe-studio3d__bar' },
      select('material', MATERIALS, 'm_', p.material), select('lighting', LIGHTINGS, 'l_', p.lighting), select('camera', CAMERAS, 'c_', p.camera));
    stageBox.append(poster, hud, tools, status, dropHint);
    el.append(stageBox, ...(p.controls ? [bar] : []));

    const reducedNow = () => motion.reduced;
    const turning = () => turntableOn && (!reducedNow() || userOverride) && !finalOn;
    function syncButtons() {
      const on = turntableOn && (!reducedNow() || userOverride);
      orbitBtn.textContent = on ? ui.pause : ui.resume;
      orbitBtn.setAttribute('aria-pressed', String(on));
      el.dataset.override = String(userOverride);
      finalBtn.setAttribute('aria-pressed', String(finalOn));
      finalBtn.textContent = finalOn ? ui.finalOn : ui.final;
      if (stage) {
        const speed = turning() ? p.turntableSpeed : 0;
        stage.setTurntable(speed);
        el.dataset.turntable = String(speed);
      }
    }
    // Errors and load results stay readable for a few seconds; render progress never overwrites them.
    let holdUntil = 0;
    function say(msg, hold = false) { if (!hold && performance.now() < holdUntil) return; status.textContent = msg; if (hold) holdUntil = performance.now() + 5000; }

    // ---------- fallback
    function toBasic(reason) {
      if (basic || scope.disposed || el.dataset.engine === 'still') return;
      if (siteModel) {
        settled(false);
        if (stage) { try { stage.dispose(); } catch { /* context already gone */ } stage = null; }
        const img = h('img', { class: 'fe-studio3d__still', alt: p.label, hidden: true });
        const note = h('p', { class: 'fe-studio3d__stillnote' }, ui.stillOnly);
        el.replaceChildren(h('div', { class: 'fe-studio3d__stillbox' }, img, ...(p.modelUse === 'finish' ? [note] : [])));
        el.dataset.engine = 'still'; el.dataset.fallbackReason = reason; delete el.dataset.turntable;
        const put = (src) => { if (src && !scope.disposed) { img.src = src; img.hidden = false; } else img.replaceWith(h('p', { class: 'fe-studio3d__stillnote', role: 'img', 'aria-label': p.label }, ui.stillOnly)); };
        if (held) held.then((m) => put(m && m.still), () => put('')); else put(stillSrc);
        return;
      }
      if (p.engine === 'three') { el.dataset.engine = 'error'; el.dataset.fallbackReason = reason; poster.hidden = false; poster.textContent = ui.fallback + ' (' + reason + ')'; return; }
      if (stage) { try { stage.dispose(); } catch { /* context already gone */ } stage = null; }
      el.replaceChildren();
      const inner = h('div', { class: 'fe-studio3d__basic' });
      el.append(inner);
      basicInner = inner;
      basicArgs = { engine: 'basic', label: p.label, shape: BASIC_SHAPE[p.shape], zoom: p.zoom, enableZoom: p.enableZoom, autoRotate: p.turntable, pauseLabel: ui.pause, resumeLabel: ui.resume };
      basic = mountBasic(inner, { ...basicArgs, material: BASIC_MAT[cur.material], color: curColor });
      el.dataset.engine = 'basic'; el.dataset.fallbackReason = reason;
      el.dataset.renderer = inner.dataset.renderer || 'basic';
    }
    scope.add(() => { if (basic) { basic.destroy(); basic = null; } settled(false); });

    if (p.engine === 'basic') { toBasic('engine=basic'); return api(); }

    // ---------- three path
    let loop = null;
    const css = getComputedStyle(el);
    const bg = (css.getPropertyValue('--fe-3d-bg') || '').trim() || '#1d1f1e';
    let alive = true;
    scope.add(() => { alive = false; if (stage) { stage.dispose(); stage = null; } });

    import('../render/stage.js').then((mod) => {
      if (!alive) return;
      try {
        stage = mod.createStage(stageBox, { applyMaterialToModel: p.applyMaterialToModel, enableZoom: p.enableZoom, zoom: p.zoom });
      } catch (e) { toBasic('webgl2-unavailable'); return; }
      const canvas = stage.canvas;
      canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', p.label);
      el.dataset.engine = 'three'; el.dataset.renderer = 'three'; el.dataset.revision = mod.REVISION;
      scope.on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); toBasic('context-lost'); });
      stage.setMaxDpr(p.maxPixelRatio);
      stage.setBackground(bg);
      stage.setTone(p.toneMapping, p.exposure);
      stage.setEffects({ ao: p.ao, bloom: p.bloom, dof: p.dof, vignette: p.vignette, contact: p.contactShadow });
      const r = stageBox.getBoundingClientRect();
      stage.resize(Math.round(r.width) || 640, Math.round(r.height) || 420, true);
      // Software GL (SwiftShader, llvmpipe, Microsoft Basic Render) cannot keep post-processing interactive: auto starts at low.
      if (p.quality === 'auto' && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(stage.info().gpu)) { tier = 'low'; el.dataset.qualityReason = 'software-gl'; }
      stage.setTier(tier);
      stage.setMaterial(cur.material, curColor);
      stage.setLighting(cur.lighting);
      // While a site's model loads the stage holds a stand-in that is never drawn.
      stage.setShape(siteModel ? 'sphere' : p.shape === 'model' ? 'cylinder' : p.shape);
      stage.setCamera(cur.camera, false);
      stage.setFinal(finalOn, p.samples);
      el.dataset.tier = tier;
      syncButtons();
      stage.controls.addEventListener('change', () => loop && loop.invalidate());
      stage.controls.addEventListener('start', () => { completed = false; });

      loop = createRenderLoop(el, {
        draw: (t, dt) => {
          if (!stage || stage.recording || waiting) return;
          const moving = stage.frame(dt);
          poster.hidden = true;
          // adaptive quality: step down one tier after sustained slow frames while animating
          if (p.quality === 'auto' && moving && !finalOn) {
            slowFrames = stage.frameMs > 45 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
            if (slowFrames > 20 && tier !== 'low' && t - lastStep > 3000) {
              tier = ['low', 'medium', 'high', 'ultra'][Math.max(0, ['low', 'medium', 'high', 'ultra'].indexOf(tier) - 1)];
              stage.setTier(tier); el.dataset.tier = tier; el.dataset.qualityReason = 'slow-frames'; slowFrames = 0; lastStep = t;
            }
          }
          if (finalOn) {
            const n = stage.samples;
            el.dataset.accum = String(n);
            if (n >= p.samples && !completed) { completed = true; say(fmt(ui.done, { total: p.samples })); if (p.onRenderComplete) p.onRenderComplete({ samples: n }); }
            else if (!completed && n % 4 === 0) say(fmt(ui.progress, { n, total: p.samples }));
          }
          el.dataset.dpr = String(stage.info().dpr);
          el.dataset.distance = stage.distance.toFixed(3);
          stage._moving = moving;
        },
        animating: () => !!stage && !waiting && (stage._moving !== false || (turning() && p.turntableSpeed > 0)),
      }, scope);

      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => { const b = stageBox.getBoundingClientRect(); if (stage && b.width > 0 && stage.resize(Math.round(b.width), Math.round(b.height))) loop.invalidate(); });
        ro.observe(stageBox); scope.add(() => ro.disconnect());
      }
      if (siteModel) loadSiteModel();
      else if (p.shape === 'model' && p.modelSrc) loadUrl(p.modelSrc);
    }).catch((e) => { if (alive) toBasic('three-unavailable'); });

    // ---------- interactions
    scope.add(motion.subscribe((reduced) => { if (reduced) userOverride = false; syncButtons(); if (loop) loop.invalidate(); }));
    scope.on(orbitBtn, 'click', () => {
      const on = turntableOn && (!reducedNow() || userOverride);
      if (on) { turntableOn = false; userOverride = false; }
      else { turntableOn = true; if (reducedNow()) userOverride = true; if (finalOn) { finalOn = false; stage && stage.setFinal(false, p.samples); } }
      syncButtons(); if (loop) loop.invalidate();
    });
    scope.on(finalBtn, 'click', () => {
      finalOn = !finalOn; completed = false;
      if (stage) stage.setFinal(finalOn, p.samples);
      if (!finalOn) { delete el.dataset.accum; say(''); }
      syncButtons(); if (loop) loop.invalidate();
    });
    scope.on(exportBtn, 'click', async () => {
      if (!stage) return;
      exportBtn.disabled = true;
      try {
        const blob = await stage.snapshot({ scale: 2 });
        if (blob && !scope.disposed) {
          const url = URL.createObjectURL(blob), a = h('a', { href: url, download: `studio3d-${el.dataset.shape}-${cur.material}.png` });
          document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        }
      } finally { exportBtn.disabled = false; if (loop) loop.invalidate(); }
    });
    let recording = null;
    async function recordVideo(o = {}) {
      if (!stage) return null;
      if (recording) return recording;
      const ac = new AbortController(); scope.add(() => ac.abort());
      [videoBtn, exportBtn, finalBtn, orbitBtn].forEach((b) => { b.disabled = true; });
      el.dataset.recording = 'true';
      recording = stage.recordTurntable({ seconds: o.seconds || p.videoSeconds, fps: o.fps || p.videoFps, signal: ac.signal, onProgress: (x) => say(fmt(ui.recording, { pct: Math.round(x * 100) })) })
        .then((r) => { if (!scope.disposed) say(fmt(ui.videoDone, { s: Number(r.seconds.toFixed(2)), fps: r.fps.toFixed(0) })); return r; })
        .catch((e) => { if (!scope.disposed) say(e.message === 'video-unsupported' ? ui.videoUnsupported : ui.videoFailed); return null; })
        .finally(() => { recording = null; delete el.dataset.recording; [videoBtn, exportBtn, finalBtn, orbitBtn].forEach((b) => { b.disabled = false; }); if (loop) loop.invalidate(); });
      return recording;
    }
    scope.on(videoBtn, 'click', async () => {
      const r = await recordVideo();
      if (r && r.blob.size && !scope.disposed) {
        const ext = r.mime.includes('mp4') ? 'mp4' : 'webm';
        const url = URL.createObjectURL(r.blob), a = h('a', { href: url, download: `studio3d-${el.dataset.shape}-${cur.material}-turntable.${ext}` });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
    });
    scope.on(bar, 'change', (e) => {
      const s = e.target; if (!(s instanceof HTMLSelectElement) || !stage) return;
      const k = s.dataset.control;
      if (k === 'material') { cur.material = s.value; stage.setMaterial(s.value, curColor); el.dataset.material = s.value; }
      if (k === 'lighting') { cur.lighting = s.value; stage.setLighting(s.value); el.dataset.lighting = s.value; }
      if (k === 'camera') { cur.camera = s.value; stage.setCamera(s.value, !reducedNow()); el.dataset.camera = s.value; }
      completed = false; loop && loop.invalidate();
    });

    // keyboard on the canvas
    scope.on(stageBox, 'keydown', (e) => {
      if (!stage) return;
      const c = stage.controls, step = 0.12;
      if (e.key === 'ArrowLeft') c.rotateLeft(-step); else if (e.key === 'ArrowRight') c.rotateLeft(step);
      else if (e.key === 'ArrowUp') c.rotateUp(step); else if (e.key === 'ArrowDown') c.rotateUp(-step);
      // dollyIn multiplies camera distance by the factor, so + has to dolly out to move closer.
      else if (p.enableZoom && (e.key === '+' || e.key === '=')) c.dollyOut(1.1);
      else if (p.enableZoom && (e.key === '-' || e.key === '_')) c.dollyIn(1.1);
      else if (p.enableZoom && e.key === '0') stage.setCamera(cur.camera, !reducedNow());
      else return;
      e.preventDefault(); completed = false; loop && loop.invalidate();
    });

    // GLB: drop or choose
    async function loadBuffer(buf, name) {
      if (!stage) return;
      try {
        const info = await stage.loadModel(buf, name);
        if (scope.disposed) return;
        el.dataset.shape = 'model'; el.dataset.model = name; delete el.dataset.modelError;
        say(`${ui.loaded}: ${name}`, true); completed = false; loop && loop.invalidate();
        if (p.onModelLoad) p.onModelLoad({ name, triangles: info.triangles });
      } catch (err) { if (!scope.disposed) { el.dataset.modelError = 'true'; say(ui.badFile, true); } }
    }
    async function loadUrl(url) {
      const ctrl = new AbortController(); scope.add(() => ctrl.abort());
      try { const r = await fetch(url, { signal: ctrl.signal }); if (!r.ok) throw new Error(String(r.status)); await loadBuffer(await r.arrayBuffer(), url.split('/').pop()); }
      catch (err) { if (!scope.disposed && err.name !== 'AbortError') { el.dataset.modelError = 'true'; say(ui.badFile, true); } }
    }
    async function loadSiteModel() {
      const ctrl = new AbortController(); scope.add(() => ctrl.abort());
      try {
        let src = p.modelSrc;
        if (held) { const m = await held; if (!m) throw new Error('missing'); src = m.glb; stillSrc = m.still; }
        if (scope.disposed || !stage) return;
        if (stillSrc) poster.replaceChildren(h('img', { class: 'fe-studio3d__still', src: stillSrc, alt: '' }));
        const r = await fetch(src, { signal: ctrl.signal }); if (!r.ok) throw new Error(String(r.status));
        const buf = await r.arrayBuffer(); checkGlb(buf);
        if (scope.disposed || !stage) return;
        const info = await stage.loadModel(buf, p.modelSrc.split('/').pop());
        if (scope.disposed || !stage) return;
        if (p.modelUse === 'dress') stage.dressModel(true);
        if (p.modelUse === 'finish') stage.finishModel({ part: p.modelPart, ...finish });
        stage.setCamera(cur.camera, false);
        waiting = false; el.dataset.shape = 'model'; el.dataset.model = p.modelSrc.split('/').pop();
        if (loop) loop.invalidate();
        settled(true);
        if (p.onModelLoad) p.onModelLoad({ name: el.dataset.model, triangles: info.triangles });
      } catch (err) { if (!scope.disposed && err.name !== 'AbortError') { el.dataset.modelError = 'true'; toBasic('model-unavailable'); } }
    }
    async function loadFile(f) {
      if (!f) return;
      if (!/\.glb$/i.test(f.name)) { el.dataset.modelError = 'true'; say(ui.badFile, true); return; }
      await loadBuffer(await f.arrayBuffer(), f.name);
    }
    if (p.allowDrop) {
      scope.on(loadBtn, 'click', () => fileInput.click());
      scope.on(fileInput, 'change', () => { loadFile(fileInput.files && fileInput.files[0]); fileInput.value = ''; });
      scope.on(el, 'dragover', (e) => { e.preventDefault(); el.classList.add('is-drop'); });
      scope.on(el, 'dragleave', (e) => { if (e.target === el || !el.contains(e.relatedTarget)) el.classList.remove('is-drop'); });
      scope.on(el, 'drop', (e) => { e.preventDefault(); el.classList.remove('is-drop'); loadFile(e.dataTransfer && e.dataTransfer.files[0]); });
    }
    syncButtons();

    function api() {
      return {
        /** @returns {Promise<Blob|null>} PNG of the current view at `scale`× resolution (null while a video records). */
        snapshot: async (o) => {
          if (siteModel && !(await modelReady)) return null;
          if (!stage || stage.recording) return null;
          try { return await stage.snapshot(o); }
          finally { if (loop) loop.invalidate(); }
        },
        /**
         * Record a 360° turntable video ({seconds, fps} override videoSeconds / videoFps). Resolves null
         * when the browser cannot record or nothing was recorded (the status line says why).
         * @returns {Promise<{blob:Blob, mime:string, method:'webcodecs'|'mediarecorder', frames:number, seconds:number, fps:number, width:number, height:number}|null>}
         */
        recordVideo: (o) => recordVideo(o),
        /** Load a GLB from an ArrayBuffer (e.g. from your own uploader). */
        loadModel: (buf, name = 'model.glb') => loadBuffer(buf, name),
        /** With modelUse: resolves true once the model is shown, false when it cannot be. */
        modelReady: () => modelReady,
        info: () => (stage ? { engine: 'three', ...stage.info() } : { engine: el.dataset.engine }),
        setQuality: (q) => { if (stage && ['low', 'medium', 'high', 'ultra'].includes(q)) { tier = q; stage.setTier(q); el.dataset.tier = q; loop && loop.invalidate(); } },
        /**
         * Change the finish while the view runs (the configurator, D-042): a material preset and/or a
         * colour ('' = the preset's own). The lightweight renderer is remounted with the new values.
         */
        setLook: ({ material, color } = {}) => {
          if (siteModel && p.modelUse === 'finish') {
            // Here a colour alone recolours the part, and neither brings the model's own look back.
            finish = { material: MATERIALS.includes(material) ? material : '', color: /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color || '') ? color : '' };
            el.dataset.material = finish.material || 'own'; el.dataset.color = finish.color;
            if (stage && !waiting) { stage.finishModel({ part: p.modelPart, ...finish }); if (loop) loop.invalidate(); }
            return;
          }
          if (material && MATERIALS.includes(material)) cur.material = material;
          if (typeof color === 'string') curColor = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : '';
          el.dataset.material = cur.material; el.dataset.color = curColor;
          const sel = el.querySelector('[data-control=material]'); if (sel) sel.value = cur.material;
          if (stage) { stage.setMaterial(cur.material, curColor); completed = false; if (loop) loop.invalidate(); }
          else if (basic && basicInner) { basic.destroy(); basicInner.replaceChildren(); basic = mountBasic(basicInner, { ...basicArgs, material: BASIC_MAT[cur.material], color: curColor }); }
        },
      };
    }
    return api();
  });
}
