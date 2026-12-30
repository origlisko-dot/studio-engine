// form/device3d — a phone on the studio's 3D stage (D-068): a rounded body, a steel frame and a glass
// screen that shows an image, under studio light with reflections and a contact shadow. The promo
// video tool photographs this component frame by frame (tools/video, device.html); sites mount it as
// a section in a later version. Uses the vendored Three.js build through a lazy import; falls back to
// the screen's image in a flat CSS phone when Three.js or WebGL 2 is unavailable.
import { createComponent, createRenderLoop, motion, coarsePointer, h } from '../core.js';

const MATERIALS = ['glass', 'frosted', 'metal', 'brushed', 'gold', 'carpaint', 'pearl', 'obsidian', 'ceramic', 'rubber', 'fabric', 'iridescent', 'satin', 'clay'];
const LIGHTINGS = ['softbox', 'threepoint', 'rim', 'gallery', 'noir', 'sunset', 'room'];
const CAMERAS = ['threequarter', 'front', 'hero', 'high', 'close'];
const QUALITY = ['auto', 'low', 'medium', 'high', 'ultra'];

export const UI_DEFAULT = { loading: 'Loading the studio renderer…' };

/**
 * @typedef {Object} Device3DParams
 * @property {string} label Accessible name of the view.
 * @property {string} screen Image URL for the screen; empty uses a gradient.
 * @property {Object} ui Loading string overrides.
 * @property {string} material Body material preset.
 * @property {string} color Optional body colour override.
 * @property {string} lighting Studio light rig.
 * @property {string} camera Camera preset.
 * @property {number} zoom Initial zoom.
 * @property {boolean} enableZoom Allow zoom input.
 * @property {boolean} autoRotate Turn the phone when motion is allowed.
 * @property {number} rotateSpeed Turntable speed in radians per millisecond.
 * @property {string} quality Render tier or automatic selection.
 * @property {number} maxPixelRatio Device pixel ratio cap.
 * @property {boolean} transparent Render without a background or cove.
 * @property {boolean} ao Enable ambient occlusion.
 * @property {boolean} bloom Enable bloom.
 * @property {boolean} dof Enable depth of field.
 * @property {boolean} vignette Enable vignette.
 * @property {boolean} contactShadow Enable contact shadow.
 * @property {string} engine 'auto', 'three' or 'flat'.
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/device3d',
  key: 'device3d',
  rootClass: 'fe-device3d',
  technology: 'Three.js r187 (vendored, MIT) through the studio stage (src/render/stage.js)',
  interaction: 'Orbit with damping (drag, arrow keys), zoom (wheel, pinch, +/-), optional slow turntable',
  fallback: "Three.js or WebGL 2 unavailable (or context lost) → the screen's image in a flat CSS phone",
  cleanup: 'Render loop, IntersectionObserver, ResizeObserver, OrbitControls listeners, motion subscription; disposes every geometry, material, texture, render target, PMREM environment and the WebGL context',
  limitation: "The screen shows one still image (an img-like texture), not a live page; environments are procedural rigs, not captured HDRIs",
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'A phone, in the studio', description: 'Accessible name of the 3D view.' },
    { name: 'screen', kind: 'string', type: 'string', default: '', description: "Same-origin URL of the image the phone's screen shows. Empty: a soft neutral gradient." },
    { name: 'ui', kind: 'object', type: 'object', default: {}, description: 'UI strings merged key by key over the English defaults (loading).' },
    { name: 'material', kind: 'enum', type: MATERIALS.map((s) => `'${s}'`).join(' | '), values: MATERIALS, default: 'obsidian', description: 'Physically based preset for the body.' },
    { name: 'color', kind: 'string', type: 'string', default: '', description: "Hex colour (#rrggbb) for the body. Empty = the preset's colour." },
    { name: 'lighting', kind: 'enum', type: LIGHTINGS.map((s) => `'${s}'`).join(' | '), values: LIGHTINGS, default: 'gallery', description: 'Procedural studio light rig (reflections and lighting) plus a shadow-casting key light.' },
    { name: 'camera', kind: 'enum', type: CAMERAS.map((s) => `'${s}'`).join(' | '), values: CAMERAS, default: 'threequarter', description: 'Camera preset.' },
    { name: 'zoom', kind: 'number', type: 'number', default: 1, min: 0.6, max: 1.8, step: 0.05, description: 'Initial zoom. 1 matches the camera preset; higher moves closer.' },
    { name: 'enableZoom', kind: 'boolean', type: 'boolean', default: true, description: 'Allow zoom by scroll, pinch and the +/− keys.' },
    { name: 'autoRotate', kind: 'boolean', type: 'boolean', default: true, description: 'Rotate the phone slowly. Never under reduced motion.' },
    { name: 'rotateSpeed', kind: 'number', type: 'number', default: 0.00018, min: 0, max: 0.003, step: 0.00002, description: 'Turntable speed in radians per millisecond.' },
    { name: 'quality', kind: 'enum', type: QUALITY.map((s) => `'${s}'`).join(' | '), values: QUALITY, default: 'auto', description: "Render tier. 'auto' picks medium or high from the device and steps down when frames are slow." },
    { name: 'maxPixelRatio', kind: 'number', type: 'number', default: 2, min: 1, max: 3, step: 0.25, description: 'Cap for devicePixelRatio.' },
    { name: 'transparent', kind: 'boolean', type: 'boolean', default: false, description: 'Render with a transparent background (for compositing over another surface); the environment still lights the phone.' },
    { name: 'ao', kind: 'boolean', type: 'boolean', default: true, description: 'Ground-truth ambient occlusion (high and ultra tiers).' },
    { name: 'bloom', kind: 'boolean', type: 'boolean', default: false, description: 'Subtle bloom on highlights (medium tier and up).' },
    { name: 'dof', kind: 'boolean', type: 'boolean', default: false, description: 'Depth of field (high and ultra tiers).' },
    { name: 'vignette', kind: 'boolean', type: 'boolean', default: false, description: 'Lens vignette.' },
    { name: 'contactShadow', kind: 'boolean', type: 'boolean', default: true, description: 'Blurred contact shadow where the phone meets the floor.' },
    { name: 'engine', kind: 'enum', type: "'auto' | 'three' | 'flat'", values: ['auto', 'three', 'flat'], default: 'auto', description: "'auto' uses Three.js and falls back to the flat phone; 'flat' skips Three.js; 'three' never falls back." },
  ],
};

function autoTier() {
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  return coarsePointer() || cores <= 4 || mem <= 4 ? 'medium' : 'high';
}

/** @param {HTMLElement} el @param {Partial<Device3DParams>} [params] */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const ui = { ...UI_DEFAULT, ...p.ui };
    let stage = null, loop = null, tier = p.quality === 'auto' ? autoTier() : p.quality;
    let screen = p.screen, slowFrames = 0, lastStep = -Infinity;
    let pendingScreen = null, flatScreenRequest = 0;

    function disposeStage() {
      const current = stage; stage = null;
      if (current) current.dispose();
    }

    // ---------- fallback: the screen's image in a flat CSS phone
    function toFlat(reason) {
      if (scope.disposed) return;
      try { disposeStage(); } catch { /* context already gone */ }
      el.replaceChildren();
      delete el.dataset.renderer;
      el.dataset.fallbackReason = reason;
      if (p.engine === 'three') {
        el.dataset.engine = 'error';
      } else {
        const flat = h('div', { class: 'fe-device3d__flat', role: 'img', 'aria-label': p.label });
        if (screen) flat.append(h('img', { src: screen, alt: '' }));
        el.append(flat);
        el.dataset.engine = 'flat';
      }
      applyPendingScreen();
    }
    scope.add(() => {
      pendingScreen?.resolve(false);
      pendingScreen = null;
      disposeStage();
    });

    function applyPendingScreen() {
      if (!pendingScreen) return;
      const { url, resolve } = pendingScreen;
      pendingScreen = null;
      resolve(setScreen(url));
    }

    async function setScreen(url) {
      if (scope.disposed) return false;
      el.dataset.screen = String(url || '');
      if (!url) return false;
      if (!stage) {
        if (el.dataset.engine === 'loading') {
          pendingScreen?.resolve(false);
          return new Promise((resolve) => { pendingScreen = { url, resolve }; });
        }
        const flat = el.querySelector('.fe-device3d__flat');
        if (!flat) return false;
        const request = ++flatScreenRequest;
        const loaded = new Image();
        loaded.src = url;
        try { await loaded.decode(); } catch { return false; }
        if (scope.disposed || request !== flatScreenRequest) return false;
        const img = flat.querySelector('img');
        if (img) img.src = url;
        else { loaded.alt = ''; flat.append(loaded); }
        screen = url;
        return true;
      }
      try {
        const ready = await stage.setScreenImage(url);
        if (ready) { screen = url; if (loop) loop.invalidate(); }
        return ready;
      } catch { return false; }
    }

    if (p.engine === 'flat') { toFlat('engine=flat'); return api(); }

    // ---------- three path
    const css = getComputedStyle(el);
    const bg = (css.getPropertyValue('--fe-3d-bg') || '').trim() || '#1d1f1e';
    const poster = h('div', { class: 'fe-studio3d__poster', role: 'status' }, ui.loading);
    el.append(poster);
    el.dataset.engine = 'loading';
    import('../render/stage.js').then((mod) => {
      if (scope.disposed) return;
      try {
        stage = mod.createStage(el, { alpha: p.transparent, enableZoom: p.enableZoom, zoom: p.zoom });
      } catch { toFlat('webgl2-unavailable'); return; }
      const canvas = stage.canvas;
      canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', p.label);
      el.dataset.renderer = 'three'; el.dataset.revision = mod.REVISION;
      scope.on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); toFlat('context-lost'); });
      scope.on(canvas, 'keydown', (e) => {
        if (!stage) return;
        const c = stage.controls, step = 0.12;
        if (e.key === 'ArrowLeft') c.rotateLeft(-step); else if (e.key === 'ArrowRight') c.rotateLeft(step);
        else if (e.key === 'ArrowUp') c.rotateUp(step); else if (e.key === 'ArrowDown') c.rotateUp(-step);
        else if (p.enableZoom && (e.key === '+' || e.key === '=')) c.dollyOut(1.1);
        else if (p.enableZoom && (e.key === '-' || e.key === '_')) c.dollyIn(1.1);
        else return;
        e.preventDefault(); if (loop) loop.invalidate();
      });
      stage.setMaxDpr(p.maxPixelRatio);
      if (!p.transparent) stage.setBackground(bg);
      stage.setTone('aces', 1);
      stage.setEffects({ ao: p.ao, bloom: p.bloom, dof: p.dof, vignette: p.vignette, contact: p.contactShadow });
      const r = el.getBoundingClientRect();
      stage.resize(Math.round(r.width) || 640, Math.round(r.height) || 420, true);
      if (p.quality === 'auto' && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(stage.info().gpu)) { tier = 'low'; el.dataset.qualityReason = 'software-gl'; }
      stage.setTier(tier);
      el.dataset.tier = tier;
      stage.setMaterial(p.material, /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(p.color || '') ? p.color : '');
      stage.setLighting(p.lighting);
      stage.setShape('phone');
      stage.setCamera(p.camera, false);
      scope.on(stage.controls, 'change', () => loop && loop.invalidate());
      loop = createRenderLoop(el, {
        draw: (t, dt) => {
          if (!stage) return;
          stage._moving = stage.frame(dt);
          poster.remove();
          if (p.quality === 'auto' && tier !== 'low' && stage._moving) {
            slowFrames = stage.frameMs > 45 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
            if (slowFrames > 20 && t - lastStep > 3000) {
              tier = QUALITY[QUALITY.indexOf(tier) - 1];
              stage.setTier(tier); el.dataset.tier = tier; el.dataset.qualityReason = 'slow-frames'; slowFrames = 0; lastStep = t;
            }
          }
        },
        animating: () => !!stage && stage._moving !== false,
      }, scope);
      syncTurntable();
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => { const b = el.getBoundingClientRect(); if (stage && b.width > 0 && stage.resize(Math.round(b.width), Math.round(b.height))) loop.invalidate(); });
        ro.observe(el); scope.add(() => ro.disconnect());
      }
      el.dataset.engine = 'three';
      if (pendingScreen) applyPendingScreen();
      else if (p.screen) setScreen(p.screen);
    }).catch(() => { if (!scope.disposed) toFlat('three-unavailable'); });

    function syncTurntable() {
      if (!stage) return;
      const speed = p.autoRotate && !motion.reduced ? p.rotateSpeed : 0;
      stage.setTurntable(speed);
      el.dataset.turntable = String(speed);
    }
    scope.add(motion.subscribe(() => { syncTurntable(); if (loop) loop.invalidate(); }));

    function api() {
      return {
        info: () => (stage ? { engine: 'three', ...stage.info() } : { engine: el.dataset.engine }),
        /** Show `url` on the phone's screen (loads once per URL). */
        setScreen,
        /** Set the phone's yaw (radians) outright — for a tool that drives it frame by frame. */
        setPose: ({ yaw } = {}) => { if (stage && typeof yaw === 'number') { stage.setDeviceAngle(yaw); if (loop) loop.invalidate(); } },
        /** Draw the current state once, advancing nothing — deterministic for capture. */
        renderStill: async () => { if (!stage) return false; const drawn = stage.renderOnce(); poster.remove(); return drawn; },
      };
    }
    return api();
  });
}
