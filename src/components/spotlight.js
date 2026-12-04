// form/spotlight — a panel lit by a soft spotlight that follows the cursor and reveals a grid.
import { createComponent, createRenderLoop, motion, coarsePointer, h } from '../core.js';

/**
 * @typedef {Object} SpotlightParams
 * @property {string} eyebrow    Small label.
 * @property {string} title      Headline.
 * @property {string} text       Supporting line.
 * @property {number} radius     Spotlight radius in px (80–400).
 * @property {number} intensity  Light strength (0.05–1).
 * @property {number} ease       Follow smoothing, 0 = instant, 0.95 = very soft.
 * @property {boolean} cursor    Draw a ring that follows the cursor (fine pointers only).
 * @property {boolean} reveal    Reveal a technical grid inside the light.
 * @property {number} height     Minimum height in px (160–600).
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/spotlight',
  key: 'spotlight',
  rootClass: 'fe-spotlight',
  technology: 'CSS radial gradients + mask, eased by a visibility-gated RAF loop',
  interaction: 'A soft light (and optional ring cursor) follows the pointer and reveals a grid',
  fallback: 'On touch screens, under reduced motion and without JS-driven easing the light rests in the centre; text is always plain HTML',
  cleanup: 'Pointer listeners, RAF, IntersectionObserver, visibility listener, motion subscription',
  limitation: 'Decorative light; the system cursor stays visible for accessibility',
  params: [
    { name: 'eyebrow', kind: 'string', type: 'string', default: 'STUDIO / LIGHT', description: 'Small label.' },
    { name: 'title', kind: 'string', type: 'string', default: 'Light follows intent.', description: 'Headline.' },
    { name: 'text', kind: 'string', type: 'string', default: 'Move the pointer across the panel.', description: 'Supporting line.' },
    { name: 'radius', kind: 'number', type: 'number', default: 190, min: 80, max: 400, step: 5, description: 'Spotlight radius in pixels.' },
    { name: 'intensity', kind: 'number', type: 'number', default: 0.35, min: 0.05, max: 1, step: 0.05, description: 'Light strength.' },
    { name: 'ease', kind: 'number', type: 'number', default: 0.82, min: 0, max: 0.95, step: 0.01, description: 'Follow smoothing; 0 is instant.' },
    { name: 'cursor', kind: 'boolean', type: 'boolean', default: true, description: 'Ring that follows the cursor (fine pointers only).' },
    { name: 'reveal', kind: 'boolean', type: 'boolean', default: true, description: 'Reveal a technical grid inside the light.' },
    { name: 'height', kind: 'number', type: 'number', default: 235, min: 160, max: 600, step: 5, description: 'Minimum height in pixels.' },
  ],
};

/**
 * @param {HTMLElement} el
 * @param {Partial<SpotlightParams>} [params]
 * @returns {import('../core.js').ComponentHandle & {position: () => [number, number]}}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const light = h('div', { class: 'fe-spotlight__light', 'aria-hidden': 'true' });
    const grid = h('div', { class: 'fe-spotlight__grid', 'aria-hidden': 'true' });
    const ring = h('div', { class: 'fe-spotlight__cursor', 'aria-hidden': 'true' });
    const copy = h('div', { class: 'fe-spotlight__copy' }, h('span', {}, p.eyebrow), h('b', {}, p.title), h('p', {}, p.text));
    el.style.minHeight = p.height + 'px';
    el.style.setProperty('--sr', p.radius + 'px');
    el.style.setProperty('--si', String(p.intensity));
    el.append(light);
    if (p.reveal) el.append(grid);
    el.append(copy);
    const useRing = p.cursor && !coarsePointer();
    if (useRing) el.append(ring);
    let cur = [.5, .5], target = [.5, .5], inside = false;
    const apply = () => {
      el.style.setProperty('--sx', (cur[0] * 100).toFixed(2) + '%');
      el.style.setProperty('--sy', (cur[1] * 100).toFixed(2) + '%');
      el.dataset.active = String(inside && !motion.reduced);
    };
    const settled = () => Math.abs(cur[0] - target[0]) < .001 && Math.abs(cur[1] - target[1]) < .001;
    const loop = createRenderLoop(el, {
      animating: () => !settled(),
      draw: () => {
        const k = motion.reduced ? 0 : p.ease;
        cur = [cur[0] + (target[0] - cur[0]) * (1 - k), cur[1] + (target[1] - cur[1]) * (1 - k)];
        if (settled()) cur = [...target];
        apply();
      },
    }, scope);
    scope.on(el, 'pointermove', (e) => {
      if (motion.reduced) return;
      const r = el.getBoundingClientRect();
      target = [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
      inside = true;
      loop.invalidate();
    });
    scope.on(el, 'pointerleave', () => { inside = false; target = [.5, .5]; loop.invalidate(); });
    scope.add(motion.subscribe((r) => { if (r) { inside = false; target = [.5, .5]; cur = [.5, .5]; apply(); } loop.invalidate(); }));
    apply();
    return { position: () => [...cur] };
  });
}
