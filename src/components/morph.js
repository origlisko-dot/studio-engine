// form/morph — a button that morphs through a sequence of shapes.
import { createComponent, motion, watchVisibility, h } from '../core.js';

/**
 * @typedef {Object} MorphParams
 * @property {string} label       Button text (kept for screen readers in icon-only shapes).
 * @property {string} glyph       Icon glyph (mirrored automatically in RTL).
 * @property {string[]} states    Shape sequence, from 'rect' | 'pill' | 'circle' | 'blob' | 'ticket' | 'square'. Click advances.
 * @property {boolean} pressed    Start on the second state.
 * @property {number} cycleMs     Auto-advance every N ms while visible (0 = off; never under reduced motion).
 * @property {((expanded: boolean) => void)|null} onToggle  Called with "not on the first state" after each change.
 * @property {((state: string, index: number) => void)|null} onChange  Called with the new state name and index.
 */

const SHAPES = ['rect', 'pill', 'circle', 'blob', 'ticket', 'square'];

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/morph',
  key: 'morph',
  rootClass: 'fe-morph',
  technology: 'CSS transitions + aria-pressed',
  interaction: 'Click/tap/Enter advances through a shape sequence; hover hints the next shape; optional auto-cycle',
  fallback: 'Under reduced motion the shape changes instantly and auto-cycle is off',
  cleanup: 'Click listener, cycle timer, visibility observers, motion subscription, DOM',
  limitation: 'Demo state only',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Discover more', description: 'Button text. Stays available to screen readers in icon-only shapes (circle, square).' },
    { name: 'glyph', kind: 'string', type: 'string', default: '↗', description: 'Icon glyph. Mirrored via CSS in RTL.' },
    { name: 'states', kind: 'array', type: 'string[]', default: ['rect', 'pill'], description: `Shape sequence (2–6) from ${SHAPES.join(', ')}. Unknown names are dropped.` },
    { name: 'pressed', kind: 'boolean', type: 'boolean', default: false, description: 'Start on the second state.' },
    { name: 'cycleMs', kind: 'number', type: 'number', default: 0, min: 0, max: 10000, step: 100, description: 'Auto-advance every N ms while on screen (0 = off). Disabled under reduced motion.' },
    { name: 'onToggle', kind: 'function', type: '((expanded: boolean) => void) | null', default: null, description: 'Called with true when not on the first state.' },
    { name: 'onChange', kind: 'function', type: '((state: string, index: number) => void) | null', default: null, description: 'Called with the new state and its index.' },
  ],
};

/**
 * @param {HTMLElement} el
 * @param {Partial<MorphParams>} [params]
 * @returns {import('../core.js').ComponentHandle & {state: () => string}}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    let states = p.states.filter((s) => SHAPES.includes(s)).slice(0, 6);
    if (states.length < 2) states = ['rect', 'pill'];
    let index = p.pressed ? 1 : 0, timer = 0, visible = true;
    const btn = h('button', { class: 'fe-morph__btn', type: 'button' }, h('span', { class: 'fe-morph__label' }, p.label), h('i', { 'aria-hidden': 'true' }, p.glyph));
    el.append(btn);
    function render() {
      SHAPES.forEach((s) => btn.classList.remove('is-' + s));
      btn.classList.add('is-' + states[index]);
      btn.classList.toggle('has-next', index === 0);
      btn.setAttribute('aria-pressed', String(index > 0));
      btn.dataset.state = states[index];
      el.dataset.state = states[index];
    }
    function advance() {
      index = (index + 1) % states.length;
      render();
      if (p.onToggle) p.onToggle(index > 0);
      if (p.onChange) p.onChange(states[index], index);
    }
    function plan() {
      clearTimeout(timer); timer = 0;
      if (p.cycleMs > 0 && visible && !motion.reduced && !scope.disposed) timer = setTimeout(() => { timer = 0; advance(); plan(); }, p.cycleMs);
    }
    scope.on(btn, 'click', () => { advance(); plan(); });
    if (p.cycleMs > 0) {
      watchVisibility(el, (v) => { visible = v; plan(); }, scope);
      scope.add(motion.subscribe(plan));
    }
    scope.add(() => clearTimeout(timer));
    render();
    return { state: () => states[index] };
  });
}
