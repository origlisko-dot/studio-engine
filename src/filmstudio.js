// The film studio page (films.html, v0.26, D-070): choose a product, set its camera chapter by chapter, and
// render a scroll film that the composer's 3D stories can play. Opened from a story with
// ?for=<section id>&chapters=<n>, it offers to put the finished film in that story. &edit=<film id> opens a
// kept film for editing (D-073).
import { h, motion } from './core.js';
import { initControls } from './controls.js';
import { WORDS } from './filmstudio/strings.js';
import { SHAPES, PARTS, MATERIALS, LIGHTINGS, MIN_CHAPTERS, MAX_CHAPTERS, RANGES, GAIN, QUALITIES, MOVES, cleanShot, cleanRecipe, recipeKey, keepLight, countOf, spread, moveShots, secondsLeft } from './filmstudio/plan.js';
import { KINDS, SHAPES as CLIP_SHAPES, LENGTHS, LOOPS, GROUNDS, clipSize, loopsItself, composer, videoConfig, videoExt, canWebp, makeClip } from './filmstudio/clip.js';
import { startDraft, keepFrame, dropDraft, readDraft } from './filmstudio/draft.js';
import { saveFilm, getFilm, listFilms, deleteFilm, openFilm, filmEntries, onFilmsChange, cleanName, newFilmId } from './composer/films.js';
import { checkFilm, createFilmPlayer, frameName } from './render/film.js';
import { zipFiles } from './composer/zip.js';
import { ownFilmsIn } from './composer/sections.js';
import { allSections } from './composer/pages.js';
import { parkedSites } from './composer/sites.js';

const $ = (id) => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const forStory = /^[\w-]{1,24}$/.test(qs.get('for') || '') ? qs.get('for') : '';
const MAX_MODEL = 60 * 1024 * 1024, HEAVY = 500000, SECONDS_PER_CHAPTER = 2.2;
const DEFAULT_COLOR = { carpaint: '#a3141c', metal: '#e3e5e8', brushed: '#c9ccd0', gold: '#f2c27a', pearl: '#f3efe8', obsidian: '#0b0c0e', ceramic: '#f1eee7', rubber: '#1d1e20', fabric: '#3d4a63', iridescent: '#9aa1a8', satin: '#3d5a4c', clay: '#c47a5a' };

const S = {
  shape: 'cylinder', model: null, modelName: '', material: 'carpaint', color: '', lighting: 'softbox',
  move: 'descend', shots: moveShots('descend', countOf(qs.get('chapters') || 5)), at: 0, t: 0, set: 'wide',
  name: '', quality: 'standard', playing: false, job: null, made: null, note: null, error: '',
  modelId: '', editing: null, replace: true, draft: null,
};
// `editing`: {id, name} of the kept film being changed. `draft`: an unfinished render (draft.js).
let mod = null, stage = null, ui = {}, raf = 0, drawRaf = 0, last = 0, watching = null, libUrls = [];

const page = initControls({ onDir: () => build() });
const W = (k, o = {}) => String((WORDS[k] || [k, k])[page.lang() === 'he' ? 1 : 0]).replace(/\{(\w+)\}/g, (_, x) => String(o[x] ?? ''));
const mb = (b) => (b / 1048576).toFixed(b < 1048576 ? 2 : 1);
const hasParts = () => !S.model && PARTS.includes(S.shape);
const composerHref = (film) => {
  const q = new URLSearchParams();
  if (page.lang() === 'he') q.set('dir', 'rtl');
  if (film && forStory) { q.set('film', film); q.set('for', forStory); if (/^w[a-z0-9]{8,20}$/.test(qs.get('site') || '')) q.set('site', qs.get('site')); }
  const s = q.toString();
  return `composer.html${s ? `?${s}` : ''}`;
};

// ------------------------------------------------------------------ small builders
const field = (label, ctrl) => h('div', { class: 'fs-field' }, h('label', { for: ctrl.id }, label), ctrl);
function select(id, options, value, onChange) {
  const s = h('select', { id }, ...options.map(([v, text]) => h('option', { value: v }, text)));
  s.value = String(value);
  s.addEventListener('change', () => onChange(s.value));
  return s;
}
function button(text, onClick, attrs = {}) {
  const b = h('button', { type: 'button', class: 'fs-btn', ...attrs }, text);
  b.addEventListener('click', onClick);
  return b;
}
const group = (title, ...kids) => h('fieldset', { class: 'fs-group' }, h('legend', {}, title), ...kids);
const say = (key, o) => { S.note = key ? [key, o] : null; page.report(key ? W(key, o) : ''); };

