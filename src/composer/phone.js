// The 3D phone section (v0.25, D-069): words beside a phone that shows up to five screenshots. The screenshots
// are real images in a flat phone first; the 3D phone (form/device3d) takes its place once it has drawn, and
// the flat phone comes back if it fails. Visitors change screens with numbered buttons, and, where the section
// asks for it and motion is welcome, by scrolling: the phone then stays in view while each stretch of the
// scroll shows the next screen. The 3D laptop section (v0.27, D-074) is this same section with another device.
import { createScope, h, motion } from '../core.js';
import { scrollParent } from '../core/timeline.js';

const UI = {
  en: { screens: 'Screens', screen: 'Screen {n} of {total}', view3d: 'View in 3D', phone: 'Phone', laptop: 'Laptop' },
  he: { screens: 'מסכים', screen: 'מסך {n} מתוך {total}', view3d: 'תצוגה בתלת-ממד', phone: 'טלפון', laptop: 'מחשב נייד' },
};
const STEP = 0.6; // of the viewport's height: the scroll each further screen takes
const FADE_MS = 450;
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => String(o[k]));

/** Which of `n` screens a scroll progress of 0..1 shows: equal stretches. */
export const screenAt = (progress, n) => Math.max(0, Math.min(n - 1, Math.floor(progress * n)));

/**
 * Build the section's content.
 * @param {HTMLElement} el  the section
 * @param {{lang:string, hero:boolean, choices:Object, screens:{alt:string, caption:string, img:HTMLElement|null, url:()=>Promise<string>}[],
 *   words:()=>Node[], heading:()=>string, opts:Object, blanks:boolean, empty:string}} o
 *   screens: those with an image (img from the renderer's picture()); words(): the heading block and the button;
 *   blanks: some screenshot is still to be chosen
 */
