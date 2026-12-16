// The page composer (composer.html): pick sections, reorder, edit copy (English / Hebrew)
// and component params, preview live, and export a standalone static site as a ZIP.
import { registry } from './composer/registry-lite.js';
import { SECTION_TYPES, SECTION_ORDER } from './composer/sections.js';
import { renderSection, copyOf, applyLook } from './composer/render.js';
import { DEMO_TEMPLATE, TEMPLATES, SECTION_SAMPLES } from './composer/template.js';
import { exportZip } from './composer/export.js';
import { encodeSite, decodeSite } from './composer/share.js';
import { auditSite, reportHtml, adjustmentsFrom } from './composer/audit.js';
import { VERSION } from './registry.js';
import { initControls } from './controls.js';
import { t } from './i18n.js';
import { h } from './core.js';

const STORE = 'studio-composer:v1';
const clone = (o) => JSON.parse(JSON.stringify(o));
let page;
const L = () => page.lang();
const T = (k) => t(L(), k);

function load() {
  try { const s = JSON.parse(localStorage.getItem(STORE) || 'null'); if (s && Array.isArray(s.sections)) return s; } catch { /* ignore */ }
  return clone(DEMO_TEMPLATE);
}
let site = load();
// A share link (#s=…) replaces the saved page for this visit. The fragment is cleared afterwards so a
// reload does not undo later edits; the previous saved page stays reachable through Undo (D-029).
const fromLink = await decodeSite(location.hash);
const linkState = !location.hash || /^#?$/.test(location.hash) ? null : fromLink ? 'loaded' : (/^#[sj]=/.test(location.hash) ? 'bad' : null);
const beforeLink = fromLink ? JSON.stringify(site) : null;
if (fromLink) { site = fromLink; history.replaceState(null, '', location.pathname + location.search); }
let selected = site.sections[1] ? site.sections[1].uid : (site.sections[0] && site.sections[0].uid);
let editLang = site.lang || 'en';
const parts = new Map(); // uid -> renderSection() result
let saveTimer = 0;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(site)); } catch { /* quota / private mode */ } }, 200); if (!hist.restoring) record(); }

// ------------------------------------------------------------------ undo / redo (D-028)
// Snapshots of the whole page JSON. Edits within 400 ms (typing) collapse into one step.
const HIST_MAX = 100;
const hist = { past: beforeLink ? [beforeLink] : [], future: [], cur: JSON.stringify(site), timer: 0, restoring: false };
function record() { clearTimeout(hist.timer); hist.timer = setTimeout(commitHist, 400); }
function commitHist() {
  clearTimeout(hist.timer); hist.timer = 0;
  const now = JSON.stringify(site);
  if (now === hist.cur) return;
  hist.past.push(hist.cur); if (hist.past.length > HIST_MAX) hist.past.shift();
  hist.cur = now; hist.future = []; histButtons();
}
function histButtons() { const u = $('cx-undo'), r = $('cx-redo'); if (u) u.disabled = !hist.past.length; if (r) r.disabled = !hist.future.length; }
function restore(json) {
  hist.restoring = true;
  site = JSON.parse(json); hist.cur = json;
  if (!site.sections.some((x) => x.uid === selected)) selected = site.sections[0] && site.sections[0].uid;
  editLang = site.lang || 'en';
  $('cx-lang').value = site.lang; $('cx-theme').value = site.theme; $('cx-accent').value = site.accent;
  fillMeta(); save(); rebuildPreview(); renderList(); renderEditor(); histButtons();
  hist.restoring = false;
}
// Page title and description are per page language; the site address is one value (D-038).
function fillMeta() {
  const d = site.lang === 'he' ? 'rtl' : 'ltr';
  $('cx-title').value = (site.title && site.title[site.lang]) || ''; $('cx-title').dir = d;
  $('cx-desc').value = (site.description && site.description[site.lang]) || ''; $('cx-desc').dir = d;
  $('cx-url').value = site.url || '';
}
function undo() { commitHist(); if (!hist.past.length) return false; hist.future.push(hist.cur); restore(hist.past.pop()); page.report(T('cx.undone')); return true; }
function redo() { commitHist(); if (!hist.future.length) return false; hist.past.push(hist.cur); restore(hist.future.pop()); page.report(T('cx.redone')); return true; }