// ------------------------------------------------------------------ the view
const box = h('div', { class: 'fs-box', role: 'img' });
function fit() {
  if (!stage || S.job) return;
  const r = box.getBoundingClientRect();
  // The preview is drawn at most 960 px on its long side; CSS stretches it to the box.
  const k = Math.min(1, (stage.software ? 640 : 960) / Math.max(r.width, r.height, 1));
  if (r.width && r.height) stage.size(Math.max(1, Math.round(r.width * k)), Math.max(1, Math.round(r.height * k)));
  draw();
}
function draw() {
  if (!stage || S.job || drawRaf) return;
  drawRaf = requestAnimationFrame(() => { drawRaf = 0; if (stage && !S.job) stage.show(S.shots, S.t); });
}
function seek(t) {
  S.t = Math.min(S.shots.length - 1, Math.max(0, t));
  S.at = Math.round(S.t);
  syncView(); draw();
}
function tick(now) {
  raf = 0;
  if (!S.playing) return;
  const end = S.shots.length - 1, next = S.t + (Math.min(100, now - last) / 1000) / SECONDS_PER_CHAPTER;
  last = now;
  if (next >= end) { seek(end); play(false); return; }
  seek(next); raf = requestAnimationFrame(tick);
}
function play(on) {
  S.playing = on; cancelAnimationFrame(raf); raf = 0;
  if (on) { if (S.t >= S.shots.length - 1) S.t = 0; last = performance.now(); raf = requestAnimationFrame(tick); }
  if (ui.scrub) syncView();
}
async function applyLook() {
  if (!stage) return null;
  const info = await stage.setLook({ shape: S.shape, model: S.model, modelName: S.modelName, material: S.material, color: S.color, lighting: S.lighting });
  draw();
  return info;
}

const remake = (move, n) => keepLight(moveShots(move, n), S.shots);
const modelIds = new WeakMap();
/** A short mark of a model's bytes, to know whether an unfinished render was made with it. */
async function markOf(buf) {
  if (modelIds.has(buf)) return modelIds.get(buf);
  let id = `${buf.byteLength}`;
  if (crypto.subtle) id = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)).subarray(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
  modelIds.set(buf, id);
  return id;
}
const recipe = () => cleanRecipe({ v: 1, shape: S.shape, model: S.model ? S.modelName || 'model.glb' : '', material: S.material, color: S.color, lighting: S.lighting, move: S.move, quality: S.quality, shots: S.shots });
const quality = () => window.filmStudio.quality || QUALITIES[S.quality];
const keyNow = () => `${S.model ? S.modelId : ''}|${recipeKey(recipe(), quality())}`;
const modelBlob = () => (S.model ? new Blob([S.model], { type: 'model/gltf-binary' }) : null);

/** Put a kept recipe (and its model) on the stage. On failure the stage keeps what it had. */
async function restore(raw, blob) {
  const r = cleanRecipe(raw);
  if (!r) throw new Error('recipe');
  const before = { ...S };
  try {
    let buf = null, modelId = '';
    if (r.model) { buf = await blob.arrayBuffer(); mod.checkGlb(buf); modelId = await markOf(buf); }
    play(false);
    Object.assign(S, { shape: r.shape, model: buf, modelId, modelName: r.model, material: r.material, color: r.color, lighting: r.lighting, move: r.move, quality: r.quality, shots: r.shots, at: 0, t: 0, error: '', problem: '', made: null });
    const info = await applyLook();
    S.heavy = !!info && info.triangles > HEAVY;
  } catch (e) { Object.assign(S, before); throw e; }
}
async function openForEdit(id) {
  if (!stage || S.job) return;
  const rec = await getFilm(id);
  try {
    if (!rec) throw new Error('gone');
    await restore(rec.recipe, rec.model);
    S.name = rec.name; S.editing = { id, name: rec.name || W('untitled') }; S.replace = true;
    say('editingNow', { name: S.editing.name });
    build('fs-edit-h');
  } catch { S.error = 'errEdit'; build('fs-source'); }
}
function leaveEdit() {
  S.editing = null; S.note = null;
  build('fs-source');
}

async function takeModel(file) {
  if (!file || !stage || S.job) return;
  S.error = '';
  const before = { model: S.model, modelId: S.modelId, modelName: S.modelName, material: S.material, color: S.color };
  try {
    if (file.size > MAX_MODEL) throw Object.assign(new Error('big'), { code: 'big' });
    if (!/\.glb$/i.test(file.name)) throw Object.assign(new Error('bad'), { code: 'bad' });
    const buf = await file.arrayBuffer();
    mod.checkGlb(buf);
    Object.assign(S, { model: buf, modelId: await markOf(buf), modelName: cleanName(file.name), material: '', color: '' });
    const info = await applyLook();
    if (!S.name) S.name = cleanName(file.name.replace(/\.glb$/i, ''));
    if (S.move === 'apart') { S.move = 'descend'; S.shots = remake(S.move, S.shots.length); }
    say('modelOk', { name: S.modelName, n: info ? info.triangles.toLocaleString('en') : '' });
    S.heavy = !!info && info.triangles > HEAVY;
  } catch (e) {
    Object.assign(S, before);
    S.error = { big: 'errBig', outside: 'errOutside', packed: 'errPacked' }[e && e.code] || 'errBad';
  }
  build('fs-source');
}

// Dragging the view turns the camera of the chapter shown.
let drag = null;
box.addEventListener('pointerdown', (e) => {
  if (!stage || S.job || e.button !== 0) return;
  play(false); seek(S.at);
  drag = { x: e.clientX, y: e.clientY, ...S.shots[S.at] };
  box.setPointerCapture(e.pointerId);
});
box.addEventListener('pointermove', (e) => {
  if (!drag) return;
  edit({ az: Math.round(drag.az - (e.clientX - drag.x) * 0.5), el: Math.round(drag.el + (e.clientY - drag.y) * 0.3) });
});
for (const ev of ['pointerup', 'pointercancel']) box.addEventListener(ev, () => { drag = null; });
box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('is-drop'); });
box.addEventListener('dragleave', () => box.classList.remove('is-drop'));
box.addEventListener('drop', (e) => { e.preventDefault(); box.classList.remove('is-drop'); takeModel(e.dataTransfer && e.dataTransfer.files[0]); });