export function phoneSection(el, o) {
  const { choices, screens, opts } = o, ui = UI[o.lang === 'he' ? 'he' : 'en'], n = screens.length;
  const kind = o.device === 'laptop' ? 'laptop' : 'phone';
  const scope = createScope();
  const name = (i) => fill(ui.screen, { n: i + 1, total: n });
  const describe = (i) => screens[i].alt || (n > 1 ? name(i) : o.heading() || ui[kind]);
  if (o.hero) el.dataset.hero = '';

  const text = h('div', { class: 'cx-phone__text' }, ...o.words());
  const grid = h('div', { class: 'cx-phone', 'data-side': choices.side, 'data-device': kind === 'laptop' ? kind : false }, text);
  const api = { el: grid, mount: null, canMount: false, attach() {}, failed() {}, patch() {}, destroy: () => scope.dispose() };

  // Without scripts every screenshot is there to read, one beside the other.
  if (opts.static) {
    if (n) grid.append(h('ul', { class: 'cx-phone__all' }, ...screens.map((s) => h('li', {}, h('div', { class: 'cx-phone__flat' }, s.img), s.caption ? h('p', { class: 'cx-phone__cap' }, s.caption) : ''))));
    else grid.dataset.alone = '';
    return api;
  }
  if (!n && !opts.preview) { grid.dataset.alone = ''; api.patch = () => text.replaceChildren(...o.words()); return api; }

  const flat = h('div', { class: 'cx-phone__flat' }, ...screens.map((s) => s.img));
  const mount = opts.client ? null : h('div', { class: 'cx-phone__mount' });
  const view = h('div', { class: 'cx-slot cx-phone__view', 'data-view': 'flat' }, ...(n ? [flat] : []), ...(mount ? [mount] : []));
  if (mount && choices.autoRotate && opts.motion !== 'off') view.dataset.sways = '';
  const stage = h('div', { class: 'cx-phone__stage' }, view);
  const track = h('div', { class: 'cx-phone__track' }, stage, h('div', { class: 'cx-phone__run' }));
  grid.append(track);
  if (opts.preview && o.blanks) stage.append(h('div', { class: 'cx-img-empty cx-phone__empty' }, o.empty));

  const urls = screens.map(() => '');
  let cur = 0, handle = null, live = false, mo = null, pinned = false, band = -1, raf = 0, geo = null, seeking = -1, seekT = 0, asked = 0;

  const buttons = n > 1 ? screens.map((s, i) => h('button', { type: 'button', class: 'cx-phone__dot', 'aria-label': s.alt ? `${name(i)}: ${s.alt}` : name(i) }, String(i + 1))) : [];
  const nav = n > 1 ? h('div', { class: 'cx-phone__nav', role: 'group', 'aria-label': ui.screens }, ...buttons) : null;
  // Every caption takes the same cell, so the tallest sets the height and nothing below moves.
  // The composer keeps the cells ready, so typing a first caption does not start the 3D phone again.
  const caps = n && (opts.preview || screens.some((s) => s.caption)) ? screens.map((s) => h('p', { class: 'cx-phone__cap' }, s.caption)) : [];
  const capBox = caps.length ? h('div', { class: 'cx-phone__caps' }, ...caps) : null;
  const anyCap = () => { if (capBox) capBox.hidden = !screens.some((s) => s.caption); };
  anyCap();
  const said = h('p', { class: 'cx-phone__said', role: 'status' });
  if (nav) view.after(nav);
  if (capBox) (nav || view).after(capBox);
  if (nav) stage.append(said);

  const siteMoves = () => { const root = el.closest('.cx-site'); return (root ? root.dataset.motion : opts.motion) !== 'off'; };
  const moves = () => !motion.reduced && siteMoves();

  function paint() {
    grid.dataset.screen = String(cur);
    screens.forEach((s, i) => {
      const on = i === cur;
      s.img.classList.toggle('is-on', on);
      if (on) s.img.removeAttribute('aria-hidden'); else s.img.setAttribute('aria-hidden', 'true');
    });
    buttons.forEach((b, i) => { if (i === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    caps.forEach((c, i) => { c.classList.toggle('is-on', i === cur); if (i === cur) c.removeAttribute('aria-hidden'); else c.setAttribute('aria-hidden', 'true'); });
    if (handle && n) handle.setLabel(describe(cur));
  }
  function toDevice(animate) {
    if (!handle || !n || !urls[cur]) return Promise.resolve(false);
    return animate && moves() ? handle.fadeTo(urls[cur], FADE_MS) : handle.setScreen(urls[cur]);
  }
  function show(i, byHand) {
    if (i < 0 || i >= n) return;
    if (i !== cur) {
      cur = i; paint();
      const mine = ++asked;
      toDevice(live).then((ok) => { if (!ok && live && mine === asked && !scope.disposed) failed(); });
    }
    if (byHand) said.textContent = [name(i), screens[i].caption || screens[i].alt].filter(Boolean).join(': ');
  }

  // ---------- following the scroll
  function measure() {
    const sc = scrollParent(el);
    const vh = Math.max(240, Math.min(sc ? sc.clientHeight : window.innerHeight, window.innerHeight));
    const root = el.closest('.cx-site'), head = root && root.querySelector(':scope > .cx-sec--header');
    const top = head && getComputedStyle(head).position === 'sticky' ? Math.round(head.getBoundingClientRect().height) : 0;
    return { sc, vh, top, room: vh - top };
  }
  function layout() {
    if (scope.disposed || !el.isConnected) return;
    geo = measure();
    let want = choices.advance === 'scroll' && n > 1 && moves();
    if (want) {
      grid.dataset.mode = 'scroll';
      grid.style.setProperty('--cx-phone-room', `${geo.room}px`);
      grid.style.setProperty('--cx-phone-top', `${geo.top}px`);
      grid.style.setProperty('--cx-phone-run', `${Math.round((n - 1) * STEP * geo.vh + 0.4 * geo.vh)}px`);
      // What stays in view must fit in it; a short window or long words leave the buttons in charge.
      const wide = getComputedStyle(text).position === 'sticky';
      if (stage.offsetHeight > geo.room + 1 || (wide && text.offsetHeight > geo.room + 1)) want = false;
    }
    if (!want) { grid.dataset.mode = 'buttons'; for (const k of ['room', 'top', 'run']) grid.style.removeProperty(`--cx-phone-${k}`); }
    grid.toggleAttribute('data-still', !moves());
    if (want) grid.dataset.chapters = String(n); else delete grid.dataset.chapters; // read by the video tool
    if (want !== pinned) { pinned = want; band = -1; }
    follow();
  }
  function progress() {
    const t = track.getBoundingClientRect(), run = t.height - stage.offsetHeight;
    const y0 = geo.sc ? geo.sc.getBoundingClientRect().top : 0;
    return run > 0 ? (y0 + geo.top - t.top) / run : 0;
  }
  function follow() {
    raf = 0;
    if (!pinned || scope.disposed) return;
    const b = screenAt(progress(), n);
    if (b === band) return;
    band = b;
    // On the way to a chosen screen the ones between are passed over.
    if (seeking >= 0) { if (b !== seeking) return; endSeek(); }
    show(b, false);
  }
  function endSeek() { seeking = -1; clearTimeout(seekT); seekT = 0; }
  function choose(i) {
    i = Math.max(0, Math.min(n - 1, i));
    show(i, true);
    if (!pinned) return;
    const t = track.getBoundingClientRect(), run = t.height - stage.offsetHeight;
    const y0 = geo.sc ? geo.sc.getBoundingClientRect().top : 0;
    const by = t.top - (y0 + geo.top) + ((i + 0.5) / n) * run;
    endSeek();
    if (screenAt(progress(), n) !== i) { seeking = i; seekT = setTimeout(() => { endSeek(); band = -1; follow(); }, 1500); }
    (geo.sc || window).scrollBy({ top: by, behavior: 'smooth' });
  }
  if (nav) {
    scope.on(nav, 'click', (e) => { const i = buttons.indexOf(e.target.closest('button')); if (i >= 0) choose(i); });
    scope.on(nav, 'keydown', (e) => {
      const i = buttons.indexOf(e.target); if (i < 0) return;
      const fwd = o.lang === 'he' ? 'ArrowLeft' : 'ArrowRight', back = o.lang === 'he' ? 'ArrowRight' : 'ArrowLeft';
      const to = e.key === fwd ? i + 1 : e.key === back ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
      if (to < 0 || to >= n) { if (e.key === fwd || e.key === back) e.preventDefault(); return; }
      e.preventDefault(); buttons[to].focus({ preventScroll: pinned }); choose(to);
    });
    const kick = () => { if (pinned && !raf) raf = requestAnimationFrame(follow); };
    scope.on(document, 'scroll', kick, { passive: true, capture: true });
    // A visitor who scrolls on their own takes over from a chosen screen's glide.
    for (const ev of ['wheel', 'touchstart']) scope.on(window, ev, () => { if (seeking >= 0) { endSeek(); band = -1; kick(); } }, { passive: true });
    scope.on(window, 'resize', layout, { passive: true });
    scope.add(motion.subscribe(layout));
    scope.add(() => { cancelAnimationFrame(raf); clearTimeout(seekT); });
    if (typeof ResizeObserver === 'function') {
      let w = -1;
      const ro = new ResizeObserver(() => { const nw = el.clientWidth; if (nw !== w) { w = nw; layout(); } });
      ro.observe(el); scope.add(() => ro.disconnect());
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => layout());
    }
    // The site's motion level can change in place in the composer.
    queueMicrotask(() => {
      if (scope.disposed) return;
      const root = el.closest('.cx-site');
      if (root) { const m = new MutationObserver(layout); m.observe(root, { attributes: true, attributeFilter: ['data-motion'] }); scope.add(() => m.disconnect()); }
      layout();
    });
  } else grid.dataset.mode = 'single';

  // ---------- the pictures, and the 3D phone over them
  const loaded = Promise.all(screens.map((s, i) => s.url().then((u) => { urls[i] = u || ''; }, () => {})));

  function setView(v) {
    view.dataset.view = v; live = v === '3d';
    if (live) flat.setAttribute('aria-hidden', 'true'); else flat.removeAttribute('aria-hidden');
  }
  function failed() {
    if (mo) { mo.disconnect(); mo = null; }
    const hd = handle; handle = null; setView('failed'); delete view.dataset.sways;
    if (hd) hd.destroy();
  }
  api.mount = mount; api.canMount = !!mount;
  api.first = () => loaded.then(() => ({ screen: urls[cur] || '', label: n ? describe(cur) : o.heading() || ui[kind], ok: !n || !!urls[cur] }));
  api.attach = (hd) => {
    handle = hd; paint();
    const check = () => {
      const eng = mount.dataset.engine;
      if (eng === 'error') { failed(); return; }
      if (eng !== 'three' || view.dataset.view !== 'flat') return;
      view.dataset.view = 'loading';
      const at = asked;
      (n ? toDevice(false) : Promise.resolve(true)).then((ok) => {
        if (scope.disposed || !handle) return;
        if (!ok && at === asked) { failed(); return; }
        handle.renderStill();
        setView('3d');
        // The other screens are fetched now, so the first change does not wait.
        for (const u of urls) if (u) { const im = new Image(); im.decoding = 'async'; im.src = u; }
      });
    };
    mo = new MutationObserver(check);
    mo.observe(mount, { attributes: true, attributeFilter: ['data-engine'] });
    scope.add(() => { if (mo) mo.disconnect(); });
    check();
  };
  api.failed = failed;
  /** Offer the 3D phone instead of starting it (reduced motion, Save-Data). */
  api.offer = (start) => {
    const b = h('button', { type: 'button', class: 'cx-phone__go' }, ui.view3d);
    const sways = 'sways' in view.dataset; delete view.dataset.sways;
    b.addEventListener('click', () => { b.remove(); if (sways) view.dataset.sways = ''; start(); });
    view.after(b);
  };
  /** New words for the same screenshots. */
  api.patch = (next) => {
    text.replaceChildren(...o.words());
    next.forEach((s, i) => {
      screens[i].alt = s.alt; screens[i].caption = s.caption;
      if (screens[i].img.tagName === 'IMG') screens[i].img.alt = s.alt;
      if (buttons[i]) buttons[i].setAttribute('aria-label', s.alt ? `${name(i)}: ${s.alt}` : name(i));
      if (caps[i]) caps[i].textContent = s.caption;
    });
    anyCap();
    if (n) paint(); else if (handle) handle.setLabel(o.heading() || ui[kind]);
    if (nav) layout();
  };
  if (n) paint();
  return api;
}
