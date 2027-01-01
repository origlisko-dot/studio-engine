// form/device3d — a phone, or a laptop (D-074), on the studio's 3D stage (D-068): a rounded body, a metal frame and a glass
// screen that shows an image, under studio light with reflections and a contact shadow. The promo
// video tool photographs this component frame by frame (tools/video, device.html); sites mount it in
// the composer's phone section (D-069). Uses the vendored Three.js build through a lazy import; falls back to
// the screen's image in a flat CSS phone when Three.js or WebGL 2 is unavailable.
import { createComponent, createRenderLoop, motion, coarsePointer, dirOf, h } from '../core.js';

const MATERIALS = ['glass', 'frosted', 'metal', 'brushed', 'gold', 'carpaint', 'pearl', 'obsidian', 'ceramic', 'rubber', 'fabric', 'iridescent', 'satin', 'clay'];
const LIGHTINGS = ['softbox', 'threepoint', 'rim', 'gallery', 'noir', 'sunset', 'room'];
const CAMERAS = ['threequarter', 'front', 'hero', 'high', 'close'];
const QUALITY = ['auto', 'low', 'medium', 'high', 'ultra'];

export const UI_DEFAULT = { loading: 'Loading the studio renderer…', pause: 'Pause motion', resume: 'Resume motion', unavailable: 'The 3D view is unavailable' };
const NUDGE = 0.16; // radians the phone turns out and back while its screen changes