function edit(change) {
  play(false);
  S.shots[S.at] = cleanShot({ ...S.shots[S.at], ...change });
  S.t = S.at;
  if (S.move !== 'custom' && Object.keys(change).some((k) => k in RANGES)) { S.move = 'custom'; ui.move.prepend(h('option', { value: 'custom' }, W('custom'))); ui.move.value = 'custom'; }
  syncView(); draw();
}

// ------------------------------------------------------------------ rendering
const span = (s) => (s < 90 ? W('sec', { n: Math.max(1, s) }) : W('min', { n: Math.round(s / 60) }));
async function resume() {
  const d = S.draft;
  if (!d || !stage || S.job) return;
  try { await restore(d.recipe, d.model); } catch { await discard(); S.error = 'errEdit'; build('fs-source'); return; }
  S.name = d.name || '';
  S.editing = d.editing && (await getFilm(d.editing.id)) ? d.editing : null;
  S.replace = d.replace !== false;
  if (keyNow() !== d.key) { await discard(); S.problem = 'errStale'; build('fs-start'); return; }
  await render();
}
async function discard() {
  if (S.draft) await dropDraft(S.draft.token);
  S.draft = null;
}
async function render() {
  if (!stage || S.job) return;
  play(false);
  const name = cleanName(S.name) || W('nameDefault');
  const q = quality(), key = keyNow(), from = recipe(), model = modelBlob();
  const goesOn = !!S.draft && S.draft.key === key;
  if (S.draft && !goesOn && !confirm(W('sureOver', { name: S.draft.name, n: S.draft.frames.size }))) return;
  const have = goesOn ? S.draft.frames : new Map();
  const target = S.editing && S.replace ? S.editing.id : '';
  const job = S.job = { ac: new AbortController(), done: have.size, first: have.size, total: q.frames * 2, t0: performance.now(), url: '' };
  S.made = null; S.error = ''; S.problem = '';
  build('fs-stop'); say(goesOn ? 'resumed' : 'started');
  let result = null, problem = '', token = goesOn ? S.draft.token : '';
  const kept = { key, recipe: from, model, name, editing: S.editing, replace: S.replace, total: job.total };
  const frames = new Map(have);
  try {
    await applyLook();
    if (!token) { S.draft = null; token = await startDraft(kept).catch(() => ''); }
    result = await stage.bake(from.shots, q, {
      signal: job.ac.signal, have,
      onFrame: async (done, total, blob) => {
        job.done = done; job.total = total;
        // Keeping each frame is a courtesy: when the browser has no room for it, the render goes on without.
        if (token) { try { await keepFrame(token, done - 1, blob); frames.set(done - 1, blob); } catch { await dropDraft(token); token = ''; } }
        if (!job.url || done % 4 === 0 || done === total) {
          const old = job.url; job.url = URL.createObjectURL(blob);
          if (ui.shot) ui.shot.src = job.url;
          if (old) URL.revokeObjectURL(old);
        }
        syncJob();
      },
    });
  } catch (e) { problem = e && e.code === 'stopped' ? 'stopped' : 'errRender'; if (problem === 'errRender') console.error(e); }
  if (result) {
    job.saving = true; syncJob();
    try {
      const id = await saveFilm({ id: target || newFilmId(), name, manifest: result.manifest, frames: result.frames, recipe: from, model });
      S.made = { id, name, replaced: !!target, bytes: Object.values(result.frames).reduce((a, b) => a + b.size, 0) };
      if (S.editing) { S.editing = { id, name }; S.replace = true; }
    } catch { problem = 'errStore'; }
  }
  S.draft = null;
  if (token) {
    if (S.made || !frames.size) await dropDraft(token);
    else S.draft = { ...kept, token, frames };
  }
  if (job.url) URL.revokeObjectURL(job.url);
  S.job = null;
  if (S.made) say('done', { name, mb: mb(S.made.bytes) });
  else say(problem === 'stopped' && S.draft ? 'stoppedKept' : problem, { n: frames.size });
  S.problem = problem === 'stopped' ? '' : problem;
  build(S.made ? 'fs-use' : S.draft ? 'fs-resume' : 'fs-start');
}
function syncJob() {
  const j = S.job; if (!j || !ui.bar) return;
  ui.bar.max = j.total || 1; ui.bar.value = j.done;
  const fresh = j.done - j.first;
  const left = fresh > 2 ? ` · ${W('left', { t: span(secondsLeft(performance.now() - j.t0, fresh, j.total - j.first)) })}` : '';
  ui.jobText.textContent = j.saving ? W('saving') : W('progress', { done: j.done, total: j.total }) + left;
  ui.stop.disabled = !!j.saving || j.ac.signal.aborted;
}
window.addEventListener('beforeunload', (e) => { if (S.job) { e.preventDefault(); e.returnValue = ''; } });