const $ = (id) => document.getElementById(id);
const preview = () => $('cx-site');
const uid = () => 's' + Math.random().toString(36).slice(2, 8);
const secLabel = (s) => { const d = SECTION_TYPES[s.type]; return d ? (L() === 'he' ? d.labelHe : d.label) : s.type; };
const secTitle = (s) => { const c = copyOf(s, site.lang); return c.heading || c.brand || c.text || c.label || c.button || ''; };

// ------------------------------------------------------------------ preview
function applySiteLook() { applyLook(preview(), site, site.lang); }
function mountPart(sec, before) {
  const part = renderSection(sec, site.lang);
  parts.set(sec.uid, part);
  preview().insertBefore(part.el, before || null);
  part.el.addEventListener('click', () => { if (selected !== sec.uid) select(sec.uid, false); }, true);
  return part;
}
function rebuildPreview() {
  parts.forEach((p) => p.destroy()); parts.clear();
  preview().replaceChildren();
  applySiteLook();
  for (const s of site.sections) mountPart(s);
  markSelected();
}
function refreshSection(u, full) {
  const sec = site.sections.find((s) => s.uid === u); const old = parts.get(u);
  if (!sec) return;
  if (!full && old && old.patchCopy && old.patchCopy(sec, site.lang)) { markSelected(); return; }
  const scroller = $('cx-preview'), top = scroller.scrollTop;
  const next = old ? old.el.nextSibling : null;
  if (old) old.destroy();
  mountPart(sec, next);
  scroller.scrollTop = top;
  markSelected();
}
function reorderPreview() { for (const s of site.sections) { const p = parts.get(s.uid); if (p) preview().append(p.el); } }
function markSelected() { parts.forEach((p, u) => p.el.toggleAttribute('data-selected', u === selected)); }

// ------------------------------------------------------------------ section list
function renderList() {
  const ol = $('cx-sections'); ol.replaceChildren();
  site.sections.forEach((s, i) => {
    const li = h('li', { class: 'cx-item', 'data-sec-uid': s.uid, draggable: 'true', 'aria-current': s.uid === selected ? 'true' : false });
    const pick = h('button', { type: 'button', class: 'cx-pick', 'data-act': 'select', 'aria-pressed': String(s.uid === selected) },
      h('span', { class: 'cx-idx' }, String(i + 1).padStart(2, '0')), h('b', {}, secLabel(s)), h('small', { dir: 'auto' }, secTitle(s)));
    const up = h('button', { type: 'button', class: 'cx-mini', 'data-act': 'up', 'aria-label': `${T('cx.up')}: ${secLabel(s)}`, disabled: i === 0 }, '↑');
    const down = h('button', { type: 'button', class: 'cx-mini', 'data-act': 'down', 'aria-label': `${T('cx.down')}: ${secLabel(s)}`, disabled: i === site.sections.length - 1 }, '↓');
    const del = h('button', { type: 'button', class: 'cx-mini', 'data-act': 'remove', 'aria-label': `${T('cx.remove')}: ${secLabel(s)}` }, '✕');
    li.append(pick, h('span', { class: 'cx-tools' }, up, down, del));
    ol.append(li);
  });
}
function move(u, d) {
  const i = site.sections.findIndex((s) => s.uid === u), j = i + d;
  if (i < 0 || j < 0 || j >= site.sections.length) return;
  const [s] = site.sections.splice(i, 1); site.sections.splice(j, 0, s);
  renderList(); reorderPreview(); save();
  const btn = document.querySelector(`[data-sec-uid="${u}"] [data-act="${d < 0 ? 'up' : 'down'}"]`);
  (btn && !btn.disabled ? btn : document.querySelector(`[data-sec-uid="${u}"] [data-act=select]`)).focus();
  page.report(`${T('cx.moved')} ${j + 1}`);
}
function remove(u) {
  const i = site.sections.findIndex((s) => s.uid === u); if (i < 0) return;
  const [s] = site.sections.splice(i, 1);
  const p = parts.get(u); if (p) p.destroy(); parts.delete(u);
  if (selected === u) selected = site.sections[Math.min(i, site.sections.length - 1)]?.uid || null;
  renderList(); renderEditor(); save(); markSelected();
  page.report(`${T('cx.removed')}: ${secLabel(s)}`);
}
function add(type) {
  const def = SECTION_TYPES[type]; if (!def) return;
  const tpl = Object.values(TEMPLATES).map((t) => t.sections.find((s) => s.type === type)).find(Boolean) || SECTION_SAMPLES[type];
  const sec = tpl ? { ...clone(tpl), uid: uid() } : { uid: uid(), type, params: {}, copy: { en: {}, he: {} } };
  const at = Math.max(0, site.sections.findIndex((s) => s.uid === selected) + 1) || site.sections.length;
  site.sections.splice(at, 0, sec);
  const before = site.sections[at + 1] ? parts.get(site.sections[at + 1].uid)?.el : null;
  mountPart(sec, before);
  select(sec.uid, true); save();
  page.report(`${T('cx.added')}: ${secLabel(sec)}`);
}
function select(u, scroll) {
  selected = u; renderList(); renderEditor(); markSelected();
  const p = parts.get(u);
  if (scroll && p) p.el.scrollIntoView({ block: 'start', behavior: 'auto' });
}

