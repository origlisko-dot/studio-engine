// Shared runtime for all Studio Engine components. No dependencies.
// Everything a component needs to be safe: param validation, a cleanup scope,
// a global motion preference, a visibility gate and a pausable render loop.

/**
 * @typedef {Object} ParamSpec
 * @property {string} name      Param key.
 * @property {'string'|'number'|'boolean'|'function'|'array'|'enum'} kind  Runtime validation kind.
 * @property {string} type      Human readable type, shown in the catalog.
 * @property {*} default        Default value (arrays/objects are cloned per mount).
 * @property {string} description
 * @property {string[]} [values]  Allowed values when kind is 'enum'.
 * @property {number} [min]       Lower clamp for kind 'number'.
 * @property {number} [max]       Upper clamp for kind 'number'.
 */

/**
 * @typedef {Object} ComponentMeta
 * @property {string} id            Registry id, e.g. "form/webgl".
 * @property {string} key           Short key, e.g. "webgl".
 * @property {string} rootClass     CSS class added to the mount element.
 * @property {string} technology
 * @property {string} interaction
 * @property {string} fallback      What happens when the primary path is unavailable.
 * @property {string} cleanup       What destroy() releases.
 * @property {string} limitation
 * @property {ParamSpec[]} params
 */

/**
 * @typedef {Object} ComponentHandle
 * @property {HTMLElement} el   The element that was mounted into.
 * @property {() => void} destroy  Idempotent. Removes listeners, RAF, observers, timers and DOM.
 */

const clone = (v) => (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);

/**
 * Merge user params over the defaults declared in meta.params. Unknown keys and
 * values of the wrong kind are ignored with a console warning (never thrown), so a
 * bad param can't take a page down.
 * @param {ComponentMeta} meta
 * @param {Object} [params]
 */
export function resolveParams(meta, params) {
  const out = {};
  const specs = new Map(meta.params.map((s) => [s.name, s]));
  for (const s of meta.params) out[s.name] = clone(s.default);
  for (const [k, v] of Object.entries(params || {})) {
    const s = specs.get(k);
    if (!s) { console.warn(`${meta.id}: unknown param "${k}" ignored`); continue; }
    if (v === undefined) continue;
    let ok = true;
    switch (s.kind) {
      case 'string': ok = typeof v === 'string'; break;
      case 'number': ok = typeof v === 'number' && Number.isFinite(v); break;
      case 'boolean': ok = typeof v === 'boolean'; break;
      case 'function': ok = v === null || typeof v === 'function'; break;
      case 'array': ok = Array.isArray(v); break;
      case 'enum': ok = (s.values || []).includes(v); break;
    }
    if (!ok) { console.warn(`${meta.id}: param "${k}" expects ${s.type}; using default`); continue; }
    out[k] = s.kind === 'number' ? Math.min(s.max ?? Infinity, Math.max(s.min ?? -Infinity, v)) : clone(v);
  }
  return out;
}

/** Collects teardown functions; dispose() runs them in reverse, once. */
export function createScope() {
  const fns = [];
  let done = false;
  return {
    get disposed() { return done; },
    add(fn) { if (done) { fn(); return fn; } fns.push(fn); return fn; },
    on(target, type, handler, opts) {
      target.addEventListener(type, handler, opts);
      fns.push(() => target.removeEventListener(type, handler, opts));
    },
    dispose() {
      if (done) return;
      done = true;
      while (fns.length) { try { fns.pop()(); } catch (e) { console.error(e); } }
    },
  };
}

// ---------- Global motion preference (shared by all components) ----------
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
let reduced = !!(mq && mq.matches);
const subs = new Set();
const apply = () => { document.documentElement.classList.toggle('reduced', reduced); subs.forEach((f) => f(reduced)); };
if (mq && mq.addEventListener) mq.addEventListener('change', (e) => { reduced = e.matches; apply(); });

/** Global reduced-motion state. Starts from the OS preference; the lab toolbar can override it. */
export const motion = {
  get reduced() { return reduced; },
  set(value) { value = !!value; if (value !== reduced) { reduced = value; apply(); } else document.documentElement.classList.toggle('reduced', reduced); },
  /** @returns {() => void} unsubscribe */
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
};

// ---------- Canvas helper ----------
/**
 * Resize a canvas backing store to its CSS size, capping the device pixel ratio.
 * @returns {[number, number, number]} [cssWidth, cssHeight, pixelRatio]
 */
