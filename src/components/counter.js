// form/counter — animated statistics that count up when they scroll into view.
import { createComponent, motion, onceVisible, h } from '../core.js';

/**
 * @typedef {Object} CounterItem
 * @property {number} value       Final value.
 * @property {string} label       What the number means.
 * @property {string} [prefix]    Text before the number (e.g. "$").
 * @property {string} [suffix]    Text after the number (e.g. "%", "+").
 * @property {number} [decimals]  Fraction digits (0–3).
 */

/**
 * @typedef {Object} CounterParams
 * @property {CounterItem[]} items  Statistics (1–6).
 * @property {number} duration      Count-up duration in ms (200–6000).
 * @property {string} easing        'out' | 'linear' | 'inout'.
 * @property {string} locale        Number format locale, e.g. 'he-IL' ('' = the page language).
 * @property {string} trigger       'visible' (when scrolled into view) | 'mount' (immediately).
 * @property {string} replayLabel   Replay button text ('' = no button).
 * @property {string} note          Small print under the numbers (e.g. "Sample figures").
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/counter',
  key: 'counter',
  rootClass: 'fe-counter',
  technology: 'requestAnimationFrame + Intl.NumberFormat, tabular figures',
  interaction: 'Counts up once when scrolled into view; optional replay button',
  fallback: 'Final values are in the HTML for screen readers from the start; reduced motion shows them immediately, including when it is turned on mid-count',
  cleanup: 'RAF, IntersectionObserver, replay listener, motion subscription, DOM',
  limitation: 'Default figures are samples, labelled as such; pass real data before using it on a site',
  params: [
    { name: 'items', kind: 'array', type: 'CounterItem[]', default: [
      { value: 7, label: 'Components in v0.2' },
      { value: 11, label: 'Components in v0.3' },
      { value: 98.5, label: 'Sample score', suffix: '%', decimals: 1 },
    ], description: 'List of { value, label, prefix?, suffix?, decimals? }; at most 6.' },
    { name: 'duration', kind: 'number', type: 'number', default: 1600, min: 200, max: 6000, step: 100, description: 'Count-up duration in milliseconds.' },
    { name: 'easing', kind: 'enum', type: "'out' | 'linear' | 'inout'", values: ['out', 'linear', 'inout'], default: 'out', description: 'Easing curve.' },
    { name: 'locale', kind: 'string', type: 'string', default: '', description: "Number format locale, e.g. 'he-IL'. Empty = the page language." },
    { name: 'trigger', kind: 'enum', type: "'visible' | 'mount'", values: ['visible', 'mount'], default: 'visible', description: 'Start when scrolled into view, or immediately.' },
    { name: 'replayLabel', kind: 'string', type: 'string', default: 'Replay', description: "Replay button text ('' hides the button)." },
    { name: 'note', kind: 'string', type: 'string', default: 'Third figure is a sample value.', description: 'Small print under the numbers.' },
  ],
};

const EASE = { out: (t) => 1 - Math.pow(1 - t, 3), linear: (t) => t, inout: (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) };

/**
 * @param {HTMLElement} el
 * @param {Partial<CounterParams>} [params]
 * @returns {import('../core.js').ComponentHandle & {play: () => void}}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const items = p.items.filter((i) => i && typeof i.value === 'number' && Number.isFinite(i.value) && typeof i.label === 'string').slice(0, 6);
    const lang = p.locale || document.documentElement.lang || undefined;
    const fmts = items.map((i) => {
      const d = Math.max(0, Math.min(3, i.decimals | 0));
      try { return new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d }); } catch { return new Intl.NumberFormat(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }); }
    });
    const text = (i, v, k) => `${i.prefix || ''}${fmts[k].format(v)}${i.suffix || ''}`;
    const list = h('dl', { class: 'fe-counter__list' });
    // One size for every number, set by the longest final value, so each fits its column (components.css).
    list.style.setProperty('--fe-counter-chars', String(Math.max(2, ...items.map((i, k) => text(i, i.value, k).length))));
    const nums = items.map((i, k) => {
      const num = h('span', { class: 'fe-counter__num', 'aria-hidden': 'true', dir: 'ltr' }, text(i, 0, k));
      const sr = h('span', { class: 'fe-sr' }, text(i, i.value, k));
      list.append(h('div', { class: 'fe-counter__item' }, h('dt', {}, i.label), h('dd', {}, num, sr)));
      return num;
    });
    el.append(list);
    if (p.note) el.append(h('p', { class: 'fe-counter__note' }, p.note));
    let raf = 0;
    const finish = () => { nums.forEach((n, k) => { n.textContent = text(items[k], items[k].value, k); }); el.dataset.done = 'true'; };
    function play() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      el.dataset.done = 'false';
      if (motion.reduced) { finish(); return; }
      const t0 = performance.now(), ease = EASE[p.easing];
      const step = (t) => {
        if (scope.disposed) { raf = 0; return; }
        if (motion.reduced) { raf = 0; finish(); return; }
        const k = Math.min(1, (t - t0) / p.duration), e = ease(k);
        nums.forEach((n, j) => { n.textContent = text(items[j], items[j].value * e, j); });
        if (k < 1) raf = requestAnimationFrame(step); else { raf = 0; finish(); }
      };
      raf = requestAnimationFrame(step);
    }
    if (p.replayLabel) {
      const btn = h('button', { class: 'fe-counter__replay', type: 'button' }, p.replayLabel);
      scope.on(btn, 'click', play);
      el.append(btn);
    }
    scope.add(motion.subscribe((reduced) => {
      if (!reduced) return;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      finish();
    }));
    scope.add(() => { if (raf) cancelAnimationFrame(raf); raf = 0; });
    if (p.trigger === 'mount') play(); else onceVisible(el, play, scope);
    return { play };
  });
}
