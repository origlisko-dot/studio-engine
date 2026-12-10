// Studio Engine timeline / sequencer. No dependencies.
//
//   const tl = createTimeline({ duration: 3 })
//     .track('x', [{ t: 0, v: 0 }, { t: 1.5, v: 100, ease: 'outCubic' }, { t: 3, v: 0, ease: spring() }])
//     .track('lighting', [{ t: 0, v: 'softbox' }, { t: 2, v: 'rim' }]);   // non-numeric = step (hold)
//   tl.sample(1.2)            -> { x: 87.3, lighting: 'softbox' }
//   playTime(tl, { loop: true, onUpdate }, scope)      // time-linked
//   linkScroll(tl, el, { onUpdate }, scope)            // scroll-linked (progress of el through its scroller)
//
// Keyframe values may be numbers, arrays of numbers (interpolated per element) or anything
// else (held until the next key). `ease` on a key shapes the segment that ENDS at that key.

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Cubic-bezier easing like CSS `cubic-bezier(x1, y1, x2, y2)` (Newton + bisection solve). */
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t, sy = (t) => ((ay * t + by) * t + cy) * t, dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { const e = sx(t) - x, d = dx(t); if (Math.abs(e) < 1e-6) return sy(t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
    let lo = 0, hi = 1; t = x;
    for (let i = 0; i < 30; i++) { const v = sx(t); if (Math.abs(v - x) < 1e-6) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return sy(t);
  };
}

/**
 * Damped spring easing, normalised so it starts at 0 and settles at 1 by x = 1.
 * Underdamped (damping < 2·sqrt(stiffness·mass)) springs overshoot.
 * @param {{stiffness?:number, damping?:number, mass?:number, velocity?:number}} [o]
 */
export function spring({ stiffness = 170, damping = 26, mass = 1, velocity = 0 } = {}) {
  // Simulate once with a fixed step until settled, then sample the table.
  const dt = 1 / 600, pts = [0];
  let x = 0, v = velocity, t = 0;
  while (t < 10) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt; x += v * dt; t += dt; pts.push(x);
    if (t > 0.05 && Math.abs(x - 1) < 1e-4 && Math.abs(v) < 1e-3) break;
  }
  const n = pts.length - 1;
  const fn = (p) => { if (p <= 0) return 0; if (p >= 1) return 1; const f = p * n, i = Math.floor(f); return pts[i] + (pts[i + 1] - pts[i]) * (f - i); };
  fn.duration = t; // physical settle time in seconds (useful to size a segment)
  return fn;
}

const pow = (k) => ({ in: (x) => x ** k, out: (x) => 1 - (1 - x) ** k, inOut: (x) => (x < 0.5 ? 2 ** (k - 1) * x ** k : 1 - (-2 * x + 2) ** k / 2) });
const P2 = pow(2), P3 = pow(3), P4 = pow(4), P5 = pow(5);
const c1 = 1.70158, c3 = c1 + 1, c2 = c1 * 1.525;

/** Named easings (all map [0,1] → [0,1] with f(0)=0, f(1)=1). */
export const easings = {
  linear: (x) => x,
  inQuad: P2.in, outQuad: P2.out, inOutQuad: P2.inOut,
  inCubic: P3.in, outCubic: P3.out, inOutCubic: P3.inOut,
  inQuart: P4.in, outQuart: P4.out, inOutQuart: P4.inOut,
  inQuint: P5.in, outQuint: P5.out, inOutQuint: P5.inOut,
  inSine: (x) => 1 - Math.cos((x * Math.PI) / 2), outSine: (x) => Math.sin((x * Math.PI) / 2), inOutSine: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  inExpo: (x) => (x === 0 ? 0 : 2 ** (10 * x - 10)), outExpo: (x) => (x === 1 ? 1 : 1 - 2 ** (-10 * x)),
  inOutExpo: (x) => (x === 0 ? 0 : x === 1 ? 1 : x < 0.5 ? 2 ** (20 * x - 10) / 2 : (2 - 2 ** (-20 * x + 10)) / 2),
  inBack: (x) => c3 * x ** 3 - c1 * x * x, outBack: (x) => 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2,
  inOutBack: (x) => (x < 0.5 ? ((2 * x) ** 2 * ((c2 + 1) * 2 * x - c2)) / 2 : ((2 * x - 2) ** 2 * ((c2 + 1) * (x * 2 - 2) + c2) + 2) / 2),
  outElastic: (x) => (x === 0 ? 0 : x === 1 ? 1 : 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
  smooth: (x) => x * x * (3 - 2 * x),
  expressive: cubicBezier(0.16, 1, 0.3, 1),
  spring: spring(),
  springBouncy: spring({ stiffness: 180, damping: 12 }),
  step: (x) => (x < 1 ? 0 : 1),
};

/** Resolve an easing given as a name, a function or a [x1,y1,x2,y2] bezier array. Unknown → linear. */
export function ease(e) {
  if (typeof e === 'function') return e;
  if (Array.isArray(e) && e.length === 4) return cubicBezier(...e);
  return easings[e] || easings.linear;
}

const lerp = (a, b, k) => a + (b - a) * k;
function mix(a, b, k) {
  if (typeof a === 'number' && typeof b === 'number') return lerp(a, b, k);
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x) => typeof x === 'number')) return a.map((x, i) => lerp(x, b[i], k));
  return k < 1 ? a : b; // hold (strings, booleans, objects)
}

