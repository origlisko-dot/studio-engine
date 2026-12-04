// form/scroll — a native scroll container with chapters that react to visibility.
import { createComponent, h } from '../core.js';

/**
 * @typedef {Object} ScrollChapter
 * @property {string} title  Large chapter text.
 * @property {string} label  Small caption.
 */

/**
 * @typedef {Object} ScrollParams
 * @property {string} label              Accessible name of the scroll region.
 * @property {ScrollChapter[]} chapters  Chapters, top to bottom (1–6).
 * @property {number} height             Height of the scroll region in px (120–800).
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/scroll',
  key: 'scroll',
  rootClass: 'fe-scroll',
  technology: 'Native scroll + IntersectionObserver (--seen custom property)',
  interaction: 'Scroll inside the region (wheel, touch, keyboard when focused)',
  fallback: 'Without IntersectionObserver chapters render fully visible (--seen = 1)',
  cleanup: 'IntersectionObserver and DOM',
  limitation: 'Region-local story, not a page-wide cinematic scroll',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Scroll through the three story chapters', description: 'Accessible name of the scroll region.' },
    { name: 'chapters', kind: 'array', type: 'ScrollChapter[]', default: [
      { title: 'Made to move.', label: 'CHAPTER 01 / ORIGIN' },
      { title: 'Built with intent.', label: 'CHAPTER 02 / FORM' },
      { title: 'Ready for life.', label: 'CHAPTER 03 / ACTION' },
    ], description: 'List of { title, label }. Invalid items are skipped; at most 6 are used.' },
    { name: 'height', kind: 'number', type: 'number', default: 235, min: 120, max: 800, description: 'Height of the scroll region in pixels.' },
  ],
};

/**
 * @param {HTMLElement} el
 * @param {Partial<ScrollParams>} [params]
 * @returns {import('../core.js').ComponentHandle}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const stage = h('div', { class: 'fe-scroll__stage', tabindex: '0', role: 'region', 'aria-label': p.label });
    stage.style.height = p.height + 'px';
    const items = p.chapters.filter((c) => c && typeof c.title === 'string').slice(0, 6);
    for (const c of items) {
      const chapter = h('div', { class: 'fe-scroll__chapter' }, h('b', {}, c.title), h('small', {}, typeof c.label === 'string' ? c.label : ''));
      chapter.style.minHeight = p.height + 'px';
      stage.append(chapter);
    }
    el.append(stage);
    if (typeof IntersectionObserver === 'function') {
      const io = new IntersectionObserver(
        (entries) => entries.forEach((e) => e.target.style.setProperty('--seen', String(e.intersectionRatio))),
        { root: stage, threshold: [0, .25, .5, .75, 1] },
      );
      stage.querySelectorAll('.fe-scroll__chapter').forEach((c) => io.observe(c));
      scope.add(() => io.disconnect());
    }
  });
}