// ------------------------------------------------------------------ the panel
const shown = (k, v) => (k === 'az' || k === 'el' ? `${Math.round(v)}°` : k === 'explode' || k === 'gain' ? `${Math.round(v * 100)}%` : v.toFixed(2));
function syncView() {
  if (!ui.scrub || ui.tabs.length !== S.shots.length) return; // the panel is about to be built again
  ui.scrub.max = String(S.shots.length - 1); ui.scrub.value = String(S.t);
  ui.scrub.setAttribute('aria-valuetext', W('chapter', { n: S.at + 1 }));
  ui.play.textContent = W(S.playing ? 'pause' : 'play');
  ui.tabs.forEach((b, i) => {
    const s = S.shots[i], own = !!s.light || s.gain !== 1;
    b.setAttribute('aria-pressed', String(i === S.at));
    b.classList.toggle('is-lit', own);
    b.setAttribute('aria-label', W(own ? 'chapterLit' : 'chapter', { n: i + 1 }));
  });
  ui.light.value = S.shots[S.at].light;
  ui.legend.textContent = W('chapter', { n: S.at + 1 });
  for (const [k, { input, out }] of Object.entries(ui.sliders)) {
    const v = S.shots[S.at][k];
    if (Number(input.value) !== v) input.value = String(v);
    out.textContent = shown(k, v); input.setAttribute('aria-valuetext', shown(k, v));
  }
  syncStart();
}
function syncStart() {
  if (!ui.start) return;
  const goesOn = !!S.draft && S.draft.key === keyNow();
  ui.start.textContent = W(goesOn ? 'startOn' : S.editing && S.replace ? 'startReplace' : 'start');
}

function productGroup() {
  const file = h('input', { id: 'fs-file', type: 'file', accept: '.glb,model/gltf-binary', class: 'fs-sr', 'aria-describedby': 'fs-file-note' });
  file.addEventListener('change', () => { const f = file.files[0]; file.value = ''; takeModel(f); });
  const sources = [...(S.model ? [['model', W('ownModel', { name: S.modelName })]] : []), ...SHAPES.map((s) => [s, W(`s_${s}`)])];
  const source = select('fs-source', sources, S.model ? 'model' : S.shape, (v) => {
    if (v === 'model') return;
    Object.assign(S, { shape: v, model: null, modelName: '', heavy: false, error: '' });
    if (!S.material) S.material = 'carpaint';
    if (S.move === 'apart' && !hasParts()) { S.move = 'descend'; S.shots = remake(S.move, S.shots.length); }
    applyLook(); build('fs-source');
  });
  const mats = [...(S.model ? [['', W('own')]] : []), ...MATERIALS.map((m) => [m, W(`m_${m}`)])];
  const material = select('fs-material', mats, S.material, (v) => { S.material = v; S.color = ''; applyLook(); build('fs-material'); });
  const kids = [field(W('source'), source),
    h('div', { class: 'fs-file' }, file, h('label', { for: 'fs-file', class: 'fs-btn' }, W('choose')), h('small', { id: 'fs-file-note' }, W('drop')))];
  if (S.error) kids.push(h('p', { class: 'fs-error', role: 'alert', id: 'fs-error' }, W(S.error)));
  if (S.heavy) kids.push(h('p', { class: 'fs-muted' }, W('heavy')));
  kids.push(field(W('material'), material));
  if (S.material) {
    const color = h('input', { id: 'fs-color', type: 'color', value: S.color || DEFAULT_COLOR[S.material] });
    const reset = button(W('colorReset'), () => { S.color = ''; color.value = DEFAULT_COLOR[S.material]; reset.hidden = true; color.focus(); applyLook(); syncStart(); }, { id: 'fs-color-reset', hidden: !S.color });
    color.addEventListener('input', () => { S.color = color.value; reset.hidden = false; applyLook(); syncStart(); });
    kids.push(h('div', { class: 'fs-field' }, h('label', { for: 'fs-color' }, W('color')), h('div', { class: 'fs-row' }, color, reset)));
  }
  kids.push(field(W('lighting'), select('fs-light', LIGHTINGS.map((l) => [l, W(`l_${l}`)]), S.lighting, (v) => { S.lighting = v; applyLook(); syncStart(); })));
  const g = group(W('product'), ...kids); g.classList.add('fs-pairs'); return g;
}

function cameraGroup() {
  const moves = [...(S.move === 'custom' ? [['custom', W('custom')]] : []), ...Object.keys(MOVES).filter((m) => m !== 'apart' || hasParts()).map((m) => [m, W(m)])];
  ui.move = select('fs-move', moves, S.move, (v) => { if (v === 'custom') return; S.move = v; S.shots = remake(v, S.shots.length); play(false); S.t = S.at = 0; build('fs-move'); });
  const counts = Array.from({ length: MAX_CHAPTERS - MIN_CHAPTERS + 1 }, (_, i) => [i + MIN_CHAPTERS, String(i + MIN_CHAPTERS)]);
  const count = select('fs-count', counts, S.shots.length, (v) => {
    S.shots = S.move === 'custom' ? keepLight(spread(S.shots, v), S.shots) : remake(S.move, v);
    play(false); S.t = S.at = Math.min(S.at, S.shots.length - 1); build('fs-count');
  });
  ui.tabs = S.shots.map((_, i) => button(String(i + 1), () => { play(false); seek(i); }, { class: 'fs-tab', 'aria-label': W('chapter', { n: i + 1 }) }));
  ui.sliders = {};
  ui.legend = h('legend', {});
  const sliders = h('fieldset', { class: 'fs-sliders' }, ui.legend);
  const slider = (k, [lo, hi, step]) => {
    const input = h('input', { id: `fs-${k}`, type: 'range', min: String(lo), max: String(hi), step: String(step) });
    const out = h('output', { for: input.id, dir: 'ltr' });
    input.addEventListener('input', () => edit({ [k]: Number(input.value) }));
    ui.sliders[k] = { input, out };
    sliders.append(h('div', { class: 'fs-slider' }, h('label', { for: input.id }, W(k)), out, input));
  };
  for (const [k, range] of Object.entries(RANGES)) if (k !== 'explode' || hasParts()) slider(k, range);
  ui.light = select('fs-chlight', [['', W('sameLight')], ...LIGHTINGS.map((l) => [l, W(`l_${l}`)])], S.shots[S.at].light, (v) => edit({ light: v }));
  ui.light.setAttribute('aria-describedby', 'fs-chlight-note');
  sliders.append(field(W('chLight'), ui.light));
  slider('gain', GAIN);
  sliders.append(h('small', { id: 'fs-chlight-note' }, W('chLightNote')));
  return group(W('camera'), h('div', { class: 'fs-split' }, field(W('move'), ui.move), field(W('chapters'), count)),
    h('div', { class: 'fs-tabs', role: 'group', 'aria-label': W('chapterList') }, ...ui.tabs), sliders, h('p', { class: 'fs-muted' }, W('drag')));
}