/**
 * Sample one track (sorted keys) at time t.
 * @param {{t:number, v:*, ease?:*}[]} keys
 */
export function sampleTrack(keys, t) {
  if (!keys.length) return undefined;
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  let i = 1; while (keys[i].t < t) i++;
  const a = keys[i - 1], b = keys[i], span = b.t - a.t;
  const k = span > 0 ? b.fn((t - a.t) / span) : 1;
  return mix(a.v, b.v, k);
}

/**
 * Create a timeline. Time units are yours (seconds for time playback, any 0..N range for scroll).
 * @param {{duration?:number}} [opts]  duration defaults to the last key time.
 */
export function createTimeline(opts = {}) {
  const tracks = new Map();
  let fixed = typeof opts.duration === 'number' ? opts.duration : null;
  const tl = {
    /** Add or replace a track. Keys need `t` and `v`; `ease` shapes the segment ending at that key. */
    track(name, keys) {
      const ks = keys.map((k) => ({ t: Number(k.t) || 0, v: k.v, fn: ease(k.ease) })).sort((a, b) => a.t - b.t);
      tracks.set(name, ks);
      return tl;
    },
    remove(name) { tracks.delete(name); return tl; },
    get names() { return [...tracks.keys()]; },
    get duration() { if (fixed != null) return fixed; let d = 0; tracks.forEach((ks) => { if (ks.length) d = Math.max(d, ks[ks.length - 1].t); }); return d; },
    set duration(d) { fixed = d; },
    /** Values of every track at time t. */
    sample(t) { const out = {}; tracks.forEach((ks, name) => { out[name] = sampleTrack(ks, t); }); return out; },
    /** Value of one track at time t. */
    value(name, t) { const ks = tracks.get(name); return ks ? sampleTrack(ks, t) : undefined; },
    /** Sample at a normalised progress 0..1 of the duration. */
    at(p) { return tl.sample(clamp01(p) * tl.duration); },
  };
  return tl;
}

/**
 * Time-linked playback on requestAnimationFrame. Pauses while the tab is hidden.
 * @param {ReturnType<typeof createTimeline>} tl
 * @param {{speed?:number, loop?:boolean, yoyo?:boolean, autoplay?:boolean, onUpdate:(values:Object, t:number)=>void, onComplete?:()=>void}} o
 * @param {{add:(fn:Function)=>void, on:Function}} scope  a createScope() from core.js; stops on dispose
 */