/**
 * @typedef {Object} Device3DParams
 * @property {string} label Accessible name of the view.
 * @property {string} device 'phone' or 'laptop'.
 * @property {string} screen Image URL for the screen; empty shows a drawn sample layout.
 * @property {Object} ui UI string overrides.
 * @property {string} material Material preset of the back.
 * @property {string} color Optional colour of the frame and the back.
 * @property {string} lighting Studio light rig.
 * @property {string} camera Camera preset.
 * @property {number} zoom Initial zoom.
 * @property {boolean} enableZoom Allow zoom input.
 * @property {boolean} autoRotate Sway the phone when motion is allowed.
 * @property {number} rotateSpeed Top speed of the sway in radians per millisecond.
 * @property {number} sway How far the phone sways each way, in degrees.
 * @property {string} quality Render tier or automatic selection.
 * @property {number} maxPixelRatio Device pixel ratio cap.
 * @property {boolean} transparent Render without a background or cove.
 * @property {boolean} ao Enable ambient occlusion.
 * @property {boolean} bloom Enable bloom.
 * @property {boolean} dof Enable depth of field.
 * @property {boolean} vignette Enable vignette.
 * @property {boolean} contactShadow Enable contact shadow.
 * @property {number} fill Share of the view the phone fills.
 * @property {boolean} mirror See the phone from the other side.
 * @property {boolean} open The laptop's lid opens when it first appears.
 * @property {string} engine 'auto', 'three' or 'flat'.
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/device3d',
  key: 'device3d',
  rootClass: 'fe-device3d',
  technology: 'Three.js r187 (vendored, MIT) through the studio stage (src/render/stage.js, src/render/phone.js, src/render/laptop.js)',
  interaction: 'Orbit with damping (drag, arrow keys), zoom (pinch, Ctrl + wheel, +/-, 0 resets), a slow sway with a pause button',
  fallback: "Three.js or WebGL 2 unavailable (or context lost) → the screen's image in a flat CSS phone or laptop",
  cleanup: 'Render loop, IntersectionObserver, ResizeObserver, OrbitControls, keyboard and button listeners, motion subscription; disposes every geometry, material, texture, render target, PMREM environment and the WebGL context',
  limitation: "The screen shows one still image (an img-like texture), not a live page; environments are procedural rigs, not captured HDRIs",
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'A phone, in the studio', description: 'Accessible name of the 3D view.' },
    { name: 'device', kind: 'enum', type: "'phone' | 'laptop'", values: ['phone', 'laptop'], default: 'phone', description: 'Which device is shown: a phone, or a laptop whose lid opens.' },
    { name: 'screen', kind: 'string', type: 'string', default: '', description: "Same-origin URL of the image the screen shows. 390 x 844 fits the phone exactly and 1440 x 900 the laptop; other shapes fill the screen, held at the top. Empty: a drawn sample layout." },
    { name: 'ui', kind: 'object', type: 'object', default: {}, description: 'UI strings merged key by key over the English defaults (loading, pause, resume, unavailable).' },
    { name: 'material', kind: 'enum', type: MATERIALS.map((s) => `'${s}'`).join(' | '), values: MATERIALS, default: 'rubber', description: "Physically based preset for the phone's back. The laptop's shell is always metal." },
    { name: 'color', kind: 'string', type: 'string', default: '', description: "Hex colour (#rrggbb) for the phone's frame and back, or the laptop's shell. Empty = steel, and the preset's colour." },
    { name: 'lighting', kind: 'enum', type: LIGHTINGS.map((s) => `'${s}'`).join(' | '), values: LIGHTINGS, default: 'gallery', description: 'Procedural studio light rig (reflections and lighting) plus a shadow-casting key light.' },
    { name: 'camera', kind: 'enum', type: CAMERAS.map((s) => `'${s}'`).join(' | '), values: CAMERAS, default: 'threequarter', description: 'Camera preset, nearer the front than the studio\'s, so the screen stays readable.' },
    { name: 'zoom', kind: 'number', type: 'number', default: 1, min: 0.6, max: 1.8, step: 0.05, description: 'Initial zoom. 1 matches the camera preset; higher moves closer.' },
    { name: 'enableZoom', kind: 'boolean', type: 'boolean', default: true, description: 'Allow zoom by pinch, Ctrl + wheel (or the wheel once the view has focus) and the +/− keys. The 0 key resets the view.' },
    { name: 'autoRotate', kind: 'boolean', type: 'boolean', default: true, description: 'Sway the phone slowly from side to side, with a button to pause it. Never under reduced motion unless the user presses that button.' },
    { name: 'rotateSpeed', kind: 'number', type: 'number', default: 0.00018, min: 0, max: 0.003, step: 0.00002, description: 'Top speed of the sway in radians per millisecond.' },
    { name: 'sway', kind: 'number', type: 'number', default: 22, min: 2, max: 60, step: 1, description: 'How far the phone sways each way, in degrees. It sways, so its screen stays in view.' },
    { name: 'quality', kind: 'enum', type: QUALITY.map((s) => `'${s}'`).join(' | '), values: QUALITY, default: 'auto', description: "Render tier. 'auto' picks medium or high from the device and steps down when frames are slow." },
    { name: 'maxPixelRatio', kind: 'number', type: 'number', default: 2, min: 1, max: 3, step: 0.25, description: 'Cap for devicePixelRatio.' },
    { name: 'transparent', kind: 'boolean', type: 'boolean', default: false, description: 'Render with a transparent background (for compositing over another surface); the environment still lights the phone.' },
    { name: 'ao', kind: 'boolean', type: 'boolean', default: true, description: 'Ground-truth ambient occlusion (high and ultra tiers).' },
    { name: 'bloom', kind: 'boolean', type: 'boolean', default: false, description: 'Subtle bloom on highlights (medium tier and up).' },
    { name: 'dof', kind: 'boolean', type: 'boolean', default: false, description: 'Depth of field (high and ultra tiers).' },
    { name: 'vignette', kind: 'boolean', type: 'boolean', default: false, description: 'Lens vignette.' },
    { name: 'contactShadow', kind: 'boolean', type: 'boolean', default: true, description: 'Blurred contact shadow where the phone meets the floor.' },
    { name: 'fill', kind: 'number', type: 'number', default: 0.76, min: 0.4, max: 1, step: 0.01, description: 'Share of the view the phone fills at zoom 1.' },
    { name: 'mirror', kind: 'boolean', type: 'boolean', default: false, description: 'See the phone from the other side, so it faces what stands on its right.' },
    { name: 'open', kind: 'boolean', type: 'boolean', default: true, description: "The laptop's lid opens once, when it first appears. Never under reduced motion." },
    { name: 'engine', kind: 'enum', type: "'auto' | 'three' | 'flat'", values: ['auto', 'three', 'flat'], default: 'auto', description: "'auto' uses Three.js and falls back to the flat phone; 'flat' skips Three.js; 'three' never falls back." },
  ],
};

function autoTier() {
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  return coarsePointer() || cores <= 4 || mem <= 4 ? 'medium' : 'high';
}

/** What the screen shows when given no image: a sample page layout, drawn in code, with no copy of its own. */
function sampleScreen(accent, rtl) {
  const c = document.createElement('canvas'), W = (c.width = 585), H = (c.height = 1266);
  const g = c.getContext('2d');
  if (!g) return '';
  const box = (x, y, w, h, r, fill) => {
    g.fillStyle = fill; g.beginPath();
    const X = rtl ? W - x - w : x;
    if (g.roundRect) g.roundRect(X, y, w, h, r); else g.rect(X, y, w, h);
    g.fill();
  };
  g.fillStyle = '#111312'; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * 0.7, 620, 20, W * 0.6, 640, 520);
  glow.addColorStop(0, 'rgba(255,255,255,.10)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f3f1ea'; g.font = '700 34px Arial, Helvetica, sans-serif'; g.textBaseline = 'middle';
  g.textAlign = rtl ? 'right' : 'left'; g.fillText('FORM', rtl ? W - 44 : 44, 84);
  box(W - 92, 72, 48, 6, 3, '#f3f1ea'); box(W - 92, 88, 48, 6, 3, '#f3f1ea');
  box(44, 170, 150, 14, 7, accent);
  box(44, 212, 420, 58, 10, '#f3f1ea'); box(44, 286, 330, 58, 10, '#f3f1ea');
  box(44, 378, 440, 16, 8, '#6d716c'); box(44, 408, 360, 16, 8, '#6d716c');
  box(44, 462, 210, 64, 32, accent);
  // a lit object on a card
  const card = g.createRadialGradient(W / 2, 740, 20, W / 2, 760, 330);
  card.addColorStop(0, '#3a3f3c'); card.addColorStop(1, '#171918');
  box(44, 570, W - 88, 390, 28, card);
  g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(W / 2, 880, 130, 20, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = accent; g.beginPath(); g.arc(W / 2, 752, 122, 0, Math.PI * 2); g.fill();
  const orb = g.createRadialGradient(W / 2 - 50, 695, 6, W / 2 - 30, 720, 190);
  orb.addColorStop(0, 'rgba(255,255,255,.85)'); orb.addColorStop(0.25, 'rgba(255,255,255,0)'); orb.addColorStop(0.6, 'rgba(0,0,0,.25)'); orb.addColorStop(1, 'rgba(0,0,0,.85)');
  g.fillStyle = orb; g.fill();
  for (const x of [44, W / 2 + 10]) {
    box(x, 1000, W / 2 - 54, 190, 22, '#1f2221');
    box(x + 26, 1030, 44, 44, 22, accent);
    box(x + 26, 1104, 150, 16, 8, '#d9d7d0'); box(x + 26, 1136, 110, 14, 7, '#6d716c');
  }
  return c.toDataURL('image/png');
}

/** The same for the laptop's wide screen. */
function sampleWide(accent, rtl) {
  const c = document.createElement('canvas'), W = (c.width = 1440), H = (c.height = 900);
  const g = c.getContext('2d');
  if (!g) return '';
  const mx = (x) => (rtl ? W - x : x);
  const box = (x, y, w, h, r, fill) => {
    g.fillStyle = fill; g.beginPath();
    const X = rtl ? W - x - w : x;
    if (g.roundRect) g.roundRect(X, y, w, h, r); else g.rect(X, y, w, h);
    g.fill();
  };
  g.fillStyle = '#111312'; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(mx(1020), 380, 20, mx(1020), 400, 560);
  glow.addColorStop(0, 'rgba(255,255,255,.10)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f3f1ea'; g.font = '700 30px Arial, Helvetica, sans-serif'; g.textBaseline = 'middle';
  g.textAlign = rtl ? 'right' : 'left'; g.fillText('FORM', mx(80), 62);
  for (let i = 0; i < 3; i++) box(880 + i * 120, 56, 84, 12, 6, '#6d716c');
  box(1250, 42, 110, 40, 20, '#2a2e2c');
  box(80, 190, 150, 14, 7, accent);
  box(80, 232, 560, 62, 10, '#f3f1ea'); box(80, 310, 450, 62, 10, '#f3f1ea');
  box(80, 410, 500, 16, 8, '#6d716c'); box(80, 442, 410, 16, 8, '#6d716c');
  box(80, 500, 210, 62, 31, accent); box(310, 500, 170, 62, 31, '#2a2e2c');
  const card = g.createRadialGradient(mx(1040), 370, 20, mx(1040), 390, 360);
  card.addColorStop(0, '#3a3f3c'); card.addColorStop(1, '#171918');
  box(730, 140, 630, 460, 28, card);
  g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(mx(1045), 520, 150, 22, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = accent; g.beginPath(); g.arc(mx(1045), 370, 140, 0, Math.PI * 2); g.fill();
  const orb = g.createRadialGradient(mx(1045) - 56, 305, 6, mx(1045) - 34, 334, 218);
  orb.addColorStop(0, 'rgba(255,255,255,.85)'); orb.addColorStop(0.25, 'rgba(255,255,255,0)'); orb.addColorStop(0.6, 'rgba(0,0,0,.25)'); orb.addColorStop(1, 'rgba(0,0,0,.85)');
  g.fillStyle = orb; g.fill();
  for (let i = 0; i < 3; i++) {
    const x = 80 + i * 435;
    box(x, 650, 410, 190, 22, '#1f2221');
    box(x + 30, 682, 44, 44, 22, accent);
    box(x + 30, 756, 240, 16, 8, '#d9d7d0'); box(x + 30, 790, 170, 14, 7, '#6d716c');
  }
  return c.toDataURL('image/png');
}

const OPEN_MS = 1400, OPEN_FROM = 0.15;

/** @param {HTMLElement} el @param {Partial<Device3DParams>} [params] */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const ui = { ...UI_DEFAULT, ...p.ui };
    const css = getComputedStyle(el);
    const bg = (css.getPropertyValue('--fe-3d-bg') || '').trim() || '#2b2d2c';
    let stage = null, loop = null, tier = p.quality === 'auto' ? autoTier() : p.quality;
    const laptop = p.device === 'laptop';
    el.dataset.device = p.device;
    let screen = p.screen || (laptop ? sampleWide : sampleScreen)((css.getPropertyValue('--fe-accent') || '').trim() || '#d8fc83', dirOf(el) === 'rtl');
    let slowFrames = 0, lastStep = -Infinity;
    let pendingScreen = null, flatScreenRequest = 0;
    let swayOn = p.autoRotate, userOverride = false, speed = 0, phase = 0, rest = 0, drawn = false;
    const SWAY = (p.sway * Math.PI) / 180;
    let label = p.label, shown = '', change = null, changes = 0; // change: a cross-fade under way
    const redraw = () => { drawn = false; if (loop) loop.invalidate(); };
    let opening = -1, openedAt = 0, waiting = false; // 0..1 while the laptop's lid opens by itself; -1 otherwise
    const opens = () => opening >= 0 && !waiting;
    const setLid = (v) => { stage.setLid(v); el.dataset.lid = v >= 1 ? 'open' : String(Math.round(v * 100) / 100); };

    function disposeStage() {
      const current = stage; stage = null;
      if (current) current.dispose();
    }

    // ---------- fallback: the screen's image in a flat CSS phone
    function toFlat(reason) {
      if (scope.disposed) return;
      try { disposeStage(); } catch { /* context already gone */ }
      el.replaceChildren();
      delete el.dataset.renderer; delete el.dataset.turntable;
      el.dataset.fallbackReason = reason;
      if (p.engine === 'three') {
        el.append(h('div', { class: 'fe-device3d__note', role: 'status' }, ui.unavailable));
        el.dataset.engine = 'error';
      } else {
        const flat = h('div', { class: 'fe-device3d__flat', role: 'img', 'aria-label': label });
        flat.append(h('div', { class: 'fe-device3d__body' }, ...(screen ? [h('img', { src: screen, alt: '' })] : [])));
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
      const { url, mix, resolve } = pendingScreen;
      pendingScreen = null;
      resolve(setScreen(url, mix));
    }

    async function fadeTo(url, ms = 450) {
      const mine = ++changes;
      if (!stage || !shown || shown === url || motion.reduced || !(ms > 0)) { change = null; return setScreen(url); }
      const from = shown;
      const ok = await setScreen(url, { from, fade: 1 });
      if (ok && mine === changes && stage) { change = { t: 0, ms, dir: (changes % 2 ? 1 : -1) }; redraw(); }
      return ok;
    }

    async function setScreen(url, mix) {
      if (scope.disposed || !url) return false;
      if (!stage) {
        if (el.dataset.engine === 'loading') {
          pendingScreen?.resolve(false);
          return new Promise((resolve) => { pendingScreen = { url, mix, resolve }; });
        }
        const body = el.querySelector('.fe-device3d__body');
        if (!body) return false;
        const request = ++flatScreenRequest;
        const loaded = new Image();
        loaded.src = url;
        try { await loaded.decode(); } catch { return false; }
        if (scope.disposed || request !== flatScreenRequest) return false;
        const img = body.querySelector('img');
        if (img) img.src = url;
        else { loaded.alt = ''; body.append(loaded); }
        screen = url; el.dataset.screen = String(url);
        return true;
      }
      try {
        const ready = await stage.setScreenImage(url, mix || {});
        if (ready) { screen = url; shown = url; el.dataset.screen = String(url); redraw(); }
        return ready;
      } catch { return false; }
    }

    if (p.transparent) el.dataset.transparent = 'true';
    if (p.screen) el.dataset.screen = p.screen;
    if (p.engine === 'flat') { toFlat('engine=flat'); return api(); }

    // ---------- three path
    const poster = h('div', { class: 'fe-studio3d__poster', role: 'status' }, ui.loading);
    const toggle = h('button', { type: 'button', class: 'fe-device3d__toggle', 'aria-pressed': 'false' });
    el.append(poster);
    el.dataset.engine = 'loading';
    const swaying = () => swayOn && (!motion.reduced || userOverride);
    function syncSway() {
      if (!stage) return;
      speed = swaying() ? p.rotateSpeed : 0;
      el.dataset.turntable = String(speed);
      toggle.textContent = swaying() ? ui.pause : ui.resume;
      toggle.setAttribute('aria-pressed', String(swaying()));
    }
    scope.on(toggle, 'click', () => {
      if (swaying()) { swayOn = false; userOverride = false; } else { swayOn = true; userOverride = motion.reduced; }
      syncSway(); if (loop) loop.invalidate();
    });
    scope.add(motion.subscribe((reduced) => { if (reduced) userOverride = false; if (reduced && opening >= 0 && stage) { opening = -1; setLid(1); } syncSway(); if (loop) loop.invalidate(); }));

    import('../render/stage.js').then((mod) => {
      if (scope.disposed) return;
      try {
        stage = mod.createStage(el, { alpha: p.transparent, phone: true, phoneFill: p.fill, laptopTurn: Math.min(0.5, SWAY + (p.autoRotate ? NUDGE * 0.5 : 0)), mirror: p.mirror, enableZoom: p.enableZoom, zoom: p.zoom });
      } catch { toFlat('webgl2-unavailable'); return; }
      const canvas = stage.canvas;
      canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', label);
      // A page must still scroll past the phone: vertical swipes and a plain wheel belong to the page.
      canvas.style.touchAction = 'pan-y';
      scope.on(el, 'wheel', (e) => {
        if (e.target === canvas && !e.ctrlKey && document.activeElement !== canvas) e.stopPropagation();
      }, { capture: true });
      el.dataset.renderer = 'three'; el.dataset.revision = mod.REVISION;
      scope.on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); toFlat('context-lost'); });
      scope.on(canvas, 'keydown', (e) => {
        if (!stage) return;
        const c = stage.controls, step = 0.12;
        if (e.key === 'ArrowLeft') c.rotateLeft(-step); else if (e.key === 'ArrowRight') c.rotateLeft(step);
        else if (e.key === 'ArrowUp') c.rotateUp(step); else if (e.key === 'ArrowDown') c.rotateUp(-step);
        else if (p.enableZoom && (e.key === '+' || e.key === '=')) c.dollyOut(1.1);
        else if (p.enableZoom && (e.key === '-' || e.key === '_')) c.dollyIn(1.1);
        else if (e.key === '0') stage.setCamera(p.camera, !motion.reduced);
        else return;
        e.preventDefault(); redraw();
      });
      stage.setMaxDpr(p.maxPixelRatio);
      if (!p.transparent) stage.setBackground(bg);
      stage.setTone('neutral', 1);
      stage.setEffects({ ao: p.ao, bloom: p.bloom, dof: p.dof, vignette: p.vignette, contact: p.contactShadow });
      const r = el.getBoundingClientRect();
      stage.resize(Math.round(r.width) || 640, Math.round(r.height) || 420, true);
      if (p.quality === 'auto' && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(stage.info().gpu)) { tier = 'low'; el.dataset.qualityReason = 'software-gl'; }
      stage.setTier(tier);
      el.dataset.tier = tier;
      stage.setMaterial(p.material, /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(p.color || '') ? p.color : '');
      stage.setLighting(p.lighting);
      stage.setShape(p.device);
      if (laptop) {
        if (p.open && !motion.reduced) {
          opening = 0; setLid(OPEN_FROM);
          // A section mounts its laptop before it is reached: the lid waits until half of it is in view.
          if (typeof IntersectionObserver === 'function') {
            waiting = true;
            const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); waiting = false; redraw(); } }, { threshold: 0.5 });
            io.observe(el); scope.add(() => io.disconnect());
          }
        } else setLid(1);
      }
      stage.setCamera(p.camera, false);
      scope.on(stage.controls, 'change', redraw);
      if (p.autoRotate && p.rotateSpeed > 0) el.append(toggle);
      syncSway();
      loop = createRenderLoop(el, {
        draw: (t, dt) => {
          if (!stage) return;
          if (drawn && !speed && !change && !opens()) return; // renderStill() has drawn this already
          drawn = false;
          let nudge = 0;
          if (opens()) {
            // By the clock, from the first frame drawn in view, so a slow device does not draw it out.
            if (!openedAt) openedAt = t;
            opening = Math.min(1, Math.max(0, (t - openedAt) / OPEN_MS));
            setLid(OPEN_FROM + (1 - OPEN_FROM) * (1 - (1 - opening) ** 3));
            if (opening >= 1) { opening = -1; setLid(1); }
          }
          if (change) {
            change.t = Math.min(1, change.t + dt / change.ms);
            const e = change.t * change.t * (3 - 2 * change.t);
            stage.setScreenFade(1 - e);
            if (speed) nudge = change.dir * NUDGE * Math.sin(Math.PI * e);
            if (change.t >= 1) change = null;
          }
          if (speed) { phase += (speed * dt) / SWAY; stage.setDeviceAngle(rest + SWAY * Math.sin(phase) + nudge); }
          stage._moving = stage.frame(dt) || speed > 0 || !!change || opens();
          poster.remove();
          if (p.quality === 'auto' && tier !== 'low' && stage._moving) {
            slowFrames = stage.frameMs > 45 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
            if (slowFrames > 20 && t - lastStep > 3000) {
              tier = QUALITY[QUALITY.indexOf(tier) - 1];
              stage.setTier(tier); el.dataset.tier = tier; el.dataset.qualityReason = 'slow-frames'; slowFrames = 0; lastStep = t;
            }
          }
        },
        animating: () => !!stage && (stage._moving !== false || speed > 0 || !!change || opens()),
      }, scope);
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => { const b = el.getBoundingClientRect(); if (stage && b.width > 0 && stage.resize(Math.round(b.width), Math.round(b.height))) redraw(); });
        ro.observe(el); scope.add(() => ro.disconnect());
      }
      el.dataset.engine = 'three';
      if (pendingScreen) applyPendingScreen();
      else if (screen) {
        const url = screen;
        setScreen(url).then(() => { if (!p.screen && el.dataset.screen === url) delete el.dataset.screen; });
      }
    }).catch(() => { if (!scope.disposed) toFlat('three-unavailable'); });

    function api() {
      return {
        info: () => (stage ? { engine: 'three', ...stage.info() } : { engine: el.dataset.engine }),
        /**
         * Show `url` on the phone's screen. Resolves whether it was shown. On the 3D phone, `{ from, fade }`
         * keeps `fade` (0..1) of an earlier picture mixed in, for a cross-fade driven frame by frame.
         */
        setScreen: (url, mix) => { changes++; change = null; return setScreen(url, mix); },
        /** Cross-fade to `url` over `ms`; at once under reduced motion, before the first picture, and on the flat phone. */
        fadeTo,
        /** Change the view's accessible name. */
        setLabel: (text) => { label = String(text || ''); el.querySelectorAll('[role="img"]').forEach((n) => n.setAttribute('aria-label', label)); },
        /** Set the yaw (radians) and how far the laptop's lid is open (0..1) outright — for a tool that drives it frame by frame. */
        setPose: ({ yaw, lid } = {}) => {
          if (!stage) return;
          if (typeof yaw === 'number') { rest = yaw; phase = 0; stage.setDeviceAngle(yaw); redraw(); }
          if (laptop && typeof lid === 'number') { opening = -1; setLid(Math.max(0, Math.min(1, lid))); redraw(); }
        },
        /** Draw the current state once, advancing nothing — deterministic for capture. */
        renderStill: async () => { if (!stage) return false; stage.renderOnce(); drawn = true; stage._moving = false; poster.remove(); return true; },
      };
    }
    return api();
  });
}
