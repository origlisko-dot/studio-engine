// The component catalog (catalog.html): params, usage, live demo and copy-ID per component.
import { components } from './registry.js';
import { initControls } from './controls.js';
import { demoParams, t } from './i18n.js';
import { h } from './core.js';

const handles = new Map();
let page;
const fmt = (v) => (v === null ? 'null' : typeof v === 'string' ? JSON.stringify(v) : Array.isArray(v) ? `[${v.length} items]` : String(v));

function usage(meta) {
  return `import { mount } from './src/components/${meta.key}.js';\n\nconst handle = mount(document.querySelector('#slot'), {\n  // see the params table\n});\n\n// later, e.g. when the page section is removed:\nhandle.destroy();`;
}

function mountOne(meta, mount, lang) {
  const slot = document.querySelector(`[data-slot="${meta.key}"]`);
  handles.get(meta.key)?.destroy();
  try { handles.set(meta.key, mount(slot, demoParams(meta.key, lang, page.report))); }
  catch (e) { console.error(`catalog: failed to mount ${meta.id}`, e); slot.textContent = `${meta.id} failed to mount: ${e.message}`; }
  setToggleState(meta.key, true);
}
function setToggleState(key, on) {
  const b = document.querySelector(`[data-toggle="${key}"]`), s = document.querySelector(`[data-state="${key}"]`);
  if (!b) return;
  const l = page.lang();
  b.textContent = t(l, on ? 'cat.destroy' : 'cat.mount');
  b.dataset.mounted = String(on);
  s.textContent = t(l, on ? 'cat.mounted' : 'cat.destroyed');
}

function card({ meta, mount }) {
  const l = () => page.lang();
  const copy = h('button', { class: 'copy', type: 'button', 'data-copy-id': meta.id }, t(l(), 'copy'));
  copy.dataset.i18n = 'copy';
  const toggle = h('button', { class: 'copy', type: 'button', 'data-toggle': meta.key, 'data-mounted': 'true' }, t(l(), 'cat.destroy'));
  toggle.addEventListener('click', () => {
    if (toggle.dataset.mounted === 'true') { handles.get(meta.key)?.destroy(); handles.delete(meta.key); setToggleState(meta.key, false); }
    else mountOne(meta, mount, l());
  });
  const facts = [['cat.tech', meta.technology], ['cat.interaction', meta.interaction], ['cat.fallback', meta.fallback], ['cat.cleanup', meta.cleanup], ['cat.limit', meta.limitation]];
  const dl = h('dl', { class: 'facts' });
  for (const [k, v] of facts) { const dt = h('dt', {}, t(l(), k)); dt.dataset.i18n = k; dl.append(dt, h('dd', { dir: 'ltr' }, v)); }
  const table = h('table', { class: 'params', dir: 'ltr' },
    h('thead', {}, h('tr', {}, ...['name', 'type', 'default', 'description'].map((c) => h('th', {}, c)))),
    h('tbody', {}, ...meta.params.map((p) => h('tr', {}, h('td', {}, h('code', {}, p.name)), h('td', {}, h('code', {}, p.type)), h('td', {}, h('code', {}, fmt(p.default))), h('td', {}, p.description)))));
  const hCat = h('h3', {}, t(l(), 'cat.params')); hCat.dataset.i18n = 'cat.params';
  const hUse = h('h3', {}, t(l(), 'cat.usage')); hUse.dataset.i18n = 'cat.usage';
  return h('article', { class: 'tile card', id: meta.key, 'data-card': meta.key },
    h('div', { class: 'head' }, h('b', {}, h('code', { class: 'cid' }, meta.id)), h('span', { 'data-state': meta.key }, t(l(), 'cat.mounted')), h('span', { class: 'actions' }, toggle, copy)),
    h('div', { class: 'demo' }, h('div', { class: 'slot', 'data-slot': meta.key })),
    h('div', { class: 'body' }, dl, hCat, table, hUse, h('pre', { class: 'code', dir: 'ltr' }, h('code', {}, usage(meta)))));
}

page = initControls({
  onDir: (lang) => {
    for (const c of components) if (handles.has(c.meta.key)) mountOne(c.meta, c.mount, lang);
    for (const c of components) setToggleState(c.meta.key, handles.has(c.meta.key));
  },
});
const list = document.getElementById('cards');
for (const c of components) list.append(card(c));
for (const c of components) mountOne(c.meta, c.mount, page.lang());
window.studioCatalog = { handles };
document.documentElement.dataset.ready = 'true';
