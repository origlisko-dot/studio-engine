// form/material — a surface that follows the pointer with light, glare and tilt.
import { createComponent, motion, h } from '../core.js';

/**
 * @typedef {Object} MaterialParams
 * @property {string} eyebrow   Small label above the title.
 * @property {string} title     Main text.
 * @property {string} preset    'graphite' | 'glass' | 'metal' | 'paper' | 'holo'.
 * @property {number} maxTilt   Maximum tilt in degrees (0–30).
 * @property {boolean} glare    Moving specular glare that follows the pointer.
 * @property {boolean} depth    Lift the text off the surface (3D parallax).
 * @property {(() => void)|null} onActivate  Called on click / Enter / Space.
 */

const PRESETS = ['graphite', 'glass', 'metal', 'paper', 'holo'];

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/material',
  key: 'material',
  rootClass: 'fe-material',
  technology: 'CSS perspective + custom properties + blend gradients',
  interaction: 'Pointer-driven highlight, glare and tilt; keyboard focus gives a gentle lift; native button',
  fallback: 'On touch screens and under reduced motion it is a static styled button',
  cleanup: 'Pointer listeners, click listener, motion subscription, CSS custom properties',
  limitation: 'Approximate lighting, not physically based. Glass needs backdrop-filter for its blur (falls back to a tint)',
  params: [
    { name: 'eyebrow', kind: 'string', type: 'string', default: 'PRODUCT / DETAIL', description: 'Small label above the title.' },
    { name: 'title', kind: 'string', type: 'string', default: 'Precision in motion ↗', description: 'Main text.' },
    { name: 'preset', kind: 'enum', type: "'graphite' | 'glass' | 'metal' | 'paper' | 'holo'", values: PRESETS, default: 'graphite', description: 'Surface preset.' },
    { name: 'maxTilt', kind: 'number', type: 'number', default: 14, min: 0, max: 30, step: 1, description: 'Maximum tilt in degrees at the edges.' },
    { name: 'glare', kind: 'boolean', type: 'boolean', default: true, description: 'Moving specular glare that follows the pointer.' },
    { name: 'depth', kind: 'boolean', type: 'boolean', default: true, description: 'Lift the text off the surface (3D parallax).' },
    { name: 'onActivate', kind: 'function', type: '(() => void) | null', default: null, description: 'Called when the surface is activated.' },
  ],
};

const VARS = ['--x', '--y', '--rx', '--ry', '--glare'];

/**
 * @param {HTMLElement} el
 * @param {Partial<MaterialParams>} [params]
 * @returns {import('../core.js').ComponentHandle}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const btn = h('button', { class: `fe-material__btn is-${p.preset}`, type: 'button' }, h('span', {}, p.eyebrow), h('b', {}, p.title));
    if (p.glare) btn.append(h('i', { class: 'fe-material__glare', 'aria-hidden': 'true' }));
    if (p.depth) btn.classList.add('has-depth');
    el.dataset.preset = p.preset;
    el.append(btn);
    const reset = () => { btn.style.setProperty('--rx', '0deg'); btn.style.setProperty('--ry', '0deg'); btn.style.setProperty('--glare', '0'); };
    scope.on(btn, 'pointermove', (e) => {
      if (motion.reduced || e.pointerType === 'touch') return;
      const r = btn.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      btn.style.setProperty('--x', (x * 100).toFixed(1) + '%');
      btn.style.setProperty('--y', (y * 100).toFixed(1) + '%');
      btn.style.setProperty('--rx', ((0.5 - y) * 2 * p.maxTilt).toFixed(2) + 'deg');
      btn.style.setProperty('--ry', ((x - .5) * 2 * p.maxTilt).toFixed(2) + 'deg');
      btn.style.setProperty('--glare', '1');
    });
    scope.on(btn, 'pointerleave', reset);
    scope.on(btn, 'click', () => { if (p.onActivate) p.onActivate(); });
    scope.add(motion.subscribe((r) => { if (r) reset(); }));
    scope.add(() => VARS.forEach((v) => btn.style.removeProperty(v)));
  });
}