function renderGroup() {
  const name = h('input', { id: 'fs-name', type: 'text', maxlength: '60', dir: 'auto', placeholder: W('nameDefault'), value: S.name });
  name.addEventListener('input', () => { S.name = name.value; });
  const q = select('fs-quality', Object.keys(QUALITIES).map((k) => [k, W(k)]), S.quality, (v) => { S.quality = v; syncStart(); });
  const g = group(W('render'), field(W('name'), name), field(W('quality'), q));
  if (S.editing) {
    const note = h('small', { id: 'fs-save-note' }, W('replaceNote'));
    note.hidden = !S.replace;
    const how = select('fs-save', [['replace', W('saveReplace')], ['new', W('saveNew')]], S.replace ? 'replace' : 'new', (v) => { S.replace = v === 'replace'; note.hidden = !S.replace; syncStart(); });
    how.setAttribute('aria-describedby', 'fs-save-note');
    g.append(field(W('saveAs'), how), note);
  }
  if (stage && stage.software) g.append(h('p', { class: 'fs-muted' }, W('slow')));
  ui.start = button(W('start'), () => render(), { id: 'fs-start', class: 'fs-btn fs-btn--main', disabled: !stage });
  g.append(ui.start);
  if (S.problem) g.append(h('p', { class: 'fs-error', role: 'alert' }, W(S.problem)));
  return g;
}

function stagePanel() {
  box.dataset.set = S.set; box.setAttribute('aria-label', W('view'));
  const frame = h('div', { class: 'fs-frame', 'data-set': S.set }, box, h('span', { class: 'fs-words', 'aria-hidden': 'true' }, W('words')));
  if (S.job) {
    frame.dataset.set = 'job';
    ui.shot = h('img', { class: 'fs-shot', alt: '', ...(S.job.url ? { src: S.job.url } : {}) });
    frame.replaceChildren(ui.shot);
    ui.bar = h('progress', { id: 'fs-bar', 'aria-labelledby': 'fs-job' });
    ui.jobText = h('p', { id: 'fs-job' });
    ui.stop = button(W('stop'), () => { S.job.ac.abort(); syncJob(); }, { id: 'fs-stop' });
    return h('div', { class: 'fs-stage' }, frame, h('div', { class: 'fs-job' }, ui.jobText, ui.bar, h('div', { class: 'fs-row' }, ui.stop, h('small', {}, W('keepOpen')))));
  }
  const sets = ['wide', 'tall'].map((k) => button(W(k), () => { S.set = k; build(`fs-set-${k}`); }, { id: `fs-set-${k}`, 'aria-pressed': String(S.set === k) }));
  ui.play = button(W('play'), () => play(!S.playing), { id: 'fs-play' });
  ui.scrub = h('input', { id: 'fs-scrub', type: 'range', min: '0', step: '0.01', 'aria-label': W('position') });
  ui.scrub.addEventListener('input', () => { const v = Number(ui.scrub.value); play(false); seek(v); });
  const panel = h('div', { class: 'fs-stage' }, h('div', { class: 'fs-row', role: 'group', 'aria-label': W('shapeOf') }, ...sets), frame, h('div', { class: 'fs-transport' }, ui.play, ui.scrub));
  if (S.made) {
    const inUse = S.made.replaced && usedFilms().has(S.made.id);
    panel.prepend(h('div', { class: 'fs-made', id: 'fs-made' }, h('b', { dir: 'auto' }, W('done', { name: S.made.name, mb: mb(S.made.bytes) })),
      inUse ? h('p', {}, W('updated')) : forStory ? '' : h('p', {}, W('howTo')), h('a', { id: 'fs-use', class: 'fs-btn fs-btn--main', href: composerHref(S.made.id) }, W(forStory ? 'use' : 'toComposer'))));
  }
  return panel;
}
function notices() {
  const out = [];
  if (S.draft && !S.job) {
    out.push(h('div', { class: 'fs-note', id: 'fs-draft', role: 'group', 'aria-labelledby': 'fs-draft-h' },
      h('p', { id: 'fs-draft-h', dir: 'auto' }, W('unfinished', { name: S.draft.name, done: S.draft.frames.size, total: S.draft.total })),
      h('div', { class: 'fs-row' }, button(W('resume'), resume, { id: 'fs-resume', class: 'fs-btn fs-btn--main' }),
        button(W('discard'), async () => { await discard(); say('discarded'); build('fs-start'); }, { id: 'fs-discard' }))));
  }
  if (S.editing) {
    out.push(h('div', { class: 'fs-note', id: 'fs-editing' }, h('p', { id: 'fs-edit-h', tabindex: '-1', dir: 'auto' }, W('editing', { name: S.editing.name })),
      button(W('leaveEdit'), leaveEdit, { id: 'fs-leave', disabled: !!S.job })));
  }
  return out;
}

