// form/type — kinetic typography with several effects (rise, wave, scramble, split, blur).
import { createComponent, motion, onceVisible, h } from '../core.js';

/**
 * @typedef {Object} TypeParams
 * @property {string} text         Text to animate (any script; Hebrew supported). Spaces are preserved.
 * @property {string} replayLabel  Replay button text.
 * @property {string} effect       'rise' | 'wave' | 'scramble' | 'split' | 'blur'.
 * @property {string} splitBy      'char' (per grapheme) or 'word'. Use 'word' for connected scripts such as Arabic.
 * @property {number} staggerMs    Delay between units, in milliseconds.
 * @property {number} runMs        Duration of one unit's animation, in milliseconds.
 * @property {boolean} autoplay    Play once when the text first scrolls into view.
 * @property {number} headingLevel 0 = the text is announced as an image with a label; 1–6 = it is a heading of that level.
 * @property {(() => void)|null} onReplay  Called when replay is pressed.
 */

const EFFECTS = ['rise', 'wave', 'scramble', 'split', 'blur'];
const POOLS = { he: 'אבגדהוזחטיכלמנסעפצקרשת', latin: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*' };

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/type',
  key: 'type',
  rootClass: 'fe-type',
  technology: 'CSS keyframes with per-unit delay; scramble uses timers',
  interaction: 'Replay button; optional autoplay when scrolled into view',
  fallback: 'The full text is exposed via aria-label and stays readable without animation; reduced motion shows the final text',
  cleanup: 'Replay listener, pending timers, IntersectionObserver, DOM',
  limitation: "Single-line display effect; per-letter split is not suitable for Arabic (use splitBy 'word')",
  params: [
    { name: 'text', kind: 'string', type: 'string', default: 'FORMWORK', description: 'Text to animate. Any script; spaces are preserved.' },
    { name: 'replayLabel', kind: 'string', type: 'string', default: 'Replay motion', description: 'Replay button text.' },
    { name: 'effect', kind: 'enum', type: "'rise' | 'wave' | 'scramble' | 'split' | 'blur'", values: EFFECTS, default: 'rise', description: 'Animation style.' },
    { name: 'splitBy', kind: 'enum', type: "'char' | 'word'", values: ['char', 'word'], default: 'char', description: "Animate per grapheme or per word. Use 'word' for connected scripts (Arabic)." },
    { name: 'staggerMs', kind: 'number', type: 'number', default: 22, min: 0, max: 200, step: 1, description: 'Delay between units in milliseconds.' },
    { name: 'runMs', kind: 'number', type: 'number', default: 600, min: 50, max: 5000, step: 50, description: 'Duration of one unit animation in milliseconds.' },
    { name: 'autoplay', kind: 'boolean', type: 'boolean', default: false, description: 'Play once when the text first scrolls into view.' },
    { name: 'headingLevel', kind: 'number', type: 'number', default: 0, min: 0, max: 6, step: 1, description: 'Semantics of the text: 0 = an image with the text as its label; 1–6 = a heading of that level (use it when the line titles a section).' },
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
 * @returns {import('../core.js').ComponentHandle & {play: () => void}}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    // The letters are aria-hidden spans, so the element is named by aria-label either way.
    const level = Math.round(p.headingLevel);
    const word = h('div', { class: `fe-type__word fx-${p.effect}`, role: level ? 'heading' : 'img', 'aria-level': level ? String(level) : false, 'aria-label': p.text });
    const parts = units(p.text, p.splitBy);
    const spans = parts.map((u, i) => {
      const blank = /^\s+$/.test(u);
      const s = h('span', { 'aria-hidden': 'true' }, blank ? '\u00a0' : u);
      s.style.setProperty('--i', String(i));
      s.style.setProperty('--side', i % 2 ? '1' : '-1');
      s.style.transitionDelay = `${i * p.staggerMs}ms`;
      s.style.animationDelay = `${i * p.staggerMs}ms`;
      s.dataset.final = blank ? '\u00a0' : u;
      word.append(s);
      return s;
    });
    word.style.setProperty('--fe-dur', p.runMs + 'ms');
    el.dataset.effect = p.effect;
    const btn = h('button', { class: 'fe-type__replay', type: 'button' }, p.replayLabel);
    el.append(word, btn);
    const timers = new Set();
    const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
    const clearAll = () => { timers.forEach(clearTimeout); timers.clear(); };
    const restore = () => spans.forEach((s) => { s.textContent = s.dataset.final; });
    const pool = /[\u0590-\u05FF]/.test(p.text) ? POOLS.he : POOLS.latin;
    const total = p.runMs + p.staggerMs * Math.max(0, spans.length - 1);

    function play() {
      clearAll(); restore();
      word.classList.remove('run');
      void word.offsetWidth; // restart CSS animations
      if (motion.reduced) { el.dataset.playing = 'false'; return; }
      el.dataset.playing = 'true';
      if (p.effect === 'scramble') {
        const step = 40, start = performance.now();
        const tick = () => {
          const t = performance.now() - start;
          spans.forEach((s, i) => {
            if (s.dataset.final === '\u00a0') return;
            s.textContent = t >= i * p.staggerMs + p.runMs * .6 ? s.dataset.final : pool[(Math.random() * pool.length) | 0];
          });
          if (t < total) later(tick, step); else { restore(); el.dataset.playing = 'false'; }
        };
        tick();
        word.classList.add('run');
        later(() => word.classList.remove('run'), total);
        return;
      }
      word.classList.add('run');
      later(() => { word.classList.remove('run'); el.dataset.playing = 'false'; }, total);
    }
    scope.on(btn, 'click', () => { play(); if (p.onReplay) p.onReplay(); });
    if (p.autoplay) onceVisible(el, play, scope);
    scope.add(motion.subscribe((r) => { if (r) { clearAll(); restore(); word.classList.remove('run'); el.dataset.playing = 'false'; } }));
    scope.add(clearAll);
    return { play };
  });
}