// drag and drop (pointer users; the arrow buttons are the keyboard path)
let dragUid = null;
function wireList() {
  const ol = $('cx-sections');
  ol.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const u = b.closest('[data-sec-uid]').dataset.secUid;
    const a = b.dataset.act;
    if (a === 'select') select(u, true); else if (a === 'up') move(u, -1); else if (a === 'down') move(u, 1); else if (a === 'remove') remove(u);
  });
  ol.addEventListener('dragstart', (e) => { const li = e.target.closest('[data-sec-uid]'); if (!li) return; dragUid = li.dataset.secUid; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragUid); li.classList.add('is-drag'); });
  ol.addEventListener('dragend', () => { dragUid = null; ol.querySelectorAll('.is-drag,.is-over').forEach((n) => n.classList.remove('is-drag', 'is-over')); });
  ol.addEventListener('dragover', (e) => { if (!dragUid) return; e.preventDefault(); const li = e.target.closest('[data-sec-uid]'); ol.querySelectorAll('.is-over').forEach((n) => n.classList.remove('is-over')); if (li) li.classList.add('is-over'); });
  ol.addEventListener('drop', (e) => {
    e.preventDefault(); const li = e.target.closest('[data-sec-uid]'); if (!dragUid || !li) return;
    const from = site.sections.findIndex((s) => s.uid === dragUid), to = site.sections.findIndex((s) => s.uid === li.dataset.secUid);
    if (from < 0 || to < 0 || from === to) return;
    const [s] = site.sections.splice(from, 1); site.sections.splice(to, 0, s);
    renderList(); reorderPreview(); save();
  });
}

// ------------------------------------------------------------------ editor
const editTimers = new Map();
function changed(u, immediate) {
  save();
  clearTimeout(editTimers.get(u));
  if (immediate) refreshSection(u); else editTimers.set(u, setTimeout(() => { refreshSection(u); renderListTitles(); }, 260));
}
function renderListTitles() {
  for (const s of site.sections) { const sm = document.querySelector(`[data-sec-uid="${s.uid}"] small`); if (sm) sm.textContent = secTitle(s); }
}

function field(label, ctrl, id) { return h('div', { class: 'cx-field' }, h('label', { for: id }, label), ctrl); }

