// form/scroll — a native scroll container with chapters, progress bar and chapter navigation.
import { createComponent, motion, h } from '../core.js';

/**
 * @typedef {Object} ScrollChapter
 * @property {string} title  Large chapter text.
 * @property {string} label  Small caption.
 */

/**
 * @typedef {Object} ScrollParams
 * @property {string} label              Accessible name of the scroll region.
 * @property {ScrollChapter[]} chapters  Chapters in order (1–8).
 * @property {number} height             Height of the scroll region in px (120–800).
 * @property {string} orientation        'vertical' | 'horizontal'. Horizontal follows the text direction (RTL scrolls right-to-left).
 * @property {boolean} progress          Show a progress bar.
 * @property {boolean} nav               Show one navigation dot per chapter.
 * @property {boolean} snap              Snap to chapters.
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/scroll',
  key: 'scroll',
  rootClass: 'fe-scroll',
  technology: 'Native scroll + IntersectionObserver (--seen custom property)',
  interaction: 'Scroll inside the region (wheel, touch, keyboard when focused) vertically or horizontally; progress bar; chapter dots jump to a chapter',
  fallback: 'Without IntersectionObserver chapters render fully visible (--seen = 1); without JS-driven smooth scroll the jump is instant',
  cleanup: 'IntersectionObserver, scroll and click listeners, DOM',
  limitation: 'Region-local story, not a page-wide cinematic scroll',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Scroll through the story chapters', description: 'Accessible name of the scroll region.' },
    { name: 'chapters', kind: 'array', type: 'ScrollChapter[]', default: [
      { title: 'Made to move.', label: 'CHAPTER 01 / ORIGIN' },
      { title: 'Built with intent.', label: 'CHAPTER 02 / FORM' },
      { title: 'Ready for life.', label: 'CHAPTER 03 / ACTION' },
      { title: 'Designed to last.', label: 'CHAPTER 04 / CARE' },
    ], description: 'List of { title, label }. Invalid items are skipped; at most 8 are used.' },
    { name: 'height', kind: 'number', type: 'number', default: 235, min: 120, max: 800, step: 5, description: 'Height of the scroll region in pixels.' },
    { name: 'orientation', kind: 'enum', type: "'vertical' | 'horizontal'", values: ['vertical', 'horizontal'], default: 'vertical', description: 'Scroll axis. Horizontal follows the text direction.' },
    { name: 'progress', kind: 'boolean', type: 'boolean', default: true, description: 'Show a progress bar.' },
    { name: 'nav', kind: 'boolean', type: 'boolean', default: true, description: 'Show one navigation dot per chapter.' },
    { name: 'snap', kind: 'boolean', type: 'boolean', default: true, description: 'Snap to chapters.' },
  ],
};

/**
 * @param {HTMLElement} el
 * @param {Partial<ScrollParams>} [params]
 * @returns {import('../core.js').ComponentHandle & {progress: () => number}}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const horizontal = p.orientation === 'horizontal';
    const stage = h('div', { class: 'fe-scroll__stage' + (horizontal ? ' is-horizontal' : '') + (p.snap ? ' is-snap' : ''), tabindex: '0', role: 'region', 'aria-label': p.label });
    stage.style.height = p.height + 'px';
    const items = p.chapters.filter((c) => c && typeof c.title === 'string').slice(0, 8);
    const chapters = items.map((c) => {
      const chapter = h('div', { class: 'fe-scroll__chapter' }, h('b', {}, c.title), h('small', {}, typeof c.label === 'string' ? c.label : ''));
      chapter.style.minHeight = p.height + 'px';
      stage.append(chapter);
      return chapter;
    });
    el.dataset.orientation = p.orientation;
    el.append(stage);

    let bar = null, track = null;
    if (p.progress) {
      bar = h('i', {});
      track = h('div', { class: 'fe-scroll__progress', role: 'progressbar', 'aria-label': p.label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, bar);
      el.append(track);
    }
    const dots = [];
    if (p.nav && chapters.length > 1) {
      const nav = h('div', { class: 'fe-scroll__nav' });
      chapters.forEach((c, i) => {
        const b = h('button', { type: 'button', 'aria-label': `${i + 1} / ${chapters.length}: ${items[i].title}` });
        scope.on(b, 'click', () => {
          const behavior = motion.reduced ? 'auto' : 'smooth';
          if (horizontal) {
            const rtl = getComputedStyle(stage).direction === 'rtl';
            stage.scrollTo({ left: (rtl ? -1 : 1) * i * stage.clientWidth, behavior });
          } else stage.scrollTo({ top: c.offsetTop, behavior });
        });
        dots.push(b); nav.append(b);
      });
      el.append(nav);
    }
    let progress = 0;
    function update() {
      const max = horizontal ? stage.scrollWidth - stage.clientWidth : stage.scrollHeight - stage.clientHeight;
      const pos = horizontal ? Math.abs(stage.scrollLeft) : stage.scrollTop;
      progress = max > 0 ? Math.min(1, pos / max) : 0;
      if (bar) { bar.style.transform = `scaleX(${progress.toFixed(3)})`; track.setAttribute('aria-valuenow', String(Math.round(progress * 100))); }
      const active = Math.round(progress * (chapters.length - 1));
      dots.forEach((d, i) => (i === active ? d.setAttribute('aria-current', 'step') : d.removeAttribute('aria-current')));
      el.dataset.progress = String(Math.round(progress * 100));
    }
    scope.on(stage, 'scroll', update, { passive: true });
    update();
    if (typeof IntersectionObserver === 'function') {
      const io = new IntersectionObserver(
        (entries) => entries.forEach((e) => e.target.style.setProperty('--seen', String(e.intersectionRatio))),
        { root: stage, threshold: [0, .25, .5, .75, 1] },
      );
      chapters.forEach((c) => io.observe(c));
      scope.add(() => io.disconnect());
    }
    return { progress: () => progress };
  });
}
