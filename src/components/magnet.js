// form/magnet — a call-to-action button that is pulled toward the pointer and springs back.
import { createComponent, motion, coarsePointer, h } from '../core.js';

/**
 * @typedef {Object} MagnetParams
 * @property {string} label       Button text.
 * @property {string} glyph       Arrow glyph (mirrored automatically in RTL).
 * @property {number} pullX       Horizontal pull, fraction of the pointer offset (0–0.6).
 * @property {number} pullY       Vertical pull, fraction of the pointer offset (0–0.6).
 * @property {number} radius      Extra distance in px around the button where the pull starts (0–200).
 * @property {number} maxOffset   Hard limit for the movement in px (0–60).
 * @property {boolean} spring     Release with an overshooting spring instead of a plain ease.
 * @property {boolean} vibrate    Short vibration on activation where supported (touch phones), never under reduced motion.
 * @property {(() => void)|null} onActivate  Called on click / Enter / Space.
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/magnet',
  key: 'magnet',
  rootClass: 'fe-magnet',
  technology: 'CSS transform + pointer events',
  interaction: 'Pulled toward the pointer from a radius around it, arrow moves further for depth, springs back; native button (Enter/Space)',
  fallback: 'On touch screens and under reduced motion it is a plain static button',
  cleanup: 'Pointer listeners, click listener, motion subscription, inline transform',
  limitation: 'Demo action only (callback). Vibration only works on some Android browsers',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Explore the object', description: 'Button text.' },
    { name: 'glyph', kind: 'string', type: 'string', default: '↗', description: 'Arrow glyph. Mirrored via CSS in RTL.' },
    { name: 'pullX', kind: 'number', type: 'number', default: 0.2, min: 0, max: 0.6, step: 0.01, description: 'Horizontal pull as a fraction of the pointer offset from the centre.' },
    { name: 'pullY', kind: 'number', type: 'number', default: 0.25, min: 0, max: 0.6, step: 0.01, description: 'Vertical pull as a fraction of the pointer offset from the centre.' },
    { name: 'radius', kind: 'number', type: 'number', default: 70, min: 0, max: 200, step: 5, description: 'Extra distance in px around the button where the pull starts (0 = only while hovering).' },
    { name: 'maxOffset', kind: 'number', type: 'number', default: 28, min: 0, max: 60, step: 1, description: 'Maximum movement in px, so the button never runs away.' },
    { name: 'spring', kind: 'boolean', type: 'boolean', default: true, description: 'Release with an overshooting spring.' },
    { name: 'vibrate', kind: 'boolean', type: 'boolean', default: false, description: 'Short vibration on activation where supported. Never under reduced motion.' },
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
    const arrow = h('span', { class: 'fe-magnet__arrow', 'aria-hidden': 'true' }, p.glyph);
    const btn = h('button', { class: 'fe-magnet__btn', type: 'button' }, h('span', { class: 'fe-magnet__label' }, p.label), arrow);
    if (p.spring) btn.classList.add('is-spring');
    el.append(btn);
    const reset = () => {
      btn.style.transform = ''; arrow.style.translate = '';
      btn.classList.remove('is-tracking'); delete el.dataset.pulling;
    };
    const clamp = (v) => Math.max(-p.maxOffset, Math.min(p.maxOffset, v));
    scope.on(el, 'pointermove', (e) => {
      if (motion.reduced || e.pointerType === 'touch' || coarsePointer()) return;
      const r = btn.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const inside = e.clientX > r.left - p.radius && e.clientX < r.right + p.radius && e.clientY > r.top - p.radius && e.clientY < r.bottom + p.radius;
      if (!inside) { reset(); return; }
      const dx = clamp((e.clientX - cx) * p.pullX), dy = clamp((e.clientY - cy) * p.pullY);
      btn.classList.add('is-tracking');
      btn.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
      arrow.style.translate = `${(dx * .45).toFixed(1)}px ${(dy * .45).toFixed(1)}px`;
      el.dataset.pulling = 'true';
    });
    scope.on(el, 'pointerleave', reset);
    scope.on(btn, 'click', () => {
      if (p.vibrate && !motion.reduced && navigator.vibrate) { try { navigator.vibrate(12); } catch { /* not allowed */ } }
      if (p.onActivate) p.onActivate();
    });
    scope.add(motion.subscribe((r) => { if (r) reset(); }));
    scope.add(reset);
  });
}
