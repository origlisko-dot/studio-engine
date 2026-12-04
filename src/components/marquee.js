// form/marquee — an infinite ticker of words/logos with a pause control.
import { createComponent, motion, watchVisibility, h } from '../core.js';

/**
 * @typedef {Object} MarqueeParams
 * @property {string} label       Accessible name of the region.
 * @property {string[]} items     Items to show (1–30 strings).
 * @property {string} separator   Decorative separator between items ('' = none).
 * @property {number} speed       Speed in px per second (10–300).
 * @property {string} direction   'forward' (with the reading direction) | 'reverse'.
 * @property {boolean} pauseOnHover  Pause while hovered or focused.
 * @property {string} pauseLabel  Pause button text.
 * @property {string} playLabel   Play button text.
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/marquee',
  key: 'marquee',
  rootClass: 'fe-marquee',
  technology: 'CSS keyframes (transform only), duration computed from content width and speed',
  interaction: 'Pause/play button (WCAG 2.2.2), pauses on hover/focus, pauses off screen and in hidden tabs; follows RTL',
  fallback: 'Under reduced motion the items are shown as a static wrapped list and the button is hidden',
  cleanup: 'Hover/focus/click listeners, ResizeObserver, IntersectionObserver, visibility listener, motion subscription, DOM',
  limitation: 'Text items only (no logo images yet)',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Studio capabilities', description: 'Accessible name of the region.' },
    { name: 'items', kind: 'array', type: 'string[]', default: ['Motion systems', 'Real-time 3D', 'Editorial type', 'Generative art', 'Scroll stories', 'RTL-ready'], description: 'Items to show (strings, up to 30).' },
    { name: 'separator', kind: 'string', type: 'string', default: '✦', description: 'Decorative separator between items.' },
    { name: 'speed', kind: 'number', type: 'number', default: 60, min: 10, max: 300, step: 5, description: 'Speed in pixels per second.' },
    { name: 'direction', kind: 'enum', type: "'forward' | 'reverse'", values: ['forward', 'reverse'], default: 'forward', description: 'Forward moves with the reading direction (leftward in LTR, rightward in RTL).' },
    { name: 'pauseOnHover', kind: 'boolean', type: 'boolean', default: true, description: 'Pause while hovered or focused.' },
    { name: 'pauseLabel', kind: 'string', type: 'string', default: 'Pause', description: 'Pause button text.' },
    { name: 'playLabel', kind: 'string', type: 'string', default: 'Play', description: 'Play button text.' },
  ],
};

/**
 * @param {HTMLElement} el
 * @param {Partial<MarqueeParams>} [params]
 * @returns {import('../core.js').ComponentHandle & {state: () => string}}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const items = p.items.filter((s) => typeof s === 'string' && s.trim()).slice(0, 30);
    if (!items.length) items.push('—');
    const group = (hidden) => {
      const g = h('ul', { class: 'fe-marquee__group' });
      if (hidden) g.setAttribute('aria-hidden', 'true');
      items.forEach((t) => {
        g.append(h('li', {}, t));
        if (p.separator) g.append(h('li', { class: 'fe-marquee__sep', 'aria-hidden': 'true' }, p.separator));
      });
      return g;
    };
    const first = group(false), clone = group(true);
    const track = h('div', { class: 'fe-marquee__track' }, first, clone);
    const viewport = h('div', { class: 'fe-marquee__viewport', role: 'region', 'aria-label': p.label }, track);
    const btn = h('button', { class: 'fe-marquee__toggle', type: 'button', 'aria-pressed': 'false' }, p.pauseLabel);
    el.append(viewport, btn);
    if (p.direction === 'reverse') el.classList.add('is-reverse');
    let user = false, hover = false, visible = true;

    function fill() {
      // Repeat the items until one group is at least as wide as the viewport, so there is never a gap.
      const want = viewport.clientWidth;
      let guard = 0;
      while (first.scrollWidth < want && guard++ < 12) {
        items.forEach((t) => {
          first.append(h('li', {}, t)); clone.append(h('li', {}, t));
          if (p.separator) { first.append(h('li', { class: 'fe-marquee__sep', 'aria-hidden': 'true' }, p.separator)); clone.append(h('li', { class: 'fe-marquee__sep', 'aria-hidden': 'true' }, p.separator)); }
        });
      }
      // The duplicates added to the first group are visual filler for screen readers too: hide all but the first round.
      [...first.children].forEach((li, i) => { if (i >= items.length * (p.separator ? 2 : 1)) li.setAttribute('aria-hidden', 'true'); });
      el.style.setProperty('--fe-marquee-dur', Math.max(2, first.scrollWidth / p.speed).toFixed(2) + 's');
    }
    function sync() {
      const stat = motion.reduced;
      el.classList.toggle('is-static', stat);
      const paused = user || hover || !visible;
      el.classList.toggle('is-paused', paused);
      btn.textContent = user ? p.playLabel : p.pauseLabel;
      btn.setAttribute('aria-pressed', String(user));
      btn.hidden = stat;
      el.dataset.feState = stat ? 'static' : user ? 'paused-user' : !visible ? 'paused-offscreen' : hover ? 'paused-hover' : 'running';
    }
    scope.on(btn, 'click', () => { user = !user; sync(); });
    if (p.pauseOnHover) {
      scope.on(viewport, 'pointerenter', () => { hover = true; sync(); });
      scope.on(viewport, 'pointerleave', () => { hover = false; sync(); });
      scope.on(el, 'focusin', (e) => { if (e.target !== btn) { hover = true; sync(); } });
      scope.on(el, 'focusout', () => { hover = false; sync(); });
    }
    watchVisibility(el, (v) => { visible = v; sync(); }, scope);
    scope.add(motion.subscribe(sync));
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(fill);
      ro.observe(viewport);
      scope.add(() => ro.disconnect());
    }
    fill(); sync();
    return { state: () => el.dataset.feState };
  });
}
