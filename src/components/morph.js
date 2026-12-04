// form/morph — a button that changes shape on hover/tap and keeps a pressed state.
import { createComponent, h } from '../core.js';

/**
 * @typedef {Object} MorphParams
 * @property {string} label     Button text.
 * @property {string} glyph     Icon glyph (mirrored automatically in RTL).
 * @property {boolean} pressed  Initial expanded state.
 * @property {((expanded: boolean) => void)|null} onToggle  Called with the new state.
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/morph',
  key: 'morph',
  rootClass: 'fe-morph',
  technology: 'CSS transitions + aria-pressed',
  interaction: 'Shape change on hover and on click/tap (toggle); keyboard operable',
  fallback: 'Without transitions (reduced motion) the shape changes instantly',
  cleanup: 'Click listener and DOM',
  limitation: 'Demo state only',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Discover more', description: 'Button text.' },
    { name: 'glyph', kind: 'string', type: 'string', default: '↗', description: 'Icon glyph. Mirrored via CSS in RTL.' },
    { name: 'pressed', kind: 'boolean', type: 'boolean', default: false, description: 'Initial expanded (aria-pressed) state.' },
    { name: 'onToggle', kind: 'function', type: '((expanded: boolean) => void) | null', default: null, description: 'Called with the new expanded state after each toggle.' },
  ],
};

/**
 * @param {HTMLElement} el
 * @param {Partial<MorphParams>} [params]
 * @returns {import('../core.js').ComponentHandle}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const btn = h('button', { class: 'fe-morph__btn', type: 'button', 'aria-pressed': String(p.pressed) }, p.label + ' ', h('i', { 'aria-hidden': 'true' }, p.glyph));
    el.append(btn);
    scope.on(btn, 'click', () => {
      const v = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(v));
      if (p.onToggle) p.onToggle(v);
    });
  });
}
