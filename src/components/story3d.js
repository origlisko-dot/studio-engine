// form/story3d — cinematic scroll-driven 3D. A tall section with a sticky studio stage
// (the same vendored Three.js renderer as form/studio3d): scrolling moves the camera along a
// keyframed path through chapters, and each chapter can change the lighting preset, the
// material, the exploded/assembled state and the text overlay. Built on src/core/timeline.js.
//
// Reduced motion: no scrubbing. Each chapter is rendered once to a still image and the
// chapters are shown as a plain vertical list (image + text). Without Three.js / WebGL 2 the
// same list is shown without images. See docs/decisions.md D-024..D-026.
//
// v0.19 (D-060): with `film`, the stage shows a film rendered in Blender instead (src/render/film.js):
// the scroll picks its frame, on a 2D canvas, and no Three.js is loaded. Its chapter frames are the
// stills under reduced motion, and with Save-Data on, since a film weighs megabytes.
import { createComponent, createRenderLoop, createScope, motion, coarsePointer, h } from '../core.js';
import { createTimeline, linkScroll, scrollParent } from '../core/timeline.js';
import { loadFilm, createFilmPlayer, frameAt, frameUrl } from '../render/film.js';

const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render/i; // same list as studio3d

/**
 * @typedef {Object} Story3dChapter
 * @property {string} [eyebrow]   Small label above the title.
 * @property {string} title
 * @property {string} [body]
 * @property {string} [lighting]  'softbox' | 'threepoint' | 'rim' | 'gallery' | 'noir' | 'sunset' | 'room'
 * @property {string} [material]  studio3d material preset
 * @property {number} [explode]   0 assembled … 1 apart
 * @property {{az?:number, el?:number, dist?:number, ty?:number}} [camera]  az/el in degrees, dist × framing distance, ty target offset
 * @property {string} [ease]      easing (timeline name) of the move INTO this chapter
 */

/**
 * @typedef {Object} Story3dParams
 * @property {string} label           Accessible name of the 3D stage.
 * @property {Story3dChapter[]} chapters  Chapters in scroll order (at least 1).
 * @property {string} shape           Procedural product: 'cylinder' | 'bottle' | 'vase' | 'capsule' | 'torus' | 'knot' | 'sphere'.
 * @property {string} color           Hex colour for the material ('' = preset colour).
 * @property {number} chapterLength   Scroll length per chapter in viewport heights.
 * @property {number} smoothing       Seconds the camera takes to catch up with the scroll (0 = locked to scroll).
 * @property {string} quality         'auto' | 'low' | 'medium' | 'high'.
 * @property {number} maxPixelRatio   Cap for devicePixelRatio.
 * @property {boolean} showRail       Chapter dots (buttons that scroll to a chapter).
 * @property {string} sampleLabel     Badge shown on the stage; keep it while the copy is sample copy ('' hides it).
 * @property {Object} ui              UI strings: loading, nav, chapter, still.
 * @property {string} engine          'auto' | 'text' — 'text' skips WebGL and shows the chapter list.
 * @property {string} film            Folder of a film rendered in Blender (tools/blender/build_film.py); '' = the live 3D view.
 * @property {Function} onChapter     Called with (index, chapter) when the active chapter changes.
 */

const SHAPES = ['cylinder', 'bottle', 'vase', 'capsule', 'torus', 'knot', 'sphere'];
const DEG = Math.PI / 180;

export const UI_DEFAULT = { loading: 'Loading the 3D story…', nav: 'Chapters', chapter: 'Chapter {n}', still: 'Still of chapter {n}: {title}', rendering: 'Rendering chapter stills…' };

