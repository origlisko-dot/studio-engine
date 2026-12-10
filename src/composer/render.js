// Renders a composed site (from the composer or an exported site.json) into a root element.
// Each section mounts its component lazily; destroy() releases every component.
import { SECTION_TYPES } from './sections.js';
import { h } from '../core.js';

// Literal paths so an exported site only ships the modules its sections use (the exporter
// crawls component files, not this map).
const LOADERS = {
  studio3d: () => import('../components/studio3d.js'),
  story3d: () => import('../components/story3d.js'),
  type: () => import('../components/type.js'),
  compare: () => import('../components/compare.js'),
  counter: () => import('../components/counter.js'),
  marquee: () => import('../components/marquee.js'),
  magnet: () => import('../components/magnet.js'),
};

const txt = (v) => (typeof v === 'string' ? v : '');

/** Copy for a section in `lang`, falling back to English per field. */
export function copyOf(sec, lang) {
  const en = (sec.copy && sec.copy.en) || {}, cur = (sec.copy && sec.copy[lang]) || {};
  const out = { ...en };
  for (const [k, v] of Object.entries(cur)) if (v !== '' && v != null && !(Array.isArray(v) && !v.length)) out[k] = v;
  return out;
}

/**
 * Build one section. Returns immediately; the component mounts when its module has loaded.
 * @returns {{el:HTMLElement, ready:Promise<void>, destroy:()=>void, handle:()=>Object|null}}
 */
export function renderSection(sec, lang, opts = {}) {
  const def = SECTION_TYPES[sec.type];
  const el = h('section', { class: `cx-sec cx-sec--${sec.type}`, 'data-type': sec.type, 'data-uid': sec.uid || '' });
  if (!def) { el.append(h('p', {}, `Unknown section type: ${sec.type}`)); return { el, ready: Promise.resolve(), destroy() {}, handle: () => null }; }
  const c = copyOf(sec, lang);
  const inner = h('div', { class: 'cx-inner' });
  el.append(inner);
  const head = (cls = 'cx-head') => {
    const box = h('div', { class: cls });
    if (c.eyebrow) box.append(h('span', { class: 'cx-eyebrow' }, txt(c.eyebrow)));
    if (c.heading) box.append(h(sec.type === 'hero3d' ? 'h1' : 'h2', { class: 'cx-h' }, txt(c.heading)));
    if (c.body) box.append(h('p', { class: 'cx-body' }, txt(c.body)));
    return box.childNodes.length ? box : null;
  };
  let slot = null;
  switch (sec.type) {
    case 'header': {
      inner.append(h('b', { class: 'cx-brand' }, txt(c.brand)), c.note ? h('span', { class: 'cx-note' }, txt(c.note)) : '');
      if (opts.langSwitch) inner.append(opts.langSwitch);
      break;
    }
    case 'features': {
      const hd = head(); if (hd) inner.append(hd);
      const items = Array.isArray(c.items) ? c.items : [];
      inner.append(h('ul', { class: 'cx-features' }, ...items.slice(0, 6).map((it, i) => h('li', {}, h('span', { class: 'cx-num' }, String(i + 1).padStart(2, '0')), h('h3', {}, txt(it && it.title)), h('p', {}, txt(it && it.body))))));
      break;
    }
    case 'footer': inner.append(h('p', {}, txt(c.text))); break;
    case 'statement': {
      slot = h('div', { class: 'cx-slot' }); inner.append(slot);
      if (c.body) inner.append(h('p', { class: 'cx-body' }, txt(c.body)));
      break;
    }
    case 'story': {
      if (c.heading) inner.append(h('div', { class: 'cx-head' }, h('h2', { class: 'cx-h' }, txt(c.heading))));
      slot = h('div', { class: 'cx-slot' }); el.append(slot); // full-bleed, outside .cx-inner
      break;
    }
    default: {
      const hd = head(); if (hd) inner.append(hd);
      slot = h('div', { class: 'cx-slot' }); inner.append(slot);
    }
  }
  let handle = null, dead = false;
  const ready = !def.component ? Promise.resolve() : (LOADERS[def.component] ? LOADERS[def.component]() : Promise.reject(new Error('no loader')))
    .then((mod) => { if (dead) return; handle = mod.mount(slot, def.toParams(c, sec.params || {}, lang)); })
    .catch((e) => { if (!dead) { console.error(`composer: ${sec.type} failed`, e); slot.textContent = `${def.label} could not load.`; } });
  return { el, ready, handle: () => handle, destroy() { dead = true; if (handle) { handle.destroy(); handle = null; } el.remove(); } };
}

/**
 * Render a whole site into root (sets lang/dir on root). Returns a controller.
 * @param {HTMLElement} root
 * @param {{sections:Object[], lang?:string, accent?:string, theme?:string, title?:Object}} site
 * @param {{lang?:string, langSwitch?:boolean}} [opts]
 */
export function renderSite(root, site, opts = {}) {
  let lang = opts.lang || site.lang || 'en';
  let parts = [];
  function build() {
    parts.forEach((p) => p.destroy()); parts = [];
    root.replaceChildren();
    root.classList.add('cx-site');
    root.lang = lang; root.dir = lang === 'he' ? 'rtl' : 'ltr';
    root.dataset.theme = site.theme === 'light' ? 'light' : 'dark';
    if (site.accent) root.style.setProperty('--fe-accent', site.accent);
    let sw = null;
    if (opts.langSwitch && site.sections.some((s) => s.copy && s.copy.he && Object.keys(s.copy.he).length)) {
      sw = h('button', { type: 'button', class: 'cx-lang', lang: lang === 'he' ? 'en' : 'he' }, lang === 'he' ? 'English' : 'עברית');
      sw.addEventListener('click', () => { lang = lang === 'he' ? 'en' : 'he'; build(); if (opts.onLang) opts.onLang(lang); });
    }
    for (const sec of site.sections) {
      const part = renderSection(sec, lang, { langSwitch: sec.type === 'header' ? sw : null });
      parts.push(part); root.append(part.el);
    }
    const t = site.title && (site.title[lang] || site.title.en);
    if (t && opts.setTitle) document.title = t;
  }
  build();
  return {
    get parts() { return parts; },
    get lang() { return lang; },
    ready: () => Promise.all(parts.map((p) => p.ready)),
    setLang(l) { lang = l; build(); },
    rebuild: build,
    destroy() { parts.forEach((p) => p.destroy()); parts = []; root.replaceChildren(); },
  };
}