function build(focusId) {
  document.title = W('title');
  $('fs-h1').textContent = W('h1'); $('fs-intro').textContent = W('intro');
  $('fs-lib-h').textContent = W('library'); $('fs-kept').textContent = W('kept');
  const ctx = $('fs-for');
  ctx.hidden = !forStory;
  if (forStory) ctx.replaceChildren(W('forStory', { n: countOf(qs.get('chapters') || 5) }), ' ', h('a', { href: composerHref() }, W('back')));
  for (const a of document.querySelectorAll('header nav a')) a.href = a.getAttribute('href').split('?')[0] + (page.lang() === 'he' ? '?dir=rtl' : '');
  page.report(S.note ? W(...S.note) : '');
  const app = $('fs-app');
  ui = {};
  if (S.failed) app.replaceChildren(h('p', { class: 'fs-error', role: 'alert', id: 'fs-nogl' }, W('noGl')));
  else if (!stage) app.replaceChildren(h('p', { class: 'fs-muted', role: 'status' }, W('loading')));
  else {
    const side = h('div', { class: 'fs-side' }, productGroup(), cameraGroup(), renderGroup());
    if (S.job) side.querySelectorAll('fieldset').forEach((f) => { f.disabled = true; });
    const top = notices();
    app.replaceChildren(...(top.length ? [h('div', { class: 'fs-notes' }, ...top)] : []), stagePanel(), side);
    syncView(); syncJob(); fit();
  }
  library();
  if (focusId && $(focusId)) $(focusId).focus();
}