export const SAMPLE_CHAPTERS = [
  { eyebrow: '01 / Form', title: 'One object, every angle', body: 'Sample copy: scroll to move the camera around the product. Replace this text with your own.', lighting: 'softbox', material: 'carpaint', explode: 0, camera: { az: 34, el: 12, dist: 1.0, ty: 0 } },
  { eyebrow: '02 / Material', title: 'Light that shows the surface', body: 'Sample copy: each chapter can switch the lighting preset and the material.', lighting: 'rim', material: 'metal', explode: 0, camera: { az: -28, el: 6, dist: 0.85, ty: 0.08 }, ease: 'inOutCubic' },
  { eyebrow: '03 / Build', title: 'Taken apart', body: 'Sample copy: the exploded view separates the parts so the build can be explained.', lighting: 'threepoint', material: 'ceramic', explode: 1, camera: { az: 62, el: 16, dist: 1.6, ty: 0.2 }, ease: 'inOutQuart' },
  { eyebrow: '04 / Detail', title: 'Close on the details', body: 'Sample copy: the camera can end on any detail you want to sell.', lighting: 'sunset', material: 'iridescent', explode: 0.35, camera: { az: 120, el: 22, dist: 0.72, ty: 0.34 }, ease: 'expressive' },
  { eyebrow: '05 / Ready', title: 'Back together', body: 'Sample copy: finish on the assembled product and your call to action.', lighting: 'softbox', material: 'carpaint', explode: 0, camera: { az: -24, el: 8, dist: 1.12, ty: 0 }, ease: 'spring' },
];

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/story3d',
  key: 'story3d',
  rootClass: 'fe-story3d',
  technology: 'Scroll-linked timeline (src/core/timeline.js) driving the vendored Three.js studio stage: keyframed spherical camera path, exploded parts, per-chapter lighting (cached PMREM environments) and materials. Or (film) a frame sequence rendered in Blender, drawn on a 2D canvas (src/render/film.js)',
  interaction: 'Page (or container) scroll scrubs the camera (or the film) through chapters with optional inertia; chapter dots jump to a chapter; text overlays cross-fade per chapter',
  fallback: 'Reduced motion → one still per chapter in a vertical list (a film: its chapter frames, also with Save-Data on); no Three.js / WebGL 2, a film that does not load, or engine:"text" → the same list without images',
  cleanup: 'Scroll/resize listeners, render loop, IntersectionObserver, ResizeObserver, motion subscription, still-image object URLs; disposes every GPU resource and the WebGL context; a film: aborts its manifest request and pending frames, and empties its canvas',
  limitation: 'Lighting and material switch at the chapter midpoint (they are not blended); exploded view moves only multi-part shapes (cylinder, bottle); live stills are rendered on the client, so reduced-motion users still download Three.js. A film is fixed when rendered (shape, colour, light and camera), weighs megabytes, and shows the nearest loaded frame until each one arrives',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: '3D product story', description: 'Accessible name of the 3D stage.' },
    { name: 'chapters', kind: 'array', type: 'Story3dChapter[]', default: SAMPLE_CHAPTERS, description: 'Chapters: {eyebrow, title, body, lighting, material, explode, camera:{az,el,dist,ty}, ease}. Angles in degrees.' },
    { name: 'shape', kind: 'enum', type: SHAPES.map((s) => `'${s}'`).join(' | '), values: SHAPES, default: 'cylinder', description: 'Procedural product.' },
    { name: 'color', kind: 'string', type: 'string', default: '', description: "Hex colour (#rrggbb) for the materials. Empty = each preset's colour." },
    { name: 'chapterLength', kind: 'number', type: 'number', default: 1, min: 0.5, max: 3, step: 0.1, description: 'Scroll distance per chapter, in viewport heights.' },
    { name: 'smoothing', kind: 'number', type: 'number', default: 0.14, min: 0, max: 0.6, step: 0.02, description: 'Camera inertia in seconds (0 = locked to the scrollbar).' },
    { name: 'quality', kind: 'enum', type: "'auto' | 'low' | 'medium' | 'high'", values: ['auto', 'low', 'medium', 'high'], default: 'auto', description: 'Render tier. auto = low on software GL (SwiftShader, llvmpipe), medium on touch / narrow screens, high otherwise, stepping down after sustained slow frames.' },
    { name: 'maxPixelRatio', kind: 'number', type: 'number', default: 1.75, min: 0.5, max: 3, step: 0.25, description: 'Cap for devicePixelRatio.' },
    { name: 'showRail', kind: 'boolean', type: 'boolean', default: true, description: 'Show chapter dots that scroll to each chapter.' },
    { name: 'sampleLabel', kind: 'string', type: 'string', default: 'Sample copy', description: "Badge on the stage. Keep it while the chapters hold sample text; '' hides it." },
    { name: 'ui', kind: 'object', type: 'object', default: {}, description: 'UI strings merged over the English defaults (loading, nav, chapter, still, rendering).' },
    { name: 'engine', kind: 'enum', type: "'auto' | 'text'", values: ['auto', 'text'], default: 'auto', description: "'text' skips WebGL and shows the chapter list (also the automatic fallback)." },
    { name: 'film', kind: 'string', type: 'string', default: '', description: "Folder of a film rendered in Blender (tools/blender/build_film.py), e.g. 'assets/films/cylinder/'. '' = the live 3D view. A film replaces it: shape, color, quality and each chapter's lighting, material, explode and camera do not apply." },
    { name: 'onChapter', kind: 'function', type: '(index, chapter) => void', default: null, description: 'Called when the active chapter changes.' },
  ],
};