export function fitCanvas(canvas, maxDpr = 1.5) {
  const r = canvas.getBoundingClientRect();
  const d = Math.min(window.devicePixelRatio || 1, maxDpr);
  const w = Math.max(1, Math.round(r.width * d));
  const h = Math.max(1, Math.round(r.height * d));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return [r.width, r.height, d];
}

// ---------- Visibility-gated render loop ----------
/**
 * A requestAnimationFrame loop that only runs while the element is on screen AND
 * the tab is visible (IntersectionObserver + document.visibilitychange). When it
 * has nothing to animate it draws one static frame and stops.
 * Exposes its state on the element: data-fe-state = running | static |
 * paused-offscreen | paused-hidden, and data-fe-frames = number of frames drawn.
 *
 * @param {HTMLElement} el
 * @param {{draw:(t:number,dt:number)=>void, animating:()=>boolean, minInterval?:number}} opts
 * @param {ReturnType<typeof createScope>} scope
 */
export function createRenderLoop(el, { draw, animating, minInterval = 0 }, scope) {
  let raf = 0, intersecting = true, frames = 0, last = 0, lastDrawn = -1e9, needsFrame = true;
  const docHidden = () => typeof document !== 'undefined' && document.hidden;
  const canRun = () => intersecting && !docHidden() && !scope.disposed;
  const setState = (s) => { el.dataset.feState = s; };
  const pausedState = () => (docHidden() ? 'paused-hidden' : 'paused-offscreen');

  function cancel() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  function schedule() { if (!raf && canRun()) raf = requestAnimationFrame(frame); }
  function frame(t) {
    raf = 0;
    if (!canRun()) return;
    const live = animating();
    if (live && minInterval && !needsFrame && t - lastDrawn < minInterval) { schedule(); return; }
    needsFrame = false;
    const dt = Math.min(50, t - last || 16);
    last = t; lastDrawn = t;
    draw(t, dt);
    frames++;
    el.dataset.feFrames = String(frames);
    if (animating()) { setState('running'); schedule(); } else setState('static');
  }
  function sync() {
    if (!canRun()) { cancel(); last = 0; setState(pausedState()); return; }
    needsFrame = true;
    schedule();
  }

  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1];
      if (e && e.isIntersecting !== intersecting) { intersecting = e.isIntersecting; sync(); }
    });
    io.observe(el);
    scope.add(() => io.disconnect());
  }
  scope.on(document, 'visibilitychange', sync);
  scope.add(() => { cancel(); delete el.dataset.feState; delete el.dataset.feFrames; });
  sync();

  return {
    /** Ask for one redraw (e.g. after a drag while paused/static). */
    invalidate() { needsFrame = true; schedule(); },
    get frames() { return frames; },
  };
}

// ---------- Component factory ----------
const mounted = new WeakMap();

/**
 * Shared mount/destroy plumbing. `setup` builds the DOM and registers every
 * listener/observer/timer on `scope`; destroy() disposes the scope and clears the DOM.
 * @param {HTMLElement} el
 * @param {ComponentMeta} meta
 * @param {Object} params
 * @param {(ctx:{el:HTMLElement,p:Object,scope:ReturnType<typeof createScope>})=>Object|void} setup
 * @returns {ComponentHandle}
 */
export function createComponent(el, meta, params, setup) {
  if (!(el instanceof Element)) throw new TypeError(`${meta.id}: mount(el, params) needs a DOM element`);
  if (mounted.has(el)) throw new Error(`${meta.id}: this element already has "${mounted.get(el)}" mounted; call destroy() first`);
  const p = resolveParams(meta, params);
  const scope = createScope();
  mounted.set(el, meta.id);
  el.classList.add('fe', meta.rootClass);
  el.dataset.fe = meta.key;
  function destroy() {
    if (scope.disposed) return;
    scope.dispose();
    el.replaceChildren();
    el.classList.remove('fe', meta.rootClass);
    delete el.dataset.fe; delete el.dataset.renderer;
    mounted.delete(el);
  }
  let extras;
  try { extras = setup({ el, p, scope }) || {}; } catch (e) { destroy(); throw e; }
  return { ...extras, el, destroy };
}

/** Tiny DOM builder (textContent only, never innerHTML). */
export function h(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') n.className = v; else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) n.append(c);
  return n;
}
