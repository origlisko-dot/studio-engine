// form/field — decorative Canvas 2D particle field with pointer modes and adaptive density.
import { createComponent, createRenderLoop, fitCanvas, motion, h } from '../core.js';

/**
 * @typedef {Object} FieldParams
 * @property {string} label          Accessible name of the canvas.
 * @property {string} mode           'repel' | 'attract' | 'vortex' | 'flow'.
 * @property {number} spacing        Grid spacing in CSS px (6–40). Raised automatically to respect maxParticles.
 * @property {number} maxParticles   Hard cap on particles drawn per frame (100–20000).
 * @property {number} radius         Pointer influence radius in CSS px (20–300).
 * @property {number} strength       Pointer force multiplier (0–2).
 * @property {number} dotSize        Particle radius in CSS px (0.5–4).
 * @property {number} height         Height in CSS px (100–800).
 * @property {string} color          CSS colour for particles; empty string uses --fe-field-ink or --accent.
 * @property {boolean} adaptive      Widen the grid while frames are expensive, and tighten it back when they are cheap.
 * @property {number} maxPixelRatio  Cap for devicePixelRatio.
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/field',
  key: 'field',
  rootClass: 'fe-field',
  technology: 'Canvas 2D',
  interaction: 'Particles react to the pointer: repel, attract, vortex or flow (disabled under reduced motion)',
  fallback: 'Without Canvas 2D a static decorative gradient is shown. Under reduced motion one static frame is drawn',
  cleanup: 'Pointer/visibility listeners, RAF, IntersectionObserver, ResizeObserver, motion subscription',
  limitation: 'Decorative only. Pauses while off screen or when the tab is hidden',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Generative particle field that reacts to pointer movement', description: 'Accessible name of the canvas.' },
    { name: 'mode', kind: 'enum', type: "'repel' | 'attract' | 'vortex' | 'flow'", values: ['repel', 'attract', 'vortex', 'flow'], default: 'repel', description: 'How particles react to the pointer. Flow adds a drifting current.' },
    { name: 'spacing', kind: 'number', type: 'number', default: 14, min: 6, max: 40, step: 1, description: 'Grid spacing in CSS pixels. Raised automatically if needed to stay under maxParticles.' },
    { name: 'maxParticles', kind: 'number', type: 'number', default: 6000, min: 100, max: 20000, step: 100, description: 'Hard cap on particles drawn per frame.' },
    { name: 'radius', kind: 'number', type: 'number', default: 100, min: 20, max: 300, step: 5, description: 'Pointer influence radius in CSS pixels.' },
    { name: 'strength', kind: 'number', type: 'number', default: 1, min: 0, max: 2, step: 0.05, description: 'Pointer force multiplier.' },
    { name: 'dotSize', kind: 'number', type: 'number', default: 1.2, min: 0.5, max: 4, step: 0.1, description: 'Particle radius in CSS pixels.' },
    { name: 'height', kind: 'number', type: 'number', default: 235, min: 100, max: 800, step: 5, description: 'Height in CSS pixels.' },
    { name: 'color', kind: 'string', type: 'string', default: '', description: 'CSS colour for particles. Empty string follows --fe-field-ink, then --accent.' },
    { name: 'adaptive', kind: 'boolean', type: 'boolean', default: true, description: 'Adapt density to the measured draw cost.' },
    { name: 'maxPixelRatio', kind: 'number', type: 'number', default: 1.5, min: 1, max: 3, step: 0.25, description: 'Cap for devicePixelRatio.' },
  ],
};

/**
 * @param {HTMLElement} el
 * @param {Partial<FieldParams>} [params]
 * @returns {import('../core.js').ComponentHandle & {spacing: () => number}}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const canvas = h('canvas', { 'aria-label': p.label, role: 'img' });
    canvas.style.height = p.height + 'px';
    el.append(canvas);
    const ctx = canvas.getContext('2d');
    el.dataset.mode = p.mode;
    if (!ctx) {
      el.classList.add('fe-field--fallback');
      el.dataset.renderer = 'none';
      canvas.setAttribute('aria-hidden', 'true');
      return { spacing: () => p.spacing };
    }
    el.dataset.renderer = 'canvas2d';
    let pointer = null, spacing = p.spacing, cost = 0, cheap = 0;
    el.dataset.spacing = String(spacing);

    function draw(t) {
      const t0 = performance.now();
      const [w, hgt, d] = fitCanvas(canvas, p.maxPixelRatio);
      const cs = getComputedStyle(el);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.fillStyle = cs.getPropertyValue('--fe-field-bg').trim() || '#191b18';
      ctx.fillRect(0, 0, w, hgt);
      const still = motion.reduced, tm = still ? 0 : t * .0004;
      const color = p.color || cs.getPropertyValue('--fe-field-ink').trim() || cs.getPropertyValue('--accent').trim() || '#d8fc83';
      let s = spacing;
      while (((w / s) + 1) * ((hgt / s) + 1) > p.maxParticles) s += 2;
      const R = p.radius, k = .45 * p.strength, flow = p.mode === 'flow';
      ctx.fillStyle = color;
      for (let y = 0; y < hgt + s; y += s) for (let x = 0; x < w + s; x += s) {
        let ox = Math.sin(y * .045 + tm * 2 + x * .012) * 8, oy = Math.cos(x * .04 - tm + y * .015) * 10;
        if (flow) { ox += Math.sin(y * .02 + tm * 3) * 14; oy += Math.cos(x * .015 + tm * 2) * 6; }
        if (pointer && !still) {
          const dx = x - pointer[0], dy = y - pointer[1], dist = Math.hypot(dx, dy);
          if (dist < R) {
            const f = (1 - dist / R) * k;
            if (p.mode === 'attract') { ox -= dx * f; oy -= dy * f; }
            else if (p.mode === 'vortex' || flow) { ox += -dy * f; oy += dx * f; }
            else { ox += dx * f; oy += dy * f; }
          }
        }
        ctx.globalAlpha = .18 + .65 * (.5 + .5 * Math.sin(x * .02 + y * .035 + tm));
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, p.dotSize, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (p.adaptive && !still) {
        cost = cost * .9 + (performance.now() - t0) * .1;
        if (cost > 9 && spacing < 40) { spacing += 2; cost = 6; cheap = 0; el.dataset.spacing = String(spacing); }
        else if (cost < 2.5 && spacing > p.spacing) { if (++cheap > 90) { spacing -= 2; cheap = 0; el.dataset.spacing = String(spacing); } }
        else cheap = 0;
      }
    }

    const loop = createRenderLoop(el, { draw, animating: () => !motion.reduced }, scope);
    scope.on(canvas, 'pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      pointer = [e.clientX - r.left, e.clientY - r.top];
      loop.invalidate();
    });
    scope.on(canvas, 'pointerleave', () => { pointer = null; loop.invalidate(); });
    scope.add(motion.subscribe(() => loop.invalidate()));
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => loop.invalidate());
      ro.observe(canvas);
      scope.add(() => ro.disconnect());
    }
    return { spacing: () => spacing };
  });
}