function copyEditor(sec) {
  const def = SECTION_TYPES[sec.type];
  const box = h('div', { class: 'cx-group' });
  const tabs = h('div', { class: 'cx-tabs', role: 'group', 'aria-label': T('cx.copyLang') },
    ...['en', 'he'].map((l) => { const b = h('button', { type: 'button', 'data-edit-lang': l, 'aria-pressed': String(editLang === l) }, l === 'en' ? 'English' : 'עברית'); b.addEventListener('click', () => { editLang = l; renderEditor(); }); return b; }));
  box.append(h('div', { class: 'cx-grouphead' }, h('h3', {}, T('cx.copy')), tabs));
  sec.copy = sec.copy || {}; sec.copy[editLang] = sec.copy[editLang] || {};
  const cur = sec.copy[editLang];
  for (const f of def.copy) {
    const id = `cx-${sec.uid}-${f.name}-${editLang}`;
    let ctrl;
    if (f.kind === 'json') {
      const err = h('span', { class: 'cx-err', hidden: true }, T('cx.badjson'));
      const ta = h('textarea', { id, rows: '6', spellcheck: 'false', dir: editLang === 'he' ? 'rtl' : 'ltr', 'data-copy': f.name, 'data-lang': editLang });
      const v = cur[f.name];
      ta.value = v === undefined ? '' : JSON.stringify(v, null, 1);
      if (v === undefined || (Array.isArray(v) && !v.length)) ta.placeholder = editLang === 'en' ? T('cx.defaultJson') : T('cx.fallbackEn');
      ta.addEventListener('input', () => {
        if (!ta.value.trim()) { delete cur[f.name]; err.hidden = true; ta.removeAttribute('aria-invalid'); changed(sec.uid); return; }
        try { const val = JSON.parse(ta.value); if (!Array.isArray(val)) throw new Error('array expected'); cur[f.name] = val; err.hidden = true; ta.removeAttribute('aria-invalid'); changed(sec.uid); }
        catch { err.hidden = false; ta.setAttribute('aria-invalid', 'true'); }
      });
      ctrl = h('span', { class: 'cx-json' }, ta, err);
    } else {
      ctrl = h(f.kind === 'textarea' ? 'textarea' : 'input', { id, dir: editLang === 'he' ? 'rtl' : 'ltr', 'data-copy': f.name, 'data-lang': editLang, ...(f.kind === 'textarea' ? { rows: '3' } : { type: 'text' }) });
      ctrl.value = typeof cur[f.name] === 'string' ? cur[f.name] : '';
      if (editLang === 'he') { const en = sec.copy.en && sec.copy.en[f.name]; if (typeof en === 'string' && en) ctrl.placeholder = en; }
      ctrl.addEventListener('input', () => { cur[f.name] = ctrl.value; changed(sec.uid); });
    }
    box.append(field(f.label, ctrl, id));
  }
  if (sec.type === 'access') {
    // The statement claims only what the quality check verified (D-036).
    const fill = h('button', { type: 'button', class: 'cx-btn', 'data-fill-adjustments': '' }, T('cx.fillAdj'));
    fill.addEventListener('click', async () => {
      const r = await runAudit({ quiet: true });
      cur.adjustments = adjustmentsFrom(r, editLang);
      renderEditor(); changed(sec.uid, true);
      page.report(`${T('cx.filledAdj')} (${cur.adjustments.length})`);
    });
    box.append(fill);
  }
  return box;
}