// ------------------------------------------------------------------ the films kept here
function usedFilms() {
  const all = parkedSites().map((e) => e.site); // every site in this browser (D-077)
  try { const s = JSON.parse(localStorage.getItem('studio-composer:v1') || 'null'); if (s && Array.isArray(s.sections)) all.push(s); } catch { /* none open */ }
  return new Set(all.flatMap((s) => ownFilmsIn(allSections(s))));
}
function unwatch() { if (watching) { watching.stop(); watching = null; } }
function watch(rec, host) {
  unwatch();
  const held = openFilm(rec), film = { ...checkFilm(held.manifest), url: held.url };
  const view = h('div', { class: 'fs-watch' });
  const range = h('input', { type: 'range', min: '0', max: String(film.frames - 1), value: '0', 'aria-label': W('position') });
  host.append(view, range);
  const player = createFilmPlayer(view, film);
  let r = 0; const t0 = performance.now();
  const run = (now) => {
    const f = Math.min(film.frames - 1, Math.round(((now - t0) / 6000) * (film.frames - 1)));
    range.value = String(f); player.seek(f);
    r = f < film.frames - 1 ? requestAnimationFrame(run) : 0;
  };
  range.addEventListener('input', () => { cancelAnimationFrame(r); player.seek(Number(range.value)); });
  if (!motion.reduced) r = requestAnimationFrame(run);
  watching = { id: rec.id, stop: () => { cancelAnimationFrame(r); player.dispose(); held.drop(); host.replaceChildren(); host.dispatchEvent(new Event('fs-closed')); } };
}
async function download(rec) {
  const dir = `assets/films/${rec.id}/`;
  const data = zipFiles((await filmEntries(rec)).map((e) => ({ name: e.name.slice(dir.length), data: e.data })));
  save(new Blob([data], { type: 'application/zip' }), `${rec.id}.zip`);
}
function save(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name, hidden: true });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
// ---------- a film as a clip to send (D-075)
const clipName = (rec, ext) => `${cleanName(rec.name).replace(/[\\/:*?"<>|.]+/g, ' ').trim() || rec.id}.${ext}`;
async function clipPanel(rec, host) {
  unwatch();
  const film = checkFilm(rec.manifest), seamless = loopsItself(rec.recipe);
  const o = { kind: 'video', shape: 'square', seconds: 6, loop: seamless ? 'once' : 'bounce', ground: 'dark', color: '#3d5a4c' };
  const me = { id: rec.id, kind: 'clip', dead: false, ac: null, url: '', view: null, viewKey: '', turn: 0 };
  me.stop = () => { me.dead = true; if (me.ac) me.ac.abort(); if (me.view) me.view.close(); if (me.url) URL.revokeObjectURL(me.url); host.replaceChildren(); host.dispatchEvent(new Event('fs-closed')); };
  watching = me;
  const [cfg, webp] = await Promise.all([videoConfig(...clipSize('video', 'square')), canWebp()]);
  if (me.dead) return;
  const ext = videoExt(cfg), kinds = KINDS.filter((k) => (k === 'video' ? !!ext : k === 'webp' ? webp : true));
  o.kind = kinds[0];
  const ground = () => (o.ground === 'own' ? o.color : GROUNDS[o.ground]);
  const stage = h('div', { class: 'fs-clip__view' }), facts = h('p', { class: 'fs-muted', id: 'fs-clip-facts' });
  const result = h('div', { class: 'fs-clip__result', id: 'fs-clip-result' });
  const bar = h('progress', { id: 'fs-clip-bar', 'aria-label': W('clipMaking'), hidden: true });
  const clear = () => { if (me.url) { URL.revokeObjectURL(me.url); me.url = ''; } result.replaceChildren(); const b = $('fs-clip-make'); if (b) b.classList.add('fs-btn--main'); };
  async function preview() {
    const turn = ++me.turn, [w, hh] = clipSize(o.kind, o.shape);
    facts.textContent = W('clipFacts', { w, h: hh, s: o.seconds });
    stage.dataset.clear = String(!ground());
    if (me.viewKey !== o.shape) {
      const [pw, ph] = clipSize('gif', o.shape), v = await composer(rec, pw, ph, o.shape);
      if (me.dead || turn !== me.turn) { v.close(); return; }
      if (me.view) me.view.close();
      me.view = v; me.viewKey = o.shape;
    }
    await me.view.draw(film.chapters[Math.min(1, film.chapters.length - 1)], ground());
    if (me.dead || turn !== me.turn) return;
    me.view.canvas.setAttribute('role', 'img'); me.view.canvas.setAttribute('aria-label', W('clipView'));
    if (stage.firstChild !== me.view.canvas) stage.replaceChildren(me.view.canvas);
  }
  const change = (k, v) => { o[k] = v; clear(); sync(); preview().catch(() => {}); };
  const pick = (k, id, opts) => select(id, opts, o[k], (v) => change(k, k === 'seconds' ? Number(v) : v));
  const kind = pick('kind', 'fs-clip-kind', kinds.map((k) => [k, k === 'video' ? W('k_video', { ext: ext.toUpperCase() }) : W(`k_${k}`)]));
  const bg = pick('ground', 'fs-clip-ground', [['dark', W('g_dark')], ['light', W('g_light')], ['own', W('g_own')], ['clear', W('g_clear')]]);
  const color = h('input', { id: 'fs-clip-color', type: 'color', value: o.color, 'aria-label': W('g_own') });
  color.addEventListener('input', () => change('color', color.value));
  const note = h('small', { id: 'fs-clip-note' });
  kind.setAttribute('aria-describedby', 'fs-clip-note');
  function sync() {
    const none = bg.querySelector('[value=clear]');
    none.disabled = o.kind === 'video';
    if (none.disabled && o.ground === 'clear') { o.ground = 'dark'; bg.value = 'dark'; }
    color.hidden = o.ground !== 'own';
    note.textContent = [W(o.kind === 'video' ? `n_${ext}` : `n_${o.kind}`), o.kind === 'gif' && o.ground === 'clear' ? W('n_gifClear') : '', !ext ? W('noVideo') : ''].filter(Boolean).join(' ');
  }
  const form = h('fieldset', { class: 'fs-clip__form' }, h('legend', { class: 'fs-sr' }, W('clip')),
    field(W('clipKind'), kind), note,
    field(W('clipShape'), pick('shape', 'fs-clip-shape', Object.keys(CLIP_SHAPES).map((k) => [k, W(`c_${k}`)]))),
    field(W('clipLength'), pick('seconds', 'fs-clip-length', LENGTHS.map((s) => [s, W('sec', { n: s })]))),
    field(W('clipLoop'), pick('loop', 'fs-clip-loop', LOOPS.map((k) => [k, W(`p_${k}`)]))),
    h('div', { class: 'fs-field' }, h('label', { for: 'fs-clip-ground' }, W('clipGround')), h('div', { class: 'fs-row fs-clip__ground' }, bg, color)));
  const go = button(W('clipMake'), run, { id: 'fs-clip-make', class: 'fs-btn fs-btn--main' });
  const halt = button(W('stop'), () => me.ac && me.ac.abort(), { id: 'fs-clip-stop', hidden: true });
  async function run() {
    if (me.ac) return;
    clear(); me.ac = new AbortController();
    form.disabled = true; go.hidden = true; halt.hidden = false; bar.hidden = false; bar.value = 0; halt.focus();
    say('clipMaking');
    let focus = go;
    try {
      const test = window.filmStudio.clip || {};
      const r = await makeClip(rec, { kind: o.kind, shape: o.shape, seconds: o.seconds, loop: o.loop, ground: ground(), ...test }, { signal: me.ac.signal, onFrame: (d, t) => { bar.max = t; bar.value = d; } });
      if (me.dead) return;
      me.url = URL.createObjectURL(r.blob);
      const shown = r.ext === 'mp4' || r.ext === 'webm' ? h('video', { src: me.url, controls: true, loop: true, muted: true, playsinline: true, 'aria-label': W('clipReady') }) : h('img', { src: me.url, alt: W('clipReady') });
      if (shown.tagName === 'VIDEO') { shown.muted = true; if (!motion.reduced) shown.autoplay = true; }
      me.turn++; stage.replaceChildren(shown);
      const get = button(W('clipGet', { ext: r.ext === 'webp' ? 'WebP' : r.ext === 'webm' ? 'WebM' : r.ext.toUpperCase(), mb: mb(r.blob.size) }), () => save(r.blob, clipName(rec, r.ext)), { id: 'fs-clip-get', class: 'fs-btn fs-btn--main' });
      result.append(get); focus = get; go.classList.remove('fs-btn--main');
      say('clipDone', { mb: mb(r.blob.size) });
    } catch (e) {
      if (me.dead) return;
      if (e && e.code === 'stopped') say('clipStopped');
      else { console.warn('clip:', e && e.message); say(''); result.append(h('p', { class: 'fs-error', role: 'alert' }, W('clipFailed'))); }
    } finally {
      me.ac = null;
      if (!me.dead) { form.disabled = false; go.hidden = false; halt.hidden = true; bar.hidden = true; focus.focus(); }
    }
  }
  sync();
  host.append(h('div', { class: 'fs-clip', role: 'group', 'aria-label': `${W('clip')}: ${rec.name || W('untitled')}` },
    h('div', { class: 'fs-clip__side' }, form, h('div', { class: 'fs-row' }, go, halt, result), bar),
    h('div', { class: 'fs-clip__out' }, stage, facts)));
  kind.focus();
  preview().catch(() => {});
}

