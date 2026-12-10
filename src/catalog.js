// The component catalog (catalog.html): params table, live params editor, usage,
// live demo, Destroy/Mount and Copy ID per component.
import { components } from './registry.js';
import { initControls } from './controls.js';
import { demoParams, t } from './i18n.js';
import { h } from './core.js';

const handles = new Map();
const overrides = new Map(components.map((c) => [c.meta.key, {}]));
const timers = new Map();
let page;
const fmt = (v) => (v === null ? 'null' : typeof v === 'string' ? JSON.stringify(v) : Array.isArray(v) ? `[${v.length} items]` : String(v));
const L = () => page.lang();
const i18nEl = (tag, key, attrs = {}) => { const n = h(tag, attrs, t(L(), key)); n.dataset.i18n = key; return n; };

function usage(meta) {
  const o = overrides.get(meta.key);
  const body = Object.keys(o).length ? JSON.stringify(o, null, 2) : '{\n  // all params are optional, see the table\n}';
  return `import { mount } from './src/components/${meta.key}.js';\n\nconst handle = mount(document.querySelector('#slot'), ${body});\n\n// later, e.g. when the section is removed:\nhandle.destroy();`;
}

function effective(meta) {
  return { ...demoParams(meta.key, L(), page.report), ...overrides.get(meta.key) };
}

function mountOne(meta, mount) {
  const slot = document.querySelector(`[data-slot="${meta.key}"]`);
  handles.get(meta.key)?.destroy();
  handles.delete(meta.key);
  try { handles.set(meta.key, mount(slot, effective(meta))); }
  catch (e) { console.error(`catalog: failed to mount ${meta.id}`, e); slot.textContent = `${meta.id} failed to mount: ${e.message}`; }
  setToggleState(meta.key, true);
  const code = document.querySelector(`[data-usage="${meta.key}"]`);
  if (code) code.textContent = usage(meta);
}
function scheduleMount(meta, mount) {
  clearTimeout(timers.get(meta.key));
  timers.set(meta.key, setTimeout(() => mountOne(meta, mount), 120));
}
function setToggleState(key, on) {
  const b = document.querySelector(`[data-toggle="${key}"]`), s = document.querySelector(`[data-state="${key}"]`);
  if (!b) return;
  b.textContent = t(L(), on ? 'cat.destroy' : 'cat.mount');
  b.dataset.mounted = String(on);
  s.textContent = t(L(), on ? 'cat.mounted' : 'cat.destroyed');
}

/** One control per param, generated from meta.params. Edits remount the demo. */
function editor(meta, mount) {
  const box = h('div', { class: 'editor', 'data-editor': meta.key });
  const current = () => effective(meta);
  const set = (name, v) => { overrides.get(meta.key)[name] = v; scheduleMount(meta, mount); };
  function build() {
    box.replaceChildren();
    const cur = current();
    for (const s of meta.params) {
      const id = `ed-${meta.key}-${s.name}`;
      const label = h('label', { for: id }, h('code', {}, s.name));
      const val = cur[s.name] !== undefined ? cur[s.name] : s.default;
      let ctrl;
      if (s.kind === 'function') {
        ctrl = i18nEl('span', 'cat.callback', { class: 'muted', id });
      } else if (s.kind === 'boolean') {
        ctrl = h('input', { id, type: 'checkbox', 'data-param': s.name });
        ctrl.checked = !!val;
        ctrl.addEventListener('change', () => set(s.name, ctrl.checked));
      } else if (s.kind === 'enum') {
        ctrl = h('select', { id, 'data-param': s.name }, ...s.values.map((v) => h('option', { value: v }, v)));
        ctrl.value = val;
        ctrl.addEventListener('change', () => set(s.name, ctrl.value));
      } else if (s.kind === 'number') {
        const step = s.step ?? ((s.max - s.min) / 100);
        const out = h('output', { for: id }, String(val));
        const range = h('input', { id, type: 'range', min: String(s.min), max: String(s.max), step: String(step), value: String(val), 'data-param': s.name });
        range.addEventListener('input', () => { out.textContent = range.value; set(s.name, Number(range.value)); });
        ctrl = h('span', { class: 'num' }, range, out);
      } else if (s.kind === 'array' || s.kind === 'object') {
        const err = i18nEl('span', 'cat.badjson', { class: 'err' });
        err.hidden = true;
        const ta = h('textarea', { id, rows: '4', spellcheck: 'false', dir: 'auto', 'data-param': s.name });
        ta.value = JSON.stringify(val, null, 1);
        ta.addEventListener('input', () => {
          try { const v = JSON.parse(ta.value); if (s.kind === 'array' ? !Array.isArray(v) : (!v || typeof v !== 'object' || Array.isArray(v))) throw new Error('wrong shape'); err.hidden = true; ta.removeAttribute('aria-invalid'); set(s.name, v); }
          catch { err.hidden = false; ta.setAttribute('aria-invalid', 'true'); }
        });
        ctrl = h('span', { class: 'arr' }, ta, err);
      } else {
        ctrl = h('input', { id, type: 'text', value: String(val), dir: 'auto', 'data-param': s.name });
        ctrl.addEventListener('input', () => set(s.name, ctrl.value));
      }
      box.append(h('div', { class: 'field' }, label, ctrl));
    }
    const reset = i18nEl('button', 'cat.reset', { class: 'copy', type: 'button', 'data-reset': meta.key });
    reset.addEventListener('click', () => { overrides.set(meta.key, {}); build(); mountOne(meta, mount); });
    box.append(h('div', { class: 'field' }, reset));
  }
  build();
  return { box, build };
}