function paramsEditor(sec) {
  const def = SECTION_TYPES[sec.type];
  if (!def.component) return null;
  const meta = registry[def.component];
  if (!meta) return null;
  const box = h('div', { class: 'cx-group' }, h('div', { class: 'cx-grouphead' }, h('h3', {}, T('cx.params')), h('code', {}, meta.id)));
  sec.params = sec.params || {};
  const effective = { ...Object.fromEntries(meta.params.map((s) => [s.name, s.default])), ...def.toParams(copyOf(sec, site.lang), sec.params, site.lang) };
  for (const s of meta.params) {
    if (s.kind === 'function' || def.copyParams.includes(s.name) || s.kind === 'array' || s.kind === 'object') continue;
    const id = `cx-p-${sec.uid}-${s.name}`;
    const v = effective[s.name];
    let ctrl;
    const set = (val, now) => { sec.params[s.name] = val; changed(sec.uid, now); };
    if (s.kind === 'boolean') { ctrl = h('input', { id, type: 'checkbox', 'data-param': s.name }); ctrl.checked = !!v; ctrl.addEventListener('change', () => set(ctrl.checked, true)); }
    else if (s.kind === 'enum') { ctrl = h('select', { id, 'data-param': s.name }, ...s.values.map((x) => h('option', { value: x }, x))); ctrl.value = v; ctrl.addEventListener('change', () => set(ctrl.value, true)); }
    else if (s.kind === 'number') {
      const step = s.step ?? ((s.max - s.min) / 100);
      const out = h('output', { for: id }, String(v));
      const r = h('input', { id, type: 'range', min: String(s.min), max: String(s.max), step: String(step), value: String(v), 'data-param': s.name });
      r.addEventListener('input', () => { out.textContent = r.value; set(Number(r.value), false); });
      ctrl = h('span', { class: 'cx-num' }, r, out);
    } else { ctrl = h('input', { id, type: 'text', value: String(v ?? ''), dir: 'ltr', 'data-param': s.name }); ctrl.addEventListener('input', () => set(ctrl.value, false)); }
    const f = field(s.name, ctrl, id); f.title = s.description; box.append(f);
  }
  const reset = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-reset-params': '' }, T('cx.resetParams'));
  reset.addEventListener('click', () => { const tpl = Object.values(TEMPLATES).map((t) => t.sections.find((x) => x.type === sec.type)).find(Boolean); sec.params = tpl ? clone(tpl.params) : {}; renderEditor(); changed(sec.uid, true); });
  box.append(reset);
  return box;
}

function renderEditor() {
  const box = $('cx-editor'); box.replaceChildren();
  const sec = site.sections.find((s) => s.uid === selected);
  if (!sec) { box.append(h('p', { class: 'cx-muted' }, T('cx.none'))); return; }
  box.append(h('h2', { class: 'cx-edtitle' }, secLabel(sec)), copyEditor(sec));
  const pe = paramsEditor(sec); if (pe) box.append(pe);
}

// ------------------------------------------------------------------ quality check (D-035)
let lastAudit = null;
async function runAudit({ quiet = false } = {}) {
  const btn = $('cx-audit'); btn.disabled = true;
  try {
    // Sections mount their components asynchronously; check the page once they are in (or after 8 s).
    await Promise.race([Promise.all([...parts.values()].map((p) => p.ready)), new Promise((r) => setTimeout(r, 8000))]);
    lastAudit = auditSite(site, preview(), { lang: site.lang });
    renderAudit();
    if (!quiet) page.report(`${T('cx.auditDone')}: ${lastAudit.summary.fail} ${T('cx.aFail')} · ${lastAudit.summary.warn} ${T('cx.aWarn')}`);
    return lastAudit;
  } finally { btn.disabled = false; }
}
function renderAudit() {
  const out = $('cx-audit-out'); out.replaceChildren();
  if (!lastAudit) return;
  const ui = L() === 'he' ? 'he' : 'en', s = lastAudit.summary;
  out.append(h('ul', { class: 'cx-audit__sum', 'data-audit-summary': '' },
    h('li', { class: 'is-fail' }, `${s.fail} ${T('cx.aFail')}`), h('li', { class: 'is-warn' }, `${s.warn} ${T('cx.aWarn')}`),
    h('li', {}, `${s.pass} ${T('cx.aPass')}`), h('li', {}, `${s.manual} ${T('cx.aManual')}`)));
  const card = (it) => {
    const li = h('li', { class: `cx-a is-${it.status}`, 'data-audit-id': it.id }, h('b', {}, it.title[ui]), it.sc ? h('span', { class: 'sc' }, it.sc) : '');
    if (it.detail) li.append(h('p', {}, it.detail[ui]));
    if (it.found && it.found.length) li.append(h('ul', {}, ...it.found.map((f) => {
      const row = h('li', { dir: 'auto' }, f.text);
      if (f.uid && site.sections.some((x) => x.uid === f.uid)) { const go = h('button', { type: 'button', class: 'cx-btn cx-go', 'data-go': f.uid }, T('cx.go')); go.addEventListener('click', () => select(f.uid, true)); row.append(go); }
      return row;
    })));
    return li;
  };
  const group = (key, list, open) => {
    if (!list.length) return;
    const d = h('details', { 'data-audit-group': key }, h('summary', {}, `${T(key)} (${list.length})`), h('ul', { class: 'cx-a-list' }, ...list.map(card)));
    d.open = open; out.append(d);
  };
  const it = lastAudit.items;
  group('cx.aFail', it.filter((x) => x.status === 'fail'), true);
  group('cx.aWarn', it.filter((x) => x.status === 'warn'), true);
  group('cx.aPass', it.filter((x) => x.status === 'pass' && x.group !== 'engine'), false);
  group('cx.aEngine', it.filter((x) => x.group === 'engine'), false);
  group('cx.aManual', it.filter((x) => x.status === 'manual'), false);
}

