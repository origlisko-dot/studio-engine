// Full-screen photo lightbox for galleries and single photos (v0.21, D-063).
// Zero dependencies: uses native <dialog> (top layer, Escape to close, inert background),
// RTL-aware keyboard navigation, and restores focus to the photo that opened it.

const UI = {
  en: { label: 'Photo viewer', close: 'Close', prev: 'Previous photo', next: 'Next photo', of: 'Photo {n} of {total}' },
  he: { label: 'תצוגת תמונה', close: 'סגירה', prev: 'תמונה קודמת', next: 'תמונה הבאה', of: 'תמונה {n} מתוך {total}' },
};

const h = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  for (const k of kids) if (k != null && k !== false) n.append(typeof k === 'string' ? document.createTextNode(k) : k);
  return n;
};

let state = null;

function ensureDialog() {
  if (state && state.dlg.isConnected) return state;
  const img = h('img', { class: 'cx-lightbox__img', alt: '' });
  const cap = h('figcaption', { class: 'cx-lightbox__cap' });
  const count = h('span', { class: 'cx-lightbox__count', dir: 'ltr' });
  const live = h('span', { class: 'cx-lightbox__sr', role: 'status', 'aria-live': 'polite' });
  const closeBtn = h('button', { type: 'button', class: 'cx-lightbox__btn cx-lightbox__close' }, '×');
  const prevBtn = h('button', { type: 'button', class: 'cx-lightbox__btn cx-lightbox__nav cx-lightbox__prev' }, '‹');
  const nextBtn = h('button', { type: 'button', class: 'cx-lightbox__btn cx-lightbox__nav cx-lightbox__next' }, '›');
  const fig = h('figure', { class: 'cx-lightbox__fig' }, img, cap);
  const stage = h('div', { class: 'cx-lightbox__stage' }, prevBtn, fig, nextBtn);
  const bar = h('div', { class: 'cx-lightbox__bar' }, count, closeBtn);
  const inner = h('div', { class: 'cx-lightbox__inner' }, bar, stage, live);
  const dlg = h('dialog', { class: 'cx-lightbox', 'aria-modal': 'true' }, inner);

  const s = { dlg, img, cap, count, live, closeBtn, prevBtn, nextBtn, items: [], index: 0, lang: 'en', dir: 'ltr', fallbackTrigger: null };

  const show = (nextIdx, announce = true) => {
    if (!s.items.length) return;
    s.index = ((nextIdx % s.items.length) + s.items.length) % s.items.length;
    const it = s.items[s.index];
    const ui = UI[s.lang === 'he' ? 'he' : 'en'];
    s.img.src = it.src;
    s.img.alt = it.alt || '';
    s.cap.textContent = it.caption || '';
    s.cap.hidden = !it.caption;
    const multi = s.items.length > 1;
    s.prevBtn.hidden = !multi;
    s.nextBtn.hidden = !multi;
    s.count.hidden = !multi;
    s.count.textContent = multi ? `${s.index + 1} / ${s.items.length}` : '';
    if (announce && multi) {
      const desc = it.caption || it.alt || '';
      const base = ui.of.replace('{n}', String(s.index + 1)).replace('{total}', String(s.items.length));
      s.live.textContent = desc ? `${base}: ${desc}` : base;
    } else if (!multi) {
      s.live.textContent = '';
    }
  };
  s.show = show;

  const finishClose = () => {
    const cur = s.items[s.index];
    const target = (cur && cur.trigger && cur.trigger.isConnected) ? cur.trigger : (s.fallbackTrigger && s.fallbackTrigger.isConnected ? s.fallbackTrigger : null);
    s.items = [];
    s.fallbackTrigger = null;
    if (dlg.open) dlg.close();
    if (target) target.focus();
  };

  closeBtn.addEventListener('click', finishClose);
  prevBtn.addEventListener('click', () => show(s.index - 1));
  nextBtn.addEventListener('click', () => show(s.index + 1));
  dlg.addEventListener('click', (e) => { if ((e.target === dlg || e.target === inner || e.target === stage || e.target === fig) && dlg.open) finishClose(); });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); finishClose(); });
  dlg.addEventListener('keydown', (e) => {
    if (s.items.length <= 1) return;
    const rtl = s.dir === 'rtl';
    if (e.key === 'ArrowRight') { e.preventDefault(); show(s.index + (rtl ? -1 : 1)); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); show(s.index + (rtl ? 1 : -1)); }
    else if (e.key === 'Home') { e.preventDefault(); show(0); }
    else if (e.key === 'End') { e.preventDefault(); show(s.items.length - 1); }
  });
  dlg.addEventListener('close', () => { if (s.items.length) finishClose(); });

  document.body.append(dlg);
  state = s;
  return s;
}

/**
 * Open the full-screen photo lightbox.
 * @param {{src:string, alt?:string, caption?:string, trigger?:HTMLElement}[]} items
 * @param {number} index
 * @param {{lang?:string, dir?:string, trigger?:HTMLElement, reduced?:boolean}} [opts]
 */
export function openLightbox(items, index = 0, opts = {}) {
  const valid = (Array.isArray(items) ? items : []).filter((it) => it && it.src);
  if (!valid.length) return;
  const s = ensureDialog();
  s.items = valid;
  s.lang = opts.lang === 'he' ? 'he' : 'en';
  s.dir = opts.dir === 'rtl' || (opts.dir == null && s.lang === 'he') ? 'rtl' : 'ltr';
  s.fallbackTrigger = opts.trigger || (document.activeElement instanceof HTMLElement ? document.activeElement : null);

  const ui = UI[s.lang];
  s.dlg.lang = s.lang;
  s.dlg.dir = s.dir;
  s.dlg.setAttribute('aria-label', ui.label);
  s.dlg.classList.toggle('is-reduced', !!opts.reduced);
  s.closeBtn.setAttribute('aria-label', ui.close);
  s.prevBtn.setAttribute('aria-label', ui.prev);
  s.nextBtn.setAttribute('aria-label', ui.next);
  // Unicode ‹ / › are Bidi-mirrored by the browser in dir="rtl", so they automatically point outward on both LTR and RTL.

  s.show(Math.max(0, Math.min(valid.length - 1, index)), false);
  if (!s.dlg.open) s.dlg.showModal();
  s.closeBtn.focus();
}

/** Close and remove the lightbox dialog (used on site teardown). */
export function destroyLightbox() {
  if (!state) return;
  if (state.dlg.open) state.dlg.close();
  state.dlg.remove();
  state = null;
}