const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const saveData = () => !!(typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData);

function normaliseChapters(list) {
  const src = Array.isArray(list) && list.length ? list : SAMPLE_CHAPTERS;
  return src.map((c, i) => {
    c = c && typeof c === 'object' ? c : {};
    const cam = c.camera && typeof c.camera === 'object' ? c.camera : {};
    return {
      eyebrow: String(c.eyebrow ?? ''), title: String(c.title ?? `Chapter ${i + 1}`), body: String(c.body ?? ''),
      lighting: c.lighting || 'softbox', material: c.material || 'carpaint', explode: num(c.explode, 0), ease: c.ease || 'inOutCubic',
      camera: { az: num(cam.az, 30 + i * 40), el: num(cam.el, 12), dist: num(cam.dist, 1), ty: num(cam.ty, 0) },
    };
  });
}

/** Build the camera / explode timeline: chapter i sits at time i. */
export function chapterTimeline(chapters) {
  const tl = createTimeline({ duration: Math.max(0, chapters.length - 1) });
  const key = (f) => chapters.map((c, i) => ({ t: i, v: f(c), ease: c.ease }));
  // unwrap azimuth so consecutive chapters take the short way round
  let prev = null;
  const az = chapters.map((c) => { let a = c.camera.az; if (prev !== null) { while (a - prev > 180) a -= 360; while (a - prev < -180) a += 360; } prev = a; return a; });
  tl.track('az', chapters.map((c, i) => ({ t: i, v: az[i], ease: c.ease })));
  tl.track('el', key((c) => c.camera.el)).track('dist', key((c) => c.camera.dist)).track('ty', key((c) => c.camera.ty)).track('explode', key((c) => c.explode));
  return tl;
}