// A still of each 3D hero, taken from the live preview, becomes its poster in the exported page
// (D-037). WebP where the browser can encode it, else JPEG; at most 1600 px wide.
async function heroPosters() {
  const out = {};
  for (const s of site.sections) {
    if (s.type !== 'hero3d') continue;
    const part = parts.get(s.uid);
    if (!part) continue;
    // A preview that was just rebuilt (language or theme change) may still be starting its 3D view:
    // wait for it to settle on an engine, up to 20 s on slow software GL.
    await part.ready;
    for (let t = 0; t < 200; t++) {
      const fe = part.el.querySelector('[data-fe=studio3d]');
      if (fe && ['three', 'basic', 'error'].includes(fe.dataset.engine)) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const handle = part.handle();
    if (!handle || typeof handle.snapshot !== 'function') continue;
    try {
      const png = await handle.snapshot({ scale: 1.5 });
      if (!png) continue;
      const bmp = await createImageBitmap(png), k = Math.min(1, 1600 / bmp.width);
      const cv = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)));
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close();
      let blob = await cv.convertToBlob({ type: 'image/webp', quality: 0.82 });
      if (blob.type !== 'image/webp') blob = await cv.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
      out[s.uid] = { name: `assets/poster-${s.uid}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, data: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height };
    } catch (e) { console.warn('composer: no poster for', s.uid, e); }
  }
  return out;
}
/** The export: the site, a poster per 3D hero and the quality report of this moment. */
async function buildExport() {
  const audit = await runAudit({ quiet: true });
  const posters = await heroPosters();
  const report = reportHtml(audit, { site, lang: site.lang, version: VERSION });
  const res = await exportZip(site, { lang: site.lang, posters, extra: [{ name: 'accessibility-report.html', data: report }] });
  return { ...res, audit };
}

// ------------------------------------------------------------------ site settings + export
function wireSettings() {
  const lang = $('cx-lang'), theme = $('cx-theme'), accent = $('cx-accent');
  lang.value = site.lang; theme.value = site.theme; accent.value = site.accent;
  fillMeta();
  $('cx-title').addEventListener('input', (e) => { site.title = { ...(site.title || {}), [site.lang]: e.target.value }; save(); });
  $('cx-desc').addEventListener('input', (e) => { site.description = { ...(site.description || {}), [site.lang]: e.target.value }; save(); });
  $('cx-url').addEventListener('input', (e) => { site.url = e.target.value.trim(); save(); });
  lang.addEventListener('change', () => { site.lang = lang.value; editLang = site.lang; fillMeta(); save(); rebuildPreview(); renderList(); renderEditor(); });
  theme.addEventListener('change', () => { site.theme = theme.value; save(); rebuildPreview(); });
  accent.addEventListener('input', () => { site.accent = accent.value; save(); applySiteLook(); });
  $('cx-add').addEventListener('click', () => add($('cx-add-type').value));
  $('cx-reset').addEventListener('click', () => {
    if (!confirm(T('cx.resetConfirm'))) return;
    site = clone(TEMPLATES[$('cx-template').value] || DEMO_TEMPLATE); selected = site.sections[1].uid; editLang = site.lang;
    lang.value = site.lang; theme.value = site.theme; accent.value = site.accent;
    fillMeta(); save(); rebuildPreview(); renderList(); renderEditor(); page.report(T('cx.resetDone'));
  });
  for (const b of document.querySelectorAll('[data-device]')) b.addEventListener('click', () => {
    document.querySelectorAll('[data-device]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    $('cx-frame').dataset.device = b.dataset.device;
  });
  $('cx-export').addEventListener('click', async () => {
    const btn = $('cx-export'); btn.disabled = true; page.report(T('cx.exporting'));
    try {
      const { files, zip, audit } = await buildExport();
      const blob = new Blob([zip], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: 'studio-site.zip' }); document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      const list = $('cx-files'); list.replaceChildren(...files.map((f) => h('li', {}, h('code', {}, f.name), h('span', {}, ` ${((typeof f.data === 'string' ? new TextEncoder().encode(f.data).length : f.data.length) / 1024).toFixed(1)} KB`))));
      $('cx-filesbox').hidden = false;
      $('cx-filesum').textContent = `${files.length} ${T('cx.files')} · ${(zip.length / 1024 / 1024).toFixed(2)} MB`;
      window.studioComposer.lastExport = { names: files.map((f) => f.name), bytes: zip.length };
      page.report(`${T('cx.exported')} (${files.length} ${T('cx.files')}, ${(zip.length / 1024 / 1024).toFixed(2)} MB) · ${T('cx.auditShort')}: ${audit.summary.fail} ${T('cx.aFail')}, ${audit.summary.warn} ${T('cx.aWarn')} · ${T('cx.reportIn')}`);
    } catch (e) { console.error(e); page.report(`${T('cx.exportFailed')}: ${e.message}`); }
    finally { btn.disabled = false; }
  });
  $('cx-audit').addEventListener('click', () => { runAudit(); });
  $('cx-undo').addEventListener('click', undo);
  $('cx-redo').addEventListener('click', redo);
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    // Text fields keep the browser's own undo for what is being typed.
    if (e.target.closest && e.target.closest('input[type=text], textarea, [contenteditable]')) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { if (undo()) e.preventDefault(); }
    else if ((k === 'z' && e.shiftKey) || k === 'y') { if (redo()) e.preventDefault(); }
  });
  $('cx-share').addEventListener('click', async () => {
    commitHist();
    const url = location.origin + location.pathname + '#' + await encodeSite(site);
    const box = $('cx-sharebox'), inp = $('cx-share-url');
    box.hidden = false; inp.value = url;
    let copied = false;
    try { await navigator.clipboard.writeText(url); copied = true; } catch { inp.select(); }
    page.report(T(copied ? 'cx.shareCopied' : 'cx.shareReady') + (url.length > 8000 ? ` · ${T('cx.shareLong')}` : ''));
    window.studioComposer.lastShare = url;
  });
  $('cx-json').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(site, null, 2)], { type: 'application/json' }));
    const a = h('a', { href: url, download: 'site.json' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
}
function fillAddTypes() {
  const sel = $('cx-add-type'); const v = sel.value; sel.replaceChildren(...SECTION_ORDER.map((k) => h('option', { value: k }, L() === 'he' ? SECTION_TYPES[k].labelHe : SECTION_TYPES[k].label))); if (v) sel.value = v;
}

page = initControls({ onDir: () => { fillAddTypes(); renderList(); renderEditor(); renderAudit(); }, onTheme: () => {} });
fillAddTypes(); wireSettings(); wireList(); renderList(); renderEditor(); rebuildPreview(); histButtons();
if (linkState === 'loaded') { save(); page.report(T('cx.shareLoaded')); }
else if (linkState === 'bad') page.report(T('cx.shareBad'));
window.studioComposer = { get site() { return site; }, parts, select, add, move, remove, rebuildPreview, undo, redo, flushHistory: commitHist, get history() { return { past: hist.past.length, future: hist.future.length }; }, exportZip: buildExport, audit: runAudit, get lastAudit() { return lastAudit; } };
document.documentElement.dataset.ready = 'true';
