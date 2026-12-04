// form/magnet — a call-to-action button that leans toward the pointer.
import { createComponent, motion, h } from '../core.js';

/**
 * @typedef {Object} MagnetParams
 * @property {string} label       Button text.
 * @property {string} glyph       Arrow glyph (mirrored automatically in RTL).
 * @property {number} pullX       Horizontal pull, fraction of the pointer offset (0–0.5).
 * @property {number} pullY       Vertical pull, fraction of the pointer offset (0–0.5).
 * @property {(() => void)|null} onActivate  Called on click / Enter / Space.
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/magnet',
  key: 'magnet',
  rootClass: 'fe-magnet',
  technology: 'CSS transform + pointer events',
  interaction: 'Bounded pull toward the pointer; native button, so Enter/Space work',
  fallback: 'Without pointer motion (touch, reduced motion) it is a plain static button',
  cleanup: 'Pointer listeners, click listener, motion subscription, inline transform',
  limitation: 'Demo action only (callback)',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Explore the object', description: 'Button text.' },
    { name: 'glyph', kind: 'string', type: 'string', default: '↗', description: 'Arrow glyph. Mirrored via CSS in RTL.' },
    { name: 'pullX', kind: 'number', type: 'number', default: 0.15, min: 0, max: 0.5, description: 'Horizontal pull as a fraction of the pointer offset from the centre.' },
    { name: 'pullY', kind: 'number', type: 'number', default: 0.2, min: 0, max: 0.5, description: 'Vertical pull as a fraction of the pointer offset from the centre.' },
    { name: 'onActivate', kind: 'function', type: '(() => void) | null', default: null, description: 'Called when the button is activated.' },
  ],
};

/**
 * @param {HTMLElement} el
 * @param {Partial<MagnetParams>} [params]
 * @returns {import('../core.js').ComponentHandle}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const btn = h('button', { class: 'fe-magnet__btn', type: 'button' }, p.label + ' ', h('span', { class: 'fe-magnet__arrow', 'aria-hidden': 'true' }, p.glyph));
    el.append(btn);
    const reset = () => { btn.style.transform = ''; };
    scope.on(btn, 'pointermove', (e) => {
      if (motion.reduced || e.pointerType === 'touch') return;
      const r = btn.getBoundingClientRect();
      btn.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * p.pullX}px,${(e.clientY - r.top - r.height / 2) * p.pullY}px)`;
    });
    scope.on(btn, 'pointerleave', reset);
    scope.on(btn, 'click', () => { if (p.onActivate) p.onActivate(); });
    scope.add(motion.subscribe((r) => { if (r) reset(); }));
    scope.add(reset);
  });
}