export function playTime(tl, o, scope) {
  let raf = 0, t = 0, last = 0, dir = 1, playing = false;
  const speed = o.speed || 1;
  const emit = () => o.onUpdate(tl.sample(t), t);
  function frame(now) {
    raf = 0;
    if (!playing) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    const d = tl.duration;
    t += dt * speed * dir;
    if (dir > 0 ? t >= d : t <= 0) {
      if (o.yoyo) { dir = -dir; t = Math.max(0, Math.min(d, t)); }
      else if (o.loop) t = d > 0 ? ((t % d) + d) % d : 0;
      else { t = Math.max(0, Math.min(d, t)); playing = false; emit(); if (o.onComplete) o.onComplete(); return; }
    }
    emit();
    raf = requestAnimationFrame(frame);
  }
  const ctl = {
    play() { if (playing || (scope && scope.disposed)) return; playing = true; last = 0; raf = requestAnimationFrame(frame); },
    pause() { playing = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    seek(x) { t = Math.max(0, Math.min(tl.duration, x)); emit(); },
    get time() { return t; },
    get playing() { return playing; },
  };
  if (scope) {
    scope.add(() => ctl.pause());
    scope.on(document, 'visibilitychange', () => { if (document.hidden && playing) { ctl.pause(); ctl._resume = true; } else if (!document.hidden && ctl._resume) { ctl._resume = false; ctl.play(); } });
  }
  emit();
  if (o.autoplay !== false) ctl.play();
  return ctl;
}

/**
 * The element that scrolls `el`: the closest ancestor marked `data-fe-scroller`, else the nearest
 * ancestor with overflow-y auto/scroll that currently has room to scroll, else null (the page).
 * Mark scrolling frames explicitly when the content is not tall yet at mount time.
 */
export function scrollParent(el) {
  const marked = el.parentElement && el.parentElement.closest('[data-fe-scroller]');
  if (marked) return marked;
  for (let n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (/(auto|scroll|overlay)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 1) return n;
  }
  return null;
}

/**
 * How far `el` has scrolled through its scroller's viewport: 0 when its top reaches the
 * viewport top, 1 when its bottom reaches the viewport bottom (sticky "scrollytelling" range).
 */
export function scrollProgress(el, scroller = scrollParent(el)) {
  const r = el.getBoundingClientRect();
  const top = scroller ? scroller.getBoundingClientRect().top : 0;
  const vh = scroller ? scroller.clientHeight : window.innerHeight;
  const range = r.height - vh;
  if (range <= 0) return r.top - top <= 0 ? 1 : 0;
  return clamp01((top - r.top) / range);
}

/**
 * Scroll-linked playback: maps scrollProgress(el) to timeline time. With `smoothing` > 0
 * the playhead chases the scroll position (critically damped), which reads as inertia.
 * Only runs a frame loop while catching up; idle otherwise.
 * @param {ReturnType<typeof createTimeline>} tl
 * @param {Element} el  the tall scroll section
 * @param {{onUpdate:(values:Object, t:number, progress:number)=>void, smoothing?:number, scroller?:Element|null}} o
 * @param {{add:Function, on:Function, disposed:boolean}} scope
 */
export function linkScroll(tl, el, o, scope) {
  let raf = 0, cur = null, target = 0, last = 0, scroller = o.scroller === undefined ? undefined : o.scroller;
  const smoothing = o.smoothing ?? 0.12;
  const getScroller = () => (scroller === undefined ? scrollParent(el) : scroller);
  const emit = () => o.onUpdate(tl.sample(cur * tl.duration), cur * tl.duration, cur);
  function measure() { target = scrollProgress(el, getScroller()); }
  function frame(now) {
    raf = 0;
    if (scope && scope.disposed) return;
    const dt = last ? Math.min(0.25, (now - last) / 1000) : 1 / 60; last = now;
    if (cur === null || smoothing <= 0) cur = target;
    else { const k = 1 - Math.exp(-dt / Math.max(0.001, smoothing)); cur += (target - cur) * k; if (Math.abs(target - cur) < 1e-4) cur = target; }
    emit();
    if (cur !== target) raf = requestAnimationFrame(frame); else last = 0;
  }
  const kick = () => { measure(); if (!raf && !(scope && scope.disposed)) raf = requestAnimationFrame(frame); };
  // Listen on both: the scroller may change when the layout does (e.g. the composer preview).
  const opts = { passive: true };
  if (scope) {
    scope.on(window, 'resize', kick, opts);
    scope.on(document, 'scroll', kick, { passive: true, capture: true });
    scope.add(() => { if (raf) cancelAnimationFrame(raf); raf = 0; });
  }
  measure(); cur = target; emit();
  return {
    refresh: kick,
    /** Jump without smoothing (e.g. reduced motion). */
    snap() { measure(); cur = target; emit(); },
    get progress() { return cur; },
    get target() { return target; },
    get catching() { return cur !== target; },
  };
}