const editors = new Map();
function card({ meta, mount }) {
  const copy = i18nEl('button', 'copy', { class: 'copy', type: 'button', 'data-copy-id': meta.id });
  const toggle = h('button', { class: 'copy', type: 'button', 'data-toggle': meta.key, 'data-mounted': 'true' }, t(L(), 'cat.destroy'));
  toggle.addEventListener('click', () => {
    if (toggle.dataset.mounted === 'true') { handles.get(meta.key)?.destroy(); handles.delete(meta.key); setToggleState(meta.key, false); }
    else mountOne(meta, mount);
  });
  const facts = [['cat.tech', meta.technology], ['cat.interaction', meta.interaction], ['cat.fallback', meta.fallback], ['cat.cleanup', meta.cleanup], ['cat.limit', meta.limitation]];
  const dl = h('dl', { class: 'facts' });
  for (const [k, v] of facts) dl.append(i18nEl('dt', k), h('dd', { dir: 'ltr' }, v));
  const table = h('table', { class: 'params', dir: 'ltr' },
    h('thead', {}, h('tr', {}, ...['name', 'type', 'default', 'description'].map((c) => h('th', {}, c)))),
    h('tbody', {}, ...meta.params.map((p) => h('tr', {}, h('td', {}, h('code', {}, p.name)), h('td', {}, h('code', {}, p.type)), h('td', {}, h('code', {}, fmt(p.default))), h('td', {}, p.description)))));
  const ed = editor(meta, mount);
  editors.set(meta.key, ed);
  const details = h('details', { class: 'more' }, h('summary', {}, i18nEl('span', 'cat.params')), dl, table);
  return h('article', { class: 'tile card', id: meta.key, 'data-card': meta.key },
    h('div', { class: 'head' }, h('b', {}, h('code', { class: 'cid' }, meta.id)), h('span', { 'data-state': meta.key }, t(L(), 'cat.mounted')), h('span', { class: 'actions' }, toggle, copy)),
    h('div', { class: 'split' },
      h('div', { class: 'demo' }, meta.key === 'story3d' /* scroll-driven: give it its own scroller */ ? h('div', { class: 'storybox', 'data-fe-scroller': '', tabindex: '0' }, h('div', { class: 'slot', 'data-slot': meta.key })) : h('div', { class: 'slot', 'data-slot': meta.key })),
      h('div', { class: 'side' }, i18nEl('h3', 'cat.editor'), ed.box)),
    h('div', { class: 'body' }, details, i18nEl('h3', 'cat.usage'), h('pre', { class: 'code', dir: 'ltr' }, h('code', { 'data-usage': meta.key }, usage(meta)))));
}

page = initControls({
  onDir: () => {
    for (const c of components) { editors.get(c.meta.key)?.build(); if (handles.has(c.meta.key)) mountOne(c.meta, c.mount); else setToggleState(c.meta.key, false); }
  },
  onTheme: () => { for (const c of components) if (handles.has(c.meta.key)) mountOne(c.meta, c.mount); },
});
const jump = document.getElementById('jump');
for (const c of components) jump.append(h('a', { href: '#' + c.meta.key }, c.meta.id));
const list = document.getElementById('cards');
for (const c of components) list.append(card(c));
for (const c of components) mountOne(c.meta, c.mount);
window.studioCatalog = { handles, overrides };
document.documentElement.dataset.ready = 'true';
