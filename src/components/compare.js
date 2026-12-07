// form/compare — before/after comparison slider. A native range input does the work,
// so mouse, touch and keyboard (including RTL arrow semantics) behave natively.
import { createComponent, h } from '../core.js';

/**
 * @typedef {Object} CompareParams
 * @property {string} beforeSrc    Image URL for the "before" side ('' = built-in procedural panel).
 * @property {string} afterSrc     Image URL for the "after" side ('' = built-in procedural panel).
 * @property {string} beforeLabel  Label of the before side.
 * @property {string} afterLabel   Label of the after side.
 * @property {string} alt          Description of what is being compared (used for both images).
 * @property {string} handleLabel  Accessible name of the slider.
 * @property {number} start        Initial position, percent of the before side shown (0–100).
 * @property {number} height       Height in px (140–700).
 * @property {((value: number) => void)|null} onChange  Called with the position (0–100).
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/compare',
  key: 'compare',
  rootClass: 'fe-compare',
  technology: 'CSS clip-path + native <input type="range">',
  interaction: 'Drag or click anywhere, or use arrow keys / Home / End when focused; RTL puts "before" on the right',
  fallback: 'Images that fail to load are replaced by the built-in procedural panels; the range input works without pointer events',
  cleanup: 'Input and image error listeners, DOM; restores the host role and aria-label',
  limitation: 'The built-in panels are illustrative (wireframe vs. render), not real project images',
  params: [
    { name: 'beforeSrc', kind: 'string', type: 'string', default: '', description: "Image URL for the before side. Empty = built-in wireframe panel." },
    { name: 'afterSrc', kind: 'string', type: 'string', default: '', description: "Image URL for the after side. Empty = built-in render panel." },
    { name: 'beforeLabel', kind: 'string', type: 'string', default: 'Wireframe', description: 'Label of the before side.' },
    { name: 'afterLabel', kind: 'string', type: 'string', default: 'Render', description: 'Label of the after side.' },
    { name: 'alt', kind: 'string', type: 'string', default: 'Product concept, wireframe compared with the rendered version', description: 'What is being compared; used as the images’ alternative text.' },
    { name: 'handleLabel', kind: 'string', type: 'string', default: 'Comparison position', description: 'Accessible name of the slider.' },
    { name: 'start', kind: 'number', type: 'number', default: 50, min: 0, max: 100, step: 1, description: 'Initial percent of the before side shown.' },
    { name: 'height', kind: 'number', type: 'number', default: 260, min: 140, max: 700, step: 10, description: 'Height in pixels.' },
    { name: 'onChange', kind: 'function', type: '((value: number) => void) | null', default: null, description: 'Called with the new position (0–100).' },
  ],
};

/**
 * @param {HTMLElement} el
 * @param {Partial<CompareParams>} [params]
 * @returns {import('../core.js').ComponentHandle & {value: () => number}}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const side = (src, cls) => {
      const panel = h('div', { class: `fe-compare__panel ${cls}` });
      if (src) {
        const img = h('img', { src, alt: cls === 'is-after' ? p.alt : '', draggable: 'false', decoding: 'async' });
        if (cls === 'is-before') img.setAttribute('aria-hidden', 'true');
        scope.on(img, 'error', () => { img.remove(); panel.classList.add('is-procedural'); el.dataset.imageError = 'true'; });
        panel.append(img);
      } else panel.classList.add('is-procedural');
      panel.append(h('span', { class: 'fe-compare__shape', 'aria-hidden': 'true' }));
      return panel;
    };
    const after = side(p.afterSrc, 'is-after');
    const before = side(p.beforeSrc, 'is-before');
    const handle = h('div', { class: 'fe-compare__handle', 'aria-hidden': 'true' }, h('i', {}));
    const range = h('input', { class: 'fe-compare__range', type: 'range', min: '0', max: '100', step: '1', value: String(p.start), 'aria-label': p.handleLabel });
    const labels = [h('span', { class: 'fe-compare__label is-before' }, p.beforeLabel), h('span', { class: 'fe-compare__label is-after' }, p.afterLabel)];
    el.style.height = p.height + 'px';
    const prevRole = el.getAttribute('role');
    const prevLabel = el.getAttribute('aria-label');
    if (!p.beforeSrc && !p.afterSrc) el.setAttribute('role', 'group');
    el.setAttribute('aria-label', p.alt);
    el.append(after, before, handle, ...labels, range);
    let value = p.start;
    const set = (v) => {
      value = Math.max(0, Math.min(100, v));
      el.style.setProperty('--pos', value + '%');
      range.setAttribute('aria-valuetext', `${p.beforeLabel} ${Math.round(value)}% · ${p.afterLabel} ${Math.round(100 - value)}%`);
      el.dataset.value = String(Math.round(value));
    };
    scope.on(range, 'input', () => { set(Number(range.value)); if (p.onChange) p.onChange(value); });
    scope.add(() => {
      if (prevRole === null) el.removeAttribute('role'); else el.setAttribute('role', prevRole);
      if (prevLabel === null) el.removeAttribute('aria-label'); else el.setAttribute('aria-label', prevLabel);
    });
    set(value);
    return { value: () => value };
  });
}