let libTurn = 0;
async function library() {
  const turn = ++libTurn, films = await listFilms();
  if (turn !== libTurn) return;
  unwatch(); libUrls.forEach((u) => URL.revokeObjectURL(u)); libUrls = [];
  const list = $('fs-lib'), used = usedFilms();
  if (!films.length) { list.replaceChildren(h('li', { class: 'fs-muted', id: 'fs-none' }, W('none'))); return; }
  list.replaceChildren(...films.map((rec) => {
    const film = checkFilm(rec.manifest), set = film.sets.wide ? 'wide' : 'tall', name = rec.name || W('untitled');
    const thumb = URL.createObjectURL(rec.frames[frameName(film, set, film.chapters[0])]); libUrls.push(thumb);
    const host = h('div', { class: 'fs-host' });
    const named = (k) => ({ 'aria-label': `${W(k)}: ${name}`, 'data-act': k });
    const see = button(W('watch'), () => {
      if (watching && watching.id === rec.id && !watching.kind) { unwatch(); return; }
      watch(rec, host); see.textContent = W('close'); see.setAttribute('aria-expanded', 'true');
    }, { ...named('watch'), 'aria-expanded': 'false' });
    see.removeAttribute('aria-label'); see.setAttribute('aria-describedby', `n-${rec.id}`);
    const clip = button(W('clip'), () => {
      if (watching && watching.id === rec.id && watching.kind === 'clip') { unwatch(); return; }
      clipPanel(rec, host); clip.setAttribute('aria-expanded', 'true');
    }, { ...named('clip'), 'aria-expanded': 'false' });
    host.addEventListener('fs-closed', () => { see.textContent = W('watch'); see.setAttribute('aria-expanded', 'false'); clip.setAttribute('aria-expanded', 'false'); });
    const del = button(W('del'), async () => {
      if (!confirm(W(used.has(rec.id) ? 'sureUsed' : 'sure', { name }))) return;
      if (S.made && S.made.id === rec.id) { S.made = null; const m = $('fs-made'); if (m) m.remove(); }
      await deleteFilm(rec.id); say('deleted', { name });
      if (S.editing && S.editing.id === rec.id) { S.editing = null; build(); }
      await library(); $('fs-lib-h').focus();
    }, named('del'));
    return h('li', { class: 'fs-film', 'data-film-id': rec.id },
      h('img', { src: thumb, alt: '', width: String(film.sets[set].w), height: String(film.sets[set].h) }),
      h('div', { class: 'fs-film__text' }, h('b', { id: `n-${rec.id}`, dir: 'auto' }, name),
        h('span', { class: 'fs-muted' }, W('facts', { frames: film.frames, chapters: film.chapters.length, mb: mb(rec.bytes) })),
        used.has(rec.id) ? h('span', { class: 'fs-used' }, W('inUse')) : '',
        rec.recipe ? '' : h('span', { class: 'fs-muted', 'data-fixed': '' }, W('fixed'))),
      h('div', { class: 'fs-row' }, see,
        rec.recipe && stage ? button(W('edit'), () => openForEdit(rec.id), { ...named('edit'), disabled: !!S.job }) : '',
        forStory ? h('a', { class: 'fs-btn', href: composerHref(rec.id), 'data-act': 'use', 'aria-label': `${W('use')}: ${name}` }, W('use')) : '',
        clip, button(W('download'), () => download(rec), named('download')), del),
      host);
  }));
}
onFilmsChange(() => library());

// ------------------------------------------------------------------ start
// `quality` lets the tests render a handful of small frames.
window.filmStudio = { state: S, quality: null, clip: null };
build();
if (typeof ResizeObserver === 'function') new ResizeObserver(() => fit()).observe(box);
import('./filmstudio/bake.js').then(async (m) => {
  mod = m;
  stage = m.openStage(box);
  if (stage.software) S.quality = 'draft';
  await applyLook();
}).catch((e) => { console.warn('film studio:', e && e.message); if (stage) stage.dispose(); stage = null; S.failed = true; })
  .then(async () => {
    if (!stage) return;
    S.draft = await readDraft();
    if (qs.get('edit')) await openForEdit(qs.get('edit'));
  })
  .finally(() => { build(S.editing ? 'fs-edit-h' : ''); document.documentElement.dataset.ready = 'true'; });