/**
 * @param {HTMLElement} el
 * @param {Partial<Story3dParams>} [params]
 * @returns {import('../core.js').ComponentHandle & {chapter:()=>number, progress:()=>number, goTo:(i:number)=>void, info:()=>Object}}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const ui = { ...UI_DEFAULT, ...(p.ui || {}) };
    const chapters = normaliseChapters(p.chapters);
    const N = chapters.length;
    const tl = chapterTimeline(chapters);
    let mode = null, inner = null, active = -1, stage = null, link = null, loop = null, player = null;
    let progress = 0;
    el.dataset.chapters = String(N);

    const setActive = (i, cards, dots) => {
      if (i === active) return;
      active = i; el.dataset.chapter = String(i);
      cards && cards.forEach((c, k) => c.toggleAttribute('data-active', k === i));
      dots && dots.forEach((d, k) => { if (k === i) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current'); });
      if (p.onChapter) try { p.onChapter(i, chapters[i]); } catch (e) { console.error(e); }
    };

    function chapterCard(c, i, tag = 'article') {
      return h(tag, { class: 'fe-story3d__card', 'data-index': String(i) },
        c.eyebrow ? h('span', { class: 'fe-story3d__eyebrow' }, c.eyebrow) : '',
        h('h3', { class: 'fe-story3d__title' }, c.title),
        c.body ? h('p', { class: 'fe-story3d__body' }, c.body) : '');
    }

    // ------------------------------------------------------------------ list mode (reduced / fallback)
    function buildList(s, reason, withStills) {
      el.classList.add('is-static'); el.dataset.mode = withStills ? 'stills' : 'text';
      if (reason) el.dataset.fallbackReason = reason; else delete el.dataset.fallbackReason;
      el.style.removeProperty('height');
      const list = h('ol', { class: 'fe-story3d__list', 'aria-label': p.label });
      const figs = chapters.map((c, i) => {
        const media = h('div', { class: 'fe-story3d__still' });
        const li = h('li', { class: 'fe-story3d__item' }, media, chapterCard(c, i, 'div'));
        list.append(li);
        return media;
      });
      const badge = p.sampleLabel ? h('span', { class: 'fe-story3d__badge' }, p.sampleLabel) : '';
      el.append(...(badge ? [badge] : []), list);
      setActive(0);
      if (!withStills) { el.dataset.engine = reason === 'engine=text' ? 'text' : 'none'; return; }
      if (p.film) {
        // A film's stills are its chapter frames: plain images that load as they come near, and no 3D code.
        el.dataset.engine = 'film';
        const ac = new AbortController();
        s.add(() => ac.abort());
        loadFilm(p.film, { signal: ac.signal }).then((film) => {
          if (s.disposed) return;
          const set = film.sets.wide ? 'wide' : 'tall', size = film.sets[set];
          figs.forEach((fig, i) => {
            fig.style.aspectRatio = `${size.w} / ${size.h}`;
            fig.append(h('img', { src: frameUrl(film, set, Math.round(frameAt(film, i, N))), alt: fmt(ui.still, { n: i + 1, title: chapters[i].title }), width: String(size.w), height: String(size.h), loading: 'lazy', decoding: 'async' }));
          });
          el.dataset.stills = String(N);
        }).catch(() => { if (!s.disposed) { el.dataset.engine = 'none'; el.dataset.mode = 'text'; el.dataset.fallbackReason = 'film-unavailable'; } });
        return;
      }
      // Render one still per chapter, then release the GPU.
      const status = h('p', { class: 'fe-story3d__status', role: 'status' }, ui.rendering);
      el.prepend(status);
      const urls = [];
      s.add(() => urls.forEach((u) => URL.revokeObjectURL(u)));
      // Stills are rendered lazily: only once the list comes near the viewport, and with idle gaps
      // between chapters, so a reduced-motion page stays responsive on slow (software GL) machines.
      const start = () => import('../render/stage.js').then(async (mod) => {
        if (s.disposed) return;
        const box = h('div', { class: 'fe-story3d__offscreen', 'aria-hidden': 'true' });
        el.append(box);
        let st;
        try { st = mod.createStage(box, { enableZoom: false, cacheEnv: true }); }
        catch { box.remove(); status.remove(); el.dataset.engine = 'none'; el.dataset.fallbackReason = 'webgl2-unavailable'; return; }
        s.add(() => { if (st) { st.dispose(); st = null; } box.remove(); });
        el.dataset.engine = 'three';
        const w = Math.min(800, Math.max(320, Math.round(el.getBoundingClientRect().width) || 640)), hh = Math.round(w * 0.62);
        st.setBackground(bgOf()); st.setTone('agx', 1); st.setEffects({ ao: true, bloom: true, dof: false, vignette: true, contact: true });
        st.resize(w, hh, true); st.setTier(SOFTWARE_GL.test(st.info().gpu) ? 'low' : 'medium'); st.setShape(p.shape);
        for (let i = 0; i < N && !s.disposed && st; i++) {
          const c = chapters[i];
          st.setMaterial(c.material, p.color); st.setLighting(c.lighting); st.setExplode(c.explode);
          st.setOrbit({ az: c.camera.az * DEG, el: c.camera.el * DEG, dist: c.camera.dist, ty: c.camera.ty });
          const blob = await st.snapshot({ scale: 1, samples: 4, yieldBetween: true });
          if (s.disposed || !blob) return;
          const url = URL.createObjectURL(blob); urls.push(url);
          figs[i].append(h('img', { src: url, alt: fmt(ui.still, { n: i + 1, title: c.title }), width: String(w), height: String(hh), decoding: 'async' }));
          await new Promise((r) => setTimeout(r, 60)); // let the page breathe between stills (input, paint)
        }
        if (st) { st.dispose(); st = null; }
        box.remove(); status.remove();
        el.dataset.stills = String(urls.length);
      }).catch(() => { if (!s.disposed) { status.remove(); el.dataset.engine = 'none'; el.dataset.fallbackReason = 'three-unavailable'; } });
      if (typeof IntersectionObserver === 'undefined') start();
      else {
        const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '300px 0px' });
        io.observe(el); s.add(() => io.disconnect());
      }
    }

    const bgOf = () => (getComputedStyle(el).getPropertyValue('--fe-story-bg') || '').trim() || '#1b1d1c';

    // ------------------------------------------------------------------ scroll mode
    function buildScroll(s) {
      el.classList.remove('is-static'); el.dataset.mode = 'scroll';
      const sticky = h('div', { class: 'fe-story3d__sticky' });
      const stageBox = h('div', { class: 'fe-story3d__stage', role: 'img', 'aria-label': p.label });
      const poster = h('div', { class: 'fe-story3d__poster', role: 'status' }, h('span', {}, ui.loading));
      const bar = h('div', { class: 'fe-story3d__progress', 'aria-hidden': 'true' }, h('i'));
      const copy = h('div', { class: 'fe-story3d__copy' });
      const cards = chapters.map((c, i) => { const a = chapterCard(c, i); copy.append(a); return a; });
      const rail = h('nav', { class: 'fe-story3d__rail', 'aria-label': ui.nav });
      const dots = chapters.map((c, i) => { const b = h('button', { type: 'button', class: 'fe-story3d__dot', 'aria-label': `${fmt(ui.chapter, { n: i + 1 })}: ${c.title}` }); rail.append(b); return b; });
      const badge = p.sampleLabel ? h('span', { class: 'fe-story3d__badge' }, p.sampleLabel) : '';
      sticky.append(stageBox, poster, bar, copy, ...(p.showRail && N > 1 ? [rail] : []), ...(badge ? [badge] : []));
      el.append(sticky);

      // Size the scroll track from the scroller's viewport (window or a scrolling container).
      let vh = 0;
      function layout() {
        const sc = scrollParent(el);
        // A scroller can't usefully be taller than the window; the cap also stops a feedback loop
        // when the scroller's height depends on its content (this section sizes itself from it).
        const nvh = Math.max(240, Math.min(sc ? sc.clientHeight : window.innerHeight, window.innerHeight));
        if (nvh === vh) return false;
        vh = nvh;
        el.style.setProperty('--fe-story-vh', vh + 'px');
        el.style.height = Math.round(vh * (1 + (N - 1) * p.chapterLength)) + 'px';
        return true;
      }
      layout();

      // Wide frames: copy sits at the inline start, so the product slides to the other side.
      // Narrow frames: copy sits at the bottom, so the product slides up.
      const frameShift = () => {
        const b = stageBox.getBoundingClientRect();
        if (b.width >= 860) return { sx: (getComputedStyle(el).direction === 'rtl' ? -1 : 1) * 0.36, sy: 0 };
        return { sx: 0, sy: b.height > b.width ? 0.26 : 0.12 };
      };
      const apply = (v, t) => {
        progress = N > 1 ? t / (N - 1) : 0;
        bar.firstChild.style.transform = `scaleX(${progress.toFixed(4)})`;
        cards.forEach((c, i) => {
          const d = t - i, o = Math.max(0, 1 - Math.abs(d) * 2.2);
          c.style.opacity = o.toFixed(3); c.style.transform = `translate3d(0, ${(-d * 36).toFixed(1)}px, 0)`;
          c.style.visibility = o > 0.01 ? 'visible' : 'hidden';
        });
        const i = Math.max(0, Math.min(N - 1, Math.round(t)));
        setActive(i, cards, dots);
        el.dataset.progress = progress.toFixed(3);
        if (stage) {
          const c = chapters[i];
          if (stage._light !== c.lighting) { stage._light = c.lighting; stage.setLighting(c.lighting); }
          if (stage._mat !== c.material) { stage._mat = c.material; stage.setMaterial(c.material, p.color); }
          stage.setExplode(v.explode);
          stage.setOrbit({ az: v.az * DEG, el: v.el * DEG, dist: v.dist, ty: v.ty, ...frameShift() });
          if (loop) loop.invalidate();
        }
        if (player) player.seek(frameAt(player.film, t, N));
      };
      // A film's frame is centred on its product. Where the copy is a column at the inline start (wide
      // screens), the frame moves to the middle of the space beside it; elsewhere it stays centred.
      const besideCopy = () => {
        const b = stageBox.getBoundingClientRect(), c = copy.getBoundingClientRect();
        if (!b.width || c.height < b.height * 0.9 || c.width > b.width * 0.6) return { x: 0, y: 0 };
        const mid = getComputedStyle(el).direction === 'rtl' ? (c.left - b.left) / 2 : c.right - b.left + (b.right - c.right) / 2;
        return { x: Math.round(mid - b.width / 2), y: 0 };
      };
      link = linkScroll(tl, el, { onUpdate: apply, smoothing: p.smoothing }, s);

      s.on(rail, 'click', (e) => {
        const k = dots.indexOf(e.target.closest('.fe-story3d__dot')); if (k < 0) return;
        goTo(k);
      });

      const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
        layout(); link.refresh();
        if (stage) { const b = stageBox.getBoundingClientRect(); if (stage.resize(Math.round(b.width), Math.round(b.height))) { const t = link.progress * Math.max(0, N - 1); apply(tl.sample(t), t); } }
        if (player) player.resize();
      }) : null;
      if (ro) { ro.observe(el.parentElement || el); ro.observe(stageBox); s.add(() => ro.disconnect()); }

      if (p.film) {
        el.dataset.engine = 'film';
        const ac = new AbortController();
        s.add(() => ac.abort());
        const failed = () => { if (!s.disposed) { s.dispose(); inner = null; rebuild('film-unavailable'); } };
        loadFilm(p.film, { signal: ac.signal }).then((film) => {
          if (s.disposed) return;
          player = createFilmPlayer(stageBox, film, {
            maxDpr: p.maxPixelRatio, place: besideCopy,
            onSet: (name) => { el.dataset.filmSet = name; },
            onDraw: (f) => { poster.hidden = true; el.dataset.filmFrame = String(f); },
          });
          s.add(() => { if (player) { player.dispose(); player = null; } });
          // No chapter frame loaded: the film is missing or broken, so the chapters are shown as text.
          player.ready.then((n) => { if (!n) failed(); });
          const t = link.progress * Math.max(0, N - 1);
          active = -1; apply(tl.sample(t), t);
        }).catch(failed);
        return;
      }

      import('../render/stage.js').then((mod) => {
        if (s.disposed) return;
        try { stage = mod.createStage(stageBox, { enableZoom: false, cacheEnv: true }); }
        catch { s.dispose(); inner = null; rebuild('webgl2-unavailable'); return; }
        s.add(() => { if (stage) { stage.dispose(); stage = null; } });
        stage.controls.enabled = false;
        stage.canvas.removeAttribute('tabindex');
        s.on(stage.canvas, 'webglcontextlost', (e) => { e.preventDefault(); s.dispose(); inner = null; rebuild('context-lost'); });
        el.dataset.engine = 'three';
        let tier = p.quality === 'auto' ? (coarsePointer() || el.getBoundingClientRect().width < 700 ? 'medium' : 'high') : p.quality;
        stage.setMaxDpr(p.maxPixelRatio); stage.setBackground(bgOf()); stage.setTone('agx', 1);
        stage.setEffects({ ao: true, bloom: true, dof: false, vignette: true, contact: true });
        const b = stageBox.getBoundingClientRect();
        stage.resize(Math.round(b.width) || 640, Math.round(b.height) || 480, true);
        // Software GL (SwiftShader, llvmpipe, …) cannot scrub high-tier post-processing: on CI it blocked
        // the page for 30 s+ per frame. Same rule as studio3d: auto starts at low there.
        if (p.quality === 'auto' && SOFTWARE_GL.test(stage.info().gpu)) { tier = 'low'; el.dataset.qualityReason = 'software-gl'; }
        stage.setTier(tier); el.dataset.tier = tier;
        stage.setShape(p.shape);
        const t = link.progress * Math.max(0, N - 1);
        active = -1; apply(tl.sample(t), t);
        let slow = 0, lastStep = 0, lastDraw = 0, wasCatching = false;
        loop = createRenderLoop(el, {
          draw: (now, dt) => {
            if (!stage) return;
            stage.frame(dt); poster.hidden = true;
            if (p.quality === 'auto' && link.catching) {
              // Weighted by how slow: a 45–120 ms frame adds 1, a frame over 120 ms adds 4. Scroll stories
              // draw few frames (only while catching up), so waiting for 20 slow frames never triggered.
              // stage.frameMs is CPU submit time only; a GPU-bound device shows up as a long gap
              // between consecutive frames of one scrub, so use whichever is larger.
              const gap = wasCatching && lastDraw && now - lastDraw < 2000 ? now - lastDraw : 0; // >2 s: the loop was paused
              const fm = Math.max(stage.frameMs, gap);
              slow = fm > 120 ? slow + 4 : fm > 45 ? slow + 1 : Math.max(0, slow - 1);
              if (slow >= 10 && tier !== 'low' && now - lastStep > 1500) { tier = tier === 'high' ? 'medium' : 'low'; stage.setTier(tier); el.dataset.tier = tier; el.dataset.qualityReason = 'slow-frames'; slow = 0; lastStep = now; }
            }
            lastDraw = now; wasCatching = link.catching;
          },
          animating: () => !!link && link.catching,
        }, s);
      }).catch(() => { if (!s.disposed) { s.dispose(); inner = null; rebuild('three-unavailable'); } });
    }

    function goTo(i) {
      i = Math.max(0, Math.min(N - 1, i));
      const sc = scrollParent(el);
      const r = el.getBoundingClientRect(), vh = Math.min(sc ? sc.clientHeight : window.innerHeight, window.innerHeight);
      const range = Math.max(0, r.height - vh), frac = N > 1 ? i / (N - 1) : 0;
      const top0 = sc ? sc.getBoundingClientRect().top : 0;
      const delta = r.top - top0 + range * frac;
      const behavior = motion.reduced ? 'auto' : 'smooth';
      if (mode !== 'scroll') { const item = el.querySelectorAll('.fe-story3d__item')[i]; if (item) item.scrollIntoView({ behavior, block: 'start' }); return; }
      if (sc) sc.scrollBy({ top: delta, behavior }); else window.scrollBy({ top: delta, behavior });
    }

    function rebuild(reason) {
      if (inner) inner.dispose();
      [...el.childNodes].forEach((n) => n.remove());
      ['engine', 'mode', 'tier', 'stills', 'progress', 'qualityReason', 'filmSet', 'filmFrame', 'stillReason'].forEach((k) => delete el.dataset[k]);
      stage = null; link = null; loop = null; player = null; active = -1; progress = 0;
      inner = createScope();
      if (p.engine === 'text') { mode = 'list'; buildList(inner, 'engine=text', false); return; }
      if (reason) { mode = 'list'; buildList(inner, reason, false); return; }
      if (motion.reduced) { mode = 'list'; buildList(inner, null, true); return; }
      // A film weighs megabytes: when the visitor asks to save data, its chapter frames are shown instead.
      if (p.film && saveData()) { mode = 'list'; el.dataset.stillReason = 'save-data'; buildList(inner, null, true); return; }
      mode = 'scroll'; buildScroll(inner);
    }
    scope.add(() => { if (inner) inner.dispose(); inner = null; });
    scope.add(motion.subscribe(() => { if (!el.dataset.fallbackReason || el.dataset.fallbackReason === 'engine=text') rebuild(); }));
    rebuild();

    return {
      chapter: () => active,
      progress: () => progress,
      goTo,
      info: () => ({ mode, engine: el.dataset.engine, chapters: N, chapter: active, progress, stage: stage ? stage.info() : null, film: player ? player.info() : null }),
    };
  });
}
