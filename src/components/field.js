// form/field — decorative Canvas 2D particle field that is pushed away by the pointer.
import { createComponent, createRenderLoop, fitCanvas, motion, h } from '../core.js';

/**
 * @typedef {Object} FieldParams
 * @property {string} label          Accessible name of the canvas.
 * @property {number} spacing        Grid spacing in CSS px (6–40). Raised automatically to respect maxParticles.
 * @property {number} maxParticles   Hard cap on particles drawn per frame (100–20000).
 * @property {number} radius         Pointer influence radius in CSS px (20–300).
 * @property {number} height         Height in CSS px (100–800).
 * @property {string} color          CSS colour for particles; empty string uses the --accent custom property.
 * @property {number} maxPixelRatio  Cap for devicePixelRatio.
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/field',
  key: 'field',
  rootClass: 'fe-field',
  technology: 'Canvas 2D',
  interaction: 'Particles are repelled by the pointer (disabled under reduced motion)',
  fallback: 'Without Canvas 2D a static decorative gradient is shown. Under reduced motion one static frame is drawn',
  cleanup: 'Pointer/visibility listeners, RAF, IntersectionObserver, ResizeObserver, motion subscription',
  limitation: 'Decorative only. Pauses while off screen or when the tab is hidden',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Generative particle field that reacts to pointer movement', description: 'Accessible name of the canvas.' },
    { name: 'spacing', kind: 'number', type: 'number', default: 14, min: 6, max: 40, description: 'Grid spacing in CSS pixels. Raised automatically if needed to stay under maxParticles.' },
    { name: 'maxParticles', kind: 'number', type: 'number', default: 6000, min: 100, max: 20000, description: 'Hard cap on particles drawn per frame.' },
    { name: 'radius', kind: 'number', type: 'number', default: 100, min: 20, max: 300, description: 'Pointer influence radius in CSS pixels.' },
    { name: 'height', kind: 'number', type: 'number', default: 235, min: 100, max: 800, description: 'Height in CSS pixels.' },
    { name: 'color', kind: 'string', type: 'string', default: '', description: 'CSS colour for particles. Empty string follows the --accent custom property.' },
    { name: 'maxPixelRatio', kind: 'number', type: 'number', default: 1.5, min: 1, max: 3, description: 'Cap for devicePixelRatio.' },
  ],
};

/**
 * @param {HTMLElement} el
 * @param {Partial<FieldParams>} [params]
 * @returns {import('../core.js').ComponentHandle}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const canvas = h('canvas', { 'aria-label': p.label, role: 'img' });
    canvas.style.height = p.height + 'px';
    el.append(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      el.classList.add('fe-field--fallback');
      el.dataset.renderer = 'none';
      canvas.setAttribute('aria-hidden', 'true');
      return {};
    }
    el.dataset.renderer = 'canvas2d';
    let pointer = null;

    function draw(t) {
      const [w, hgt, d] = fitCanvas(canvas, p.maxPixelRatio);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.fillStyle = '#191b18';
      ctx.fillRect(0, 0, w, hgt);
      const still = motion.reduced, tm = still ? 0 : t * .0004;
      const color = p.color || getComputedStyle(el).getPropertyValue('--accent').trim() || '#d8fc83';
      // Keep the particle count under the cap by widening the grid if needed.
      let s = p.spacing;
      while (((w / s) + 1) * ((hgt / s) + 1) > p.maxParticles) s += 2;
      ctx.fillStyle = color;
      for (let y = 0; y < hgt + s; y += s) for (let x = 0; x < w + s; x += s) {
        let ox = Math.sin(y * .045 + tm * 2 + x * .012) * 8, oy = Math.cos(x * .04 - tm + y * .015) * 10;
        if (pointer && !still) {
          const dx = x - pointer[0], dy = y - pointer[1], dist = Math.hypot(dx, dy);
          if (dist < p.radius) { ox += dx * (1 - dist / p.radius) * .45; oy += dy * (1 - dist / p.radius) * .45; }
        }
        ctx.globalAlpha = .18 + .65 * (.5 + .5 * Math.sin(x * .02 + y * .035 + tm));
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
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
    return {};
  });
}
