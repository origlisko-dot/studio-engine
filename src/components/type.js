// form/type — kinetic typography: each character (or word) is staggered on replay.
import { createComponent, h } from '../core.js';

/**
 * @typedef {Object} TypeParams
 * @property {string} text         Text to animate. Spaces are preserved.
 * @property {string} replayLabel  Replay button text.
 * @property {string} splitBy      'char' (per grapheme) or 'word'. Use 'word' for connected scripts such as Arabic.
 * @property {number} staggerMs    Delay between units, in milliseconds.
 * @property {number} runMs        How long the "run" state is held before it is released.
 * @property {(() => void)|null} onReplay  Called when replay is pressed.
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/type',
  key: 'type',
  rootClass: 'fe-type',
  technology: 'CSS transitions with per-unit delay',
  interaction: 'Replay button',
  fallback: 'The full text is exposed via aria-label and stays readable without animation',
  cleanup: 'Replay listener, pending timer, DOM',
  limitation: 'Single line demo effect; no scroll trigger',
  params: [
    { name: 'text', kind: 'string', type: 'string', default: 'FORMWORK', description: 'Text to animate. Spaces are preserved.' },
    { name: 'replayLabel', kind: 'string', type: 'string', default: 'Replay motion', description: 'Replay button text.' },
    { name: 'splitBy', kind: 'enum', type: "'char' | 'word'", values: ['char', 'word'], default: 'char', description: "Animate per grapheme or per word. Use 'word' for connected scripts (Arabic)." },
    { name: 'staggerMs', kind: 'number', type: 'number', default: 22, min: 0, max: 200, description: 'Delay between units in milliseconds.' },
    { name: 'runMs', kind: 'number', type: 'number', default: 600, min: 50, max: 5000, description: 'How long the run state is held, in milliseconds.' },
    { name: 'onReplay', kind: 'function', type: '(() => void) | null', default: null, description: 'Called when replay is pressed.' },
  ],
};

function units(text, by) {
  if (by === 'word') return text.split(/(\s+)/).filter(Boolean);
  if (typeof Intl !== 'undefined' && Intl.Segmenter) return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((s) => s.segment);
  return Array.from(text);
}

/**
 * @param {HTMLElement} el
 * @param {Partial<TypeParams>} [params]
 * @returns {import('../core.js').ComponentHandle}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const word = h('div', { class: 'fe-type__word', role: 'img', 'aria-label': p.text });
    units(p.text, p.splitBy).forEach((u, i) => {
      const s = h('span', { 'aria-hidden': 'true' }, /^\s+$/.test(u) ? '\u00a0' : u);
      s.style.setProperty('--i', String(i));
      s.style.transitionDelay = `${i * p.staggerMs}ms`;
      word.append(s);
    });
    const btn = h('button', { class: 'fe-type__replay', type: 'button' }, p.replayLabel);
    el.append(word, btn);
    let timer = 0;
    scope.on(btn, 'click', () => {
      clearTimeout(timer);
      word.classList.add('run');
      timer = setTimeout(() => word.classList.remove('run'), p.runMs);
      if (p.onReplay) p.onReplay();
    });
    scope.add(() => clearTimeout(timer));
  });
}
