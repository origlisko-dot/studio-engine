// form/material — a surface that follows the pointer with light and tilt.
import { createComponent, motion, h } from '../core.js';

/**
 * @typedef {Object} MaterialParams
 * @property {string} eyebrow   Small label above the title.
 * @property {string} title     Main text.
 * @property {number} maxTilt   Maximum tilt in degrees (0–30).
 * @property {(() => void)|null} onActivate  Called on click / Enter / Space.
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/material',
  key: 'material',
  rootClass: 'fe-material',
  technology: 'CSS perspective + custom properties',
  interaction: 'Pointer-driven highlight and tilt; native button',
  fallback: 'Without pointer motion (touch, reduced motion) it is a static styled button',
  cleanup: 'Pointer listeners, click listener, motion subscription, CSS custom properties',
  limitation: 'Approximate lighting, not a physically based material',
  params: [
    { name: 'eyebrow', kind: 'string', type: 'string', default: 'PRODUCT / DETAIL', description: 'Small label above the title.' },
    { name: 'title', kind: 'string', type: 'string', default: 'Precision in motion ↗', description: 'Main text.' },
    { name: 'maxTilt', kind: 'number', type: 'number', default: 14, min: 0, max: 30, description: 'Maximum tilt in degrees at the edges.' },
    { name: 'onActivate', kind: 'function', type: '(() => void) | null', default: null, description: 'Called when the surface is activated.' },
  ],
};

const VARS = ['--x', '--y', '--rx', '--ry'];

/**
 * @param {HTMLElement} el
 * @param {Partial<MaterialParams>} [params]
 * @returns {import('../core.js').ComponentHandle}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const btn = h('button', { class: 'fe-material__btn', type: 'button' }, h('span', {}, p.eyebrow), h('b', {}, p.title));
    el.append(btn);
    const reset = () => { btn.style.setProperty('--rx', '0deg'); btn.style.setProperty('--ry', '0deg'); };
    scope.on(btn, 'pointermove', (e) => {
      if (motion.reduced) return;
      const r = btn.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      btn.style.setProperty('--x', x * 100 + '%');
      btn.style.setProperty('--y', y * 100 + '%');
      btn.style.setProperty('--rx', (0.5 - y) * 2 * p.maxTilt + 'deg');
      btn.style.setProperty('--ry', (x - .5) * 2 * p.maxTilt + 'deg');
    });
    scope.on(btn, 'pointerleave', reset);
    scope.on(btn, 'click', () => { if (p.onActivate) p.onActivate(); });
    scope.add(motion.subscribe((r) => { if (r) reset(); }));
    scope.add(() => VARS.forEach((v) => btn.style.removeProperty(v)));
  });
}
