// The page composer (composer.html): pick sections, reorder, edit copy (English / Hebrew)
// and component params, preview live, and export a standalone static site as a ZIP.
// v0.9 (D-040): a site can have several pages; the composer edits one page at a time.
import { registry } from './composer/registry-lite.js';
import { SECTION_TYPES, SECTION_ORDER, PAGE_SECTION_ORDER, HERO_TYPES, isHero, FILMS, filmOf, isOwnFilm, modelOf, MODEL_TYPES, MODEL_KEYS, isDeviceType, deviceChoices, PHONE_STEEL, phoneChoices } from './composer/sections.js';
import { renderSection, renderPageHead, copyOf, applyLook, BUSINESS_FIELDS, businessValue, markPieces, enterNow, sectionLook, splitTitle, unsplitTitle, syncProgress, coverWords, wordsAway } from './composer/render.js';
import { lookFields, lookOptions, motionOf, progressOf, autoEnter, autoTitle, autoScroll } from './composer/look.js';
import { DEMO_TEMPLATE, TEMPLATES, SECTION_SAMPLES, PAGE_TEMPLATES } from './composer/template.js';
import { exportZip } from './composer/export.js';
import { encodeSite, decodeSite, decodeData, encodeData } from './composer/share.js';
import { auditSite, mergeAudits, reportHtml, adjustmentsFrom } from './composer/audit.js';
import { HOME, MAX_PAGES, pagesOf, pageView, nameOf, slugify, slugProblem, freeSlug, cleanPages, pageOfSection, allSections } from './composer/pages.js';
import { styleOf } from './composer/styles.js';
import { addImage, imageUrls, listImages, deleteImages } from './composer/images.js';
import { imageRef, focusOf, refsIn } from './composer/imageref.js';
import { listFilms, serveFilms, onFilmsChange } from './composer/films.js';
import { addModel, listModels, deleteModel, modelUrls, serveModels, MODEL_LIMITS } from './composer/models.js';
import { MARKS, MARK_INFO, reviewOf, setMark, addNote, addReply, setDone, deleteNote, deleteReply, reviewSummary, withoutReview, cleanReply, mergeReply, replyFits, forClient, SITE_ID_RE, newSiteId, siteIdFor } from './composer/review.js';
import { buildProject, readProject, importProject, projectFileName, siteName } from './composer/project.js';
import { openSlot, setOpenSlot, newSlot, cleanSiteName, parkedSite, parkedSites, park, unpark, swap, canKeep, copyOfSite } from './composer/sites.js';
import { VERSION } from './registry.js';
import { initControls } from './controls.js';
import { t } from './i18n.js';
import { h, motion } from './core.js';

const STORE = 'studio-composer:v1';
const clone = (o) => JSON.parse(JSON.stringify(o));
// Sizes, file names and times inside Hebrew text, kept left to right ("1600 × 960", not "960 × 1600"): Unicode isolates.
const ltr = (s) => `\u2066${s}\u2069`;
let page;
const L = () => page.lang();
const T = (k) => t(L(), k);

let fresh = false; // nothing was saved in this browser yet: the composer starts with the demo
let storedJson = null; // the saved site as it was stored, before load() tidies it
function load() {
  try { const raw = localStorage.getItem(STORE), s = JSON.parse(raw || 'null'); if (s && Array.isArray(s.sections)) { storedJson = raw; s.pages = cleanPages(s.pages); return s; } } catch { /* ignore */ }
  fresh = true;
  return clone(DEMO_TEMPLATE);
}
let site = load();
// Every site has an id of its own (D-065): a client's reply names the site it is for, and sites made from one
// template share their sections' ids. A new site gets a new id. A site from before site ids gets one made from
// itself, so the same saved site, link or file gets the same id each time.
const giveId = (s, made = false) => { if (SITE_ID_RE.test(s.id)) return false; s.id = made ? newSiteId() : siteIdFor(JSON.stringify(s)); return true; };
giveId(site, fresh);
// A share link (#s=…) replaces the saved page for this visit. The fragment is cleared afterwards so a
// reload does not undo later edits; the previous saved page stays reachable through Undo (D-029).
const fromLink = await decodeSite(location.hash);
const linkState = !location.hash || /^#?$/.test(location.hash) ? null : fromLink ? 'loaded' : (/^#[sj]=/.test(location.hash) ? 'bad' : null);
let beforeLink = fromLink ? JSON.stringify(site) : null, keptForLink = null;
if (fromLink) {
  giveId(fromLink);
  // A link to another site opens beside the saved one (D-077); a link to the same site replaces it as before.
  if (!fresh && fromLink.id !== site.id) {
    const twin = parkedSites().find((e) => e.site.id === fromLink.id);
    let file = null; try { file = JSON.parse(localStorage.getItem('studio-composer:file') || 'null'); } catch { /* none */ }
    const prev = { ...openSlot(), at: Date.now(), file, json: beforeLink, site };
    try {
      swap(prev, twin || { slot: newSlot(), name: '', file: null, json: JSON.stringify(fromLink) });
      keptForLink = prev; beforeLink = twin ? twin.json : null; storedJson = twin ? twin.json : null;
    } catch { /* no room: replaced as before, and Undo brings it back */ }
  }
  site = fromLink; history.replaceState(null, '', location.pathname + location.search);
}
// A client's reply (#reply=…, D-065) is added to the saved site once the composer has started (applyReply).
const replyLink = !fromLink && /^#reply=/.test(location.hash);
const replyIn = replyLink ? await decodeData('reply', location.hash) : null;
if (replyLink) history.replaceState(null, '', location.pathname + location.search);

// Project files (D-054). The composer remembers when the site last went into a project file (saved or
// opened) and a signature of it then, so the panel can say whether there are changes since.
const FILE = 'studio-composer:file';
let slotNow = openSlot(); // this tab's place in My sites (D-077)
/** Whether another tab has since opened a different site, leaving this tab's in the list. */
const leftBehind = () => { try { return openSlot().slot !== slotNow.slot && localStorage.getItem('studio-composer:slot') != null; } catch { return false; } };
const sigOf = (json) => { let x = 0x811c9dc5; for (let i = 0; i < json.length; i++) { x ^= json.charCodeAt(i); x = Math.imul(x, 0x01000193); } return `${json.length}.${(x >>> 0).toString(36)}`; };
let fileMark = (() => { try { const v = JSON.parse(localStorage.getItem(FILE) || 'null'); return v && typeof v.sig === 'string' && Number.isFinite(v.at) ? v : null; } catch { return null; } })();
// What opening adds to the saved site (its id, an empty list of pages) is no change since its project file.
if ((!fromLink || keptForLink) && storedJson && fileMark && fileMark.sig === sigOf(storedJson) && fileMark.sig !== sigOf(JSON.stringify(site))) {
  fileMark = { ...fileMark, sig: sigOf(JSON.stringify(site)) };
  try { localStorage.setItem(FILE, JSON.stringify(fileMark)); } catch { /* kept for this visit */ }
}
// The untouched demo of a new browser is not work to protect: opening a project over it asks nothing.
const pristine = fresh && !fromLink ? sigOf(JSON.stringify(site)) : null;
const unsaved = () => { const s = sigOf(JSON.stringify(site)); return fileMark ? s !== fileMark.sig : s !== pristine; };
let currentPage = HOME;
let selected = site.sections[1] ? site.sections[1].uid : (site.sections[0] && site.sections[0].uid);
let editLang = site.lang || 'en';
const parts = new Map(); // uid (or PAGEHEAD) -> renderSection() result, for the page on screen
const PAGEHEAD = '__pagehead';
let saveTimer = 0, saveFailed = false, savedAt = 0;
// Saving says when it last succeeded, and says so loudly when it fails (blocked storage, no space): a
// silent failure would lose work at the next reload (D-053).
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeSite, 200);
  if (!hist.restoring) record();
}
/** Write the site to this browser now; then the ids a client's reply brought in, which count only once it is kept. */
function writeSite() {
  clearTimeout(saveTimer); saveTimer = 0;
  const json = JSON.stringify(site);
  renderFileState(json);
  try {
    if (leftBehind()) park({ ...slotNow, at: Date.now(), file: fileMark, json }); else localStorage.setItem(STORE, json);
    const again = saveFailed;
    savedAt = Date.now(); saveFailed = false; renderSaved();
    if (again) page.report(T('cx.savedAgain'));
    writeSeen();
  } catch {
    // role=alert announces it once; the text stays until a save succeeds again.
    if (!saveFailed) { saveFailed = true; renderSaved(); $('cx-saved').setAttribute('role', 'alert'); }
  }
}
// A change in the last moments before the tab closes, reloads, opens a link or goes to the background is kept too.
const saveNow = () => { if (saveTimer) writeSite(); };
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
/** The save line: when the site was last saved in this browser, or that it was not. */
function renderSaved() {
  const out = $('cx-saved'); if (!out) return;
  out.textContent = saveFailed ? T('cx.saveFailed') : savedAt ? `${T('cx.saved')} · ${new Intl.DateTimeFormat(L() === 'he' ? 'he-IL' : 'en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(savedAt)}` : '';
  out.classList.toggle('is-error', saveFailed);
  if (!saveFailed) out.removeAttribute('role');
}
const fmtWhen = (at, long = false) => {
  const d = new Date(at), today = d.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(L() === 'he' ? 'he-IL' : 'en-GB', long ? { dateStyle: 'medium', timeStyle: 'short' } : today ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
};
// What the last open or save left to say, next to the buttons that were used, until the site changes: a file
// that could not be opened, or photos that were not read or not in the file. The status line says it too, for
// screen readers; it sits at the end of the panel, out of sight of these buttons.
let fileNote = null; // {sig, error?: i18n key, counts?: [i18n key, n][]}
/** The project-file line (D-054): never saved, or saved or opened at a time, and whether the site changed since. */
function renderFileState(json = JSON.stringify(site)) {
  const out = $('cx-filestate'); if (!out) return;
  const sig = sigOf(json), changed = !!fileMark && sig !== fileMark.sig;
  if (fileNote && fileNote.sig !== sig) fileNote = null;
  const error = fileNote && fileNote.error;
  const counts = fileNote && fileNote.counts ? fileNote.counts.filter(([, n]) => n > 0).map(([k, n]) => ` · ${T(k)}: ${n}`).join('') : '';
  out.textContent = error ? T(error) : !fileMark ? T('cx.fileNone') : `${T(fileMark.how === 'opened' ? 'cx.fileOpened' : 'cx.fileSaved')} · ${fmtWhen(fileMark.at)}${changed ? ` · ${T('cx.fileChanged')}` : ''}${counts}`;
  out.classList.toggle('is-error', !!error);
  out.classList.toggle('is-changed', !error && (!fileMark || changed));
  if (page) renderSitesButton();
}
function markFile(how, name, json = JSON.stringify(site), counts = null) {
  fileMark = { how, name: String(name || '').slice(0, 200), at: Date.now(), sig: sigOf(json) };
  fileNote = counts && counts.some(([, n]) => n > 0) ? { sig: fileMark.sig, counts } : null;
  try { if (leftBehind()) park({ ...slotNow, at: Date.now(), file: fileMark, json }); else localStorage.setItem(FILE, JSON.stringify(fileMark)); } catch { /* kept for this visit */ }
  renderFileState(json);
}
/** Say beside the project buttons why a file was not opened. */
function fileError(key) { fileNote = { sig: sigOf(JSON.stringify(site)), error: key }; renderFileState(); }

/** The page being edited, and its sections (the live array). */
const pg = () => pagesOf(site).find((p) => p.id === currentPage) || pagesOf(site)[0];
const secs = () => pg().sections;
const rawPage = () => (site.pages || []).find((p) => p.uid === currentPage) || null;

// ------------------------------------------------------------------ undo / redo (D-028)
// Snapshots of the whole site JSON. Edits within 400 ms (typing) collapse into one step.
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
  site = JSON.parse(json);
  if (giveId(site)) json = JSON.stringify(site); // the site a share link replaced, saved before site ids
  hist.cur = json;
  if (!pagesOf(site).some((p) => p.id === currentPage)) currentPage = HOME;
  if (!secs().some((x) => x.uid === selected)) selected = secs()[0] && secs()[0].uid;
  editLang = site.lang || 'en';
  $('cx-lang').value = site.lang; $('cx-theme').value = site.theme; $('cx-accent').value = site.accent; $('cx-style').value = styleOf(site); $('cx-motion').value = motionOf(site); $('cx-progress').checked = progressOf(site);
  fillMeta(); fillBusiness(); save(); rebuildPreview(); renderPages(); renderPageSettings(); fillAddTypes(); renderList(); renderEditor(); histButtons();
  hist.restoring = false;
}
// Page title and description are per page language; the site address is one value (D-038).
function fillMeta() {
  const d = site.lang === 'he' ? 'rtl' : 'ltr';
  $('cx-title').value = (site.title && site.title[site.lang]) || ''; $('cx-title').dir = d;
  $('cx-desc').value = (site.description && site.description[site.lang]) || ''; $('cx-desc').dir = d;
  $('cx-url').value = site.url || '';
}
function undo() {
  commitHist(); if (!hist.past.length) return false;
  const had = reviewIds();
  hist.future.push(hist.cur); restore(hist.past.pop());
  const now = reviewIds(); forgetIds(new Set([...had].filter((id) => !now.has(id)))); // a client's reply undone can come again
  page.report(T('cx.undone')); return true;
}
function redo() {
  commitHist(); if (!hist.future.length) return false;
  const had = reviewIds();
  hist.past.push(hist.cur); restore(hist.future.pop());
  rememberIds([...reviewIds()].filter((id) => !had.has(id)));
  page.report(T('cx.redone')); return true;
}

const $ = (id) => document.getElementById(id);
const preview = () => $('cx-site');
const uid = () => 's' + Math.random().toString(36).slice(2, 8);
const secLabel = (s) => { const d = SECTION_TYPES[s.type]; return d ? (L() === 'he' ? d.labelHe : d.label) : s.type; };
const secTitle = (s) => { const c = copyOf(s, site.lang, site.business); return c.heading || c.brand || c.text || c.label || c.button || ''; };

// ------------------------------------------------------------------ preview
function applySiteLook() { applyLook(preview(), site, site.lang); }
/**
 * What the preview shows for the current page, in order: the shared header, the page's main heading
 * (a page without a 3D hero), its sections and the shared footer. Shared parts belong to the home page.
 */
function viewItems() {
  const v = pageView(site, currentPage);
  const own = new Set(secs().map((s) => s.uid));
  const ph = !!v.pageName && !v.sections.some(isHero);
  const items = [];
  if (ph && !v.sections.some((s) => s.type === 'header')) items.push({ key: PAGEHEAD, view: v });
  for (const s of v.sections) {
    items.push({ key: s.uid, sec: s, shared: !own.has(s.uid), view: v });
    if (ph && s.type === 'header' && !items.some((i) => i.key === PAGEHEAD)) items.push({ key: PAGEHEAD, view: v });
  }
  return items;
}
function mountItem(it, before) {
  const part = it.key === PAGEHEAD ? renderPageHead(it.view.pageName, site.lang)
    : renderSection(it.sec, site.lang, { preview: true, business: site.business, imageUrls, motion: motionOf(site), theme: site.theme, ...(it.sec.type === 'header' ? { nav: it.view.nav } : {}) });
  parts.set(it.key, part);
  markFilm(part, it.sec); markModel(part, it.sec);
  preview().insertBefore(part.el, before || null);
  if (it.shared) part.el.dataset.shared = 'true';
  else if (it.sec) part.el.addEventListener('click', () => { if (selected !== it.sec.uid) select(it.sec.uid, false); }, true);
  return part;
}
function rebuildPreview() {
  parts.forEach((p) => p.destroy()); parts.clear();
  preview().replaceChildren();
  applySiteLook();
  for (const it of viewItems()) mountItem(it);
  syncProgress(preview(), site);
  markSelected();
}
function refreshSection(u, full) {
  const it = viewItems().find((i) => i.key === u); const old = parts.get(u);
  if (!it || it.shared) return;
  if (!full && old && old.patchCopy && old.patchCopy(it.sec, site.lang)) { markSelected(); return; }
  const scroller = $('cx-preview'), top = scroller.scrollTop;
  const next = old ? old.el.nextSibling : null;
  if (old) old.destroy();
  mountItem(it, next);
  scroller.scrollTop = top;
  markSelected();
}
/** Re-render the header (its page list) and the page heading after a page was added, renamed or moved. */
function refreshChrome() {
  const items = viewItems();
  if (items.some((i) => i.key === PAGEHEAD) !== parts.has(PAGEHEAD)) { rebuildPreview(); return; }
  for (const it of items) {
    if (it.key !== PAGEHEAD && !(it.sec && it.sec.type === 'header')) continue;
    const old = parts.get(it.key); const next = old ? old.el.nextSibling : null;
    if (old) old.destroy();
    mountItem(it, next);
  }
  markSelected();
}
function reorderPreview() { for (const it of viewItems()) { const p = parts.get(it.key); if (p) preview().append(p.el); } }
function markSelected() {
  // The preview also shows each section's review state as a small tag (D-052). It is drawn by CSS with
  // empty alternative text: the section list says the same to assistive technology.
  const byUid = new Map(viewItems().filter((i) => i.sec).map((i) => [i.key, i.sec]));
  parts.forEach((p, u) => {
    p.el.toggleAttribute('data-selected', u === selected);
    const s = byUid.get(u), tag = s ? reviewTag(s) : '', mark = s ? reviewOf(s).mark : '';
    if (tag) p.el.dataset.reviewTag = tag; else delete p.el.dataset.reviewTag;
    if (mark) p.el.dataset.reviewMark = mark; else delete p.el.dataset.reviewMark;
  });
}
// Links in the preview do not leave the composer: a page of the site (index.html, contact.html#form)
// opens here, an #anchor scrolls, anything else is reported. Buttons hand their links over the same way.
function followPreviewLink(href) {
  const [file, hash] = href.split('#');
  const pg2 = file ? pagesOf(site).find((p) => p.file === file) : null;
  if (file && !pg2) { page.report(`${T('cx.linkHere')}: ${href}`); return; }
  if (pg2 && pg2.id !== currentPage) showPage(pg2.id);
  if (hash) { const n = preview().querySelector(`[id="${CSS.escape(hash)}"]`); if (n) n.scrollIntoView({ block: 'start' }); }
}
function wirePreviewLinks() {
  preview().addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || !preview().contains(a)) return;
    e.preventDefault();
    if (a.dataset.page) showPage(a.dataset.page); else followPreviewLink(a.getAttribute('href'));
  });
  preview().addEventListener('cx-preview-link', (e) => followPreviewLink(String(e.detail && e.detail.href || '')));
}

// ------------------------------------------------------------------ pages (D-040)
/** Show a page. `select`: the section to select there (the check and the export return to the section the user had). */
function showPage(id, { quiet = false, select: want = null } = {}) {
  if (!pagesOf(site).some((p) => p.id === id)) id = HOME;
  currentPage = id;
  const list = secs();
  if (want && list.some((s) => s.uid === want)) selected = want;
  else if (!list.some((s) => s.uid === selected)) selected = ((list.find((s) => s.type !== 'header') || list[0]) || {}).uid || null;
  rebuildPreview(); renderPages(); renderPageSettings(); fillAddTypes(); renderList(); renderEditor();
  $('cx-preview').scrollTop = 0;
  if (!quiet) page.report(`${T('cx.pageShown')}: ${nameOf(pg(), site.lang)}`);
}
function renderPages() {
  const ol = $('cx-pages'); ol.replaceChildren();
  const list = pagesOf(site);
  list.forEach((p, i) => {
    const cur = p.id === currentPage, name = nameOf(p, site.lang);
    const li = h('li', { class: 'cx-item', 'data-page-id': p.id, 'aria-current': cur ? 'true' : false });
    const pick = h('button', { type: 'button', class: 'cx-pick', 'data-act': 'show-page', 'aria-pressed': String(cur) },
      h('span', { class: 'cx-idx' }, String(i + 1).padStart(2, '0')), h('b', { dir: 'auto' }, name), h('small', { dir: 'ltr' }, p.file));
    const tools = h('span', { class: 'cx-tools' });
    if (p.id !== HOME) tools.append(
      h('button', { type: 'button', class: 'cx-mini', 'data-act': 'page-up', 'aria-label': `${T('cx.pageUp')}: ${name}`, disabled: i === 1 }, '↑'),
      h('button', { type: 'button', class: 'cx-mini', 'data-act': 'page-down', 'aria-label': `${T('cx.pageDown')}: ${name}`, disabled: i === list.length - 1 }, '↓'),
      h('button', { type: 'button', class: 'cx-mini', 'data-act': 'page-remove', 'aria-label': `${T('cx.pageRemove')}: ${name}` }, '✕'));
    li.append(pick, tools); ol.append(li);
  });
  $('cx-add-page').disabled = list.length >= MAX_PAGES;
}
function renderPageSettings() {
  const box = $('cx-page-settings'); box.replaceChildren();
  const raw = rawPage();
  if (!raw) { box.append(h('p', { class: 'cx-muted' }, T('cx.homeNote'))); return; }
  const d = site.lang === 'he' ? 'rtl' : 'ltr';
  const name = h('input', { id: 'cx-page-name', type: 'text', maxlength: '60', dir: d });
  name.value = (raw.name && raw.name[site.lang]) || '';
  if (site.lang === 'he' && raw.name && raw.name.en) name.placeholder = raw.name.en;
  name.addEventListener('input', () => {
    raw.name = { ...(raw.name || {}), [site.lang]: name.value }; save(); refreshChrome();
    const b = document.querySelector(`[data-page-id="${raw.uid}"] b`); if (b) b.textContent = nameOf(raw, site.lang);
  });
  const slug = h('input', { id: 'cx-page-slug', type: 'text', maxlength: '40', dir: 'ltr', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-describedby': 'cx-page-slug-msg' });
  slug.value = raw.slug;
  const msg = h('p', { id: 'cx-page-slug-msg', class: 'cx-muted cx-slugmsg', 'aria-live': 'polite' });
  const where = () => { msg.textContent = `${T('cx.pageAt')}: ${(site.url || '').replace(/\/?$/, '/')}${raw.slug}.html`; msg.classList.remove('cx-err'); slug.removeAttribute('aria-invalid'); };
  slug.addEventListener('input', () => {
    const v = slug.value.trim().toLowerCase();
    const why = slugProblem(site, v, raw.uid);
    if (!why) {
      raw.slug = v; save(); refreshChrome(); where();
      const sm = document.querySelector(`[data-page-id="${raw.uid}"] small`); if (sm) sm.textContent = `${v}.html`;
      return;
    }
    const tip = slugify(v);
    msg.textContent = T(`cx.slug.${why}`) + (why === 'format' && tip && !slugProblem(site, tip, raw.uid) ? ` ${T('cx.slugTry')}: ${tip}` : '');
    msg.classList.add('cx-err'); slug.setAttribute('aria-invalid', 'true');
  });
  where();
  const desc = h('textarea', { id: 'cx-page-desc', rows: '3', maxlength: '320', dir: d });
  desc.value = (raw.description && raw.description[site.lang]) || '';
  desc.addEventListener('input', () => { raw.description = { ...(raw.description || {}), [site.lang]: desc.value }; save(); });
  box.append(field(T('cx.pageName'), name, 'cx-page-name'),
    field(T('cx.pageSlug'), h('span', { class: 'cx-slug', dir: 'ltr' }, h('span', { class: 'cx-muted', 'aria-hidden': 'true' }, '/'), slug, h('span', { class: 'cx-muted', 'aria-hidden': 'true' }, '.html')), 'cx-page-slug'),
    msg, field(T('cx.pageDesc'), desc, 'cx-page-desc'), h('p', { class: 'cx-muted' }, T('cx.sharedNote')));
}
function addPage(type) {
  const tpl = PAGE_TEMPLATES[type]; if (!tpl) return;
  if (pagesOf(site).length >= MAX_PAGES) { page.report(T('cx.maxPages')); return; }
  site.pages = Array.isArray(site.pages) ? site.pages : [];
  let id = 'p' + Math.random().toString(36).slice(2, 8);
  while (pagesOf(site).some((p) => p.id === id)) id += 'x';
  const p = { uid: id, slug: freeSlug(site, tpl.slug), name: clone(tpl.name), description: clone(tpl.description), sections: tpl.sections.map((s) => ({ ...clone(s), uid: uid() })) };
  // Where the site has business details, the new page's sections take them instead of sample values (D-046).
  for (const s of p.sections) for (const [k, key] of Object.entries(BUSINESS_FIELDS[s.type] || {})) if (businessValue(site.business, key, site.lang)) for (const l of ['en', 'he']) if (s.copy && s.copy[l]) delete s.copy[l][k];
  let moved = false;
  if (type === 'accessibility') {
    // One statement per site: a statement that is already on the site moves here, with its text.
    for (const q of pagesOf(site)) { const i = q.sections.findIndex((s) => s.type === 'access'); if (i >= 0) { p.sections = [q.sections.splice(i, 1)[0]]; moved = true; break; } }
  }
  site.pages.push(p); save();
  showPage(p.uid, { quiet: true });
  page.report(`${T('cx.pageAdded')}: ${nameOf(p, site.lang)}${moved ? ` · ${T('cx.statementMoved')}` : ''}`);
  const b = document.querySelector(`[data-page-id="${p.uid}"] [data-act=show-page]`); if (b) b.focus();
}
function removePage(id) {
  const i = (site.pages || []).findIndex((p) => p.uid === id); if (i < 0) return;
  const [p] = site.pages.splice(i, 1);
  save();
  if (currentPage === id) showPage(HOME, { quiet: true }); else { renderPages(); refreshChrome(); }
  page.report(`${T('cx.pageRemoved')}: ${nameOf(p, site.lang)}`);
  const left = document.querySelectorAll('#cx-pages [data-act=show-page]'); const b = left[Math.min(i + 1, left.length - 1)]; if (b) b.focus();
}
function movePage(id, d) {
  const list = site.pages || [], i = list.findIndex((p) => p.uid === id), j = i + d;
  if (i < 0 || j < 0 || j >= list.length) return;
  const [p] = list.splice(i, 1); list.splice(j, 0, p);
  save(); renderPages(); refreshChrome();
  const btn = document.querySelector(`[data-page-id="${id}"] [data-act="${d < 0 ? 'page-up' : 'page-down'}"]`);
  (btn && !btn.disabled ? btn : document.querySelector(`[data-page-id="${id}"] [data-act=show-page]`)).focus();
  page.report(`${T('cx.pageMoved')} ${j + 2}`);
}
function wirePages() {
  $('cx-pages').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const id = b.closest('[data-page-id]').dataset.pageId, a = b.dataset.act;
    if (a === 'show-page') showPage(id); else if (a === 'page-up') movePage(id, -1); else if (a === 'page-down') movePage(id, 1); else if (a === 'page-remove') removePage(id);
  });
  $('cx-add-page').addEventListener('click', () => addPage($('cx-add-page-type').value));
}
function fillPageTypes() {
  const sel = $('cx-add-page-type'), v = sel.value;
  sel.replaceChildren(...Object.keys(PAGE_TEMPLATES).map((k) => h('option', { value: k }, T(`cx.pg.${k}`))));
  if (v) sel.value = v;
}

// ------------------------------------------------------------------ section list
function renderList() {
  const ol = $('cx-sections'); ol.replaceChildren();
  const list = secs();
  list.forEach((s, i) => {
    const li = h('li', { class: 'cx-item', 'data-sec-uid': s.uid, draggable: 'true', 'aria-current': s.uid === selected ? 'true' : false });
    // Review state (D-052) is part of the button's text, so it is in its accessible name too.
    const r = reviewOf(s), open = r.notes.filter((n) => !n.done).length;
    const badges = r.mark || open ? h('span', { class: 'cx-badges' },
      r.mark ? h('span', { class: 'cx-badge', 'data-mark': r.mark }, h('span', { 'aria-hidden': 'true' }, `${MARK_INFO[r.mark].sign} `), markWords(r.mark)) : '',
      open ? h('span', { class: 'cx-badge cx-badge--notes', 'data-open-notes': String(open) }, `${T('cx.notesCount')}: ${open}`) : '') : '';
    const pick = h('button', { type: 'button', class: 'cx-pick', 'data-act': 'select', 'aria-pressed': String(s.uid === selected), 'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown Shift+Alt+ArrowDown Delete' },
      h('span', { class: 'cx-idx' }, String(i + 1).padStart(2, '0')), h('b', {}, secLabel(s)), h('small', { dir: 'auto' }, secTitle(s)), badges);
    const up = h('button', { type: 'button', class: 'cx-mini', 'data-act': 'up', 'aria-label': `${T('cx.up')}: ${secLabel(s)}`, disabled: i === 0 }, '↑');
    const down = h('button', { type: 'button', class: 'cx-mini', 'data-act': 'down', 'aria-label': `${T('cx.down')}: ${secLabel(s)}`, disabled: i === list.length - 1 }, '↓');
    // A site has one header and one footer (D-040), so those two are not duplicated.
    const dup = h('button', { type: 'button', class: 'cx-mini', 'data-act': 'dup', 'aria-label': `${T('cx.duplicate')}: ${secLabel(s)}`, title: T('cx.duplicate'), disabled: s.type === 'header' || s.type === 'footer' }, '⧉');
    const del = h('button', { type: 'button', class: 'cx-mini', 'data-act': 'remove', 'aria-label': `${T('cx.remove')}: ${secLabel(s)}` }, '✕');
    li.append(pick, h('span', { class: 'cx-tools' }, up, down, dup, del));
    ol.append(li);
  });
  const head = $('cx-sections-h'); if (head) head.textContent = currentPage === HOME ? T('cx.sections') : `${T('cx.sections')}: ${nameOf(pg(), site.lang)}`;
  renderInbox();
}
/** Move a section up (-1) or down (1). Focus stays on the arrow used, or on the section when moved from the keyboard (`fromPick`). */
function move(u, d, fromPick = false) {
  const list = secs(), i = list.findIndex((s) => s.uid === u), j = i + d;
  if (i < 0 || j < 0 || j >= list.length) return;
  const [s] = list.splice(i, 1); list.splice(j, 0, s);
  renderList(); reorderPreview(); save();
  const btn = document.querySelector(`[data-sec-uid="${u}"] [data-act="${d < 0 ? 'up' : 'down'}"]`);
  (btn && !btn.disabled && !fromPick ? btn : document.querySelector(`[data-sec-uid="${u}"] [data-act=select]`)).focus();
  page.report(`${T('cx.moved')} ${j + 1}`);
}
/** A copy of a section right after it, selected (D-053). The copy starts without the original's notes. */
function duplicate(u) {
  const list = secs(), i = list.findIndex((s) => s.uid === u);
  if (i < 0 || list[i].type === 'header' || list[i].type === 'footer') return;
  const copy = { ...clone(withoutReview(list[i])), uid: uid() };
  list.splice(i + 1, 0, copy);
  const items = viewItems(), idx = items.findIndex((x) => x.key === copy.uid);
  const next = items.slice(idx + 1).map((x) => parts.get(x.key)).find(Boolean);
  mountItem(items[idx], next ? next.el : null);
  select(copy.uid, true); save();
  const b = document.querySelector(`[data-sec-uid="${copy.uid}"] [data-act=select]`); if (b) b.focus();
  page.report(`${T('cx.duplicated')}: ${secLabel(copy)}`);
}
/** Remove a section. `hint`: also say that Undo brings it back (the Delete key, which has no visible button to look at). */
function remove(u, { hint = false } = {}) {
  const list = secs(), i = list.findIndex((s) => s.uid === u); if (i < 0) return;
  const [s] = list.splice(i, 1);
  const p = parts.get(u); if (p) p.destroy(); parts.delete(u);
  if (selected === u) selected = list[Math.min(i, list.length - 1)]?.uid || null;
  renderList(); renderEditor(); save(); markSelected();
  if (s.type === 'header' || s.type === 'footer' || isHero(s)) refreshChrome();
  page.report(`${T('cx.removed')}: ${secLabel(s)}${hint ? ` · ${T('cx.undoHint')}` : ''}`);
}
function add(type) {
  const def = SECTION_TYPES[type]; if (!def) return;
  const tpl = Object.values(TEMPLATES).map((t) => t.sections.find((s) => s.type === type)).find(Boolean) || SECTION_SAMPLES[type];
  const sec = tpl ? { ...clone(tpl), uid: uid() } : { uid: uid(), type, params: {}, copy: { en: {}, he: {} } };
  // Where the site has business details, the new section takes them instead of its sample values (D-046).
  for (const [k, key] of Object.entries(BUSINESS_FIELDS[type] || {})) if (businessValue(site.business, key, site.lang)) for (const l of ['en', 'he']) if (sec.copy && sec.copy[l]) delete sec.copy[l][k];
  const list = secs();
  let at = Math.max(0, list.findIndex((s) => s.uid === selected) + 1) || list.length;
  // A 3D phone added to a home page without an opening becomes its opening, at the top (D-069).
  if (isDeviceType(type) && currentPage === HOME && !list.some(isHero)) { sec.params = { ...sec.params, role: 'hero' }; at = list[0] && list[0].type === 'header' ? 1 : 0; }
  list.splice(at, 0, sec);
  if (HERO_TYPES.includes(type) && currentPage !== HOME) refreshChrome(); // the page heading gives way to the hero's h1
  const items = viewItems(), idx = items.findIndex((i) => i.key === sec.uid);
  const next = items.slice(idx + 1).map((i) => parts.get(i.key)).find(Boolean);
  if (!parts.has(sec.uid)) mountItem(items[idx], next ? next.el : null);
  select(sec.uid, true); save();
  page.report(`${T('cx.added')}: ${secLabel(sec)}`);
}
function select(u, scroll) {
  selected = u; renderList(); renderEditor(); markSelected();
  const p = parts.get(u);
  if (scroll && p) p.el.scrollIntoView({ block: 'start', behavior: 'auto' });
}
/** Select a section on any page (the quality check's "Go to section"). */
function goTo(u) {
  const id = pageOfSection(site, u);
  if (id && id !== currentPage) showPage(id, { quiet: true });
  select(u, true);
  const b = document.querySelector(`[data-sec-uid="${u}"] [data-act=select]`); if (b) b.focus();
}

// drag and drop (pointer users; the arrow buttons are the keyboard path)
let dragUid = null;
function wireList() {
  const ol = $('cx-sections');
  ol.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const u = b.closest('[data-sec-uid]').dataset.secUid;
    const a = b.dataset.act;
    if (a === 'select') select(u, true); else if (a === 'up') move(u, -1); else if (a === 'down') move(u, 1); else if (a === 'dup') duplicate(u); else if (a === 'remove') remove(u);
  });
  // The keyboard on a section in the list (D-053): arrows go to the previous or next section, Alt+arrows
  // move it, Shift+Alt+Down duplicates it and Delete removes it (Undo brings it back).
  ol.addEventListener('keydown', (e) => {
    const b = e.target.closest && e.target.closest('button[data-act=select]'); if (!b) return;
    const u = b.closest('[data-sec-uid]').dataset.secUid, list = secs(), i = list.findIndex((s) => s.uid === u);
    const focusAt = (k) => { const n = list[k] && document.querySelector(`[data-sec-uid="${list[k].uid}"] [data-act=select]`); if (n) n.focus(); };
    const up = e.key === 'ArrowUp', down = e.key === 'ArrowDown';
    if ((up || down) && e.altKey && e.shiftKey && down && !e.ctrlKey && !e.metaKey) { e.preventDefault(); duplicate(u); }
    else if ((up || down) && e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); move(u, up ? -1 : 1, true); }
    else if ((up || down) && !e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); focusAt(i + (up ? -1 : 1)); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); focusAt(e.key === 'Home' ? 0 : list.length - 1); }
    else if (e.key === 'Delete' && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); remove(u, { hint: true }); focusAt(Math.min(i, list.length - 1)); }
  });
  ol.addEventListener('dragstart', (e) => { const li = e.target.closest('[data-sec-uid]'); if (!li) return; dragUid = li.dataset.secUid; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragUid); li.classList.add('is-drag'); });
  ol.addEventListener('dragend', () => { dragUid = null; ol.querySelectorAll('.is-drag,.is-over').forEach((n) => n.classList.remove('is-drag', 'is-over')); });
  ol.addEventListener('dragover', (e) => { if (!dragUid) return; e.preventDefault(); const li = e.target.closest('[data-sec-uid]'); ol.querySelectorAll('.is-over').forEach((n) => n.classList.remove('is-over')); if (li) li.classList.add('is-over'); });
  ol.addEventListener('drop', (e) => {
    e.preventDefault(); const li = e.target.closest('[data-sec-uid]'); if (!dragUid || !li) return;
    const list = secs(), from = list.findIndex((s) => s.uid === dragUid), to = list.findIndex((s) => s.uid === li.dataset.secUid);
    if (from < 0 || to < 0 || from === to) return;
    const [s] = list.splice(from, 1); list.splice(to, 0, s);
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
  for (const s of secs()) { const sm = document.querySelector(`[data-sec-uid="${s.uid}"] small`); if (sm) sm.textContent = secTitle(s); }
}

// ------------------------------------------------------------------ review: marks and notes (D-052)
// A status mark and notes with replies on each section. Changing them saves and updates the list, the
// preview's tags and the open-notes list; the section itself is not rendered again.
const ME = 'studio-composer:me';
const myName = () => { try { return localStorage.getItem(ME) || ''; } catch { return ''; } };
const markWords = (m) => (m ? MARK_INFO[m][L() === 'he' ? 'he' : 'en'] : '');
const fmtTime = (at) => (at ? new Intl.DateTimeFormat(L() === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(at) : '');
/** The short words shown for a section's review state ("⌛ Waiting for the client · Notes: 2"), or ''. */
function reviewTag(sec) {
  const r = reviewOf(sec), open = r.notes.filter((n) => !n.done).length;
  return [r.mark ? `${MARK_INFO[r.mark].sign} ${markWords(r.mark)}` : '', open ? `${T('cx.notesCount')}: ${open}` : ''].filter(Boolean).join(' · ');
}
const reviewOpen = new Set(); // sections whose review panel is open in this visit
const reviewShowDone = new Set(); // sections showing their resolved notes
function reviewChanged(sec, message, focusSel) {
  reviewOpen.add(sec.uid); // the panel being worked in stays open
  save(); renderList(); markSelected(); renderReview(sec);
  if (message) page.report(message);
  if (focusSel) { const n = document.querySelector(`#cx-editor ${focusSel}`); if (n) n.focus(); }
}
/** The "Notes and status" panel of the selected section. */
function reviewPanel(sec) {
  const r = reviewOf(sec), open = r.notes.filter((n) => !n.done), done = r.notes.filter((n) => n.done);
  const d = h('details', { class: 'cx-group cx-review', 'data-review': '' });
  d.open = reviewOpen.has(sec.uid) || open.length > 0;
  d.addEventListener('toggle', () => { if (d.open) reviewOpen.add(sec.uid); else reviewOpen.delete(sec.uid); });
  const tag = reviewTag(sec);
  d.append(h('summary', {}, h('span', {}, T('cx.reviewTitle')), tag ? h('small', { class: 'cx-review__tag' }, tag) : ''));
  // Status
  const mid = `cx-mark-${sec.uid}`;
  const sel = h('select', { id: mid, 'data-review-mark': '' }, h('option', { value: '' }, T('cx.markNone')), ...MARKS.map((m) => h('option', { value: m }, `${MARK_INFO[m].sign} ${markWords(m)}`)));
  sel.value = r.mark;
  sel.addEventListener('change', () => { setMark(sec, sel.value); reviewChanged(sec, sel.value ? `${T('cx.mark')}: ${markWords(sel.value)}` : T('cx.markCleared'), '[data-review-mark]'); });
  d.append(field(T('cx.mark'), sel, mid));
  // Notes: the open ones, then (on request) the resolved ones
  const list = h('ol', { class: 'cx-rnotes', 'aria-label': T('cx.notes') });
  const showDone = reviewShowDone.has(sec.uid);
  for (const n of [...open, ...(showDone ? done : [])]) list.append(noteItem(sec, n));
  if (r.notes.length) d.append(list); else d.append(h('p', { class: 'cx-muted' }, T('cx.notesNone')));
  if (done.length) {
    const tog = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-notes-done': '', 'aria-expanded': String(showDone) }, `${T(showDone ? 'cx.notesHideDone' : 'cx.notesShowDone')} (${done.length})`);
    tog.addEventListener('click', () => { if (reviewShowDone.has(sec.uid)) reviewShowDone.delete(sec.uid); else reviewShowDone.add(sec.uid); renderReview(sec); const b = document.querySelector('#cx-editor [data-notes-done]'); if (b) b.focus(); });
    d.append(tog);
  }
  // A new note
  const nid = `cx-rnote-new-${sec.uid}`, meId = `cx-me-${sec.uid}`;
  const ta = h('textarea', { id: nid, rows: '2', maxlength: '2000', dir: 'auto', 'data-note-new': '', 'aria-keyshortcuts': 'Control+Enter' });
  const me = h('input', { id: meId, type: 'text', maxlength: '60', autocomplete: 'name', dir: 'auto', 'data-me': '' }); me.value = myName();
  me.addEventListener('change', () => { try { localStorage.setItem(ME, me.value.trim()); } catch { /* storage blocked */ } });
  const addBtn = h('button', { type: 'button', class: 'cx-btn', 'data-note-add': '' }, T('cx.noteAdd'));
  const submit = () => {
    if (!ta.value.trim()) { ta.focus(); return; }
    try { localStorage.setItem(ME, me.value.trim()); } catch { /* storage blocked */ }
    reviewOpen.add(sec.uid);
    if (addNote(sec, { by: me.value, text: ta.value })) reviewChanged(sec, T('cx.noteAdded'), '[data-note-new]');
  };
  addBtn.addEventListener('click', submit);
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); } });
  d.append(h('div', { class: 'cx-rnote-new' }, field(T('cx.noteNew'), ta, nid), field(T('cx.me'), me, meId), addBtn), h('p', { class: 'cx-muted' }, T('cx.notesPrivate')));
  return d;
}
function noteItem(sec, n) {
  const who = n.by || T('cx.noName');
  const li = h('li', { class: `cx-rnote${n.done ? ' is-done' : ''}`, 'data-note-id': n.id });
  const meta = (x) => h('p', { class: 'cx-rnote__meta' }, h('b', { dir: 'auto' }, x.by || T('cx.noName')), x.at ? ' · ' : '', x.at ? h('time', { datetime: new Date(x.at).toISOString() }, fmtTime(x.at)) : '');
  li.append(meta(n));
  if (n.done) li.querySelector('.cx-rnote__meta').append(` · ✓ ${T('cx.noteResolved')}`);
  li.append(h('p', { class: 'cx-rnote__text', dir: 'auto' }, n.text));
  if (n.replies && n.replies.length) {
    li.append(h('ol', { class: 'cx-replies', 'aria-label': T('cx.replies') }, ...n.replies.map((x) => {
      const del = h('button', { type: 'button', class: 'cx-mini', 'data-reply-del': x.id, 'aria-label': `${T('cx.replyDelete')}: ${x.by || T('cx.noName')}` }, '✕');
      del.addEventListener('click', () => { deleteReply(sec, n.id, x.id); reviewChanged(sec, T('cx.replyDeleted'), `[data-note-id="${n.id}"] [data-note-reply]`); });
      return h('li', { 'data-reply-id': x.id }, h('div', { class: 'cx-reply__head' }, meta(x), del), h('p', { class: 'cx-rnote__text', dir: 'auto' }, x.text));
    })));
  }
  const reply = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-note-reply': '', 'aria-expanded': 'false', 'aria-label': `${T('cx.noteReply')}: ${who}` }, T('cx.noteReply'));
  const doneBtn = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-note-done': '', 'aria-label': `${T(n.done ? 'cx.noteReopen' : 'cx.noteDone')}: ${who}` }, T(n.done ? 'cx.noteReopen' : 'cx.noteDone'));
  const del = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-note-del': '', 'aria-label': `${T('cx.noteDelete')}: ${who}` }, T('cx.noteDelete'));
  li.append(h('div', { class: 'cx-rnote__acts' }, reply, doneBtn, del));
  // The reply form opens under the note
  const rid = `cx-reply-${n.id}`;
  const rta = h('textarea', { id: rid, rows: '2', maxlength: '2000', dir: 'auto', 'data-reply-text': '', 'aria-keyshortcuts': 'Control+Enter' });
  const send = h('button', { type: 'button', class: 'cx-btn', 'data-reply-send': '' }, T('cx.noteSend'));
  const cancel = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost' }, T('cx.cancel'));
  const form = h('div', { class: 'cx-reply-form', hidden: true }, field(T('cx.noteReplyLabel'), rta, rid), h('div', { class: 'cx-rnote__acts' }, send, cancel));
  li.append(form);
  const sendReply = () => {
    if (!rta.value.trim()) { rta.focus(); return; }
    if (addReply(sec, n.id, { by: myName(), text: rta.value })) reviewChanged(sec, T('cx.noteReplied'), `[data-note-id="${n.id}"] [data-note-reply]`);
  };
  reply.addEventListener('click', () => { form.hidden = false; reply.setAttribute('aria-expanded', 'true'); rta.focus(); });
  cancel.addEventListener('click', () => { form.hidden = true; reply.setAttribute('aria-expanded', 'false'); reply.focus(); });
  send.addEventListener('click', sendReply);
  rta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendReply(); } else if (e.key === 'Escape') cancel.click(); });
  doneBtn.addEventListener('click', () => { setDone(sec, n.id, !n.done); reviewChanged(sec, T(n.done ? 'cx.noteReopenedMsg' : 'cx.noteResolvedMsg'), n.done ? `[data-note-id="${n.id}"] [data-note-done]` : '[data-note-new]'); });
  del.addEventListener('click', () => { deleteNote(sec, n.id); reviewChanged(sec, T('cx.noteDeleted'), '[data-note-new]'); });
  return li;
}
/** Render the selected section's review panel again, in place. */
function renderReview(sec) {
  const old = document.querySelector('#cx-editor [data-review]');
  if (!old || selected !== sec.uid) return;
  old.replaceWith(reviewPanel(sec));
}
/** Everything open on the site, page by page, with a way to each section. */
function renderInbox() {
  const box = $('cx-inbox'); if (!box) return;
  const pages = pagesOf(site), sum = reviewSummary(pages);
  box.replaceChildren();
  if (!sum.used) { box.append(h('p', { class: 'cx-muted' }, T('cx.inboxEmpty'))); return; }
  const counts = [`${T('cx.openNotes')}: ${sum.open}`, ...MARKS.filter((m) => sum.marks[m]).map((m) => `${MARK_INFO[m].sign} ${markWords(m)}: ${sum.marks[m]}`)];
  box.append(h('p', { class: 'cx-inbox__sum', 'data-inbox-sum': '' }, counts.join(' · ')));
  if (!sum.rows.length) { box.append(h('p', { class: 'cx-muted' }, T('cx.inboxDone'))); return; }
  box.append(h('ul', { class: 'cx-inbox__list' }, ...sum.rows.map((r) => {
    const p = pages.find((x) => x.id === r.page), s = p.sections.find((x) => x.uid === r.uid);
    const where = `${pages.length > 1 ? `${nameOf(p, site.lang)} › ` : ''}${secLabel(s)}`;
    const go = h('button', { type: 'button', class: 'cx-btn cx-go', 'data-inbox-go': r.uid }, T('cx.go'));
    go.addEventListener('click', () => { reviewOpen.add(r.uid); goTo(r.uid); });
    return h('li', { 'data-inbox-row': r.uid }, h('b', {}, where), r.mark ? h('span', { class: 'cx-badge', 'data-mark': r.mark }, `${MARK_INFO[r.mark].sign} ${markWords(r.mark)}`) : '',
      ...r.open.slice(0, 3).map((n) => h('p', { class: 'cx-inbox__note', dir: 'auto' }, `${n.by ? `${n.by}: ` : ''}${n.text.length > 90 ? n.text.slice(0, 87) + '…' : n.text}`)),
      r.open.length > 3 ? h('p', { class: 'cx-muted' }, `+${r.open.length - 3}`) : '', go);
  })));
}

// ------------------------------------------------------------------ the client's reply (D-065)
// What the client wrote on the client page comes back as a link (#reply=…) or pasted text. It adds their notes
// and replies, never anything else, as one Undo step. The other open composer tabs add the same: otherwise
// their next save would write the site without the notes. They do not save it then: the tab the reply was
// opened in has, and their copy of the site may be older. Adding is by id, so a tab adds each note once.
const siteTabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('studio-composer:site') : null;
// The ids of what replies brought in, in this browser: a client may send everything again with one new note,
// and a note the builder has resolved and deleted since must not come back. They are written after the site
// they came into (writeSite()): a reply whose notes were not kept can be opened again. Undo forgets what it takes
// away, so a reply added and then undone can be added again; Redo remembers what it brings back.
const SEEN = 'studio-composer:replies-seen', SEEN_MAX = 5000;
const seenIds = () => { try { const v = JSON.parse(localStorage.getItem(SEEN) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
let seenPending = new Set();
function rememberIds(ids) { for (const id of ids) seenPending.add(id); }
function writeSeen() {
  if (!seenPending.size) return;
  try { localStorage.setItem(SEEN, JSON.stringify([...new Set([...seenIds(), ...seenPending])].slice(-SEEN_MAX))); seenPending = new Set(); } catch { /* not kept: the site's own notes still stop repeats */ }
}
function forgetIds(ids) {
  if (!ids.size) return;
  for (const id of ids) seenPending.delete(id);
  try { const all = seenIds(), kept = all.filter((x) => !ids.has(x)); if (kept.length < all.length) localStorage.setItem(SEEN, JSON.stringify(kept)); } catch { /* as it was */ }
}
/** The ids of every note and reply on the site, on every page. */
const reviewIds = () => new Set(allSections(site).flatMap((s) => reviewOf(s).notes.flatMap((n) => [n.id, ...(n.replies || []).map((x) => x.id)])));
/**
 * Add a client's reply to the site and say what happened. `raw`: the reply's data, not yet checked.
 * Returns mergeReply()'s counts, or null when the reply could not be read.
 */
function applyReply(raw, { tell = true, fromTab = false } = {}) {
  const reply = cleanReply(raw);
  if (!reply) { if (tell) page.report(T('cx.replyBad')); return null; }
  // A reply for another site (the builder has a different project open) adds nothing, so it can be opened again
  // once that site is open.
  let moved = '';
  if (!replyFits(allSections(site), reply, site.id)) {
    const other = fromTab ? null : siteForReply(reply);
    if (!other) { if (tell && !fromTab) page.report(T('cx.replyOther')); return null; }
    moved = SW('forReply', { name: nameIn(other) });
    if (!switchTo(other, moved)) return null;
  }
  commitHist();
  // Notes whose section is gone go to the home page's first section after the header, with their context first.
  const first = site.sections.find((s) => s.type !== 'header') || site.sections[0] || null;
  // From another tab comes only what that tab added: this tab adds those even if this browser saw them before.
  const res = mergeReply(allSections(site), reply, first, {
    gone: (about) => T('cx.replyGone').replace('{x}', () => about || '?'),
    answered: (about) => T('cx.replyAnswered').replace('{x}', () => about || '?'),
  }, fromTab ? null : seenIds());
  if (!fromTab) rememberIds(res.handled);
  if (res.notes || res.replies) {
    // From another tab, saving would write this tab's copy of the site over changes made since in other tabs.
    if (fromTab) renderFileState(); else save();
    commitHist(); renderList(); markSelected(); renderInbox();
    const cur = secs().find((s) => s.uid === selected); if (cur) renderReview(cur);
  }
  if (!saveTimer) writeSeen(); // nothing waits to be saved: what was handled is remembered now
  if (!fromTab && siteTabs && res.added.size) {
    const only = (list) => list.filter((e) => res.added.has(e.id));
    siteTabs.postMessage({ reply: { site: reply.site, by: reply.by, on: reply.on, notes: only(reply.notes), replies: only(reply.replies) } });
  }
  if (tell && !(fromTab && !res.notes && !res.replies)) page.report([moved, replyReport(reply, res, fromTab)].filter(Boolean).join(' · '));
  return res;
}
/** The status line after a reply: who, how many notes and replies, and what was not added and why. */
function replyReport(reply, res, fromTab) {
  const who = reply.by || T('cx.replyClient');
  if (!res.notes && !res.replies) return res.full ? T('cx.replyFull').replace('{n}', res.full) : T('cx.replyKnown');
  const parts = [T(fromTab ? 'cx.replyAddedTab' : 'cx.replyAdded').replace('{who}', () => who).replace('{n}', res.notes).replace('{r}', res.replies)];
  if (res.moved) parts.push(T('cx.replyMoved').replace('{n}', res.moved));
  if (res.known) parts.push(T('cx.replyKnownSome').replace('{n}', res.known));
  if (res.full) parts.push(T('cx.replyFull').replace('{n}', res.full));
  return parts.join(' · ');
}
/** The reply in pasted text: a whole link, or only its part from "reply=" on. */
async function replyFromText(text) {
  const m = /(?:^|[#\s])(reply=[zj][A-Za-z0-9_-]+)/.exec(String(text || '').trim());
  return m ? decodeData('reply', m[1]) : null;
}
if (siteTabs) siteTabs.addEventListener('message', (e) => { const m = e.data; if (m && m.reply) applyReply(m.reply, { fromTab: true }); });

function field(label, ctrl, id) { return h('div', { class: 'cx-field' }, h('label', { for: id }, label), ctrl); }
/** A field's label in the composer's language (D-047). */
const labelOf = (f) => (L() === 'he' && f.labelHe ? f.labelHe : f.label);

/**
 * An image field (D-049). The browser's own file input does the choosing (keyboard and screen readers
 * know it). It is visually hidden behind a label styled as a button, in the composer's language,
 * because its own text ("No file chosen") would contradict the thumbnail. A chosen file is resized and
 * stored on this device (images.js); `onChange` receives the reference, or undefined when the image is
 * removed. `inherited`: the image shown comes from the English page.
 */
function imageInput(id, value, onChange, inherited = false, crop = null) {
  const ref = imageRef(value);
  const thumb = h('img', { class: 'cx-imgfield__thumb', alt: '', hidden: true });
  const note = h('small', { class: 'cx-hint', id: `${id}-note` });
  const file = h('input', { id, type: 'file', accept: 'image/*', class: 'cx-sr', 'aria-describedby': `${id}-note`, 'data-image-input': '' });
  const pick = h('label', { for: id, class: 'cx-btn' }, T(!ref ? 'cx.imgChoose' : inherited ? 'cx.imgOwn' : 'cx.imgReplace'));
  const remove = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-image-remove': '', hidden: !ref || inherited }, T('cx.imgRemove'));
  const from = inherited ? `${T('cx.imgInherited')} · ` : '', size = ref ? ltr(`${ref.w} × ${ref.h}`) : '';
  note.textContent = ref ? `${from}${size}` : T('cx.imgHint');
  // Where the section crops the photo, its focal point (D-061); offered once the photo is found on this device.
  const fp = ref && crop ? focusPicker(id, value, crop, thumb, inherited) : null;
  if (ref) {
    imageUrls(ref).then((u) => {
      if (!u) { note.textContent = T('cx.imgMissingHere'); return; }
      thumb.src = u.src; thumb.hidden = false;
      if (fp) fp.load(u.src);
      if (u.name) note.textContent = `${from}${ltr(u.name)} · ${size}`;
    });
  }
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0]; if (!f) return;
    note.textContent = T('cx.imgWorking');
    try { const r = await addImage(f); onChange(r); page.report(`${T('cx.imgAdded')} (${ltr(`${r.w} × ${r.h}`)})`); renderStored(); }
    catch (e) {
      const msg = T(e && e.code === 'big' ? 'cx.imgBig' : e && e.code === 'store' ? 'cx.imgStore' : 'cx.imgBad');
      note.textContent = msg; page.report(msg);
    }
  });
  remove.addEventListener('click', () => { onChange(undefined); page.report(T('cx.imgRemoved')); });
  return h('div', { class: 'cx-imgfield' }, h('div', { class: 'cx-imgfield__row' }, thumb, h('div', { class: 'cx-imgfield__ctl' }, file, pick, remove)), note, ...(fp ? [fp.el] : []));
}

// The frames that crop a photo (D-061), width / height, for the previews under its focal point, and where the
// words sit in them. The cover opening is 1100 × 680 at 1440 × 900 and 350 × 658 on a 390 × 844 phone, as long
// as its words fit in it; with the demo's words their panel is 640 × 394 there, 40 px in, and 318 × 251, 16 px in.
const CROPS = {
  cover: [['cx.focusPhone', 350 / 658, 'phone'], ['cx.focusWide', 1100 / 680, 'wide']],
  gallery: [['cx.focusGallery', 4 / 3, '']],
};
const WORDS = { phone: { w: 91, h: 38, mx: 4.6, my: 2.4 }, wide: { w: 58, h: 58, mx: 3.6, my: 5.9 } }; // per cent of the frame
/** About where a cover opening's words sit for the point p (render.js wordsAway): the panel's place in a frame. */
function wordsBox(kind, p, rtl) {
  const g = WORDS[kind], w = wordsAway(p);
  const side = kind === 'phone' ? 'left' : w.x || (rtl ? 'right' : 'left');
  return `width:${g.w}%;height:${g.h}%;${side}:${g.mx}%;${w.y === 'top' ? 'top' : 'bottom'}:${g.my}%`;
}
const focusOpen = new Set(); // focal-point panels open in this visit, by image field id
/**
 * The focal point of a photo that its section crops (D-061): the part to keep in view. A click or a tap on
 * the photo puts it there, and a mouse can drag it; two number fields set it exactly, by keyboard too. Frames
 * show about what a phone and a computer keep. `onPoint` gets {x, y}, or null for the centre.
 * @returns {{el:HTMLElement, load:(src:string)=>void}}
 */
function focusPicker(id, value, { frames, onPoint, note = '' }, thumb, shared) {
  let p = focusOf(value) || { x: 50, y: 50 };
  const now = h('span', { class: 'cx-focus__now' });
  const det = h('details', { class: 'cx-focus', 'data-focus': '', hidden: true }, h('summary', {}, h('span', {}, T('cx.focus')), now));
  det.open = focusOpen.has(id);
  det.addEventListener('toggle', () => { if (det.open) focusOpen.add(id); else focusOpen.delete(id); });
  const photo = h('img', { alt: '', draggable: 'false' });
  const mark = h('span', { class: 'cx-focus__mark', 'aria-hidden': 'true' });
  const pad = h('div', { class: 'cx-focus__pad', 'data-focus-pad': '' }, photo, mark);
  const num = (axis) => {
    const inp = h('input', { id: `${id}-focus-${axis}`, type: 'number', min: '0', max: '100', step: '1', dir: 'ltr', inputmode: 'numeric', 'data-focus-axis': axis });
    inp.addEventListener('input', () => { const n = Number(inp.value); if (inp.value !== '' && Number.isInteger(n) && n >= 0 && n <= 100) set({ ...p, [axis]: n }, inp); });
    inp.addEventListener('change', () => { inp.value = String(p[axis]); });
    return inp;
  };
  const nx = num('x'), ny = num('y');
  // The words of a cover opening are drawn in its frames as the dark panel they sit on, where they go for this point.
  const rtl = editLang === 'he';
  const views = frames.map(([k, ratio, kind]) => {
    const im = h('img', { alt: '' }), words = kind ? h('span', { class: 'cx-focus__words', 'data-words': kind }) : null;
    return { im, kind, words, el: h('figure', { class: 'cx-focus__view' }, h('div', { class: 'cx-focus__frame', style: `aspect-ratio:${ratio.toFixed(4)}` }, im, ...(words ? [words] : [])), h('figcaption', {}, T(k))) };
  });
  const centre = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-focus-centre': '' }, T('cx.focusReset'));
  const show = (from) => {
    const pos = `${p.x}% ${p.y}%`, mid = p.x === 50 && p.y === 50;
    mark.style.left = `${p.x}%`; mark.style.top = `${p.y}%`;
    for (const v of views) { v.im.style.objectPosition = pos; if (v.words) v.words.setAttribute('style', wordsBox(v.kind, p, rtl)); }
    thumb.style.objectPosition = pos;
    if (from !== nx) nx.value = String(p.x);
    if (from !== ny) ny.value = String(p.y);
    now.textContent = mid ? T('cx.focusCentre') : T('cx.focusAt').replace('{x}', p.x).replace('{y}', p.y);
    centre.disabled = mid;
  };
  function set(next, from) {
    if (next.x === p.x && next.y === p.y) return;
    p = next; show(from);
    onPoint(p.x === 50 && p.y === 50 ? null : { x: p.x, y: p.y });
  }
  centre.addEventListener('click', () => { set({ x: 50, y: 50 }); page.report(T('cx.focusCentred')); nx.focus(); });
  // A mouse or a pen places the point and can drag it. A finger places it with a tap; dragging a finger still
  // scrolls the panel, as it does everywhere else in it.
  const at = (e) => {
    const r = photo.getBoundingClientRect(), c = (n) => Math.max(0, Math.min(100, Math.round(n * 100)));
    return { x: c((e.clientX - r.left) / r.width), y: c((e.clientY - r.top) / r.height) };
  };
  let drag = false, touch = false;
  pad.addEventListener('pointerdown', (e) => {
    touch = e.pointerType === 'touch';
    if (touch || e.button !== 0) return;
    e.preventDefault(); drag = true; pad.setPointerCapture(e.pointerId); set(at(e));
  });
  pad.addEventListener('pointermove', (e) => { if (drag) set(at(e)); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, () => { drag = false; });
  pad.addEventListener('click', (e) => { if (touch) set(at(e)); });
  det.append(
    h('p', { class: 'cx-hint' }, T('cx.focusHint')),
    shared ? h('p', { class: 'cx-hint' }, T('cx.focusShared')) : '',
    pad,
    h('div', { class: 'cx-focus__nums' }, field(T('cx.focusX'), nx, nx.id), field(T('cx.focusY'), ny, ny.id), centre),
    h('p', { class: 'cx-focus__vh' }, T('cx.focusViews')),
    h('div', { class: 'cx-focus__views' }, ...views.map((v) => v.el)),
    note ? h('p', { class: 'cx-hint' }, note) : '');
  show();
  return { el: det, load(src) { photo.src = src; for (const v of views) v.im.src = src; det.hidden = false; } };
}
/** Keep a photo's focal point (D-061) and show it in the preview at once, without rendering the section again. */
function setFocus(sec, holder, key, p) {
  const ref = holder && holder[key];
  if (!imageRef(ref)) return;
  const next = { ...ref };
  if (p) next.focus = p; else delete next.focus;
  holder[key] = next;
  for (const img of preview().querySelectorAll(`[data-uid="${sec.uid}"] img.cx-img[data-img="${ref.id}"]`)) {
    if (p) img.style.setProperty('--cx-focus', `${p.x}% ${p.y}%`); else img.style.removeProperty('--cx-focus');
    const hero = img.closest('.cx-hero--cover'); if (hero) coverWords(hero, p);
  }
  save();
}

/**
 * A list field (D-047): one small form per item, with move, remove and add, in the language being
 * edited. JSON stays available under "Advanced". Typing changes the item in place; adding, moving or
 * removing an item renders the editor again and puts focus back on the matching control.
 */
function listEditor(sec, f, cur) {
  const lang = editLang, dir = lang === 'he' ? 'rtl' : 'ltr';
  const items = Array.isArray(cur[f.name]) ? cur[f.name] : [];
  const en = Array.isArray(sec.copy.en && sec.copy.en[f.name]) ? sec.copy.en[f.name] : [];
  const fs = h('fieldset', { class: 'cx-listed', 'data-list': f.name, 'data-lang': lang }, h('legend', {}, labelOf(f)));
  const det = h('details', { class: 'cx-listed__json' }, h('summary', {}, T('cx.listJson')));
  const err = h('span', { class: 'cx-err', hidden: true }, T('cx.badjson'));
  const ta = h('textarea', { id: `cx-${sec.uid}-${f.name}-${lang}`, rows: '6', spellcheck: 'false', dir: 'ltr', 'data-copy': f.name, 'data-lang': lang, 'aria-label': `${labelOf(f)} (JSON)` });
  const syncJson = () => { if (document.activeElement !== ta) ta.value = Array.isArray(cur[f.name]) ? JSON.stringify(cur[f.name], null, 1) : ''; };
  const set = (next, focusSel) => {
    if (next.length) cur[f.name] = next; else delete cur[f.name];
    renderEditor(); changed(sec.uid, true);
    const n = focusSel && document.querySelector(`#cx-editor [data-list="${f.name}"] ${focusSel}`); if (n) n.focus();
  };
  if (!items.length && lang !== 'en' && en.length) {
    const copyEn = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-list-copy-en': '' }, T('cx.listCopyEn'));
    copyEn.addEventListener('click', () => set(clone(en), '[data-item="0"] :is(input, textarea, select)'));
    fs.append(h('p', { class: 'cx-muted' }, T('cx.listFallback')), copyEn);
  }
  const ol = h('ol', { class: 'cx-listed__items' });
  const itemWord = L() === 'he' ? (f.itemLabelHe || 'פריט') : (f.itemLabel || 'Item');
  items.forEach((it, i) => {
    const name = `${itemWord} ${i + 1}`;
    const tool = (txt, act, label, disabled) => h('button', { type: 'button', class: 'cx-mini', 'data-list-act': act, 'aria-label': `${label}: ${name}`, disabled }, txt);
    const up = tool('↑', 'up', T('cx.up'), i === 0), down = tool('↓', 'down', T('cx.down'), i === items.length - 1), del = tool('✕', 'remove', T('cx.remove'), false);
    const swap = (j) => { const n = [...items]; [n[i], n[j]] = [n[j], n[i]]; return n; };
    up.addEventListener('click', () => { set(swap(i - 1), `[data-item="${i - 1}"] [data-list-act=${i - 1 === 0 ? 'down' : 'up'}]`); page.report(`${T('cx.moved')} ${i}`); });
    down.addEventListener('click', () => { set(swap(i + 1), `[data-item="${i + 1}"] [data-list-act=${i + 1 === items.length - 1 ? 'up' : 'down'}]`); page.report(`${T('cx.moved')} ${i + 2}`); });
    del.addEventListener('click', () => {
      const n = items.filter((_, k) => k !== i);
      set(n, n.length ? `[data-item="${Math.min(i, n.length - 1)}"] [data-list-act=remove]` : '[data-list-add]');
      page.report(`${T('cx.removed')}: ${name}`);
    });
    const li = h('li', { class: 'cx-listed__item', 'data-item': String(i) }, h('div', { class: 'cx-listed__head' }, h('b', {}, name), h('span', { class: 'cx-tools' }, up, down, del)));
    const subs = f.itemKind === 'text' ? [{ name: null, kind: f.multiline ? 'textarea' : 'text', label: f.itemLabel || 'Item', labelHe: f.itemLabelHe }] : f.item;
    for (const sf of subs) {
      const id = `cx-${sec.uid}-${f.name}-${lang}-${i}${sf.name ? `-${sf.name}` : ''}`;
      const val = sf.name ? (it && typeof it === 'object' ? it[sf.name] : undefined) : it;
      if (sf.kind === 'image') {
        const crop = sf.crop ? { frames: CROPS[sf.crop], onPoint: (p) => { setFocus(sec, items[i], sf.name, p); syncJson(); } } : null;
        li.append(field(L() === 'he' && sf.labelHe ? sf.labelHe : sf.label, imageInput(id, val, (r) => {
          const n = [...items], o = { ...(n[i] && typeof n[i] === 'object' ? n[i] : {}) };
          if (r) o[sf.name] = r; else delete o[sf.name];
          n[i] = o; set(n, `[data-item="${i}"] input[type=file]`);
        }, false, crop), id));
        continue;
      }
      let inp;
      if (sf.kind === 'select') { inp = h('select', { id }, ...sf.values.map((v) => h('option', { value: v }, v || '—'))); inp.value = val ?? ''; }
      else if (sf.kind === 'color') { inp = h('input', { id, type: 'color' }); inp.value = /^#[0-9a-f]{6}$/i.test(val || '') ? val : '#888888'; }
      else if (sf.kind === 'number') { inp = h('input', { id, type: 'number', step: 'any', dir: 'ltr' }); inp.value = val ?? ''; }
      else { inp = h(sf.kind === 'textarea' ? 'textarea' : 'input', { id, dir, ...(sf.kind === 'textarea' ? { rows: '2' } : { type: 'text' }) }); inp.value = typeof val === 'string' ? val : ''; }
      if (sf.name) inp.dataset.itemField = sf.name;
      inp.addEventListener(sf.kind === 'select' ? 'change' : 'input', () => {
        const arr = cur[f.name];
        if (!sf.name) arr[i] = inp.value;
        else {
          const o = { ...(arr[i] && typeof arr[i] === 'object' ? arr[i] : {}) };
          const v = sf.kind === 'number' ? (inp.value === '' || !Number.isFinite(Number(inp.value)) ? undefined : Number(inp.value)) : inp.value;
          if (v === undefined || v === '') delete o[sf.name]; else o[sf.name] = v;
          arr[i] = o;
        }
        syncJson(); changed(sec.uid);
      });
      li.append(field(L() === 'he' && sf.labelHe ? sf.labelHe : sf.label, inp, id));
    }
    ol.append(li);
  });
  const add = h('button', { type: 'button', class: 'cx-btn', 'data-list-add': '', disabled: items.length >= (f.max || 12) }, `+ ${T('cx.listAdd')}`);
  add.addEventListener('click', () => {
    const n = [...items, f.itemKind === 'text' ? '' : {}];
    set(n, `[data-item="${n.length - 1}"] :is(input, textarea, select)`);
    page.report(`${T('cx.added')}: ${itemWord} ${n.length}`);
  });
  syncJson();
  ta.addEventListener('input', () => {
    if (!ta.value.trim()) { delete cur[f.name]; err.hidden = true; ta.removeAttribute('aria-invalid'); changed(sec.uid); return; }
    try { const val = JSON.parse(ta.value); if (!Array.isArray(val)) throw new Error('array expected'); cur[f.name] = val; err.hidden = true; ta.removeAttribute('aria-invalid'); changed(sec.uid); }
    catch { err.hidden = false; ta.setAttribute('aria-invalid', 'true'); }
  });
  // The item forms show what the JSON says once it is closed again.
  det.addEventListener('toggle', () => { if (!det.open && !ta.hasAttribute('aria-invalid')) renderEditor(); });
  det.append(ta, err);
  fs.append(ol, add, det);
  return fs;
}

// ------------------------------------------------------------------ business details (D-046)
// Typed once; a section whose own field is empty takes it (BUSINESS_FIELDS in render.js).
const BIZ_LANG = ['name', 'address', 'hours'], BIZ_ONE = ['phone', 'whatsapp', 'email'];
function fillBusiness() {
  const b = site.business || {}, d = site.lang === 'he' ? 'rtl' : 'ltr';
  for (const k of BIZ_LANG) {
    const el = $(`cx-biz-${k}`), v = b[k] && typeof b[k] === 'object' ? b[k] : {};
    el.value = v[site.lang] || ''; el.dir = d; el.placeholder = site.lang !== 'en' && v.en ? v.en : '';
  }
  for (const k of BIZ_ONE) $(`cx-biz-${k}`).value = typeof b[k] === 'string' ? b[k] : '';
}
let bizTimer = 0;
function wireBusiness() {
  for (const k of [...BIZ_LANG, ...BIZ_ONE]) {
    $(`cx-biz-${k}`).addEventListener('input', (e) => {
      const b = site.business = { ...(site.business || {}) };
      if (BIZ_LANG.includes(k)) b[k] = { ...(b[k] && typeof b[k] === 'object' ? b[k] : {}), [site.lang]: e.target.value };
      else b[k] = e.target.value.trim();
      save();
      clearTimeout(bizTimer); bizTimer = setTimeout(refreshBusiness, 260);
    });
  }
}
/** Render again the sections that show business details (the shared header too), and the editor's hints. */
function refreshBusiness() {
  for (const it of viewItems()) {
    if (!it.sec || !BUSINESS_FIELDS[it.sec.type]) continue;
    const old = parts.get(it.key), next = old ? old.el.nextSibling : null;
    if (old) old.destroy();
    mountItem(it, next);
  }
  markSelected(); renderListTitles(); renderEditor();
}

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
    if (f.kind === 'list') { box.append(listEditor(sec, f, cur)); continue; }
    if (f.kind === 'image') {
      // The Hebrew page shows the English image until it gets its own (D-049), and with it the English
      // image's focal point, which is the one edited here then (D-061).
      const own = cur[f.name], en = editLang !== 'en' && sec.copy.en ? sec.copy.en[f.name] : undefined;
      const shared = !imageRef(own) && !!imageRef(en);
      const crop = f.crop && (f.crop !== 'cover' || copyOf(sec, editLang).layout === 'cover')
        ? { frames: CROPS[f.crop], onPoint: (p) => setFocus(sec, shared ? sec.copy.en : cur, f.name, p), note: f.crop === 'cover' ? T('cx.focusCover') : '' } : null;
      box.append(field(labelOf(f), imageInput(id, own || en, (r) => {
        if (r) cur[f.name] = r; else delete cur[f.name];
        renderEditor(); changed(sec.uid, true);
        const n = document.getElementById(id); if (n) n.focus();
      }, shared, crop), id));
      continue;
    }
    if (f.kind === 'select') {
      const sel = h('select', { id, 'data-copy': f.name, 'data-lang': editLang }, ...f.values.map((v) => h('option', { value: v }, f.valueLabels && f.valueLabels[v] ? f.valueLabels[v][L() === 'he' ? 1 : 0] : v)));
      const enV = sec.copy.en && sec.copy.en[f.name];
      sel.value = f.values.includes(cur[f.name]) ? cur[f.name] : f.values.includes(enV) ? enV : f.values[0];
      sel.addEventListener('change', () => {
        cur[f.name] = sel.value; changed(sec.uid, true);
        // Only the cover layout crops the opening's photo, so its focal point comes and goes with it (D-061).
        if (f.name === 'layout' && def.copy.some((x) => x.crop === 'cover')) { renderEditor(); const n = document.getElementById(id); if (n) n.focus(); }
      });
      box.append(field(labelOf(f), sel, id));
      continue;
    }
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
    const row = field(labelOf(f), ctrl, id);
    // A field the business details can fill (D-046) says so, and shows the value it would take.
    const bf = BUSINESS_FIELDS[sec.type] && BUSINESS_FIELDS[sec.type][f.name];
    if (bf && f.kind !== 'json') {
      const bv = businessValue(site.business, bf, editLang);
      const en = editLang !== 'en' && sec.copy.en && typeof sec.copy.en[f.name] === 'string' && sec.copy.en[f.name].trim();
      if (bv && !ctrl.value && !en) ctrl.placeholder = bv;
      row.append(h('small', { class: 'cx-hint', 'data-biz-hint': bf }, bv ? `${T('cx.bizHint')}: ${bv.split('\n')[0]}` : T('cx.bizHintNone')));
    }
    box.append(row);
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
  const effective = { ...Object.fromEntries(meta.params.map((s) => [s.name, s.default])), ...def.toParams(copyOf(sec, site.lang, site.business), sec.params, site.lang) };
  const hidden = def.hideParams ? def.hideParams(sec.params) : [];
  for (const s of meta.params) {
    if (s.kind === 'function' || def.copyParams.includes(s.name) || hidden.includes(s.name) || s.kind === 'array' || s.kind === 'object') continue;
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
      ctrl = h('span', { class: 'cx-range' }, r, out);
    } else { ctrl = h('input', { id, type: 'text', value: String(v ?? ''), dir: 'ltr', 'data-param': s.name }); ctrl.addEventListener('input', () => set(ctrl.value, false)); }
    const f = field(s.name, ctrl, id); f.title = s.description; box.append(f);
  }
  const reset = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-reset-params': '' }, T('cx.resetParams'));
  reset.addEventListener('click', () => { const tpl = Object.values(TEMPLATES).map((t) => t.sections.find((x) => x.type === sec.type)).find(Boolean); const keep = Object.fromEntries(MODEL_KEYS.filter((k) => k in sec.params).map((k) => [k, sec.params[k]])); sec.params = { ...(tpl ? clone(tpl.params) : {}), ...keep }; renderEditor(); changed(sec.uid, true); });
  box.append(reset);
  return box;
}

// ------------------------------------------------------------------ the opening: 3D or photo (D-051)
/** Turn a page's opening from the 3D view into a photo or back. The words stay, and the other kind's settings are kept for the way back. */
function switchHero(sec) {
  const to = sec.type === 'hero3d' ? 'heroimage' : 'hero3d';
  if (to === 'hero3d' && (!sec.params || !Object.keys(sec.params).length)) {
    const tpl = Object.values(TEMPLATES).map((t) => t.sections.find((x) => x.type === 'hero3d')).find(Boolean);
    sec.params = tpl ? clone(tpl.params) : {};
  }
  sec.type = to;
  refreshSection(sec.uid, true); renderList(); renderEditor(); save();
  const b = document.querySelector('[data-hero-switch]'); if (b) b.focus();
  page.report(T(to === 'heroimage' ? 'cx.heroToPhoto' : 'cx.heroTo3d'));
}
function heroSwitch(sec) {
  const photo = sec.type === 'heroimage';
  const b = h('button', { type: 'button', class: 'cx-btn', 'data-hero-switch': '' }, T(photo ? 'cx.heroUse3d' : 'cx.heroUsePhoto'));
  b.addEventListener('click', () => switchHero(sec));
  return h('div', { class: 'cx-group cx-heroswitch' }, h('p', { class: 'cx-muted' }, T(photo ? 'cx.heroIsPhoto' : 'cx.heroIs3d')), b);
}

// ------------------------------------------------------------------ the 3D story: live 3D or a film (D-060)
const fillIn = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
// Films made in the film studio (D-070), kept in this browser: id → record.
let ownFilms = new Map();
const loadOwnFilms = async () => { ownFilms = new Map((await listFilms()).map((r) => [r.id, r])); };
const filmGone = (sec) => !!sec && sec.type === 'story' && !!sec.params && isOwnFilm(sec.params.film) && !ownFilms.has(sec.params.film);
function markFilm(part, sec) { part.el.toggleAttribute('data-film-missing', filmGone(sec)); }
const storyChapters = (sec) => { const c = copyOf(sec, site.lang, site.business); return (Array.isArray(c.chapters) && c.chapters.length ? c.chapters : registry.story3d.params.find((s) => s.name === 'chapters').default).length; };
const filmJson = new Map(); // film id → its film.json, read once
function readFilm(key) {
  if (isOwnFilm(key)) return ownFilms.has(key) ? Promise.resolve(ownFilms.get(key).manifest) : Promise.reject(new Error('missing'));
  if (!filmJson.has(key)) {
    const p = fetch(new URL('film.json', new URL(filmOf(key).src, location.href)).href).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));
    filmJson.set(key, p); p.catch(() => filmJson.delete(key));
  }
  return filmJson.get(key);
}
/**
 * What a 3D story shows as the page scrolls: its live 3D view, or a film rendered in Blender (FILMS). The line
 * under the choice gives the film's frames and weight, from its own film.json, and says when the story's
 * chapters do not match the film's parts; refresh() updates it while the chapters are typed.
 */
function filmPicker(sec) {
  const id = `cx-film-${sec.uid}`, hint = h('p', { class: 'cx-muted', id: `${id}-hint`, 'data-film-hint': '' });
  const sel = h('select', { id, 'data-film': '', 'aria-describedby': hint.id }, h('option', { value: '' }, T('cx.filmLive')),
    ...Object.entries(FILMS).map(([k, f]) => h('option', { value: k }, f.name[L() === 'he' ? 1 : 0])),
    ...[...ownFilms.values()].map((r) => h('option', { value: r.id }, fillIn(T('cx.filmOwn'), { name: r.name || T('cx.filmUntitled') }))),
    ...(filmGone(sec) ? [h('option', { value: sec.params.film }, T('cx.filmGone'))] : []));
  sel.value = filmOf(sec.params && sec.params.film) ? sec.params.film : '';
  const describe = () => {
    const key = sel.value;
    if (!filmOf(key)) { setNote(hint, T('cx.filmLiveHint')); return; }
    if (isOwnFilm(key) && !ownFilms.has(key)) { setNote(hint, T('cx.filmGoneHint')); return; }
    const about = T(isOwnFilm(key) ? 'cx.filmOwnHint' : 'cx.filmHint');
    if (!hint.textContent) setNote(hint, about);
    readFilm(key).then((m) => {
      if (sel.value !== key || !sel.isConnected) return;
      const mb = (set) => (m.sets && m.sets[set] ? (m.sets[set].bytes / 1048576).toFixed(1) : '?');
      const parts = Array.isArray(m.chapters) ? m.chapters.length : 0;
      const c = copyOf(sec, editLang, site.business), def = registry.story3d.params.find((s) => s.name === 'chapters').default;
      const story = (Array.isArray(c.chapters) && c.chapters.length ? c.chapters : def).length;
      const lines = [about, fillIn(T('cx.filmSize'), { frames: m.frames, wide: mb('wide'), tall: mb('tall'), chapters: parts })];
      if (parts && story !== parts) lines.push(fillIn(T('cx.filmChapters'), { film: parts, story }));
      setNote(hint, lines.join(' '));
    }, () => setNote(hint, about));
  };
  sel.addEventListener('change', () => {
    sec.params = sec.params || {};
    if (sel.value) sec.params.film = sel.value; else delete sec.params.film;
    changed(sec.uid, true);
    // The settings below change with the choice (a film has no shape or colour to set).
    renderEditor();
    const n = document.getElementById(id); if (n) n.focus();
    page.report(fillIn(T('cx.filmTo'), { name: sel.selectedOptions[0].textContent }));
  });
  describe();
  const make = h('a', { class: 'cx-btn', 'data-film-make': '', href: 'films.html' }, T('cx.filmMake'));
  const aim = () => { make.href = `films.html?for=${encodeURIComponent(sec.uid)}&chapters=${storyChapters(sec)}&site=${encodeURIComponent(site.id)}${L() === 'he' ? '&dir=rtl' : ''}`; };
  aim();
  // The studio sends the film back to the site saved in this browser, so that site must be there.
  make.addEventListener('click', () => { aim(); writeSite(); });
  const mine = ownFilms.get(sel.value);
  let change = '';
  if (mine && mine.recipe) {
    change = h('a', { class: 'cx-btn', 'data-film-edit': '', href: `${make.getAttribute('href')}&edit=${mine.id}` }, T('cx.filmEdit'));
    change.addEventListener('click', () => { aim(); change.href = `${make.getAttribute('href')}&edit=${mine.id}`; writeSite(); });
  }
  const group = h('div', { class: 'cx-group cx-film' }, field(T('cx.film'), sel, id), hint, change, make);
  group.refresh = describe;
  return group;
}

// ------------------------------------------------------------------ a 3D model of one's own (D-076)
const MODEL_WORDS = {
  head: ['Your own 3D model', 'מודל תלת-ממד משלכם'], none: ['A ready shape (chosen under the settings below)', 'צורה מוכנה (נבחרת בהגדרות למטה)'],
  which: ['What the 3D view shows', 'מה מוצג בתצוגת התלת-ממד'], untitled: ['3D model', 'מודל תלת-ממד'], gone: ['A model that is not in this browser', 'מודל שלא נמצא בדפדפן הזה'],
  goneHint: ['This model is not in this browser. Open the project file that holds it, or choose the file again.', 'המודל הזה לא נמצא בדפדפן. פתחו את קובץ הפרויקט שמכיל אותו, או בחרו את הקובץ שוב.'],
  choose: ['Choose a 3D model (.glb)…', 'בחירת מודל תלת-ממד בקובץ GLB'], hint: ['Or drop it here. Up to 25 MB.', 'או גררו אותו לכאן. עד 25 מגה-בייט.'],
  working: ['Reading the model…', 'קורא את המודל…'], added: ['Model added', 'המודל נוסף'],
  facts: ['{size} · {n} triangles', '{size} · {n} משולשים'],
  heavy: ['This is a heavy model for phones. A lighter one, or a film from the film studio, loads faster.', 'זה מודל כבד לטלפונים. מודל קל יותר, או סרט מסטודיו הסרטים, ייטען מהר יותר.'],
  rights: ['The model file goes out with the exported site, and visitors can download it. Use only a model you have the rights to publish.', 'קובץ המודל יוצא עם האתר המיוצא, ומבקרים יכולים להוריד אותו. השתמשו רק במודל שיש לכם זכות לפרסם.'],
  look: ['Materials', 'חומרים'], own: ["The model's own materials", 'החומרים של המודל'], dress: ['The material and colour chosen below', 'החומר והצבע שנבחרו למטה'],
  part: ['What the finishes change', 'מה הגימורים משנים'], whole: ['The whole model', 'כל המודל'], partN: ['Part {n}', 'חלק {n}'],
  partHint: ['An option with a colour only recolours that part and keeps its finish. An option with a finish replaces it.', 'אפשרות עם צבע בלבד צובעת את החלק ושומרת על הגימור שלו. אפשרות עם גימור מחליפה אותו.'],
  original: ['Offer the model\'s original look first', 'להציע קודם את המראה המקורי של המודל'],
  del: ['Delete from this browser', 'מחיקה מהדפדפן הזה'], sure: ['Delete the model "{name}" from this browser? Sections that use it will have no model.', 'למחוק את המודל "{name}" מהדפדפן הזה? מקטעים שמשתמשים בו יישארו בלי מודל.'],
  deleted: ['The model was deleted.', 'המודל נמחק.'],
  big: ['That file is larger than 25 MB. Make it lighter, or turn it into a film in the film studio.', 'הקובץ גדול מ-25 מגה-בייט. הקטינו אותו, או הפכו אותו לסרט בסטודיו הסרטים.'],
  bad: ['That file could not be read as a .glb model.', 'לא ניתן לקרוא את הקובץ כמודל GLB.'],
  outside: ['That model points to files outside itself. Export it again as one self-contained .glb.', 'המודל מפנה לקבצים שמחוץ לו. ייצאו אותו שוב כקובץ GLB אחד שכולל הכול.'],
  packed: ['That model is compressed (Draco, Meshopt or KTX2). Export it again without compression.', 'המודל דחוס (Draco,‏ Meshopt או KTX2). ייצאו אותו שוב בלי דחיסה.'],
  nogl: ['Adding a model needs 3D (WebGL 2), which this browser cannot draw.', 'הוספת מודל דורשת תלת-ממד (WebGL 2), והדפדפן הזה לא יכול לצייר אותו.'],
  store: ['The model could not be kept in this browser.', 'לא ניתן לשמור את המודל בדפדפן הזה.'],
};
const MW = (k, o = {}) => fillIn(MODEL_WORDS[k][L() === 'he' ? 1 : 0], o);
let ownModels = new Map();
const loadOwnModels = async () => { ownModels = new Map((await listModels()).map((r) => [r.id, r])); };
const heavyModel = (r) => !!r && (r.bytes > MODEL_LIMITS.heavy || r.triangles > MODEL_LIMITS.heavyTriangles);
function markModel(part, sec) {
  const id = modelOf(sec);
  part.el.toggleAttribute('data-model-missing', !!id && !ownModels.has(id));
  part.el.toggleAttribute('data-model-heavy', heavyModel(ownModels.get(id)));
}
function modelPicker(sec) {
  const id = `cx-model-${sec.uid}`, cur = modelOf(sec), rec = ownModels.get(cur), cfg = sec.type === 'configurator';
  const box = h('div', { class: 'cx-group cx-modelpick', 'data-model-pick': '' }, h('div', { class: 'cx-grouphead' }, h('h3', {}, MW('head'))));
  const apply = (change, focus) => {
    const live = allSections(site).find((s) => s.uid === sec.uid) || sec;
    const p = { ...(live.params || {}), ...change };
    for (const k of Object.keys(change)) if (change[k] === undefined) delete p[k];
    live.params = p; changed(live.uid, true); renderEditor();
    const n = focus && document.getElementById(focus); if (n) n.focus();
  };
  const choose = (m) => {
    const r = ownModels.get(m), change = Object.fromEntries(MODEL_KEYS.map((k) => [k, undefined]));
    if (m) Object.assign(change, { model: m }, cfg ? { modelPart: r && r.parts.length > 1 ? 0 : -1, modelOriginal: true } : {});
    apply(change, `${id}-which`);
  };
  const picker = (key, label, opts, value, on) => {
    const s = h('select', { id: `${id}-${key}`, 'data-model-key': key }, ...opts.map(([v, t]) => h('option', { value: String(v) }, t)));
    s.value = String(value); s.addEventListener('change', () => on(s.value));
    box.append(field(MW(label), s, s.id)); return s;
  };
  if (ownModels.size || cur) {
    picker('which', 'which', [['', MW('none')], ...[...ownModels.values()].map((r) => [r.id, r.name || MW('untitled')]), ...(cur && !rec ? [[cur, MW('gone')]] : [])], cur, choose);
  }
  const note = h('small', { class: 'cx-hint', id: `${id}-note`, 'data-model-note': '', role: 'status' }, cur && !rec ? MW('goneHint') : rec ? MW('facts', { size: bytesText(rec.bytes), n: rec.triangles.toLocaleString('en') }) : MW('hint'));
  const file = h('input', { id, type: 'file', accept: '.glb,model/gltf-binary', class: 'cx-sr', 'aria-describedby': note.id, 'data-model-input': '' });
  const thumb = h('img', { class: 'cx-imgfield__thumb', alt: '', hidden: true });
  if (rec) modelUrls(cur).then((u) => { if (u) { thumb.src = u.still; thumb.hidden = false; } });
  const take = async (f) => {
    if (!f || file.disabled) return;
    file.disabled = true; note.textContent = MW('working');
    const at = slotNow.slot;
    try {
      if (!/\.glb$/i.test(f.name)) throw Object.assign(new Error('bad'), { code: 'bad' });
      if (f.size > MODEL_LIMITS.bytes) throw Object.assign(new Error('big'), { code: 'big' });
      const r = await addModel(await f.arrayBuffer(), f.name);
      await loadOwnModels();
      if (at !== slotNow.slot) { renderEditor(); return; } // another site was opened meanwhile; the model is kept for choosing
      choose(r.id); page.report(`${MW('added')}: ${r.name}`);
    } catch (e) {
      file.disabled = false; file.value = '';
      const msg = MW(MODEL_WORDS[e && e.code] ? e.code : 'bad'); note.textContent = msg; page.report(msg);
    }
  };
  file.addEventListener('change', () => take(file.files[0]));
  box.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); box.classList.add('is-drop'); } });
  box.addEventListener('dragleave', () => box.classList.remove('is-drop'));
  box.addEventListener('drop', (e) => { box.classList.remove('is-drop'); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) { e.preventDefault(); take(f); } });
  const ctl = h('div', { class: 'cx-imgfield__ctl' }, file, h('label', { for: id, class: 'cx-btn' }, MW('choose')));
  box.append(h('div', { class: 'cx-imgfield' }, h('div', { class: 'cx-imgfield__row' }, thumb, ctl), note));
  if (!rec) return box;
  if (heavyModel(rec)) box.append(h('p', { class: 'cx-muted', 'data-model-warn': '' }, MW('heavy')));
  if (cfg) {
    if (rec.parts.length > 1) picker('part', 'part', [...rec.parts.map((n, i) => [i, n || MW('partN', { n: i + 1 })]), [-1, MW('whole')]], Number.isInteger(sec.params.modelPart) ? sec.params.modelPart : -1, (v) => apply({ modelPart: Number(v) }, `${id}-part`));
    const orig = h('input', { id: `${id}-original`, type: 'checkbox', 'data-model-key': 'original' });
    orig.checked = sec.params.modelOriginal === true;
    orig.addEventListener('change', () => apply({ modelOriginal: orig.checked }, orig.id));
    box.append(field(MW('original'), orig, orig.id), h('p', { class: 'cx-muted' }, MW('partHint')));
  } else picker('look', 'look', [['own', MW('own')], ['dress', MW('dress')]], sec.params.modelDress === true ? 'dress' : 'own', (v) => apply({ modelDress: v === 'dress' }, `${id}-look`));
  box.append(h('p', { class: 'cx-muted' }, MW('rights')));
  const del = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-model-delete': '' }, MW('del'));
  del.addEventListener('click', async () => {
    const also = parkedSites().filter((e) => e.slot !== slotNow.slot && allSections(e.site).some((s) => modelOf(s) === cur)).map(nameIn);
    if (!confirm(MW('sure', { name: rec.name || MW('untitled') }) + (also.length ? `\n\n${SW('modelToo', { names: also.join(', ') })}` : ''))) return;
    await deleteModel(cur); await loadOwnModels();
    choose('');
    for (const s of secs()) if (modelOf(s) === cur) refreshSection(s.uid, true);
    const n = document.getElementById(id); if (n) n.focus();
    page.report(MW('deleted'));
  });
  ctl.append(del);
  return box;
}

// ------------------------------------------------------------------ the 3D phone (D-069)
const PHONE_WORDS = {
  place: ['The phone on the page', 'הטלפון בעמוד'], look: ['How the phone looks', 'המראה של הטלפון'],
  color: ['Frame colour', 'צבע המסגרת'], steel: ['Back to steel', 'חזרה לפלדה'], sway: ['The phone sways gently', 'הטלפון מתנדנד בעדינות'],
  scroll: ['With two screens or more, the phone stays in view while the page scrolls through them. With reduced motion, or the site\'s motion off, only the buttons change screens.', 'כשיש שני מסכים או יותר, הטלפון נשאר בתצוגה בזמן שהגלילה עוברת ביניהם. בהפחתת תנועה, או כשהתנועה באתר כבויה, רק הכפתורים מחליפים מסכים.'],
  hero: ['Its heading is the page\'s main heading. Keep one opening on a page.', 'הכותרת שלו היא הכותרת הראשית של העמוד. השאירו פתיח אחד בעמוד.'],
};
const LAPTOP_WORDS = {
  ...PHONE_WORDS, place: ['The laptop on the page', 'המחשב בעמוד'], look: ['How the laptop looks', 'המראה של המחשב'],
  color: ['Body colour', 'צבע הגוף'], steel: ['Back to silver', 'חזרה לכסף'], sway: ['The laptop sways gently', 'המחשב מתנדנד בעדינות'],
  open: ['The lid opens when the laptop appears', 'המכסה נפתח כשהמחשב מופיע'],
  scroll: ['With two screens or more, the laptop stays in view while the page scrolls through them. With reduced motion, or the site\'s motion off, only the buttons change screens.', 'כשיש שני מסכים או יותר, המחשב נשאר בתצוגה בזמן שהגלילה עוברת ביניהם. בהפחתת תנועה, או כשהתנועה באתר כבויה, רק הכפתורים מחליפים מסכים.'],
};
/** The phone or laptop section's choices, the same in both languages: `group` 'place' (above the copy) or 'look' (below it). */
function phoneEditor(sec, group) {
  const W = (pair) => pair[L() === 'he' ? 1 : 0], now = phoneChoices(sec.params, sec.type), words = sec.type === 'laptop' ? LAPTOP_WORDS : PHONE_WORDS;
  const box = h('div', { class: 'cx-group', 'data-phone': group }, h('div', { class: 'cx-grouphead' }, h('h3', {}, W(words[group]))));
  const set = (k, v, immediate = true) => { sec.params = { ...(sec.params || {}), [k]: v }; changed(sec.uid, immediate); };
  for (const ch of deviceChoices(sec.type).filter((x) => x.group === group)) {
    const id = `cx-phone-${sec.uid}-${ch.name}`;
    const sel = h('select', { id, 'data-phone-key': ch.name }, ...Object.entries(ch.values).map(([v, words]) => h('option', { value: v }, W(words))));
    sel.value = now[ch.name];
    sel.addEventListener('change', () => {
      set(ch.name, sel.value);
      if (ch.name === 'role') refreshChrome();
      page.report(`${W(ch.label)}: ${sel.selectedOptions[0].textContent}`);
      renderEditor(); const n = document.getElementById(id); if (n) n.focus();
    });
    box.append(field(W(ch.label), sel, id));
    const hint = ch.name === 'advance' && now.advance === 'scroll' ? 'scroll' : ch.name === 'role' && now.role === 'hero' ? 'hero' : '';
    if (hint) { const p = h('p', { class: 'cx-muted', id: `${id}-hint` }, W(words[hint])); sel.setAttribute('aria-describedby', p.id); box.append(p); }
  }
  if (group === 'look') {
    const id = `cx-phone-${sec.uid}-color`, color = h('input', { id, type: 'color', 'data-phone-key': 'color' });
    color.value = now.color || PHONE_STEEL;
    const steel = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-phone-steel': '', hidden: !now.color }, W(words.steel));
    color.addEventListener('input', () => { set('color', color.value, false); steel.hidden = false; });
    steel.addEventListener('click', () => { set('color', ''); color.value = PHONE_STEEL; steel.hidden = true; color.focus(); });
    const sid = `cx-phone-${sec.uid}-sway`, sway = h('input', { id: sid, type: 'checkbox', 'data-phone-key': 'autoRotate' });
    sway.checked = now.autoRotate;
    sway.addEventListener('change', () => set('autoRotate', sway.checked));
    box.prepend(box.firstChild, field(W(words.color), color, id), steel);
    box.append(field(W(words.sway), sway, sid));
    if (sec.type === 'laptop') {
      const oid = `cx-phone-${sec.uid}-open`, open = h('input', { id: oid, type: 'checkbox', 'data-phone-key': 'open' });
      open.checked = now.open;
      open.addEventListener('change', () => set('open', open.checked));
      box.append(field(W(words.open), open, oid));
    }
  }
  return box;
}

// ------------------------------------------------------------------ look and motion (D-056, D-057)
// The preview never moves while you edit: an entrance plays only on request (choosing one, ▶ in the
// section's group, ▶ Motion above the preview), with the exported page's own rules and CSS, and never
// when less motion is asked for (the device, or the composer's "Reduce motion").
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const playTimers = new Map();
function playEntrance(el) {
  const root = preview();
  clearTimeout(playTimers.get(el));
  el.classList.remove('is-in', 'is-entered');
  splitTitle(el); markPieces(el); el.dataset.revealItem = ''; root.dataset.reveal = '';
  void el.offsetWidth; // the waiting state is drawn before the entrance starts
  requestAnimationFrame(() => requestAnimationFrame(() => enterNow(el)));
  playTimers.set(el, setTimeout(() => endPlay(el), 2600));
}
function endPlay(el) {
  playTimers.delete(el);
  el.classList.remove('is-in', 'is-entered'); delete el.dataset.revealItem;
  for (const p of el.querySelectorAll('[data-piece]')) { delete p.dataset.piece; p.style.removeProperty('--cx-i'); }
  unsplitTitle(el);
  if (!playTimers.size) delete preview().dataset.reveal;
}
// Why nothing would play. It is written beside the play buttons too, where the eyes are: the status line,
// which screen readers announce, is at the end of the panel.
const whyStill = () => (motion.reduced ? T('cx.playStill') : motionOf(site) === 'off' ? T('cx.playOff') : '');
function setNote(note, text) { if (note) { note.textContent = text || ''; note.hidden = !text; } }
/**
 * Play the entrances of these preview sections; says why nothing moves when nothing can, in the status line
 * and in `note`. `one`: a single section's button. Returns how many played.
 */
function play(els, { quiet = false, note = null, one = false } = {}) {
  const say = (k) => { if (!quiet) page.report(k); setNote(note, k); };
  const still = whyStill();
  if (still) { say(still); return 0; }
  const list = els.filter((el) => el && (el.dataset.enter || el.dataset.title));
  list.forEach(playEntrance);
  if (!list.length) { say(T(one ? 'cx.playNoneSec' : 'cx.playNone')); return 0; }
  if (!quiet) page.report(`${T('cx.playing')}: ${list.length}`);
  setNote(note, '');
  return list.length;
}
let barNoteTimer = 0;
/** "▶ Motion" above the preview: the sections in view; a message beside it stays for eight seconds. */
function playInView() {
  const note = $('cx-playnote');
  clearTimeout(barNoteTimer);
  play(inView(), { note });
  if (!note.hidden) barNoteTimer = setTimeout(() => setNote(note, ''), 8000);
}
/** The preview's sections that are at least partly in view. */
function inView() {
  const box = $('cx-preview').getBoundingClientRect();
  return [...parts.values()].map((p) => p.el).filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > box.top + 8 && r.top < box.bottom - 8; });
}
/** A section's look in the preview, changed in place: nothing is rebuilt, and no 3D view restarts. */
function lookInPreview(sec) { const p = parts.get(sec.uid); if (p) sectionLook(p.el, sec, { motion: motionOf(site), theme: site.theme }); }
/** After the site's motion changed: each section's entrance, without rebuilding the preview. */
function syncEnter() { for (const it of viewItems()) if (it.sec) lookInPreview(it.sec); }
/**
 * Why a section's top edge would not show (D-059): it is drawn in the colour of the section above, so it shows
 * only where the background changes; never after the 3D story. Measured in the preview, so the friendly style's
 * alternating bands count too. '' when it shows, or the section has no shaped edge.
 */
function edgeHint(sec) {
  const p = parts.get(sec.uid), el = p && p.el;
  if (!el || !el.dataset.edge || el.dataset.edge === 'line') return '';
  let prev = el.previousElementSibling;
  while (prev && !prev.classList.contains('cx-sec')) prev = prev.previousElementSibling;
  if (!prev) return '';
  if (prev.dataset.type === 'story') return T('cx.edgeAfterStory');
  const page = getComputedStyle(preview()).backgroundColor;
  const bg = (n) => { const c = getComputedStyle(n).backgroundColor; return n.dataset.type === 'header' || c === 'transparent' || c === 'rgba(0, 0, 0, 0)' ? page : c; };
  return bg(prev) === bg(el) ? T('cx.edgeHidden') : '';
}
/** The section's look and motion: entrance, heading, scroll, background, edge, spacing and alignment, as this kind of section offers them. */
function lookEditor(sec) {
  const keys = lookFields(sec.type);
  if (!keys.length) return null;
  const box = h('div', { class: 'cx-group cx-look', 'data-look': '' }, h('div', { class: 'cx-grouphead' }, h('h3', {}, T('cx.look'))));
  const level = motionOf(site);
  const AUTO = { enter: autoEnter, title: autoTitle, scroll: autoScroll };
  const edgeNote = h('p', { class: 'cx-muted', id: `cx-look-edgenote-${sec.uid}`, 'data-look-edge-note': '' });
  // What the scroll effect does, under its choice: the names stay short, so the choice is never cut off.
  const scrollHint = h('p', { class: 'cx-muted', id: `cx-look-hint-${sec.uid}`, 'data-look-hint': '' });
  const notes = { edge: edgeNote, scroll: scrollHint };
  for (const k of keys) {
    const id = `cx-look-${sec.uid}-${k}`;
    const values = lookOptions(sec.type, k), name = (v) => T(`cx.${k}${cap(v)}`);
    // "Automatic" names what it is now, so the choice is never a guess; a straight edge is named as such.
    const auto = AUTO[k] ? `${T('cx.auto')} (${level === 'off' ? T('cx.enterOffSite') : name(AUTO[k](sec.type, level))})` : k === 'edge' ? T('cx.edgeStraight') : T('cx.auto');
    const sel = h('select', { id, 'data-look-key': k, 'aria-describedby': notes[k] ? notes[k].id : false }, h('option', { value: '' }, auto), ...values.map((v) => h('option', { value: v }, name(v))));
    sel.value = (sec.look && values.includes(sec.look[k]) && sec.look[k]) || '';
    const hint = k === 'scroll' ? () => setNote(scrollHint, T(`cx.scrollHint${cap(level === 'off' ? 'none' : sel.value || autoScroll(sec.type, level))}`)) : null;
    sel.addEventListener('change', () => {
      const look = { ...(sec.look || {}) };
      if (sel.value) look[k] = sel.value; else delete look[k];
      if (Object.keys(look).length) sec.look = look; else delete sec.look;
      save(); lookInPreview(sec);
      const said = `${T(`cx.look${cap(k)}`)}: ${sel.selectedOptions[0].textContent}`;
      // A scroll effect cannot be played: it follows the scroll, so the message says to scroll (or why it is still).
      const moves = k === 'scroll' && level !== 'off' && (sel.value || autoScroll(sec.type, level)) !== 'none';
      page.report(moves ? `${said}. ${whyStill() || T('cx.scrollSee')}` : said);
      if (k === 'enter' || k === 'title') { const p = parts.get(sec.uid); if (p) play([p.el], { quiet: true, note: box.querySelector('[data-look-note]'), one: true }); }
      if (k === 'edge' || k === 'bg') setNote(edgeNote, edgeHint(sec));
      if (hint) hint();
    });
    box.append(field(T(`cx.look${cap(k)}`), sel, id));
    if (k === 'edge') { box.append(edgeNote); setNote(edgeNote, edgeHint(sec)); }
    if (hint) { box.append(scrollHint); hint(); }
  }
  if (keys.includes('enter')) {
    // The note says, before any click, when nothing can play (the motion is off, or less motion is asked for).
    const noteId = `cx-look-note-${sec.uid}`;
    const note = h('p', { class: 'cx-muted', id: noteId, 'data-look-note': '' });
    const b = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-look-play': '', 'aria-describedby': noteId }, T('cx.play'));
    b.addEventListener('click', () => { const p = parts.get(sec.uid); if (!p) return; p.el.scrollIntoView({ block: 'nearest' }); play([p.el], { note, one: true }); });
    box.append(b, note);
    setNote(note, whyStill());
  }
  return box;
}

function renderEditor() {
  const box = $('cx-editor'); box.replaceChildren();
  const sec = secs().find((s) => s.uid === selected);
  if (!sec) { box.append(h('p', { class: 'cx-muted' }, T('cx.none'))); return; }
  box.append(h('h2', { class: 'cx-edtitle' }, secLabel(sec)));
  if (HERO_TYPES.includes(sec.type)) box.append(heroSwitch(sec));
  const filmBox = sec.type === 'story' ? filmPicker(sec) : null;
  if (filmBox) box.append(filmBox);
  if (isDeviceType(sec.type)) box.append(phoneEditor(sec, 'place'));
  if (MODEL_TYPES.includes(sec.type)) box.append(modelPicker(sec));
  const copyBox = copyEditor(sec);
  box.append(reviewPanel(sec), copyBox);
  // Typing the story's chapters updates the line under the film choice (how they match the film's parts).
  if (filmBox) copyBox.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.copy === 'chapters') filmBox.refresh(); });
  const le = lookEditor(sec); if (le) box.append(le);
  const pe = isDeviceType(sec.type) ? phoneEditor(sec, 'look') : paramsEditor(sec); if (pe) box.append(pe);
}

// ------------------------------------------------------------------ quality check (D-035)
let lastAudit = null;
/** Sections mount their components asynchronously; wait until they are in (or 8 s). */
const partsReady = () => Promise.race([Promise.all([...parts.values()].map((p) => p.ready)), new Promise((r) => setTimeout(r, 8000))]);
async function runAudit({ quiet = false } = {}) {
  const btn = $('cx-audit'); btn.disabled = true;
  try {
    // Every page is checked as it renders (D-040): the page on screen first, then the others, then
    // back. The results are merged; each finding names its page.
    const back = currentPage, keep = selected, list = pagesOf(site);
    const order = [list.find((p) => p.id === back) || list[0], ...list.filter((p) => p.id !== back)];
    const runs = [];
    for (const p of order) {
      if (p.id !== currentPage) { showPage(p.id, { quiet: true }); if (!quiet) page.report(`${T('cx.checkingPage')}: ${nameOf(p, site.lang)}`); }
      await partsReady();
      runs.push({ page: { id: p.id, file: p.file, name: { en: nameOf(p, 'en'), he: nameOf(p, 'he') } }, result: auditSite(pageView(site, p.id), preview(), { lang: site.lang, site }) });
    }
    if (currentPage !== back) showPage(back, { quiet: true, select: keep });
    lastAudit = runs.length > 1 ? mergeAudits(runs) : runs[0].result;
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
  if (lastAudit.pages) out.append(h('p', { class: 'cx-muted', 'data-audit-pages': '' }, `${T('cx.aPages')}: ${lastAudit.pages.map((p) => p.name[ui] || p.name.en).join(' · ')}`));
  const known = new Set(allSections(site).map((x) => x.uid));
  const card = (it) => {
    const li = h('li', { class: `cx-a is-${it.status}`, 'data-audit-id': it.id }, h('b', {}, it.title[ui]), it.sc ? h('span', { class: 'sc' }, it.sc) : '');
    if (it.detail) li.append(h('p', {}, it.detail[ui]));
    if (it.found && it.found.length) li.append(h('ul', {}, ...it.found.map((f) => {
      const row = h('li', { dir: 'auto' }, f.text);
      if (f.uid && known.has(f.uid)) { const go = h('button', { type: 'button', class: 'cx-btn cx-go', 'data-go': f.uid }, T('cx.go')); go.addEventListener('click', () => goTo(f.uid)); row.append(go); }
      else if (f.page && f.page !== currentPage) { const go = h('button', { type: 'button', class: 'cx-btn cx-go', 'data-go-page': f.page }, T('cx.goPage')); go.addEventListener('click', () => showPage(f.page)); row.append(go); }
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
// (D-037). WebP where the browser can encode it, else JPEG; at most 1600 px wide. A hero on another
// page is photographed by showing that page for a moment (D-040).
async function heroPosters() {
  const out = {}, back = currentPage, keep = selected;
  const list = pagesOf(site).filter((p) => p.sections.some((s) => s.type === 'hero3d')).sort((a, b) => (a.id === back ? -1 : b.id === back ? 1 : 0));
  for (const p of list) {
    if (p.id !== currentPage) showPage(p.id, { quiet: true });
    for (const s of p.sections) {
      if (s.type !== 'hero3d') continue;
      const part = parts.get(s.uid);
      if (!part) continue;
      // A preview that was just rebuilt (language, theme or page change) may still be starting its
      // 3D view: wait for it to settle on an engine, up to 20 s on slow software GL.
      await part.ready;
      for (let i = 0; i < 200; i++) {
        const fe = part.el.querySelector('[data-fe=studio3d]');
        if (fe && ['three', 'basic', 'error', 'still'].includes(fe.dataset.engine)) break;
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
  }
  if (currentPage !== back) showPage(back, { quiet: true, select: keep });
  return out;
}
/** The export: the site, a poster per 3D hero and the quality report of this moment. */
async function buildExport() {
  const audit = await runAudit({ quiet: true });
  const posters = await heroPosters();
  // The report goes into the exported folder, so the review findings (note excerpts) stay out of it (D-052).
  const items = audit.items.filter((i) => !String(i.id).startsWith('review-')), summary = { fail: 0, warn: 0, pass: 0, manual: 0 };
  for (const i of items) summary[i.status] = (summary[i.status] || 0) + 1;
  const report = reportHtml({ ...audit, items, summary }, { site, lang: site.lang, version: VERSION });
  const res = await exportZip(site, { lang: site.lang, posters, extra: [{ name: 'accessibility-report.html', data: report }] });
  return { ...res, audit };
}

// ------------------------------------------------------------------ site settings + export
function wireSettings() {
  const lang = $('cx-lang'), theme = $('cx-theme'), accent = $('cx-accent'), style = $('cx-style');
  lang.value = site.lang; theme.value = site.theme; accent.value = site.accent; style.value = styleOf(site);
  // A style changes the page background, so the 3D views remount with it (they read it when they start).
  style.addEventListener('change', () => { site.style = style.value; save(); rebuildPreview(); page.report(`${T('cx.style')}: ${style.selectedOptions[0].textContent}`); });
  // Motion (D-056): the preview takes the level in place, and the sections in view show it once.
  const mo = $('cx-motion'); mo.value = motionOf(site);
  mo.addEventListener('change', () => { site.motion = mo.value; save(); applySiteLook(); syncEnter();
    for (const s of secs()) if (isDeviceType(s.type)) refreshSection(s.uid, true); // its sway follows the site's motion
    syncProgress(preview(), site); renderEditor(); setNote($('cx-playnote'), ''); page.report(`${T('cx.motion')}: ${mo.selectedOptions[0].textContent}`); play(inView(), { quiet: true }); });
  // The reading progress line (D-059): added or removed in place; it moves only as the preview scrolls.
  const pr = $('cx-progress'); pr.checked = progressOf(site);
  pr.addEventListener('change', () => {
    if (pr.checked) site.progress = true; else delete site.progress;
    save(); syncProgress(preview(), site);
    // Where it cannot move (the motion is off, or less motion is asked for), the message says why instead.
    page.report(pr.checked ? `${T('cx.progressOn')} ${whyStill() || T('cx.progressFills')}` : T('cx.progressOff'));
  });
  $('cx-play').addEventListener('click', playInView);
  // "Reduce motion" turned on or off: the section's note says at once whether its entrance can play.
  motion.subscribe(() => { for (const n of document.querySelectorAll('#cx-editor [data-look-note]')) setNote(n, whyStill()); setNote($('cx-playnote'), ''); });
  fillMeta();
  $('cx-title').addEventListener('input', (e) => { site.title = { ...(site.title || {}), [site.lang]: e.target.value }; save(); });
  $('cx-desc').addEventListener('input', (e) => { site.description = { ...(site.description || {}), [site.lang]: e.target.value }; save(); });
  $('cx-url').addEventListener('input', (e) => { site.url = e.target.value.trim(); save(); });
  lang.addEventListener('change', () => { site.lang = lang.value; editLang = site.lang; fillMeta(); fillBusiness(); save(); rebuildPreview(); renderPages(); renderPageSettings(); renderList(); renderEditor(); });
  theme.addEventListener('change', () => { site.theme = theme.value; save(); rebuildPreview(); });
  accent.addEventListener('input', () => { site.accent = accent.value; save(); applySiteLook(); });
  $('cx-add').addEventListener('click', () => add($('cx-add-type').value));
  $('cx-reset').addEventListener('click', () => {
    if (!confirm(T('cx.resetConfirm'))) return;
    const next = clone(TEMPLATES[$('cx-template').value] || DEMO_TEMPLATE); next.pages = cleanPages(next.pages); next.id = newSiteId();
    loadSite(next, T('cx.resetDone'));
  });
  // Only the two buttons: the frame carries data-device too, and a click in the preview must not press it.
  const deviceButtons = document.querySelectorAll('.cx-devices [data-device]');
  for (const b of deviceButtons) b.addEventListener('click', () => {
    deviceButtons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    $('cx-frame').dataset.device = b.dataset.device;
    // The window stays wide, so the site's wide-screen rules would still match: data-narrow turns them off
    // inside the frame and turns the phone rules on (site.css), so the preview shows the phone layout.
    $('cx-frame').toggleAttribute('data-narrow', b.dataset.device === 'mobile');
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
    if (e.target.closest && e.target.closest('input:is([type=text],[type=tel],[type=email],[type=url],[type=number],[type=search]), textarea, [contenteditable]')) return;
    if (keyIs(e, 'z') && !e.shiftKey) { if (undo()) e.preventDefault(); }
    else if ((keyIs(e, 'z') && e.shiftKey) || keyIs(e, 'y')) { if (redo()) e.preventDefault(); }
  });
  // Quick links between the panel's areas (D-053). The target takes the focus, so the keyboard carries on from there.
  $('cx-jump').addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const tgt = document.getElementById(a.getAttribute('href').slice(1)); if (!tgt) return;
    e.preventDefault(); tgt.scrollIntoView({ block: 'start' }); tgt.focus({ preventScroll: true });
  });
  // The shortcuts list: its button, or "?" anywhere outside a text field.
  const keys = $('cx-keys');
  $('cx-keys-open').addEventListener('click', () => keys.showModal());
  document.addEventListener('keydown', (e) => {
    if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault(); keys.showModal();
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
  wireClient();
}

// ------------------------------------------------------------------ the client link (D-065)
// The site as its visitors will see it, on the client page (client.html), where the client writes notes and
// answers the open ones; the site travels in the link's fragment, the photos stay here. The client page is next
// to this composer unless another address is given: a composer on this computer makes links that only this
// computer opens, and says so.
const CLIENT_PAGE = 'studio-composer:client-page';
const localAddr = (href) => {
  try {
    const u = new URL(href), host = u.hostname.replace(/^\[|\]$/g, '');
    return !/^https?:$/.test(u.protocol) || /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd][0-9a-f]{2}:|fe80:)/i.test(host) || /\.(local|localhost)$/i.test(host);
  } catch { return true; }
};
let clientAddr = '', clientUrl = '', linked = false;
function clientPage() {
  let v = clientAddr;
  if (!v) { try { v = localStorage.getItem(CLIENT_PAGE) || ''; } catch { /* not kept */ } }
  if (v) return v;
  const u = new URL('client.html', location.href); u.search = ''; u.hash = '';
  return u.href;
}
/** Make the client link from the site as it is now, and show it with what it needs to say. */
async function makeClientLink() {
  commitHist();
  // The reply names this site by its id: the site is kept with it now (a new browser's untouched demo is not
  // saved until it changes, and would get another id after a reload).
  writeSite(); linked = true;
  const addr = clientPage();
  const data = { v: 1, site: forClient(site, { notes: $('cx-client-notes').checked }), back: location.origin + location.pathname, from: myName() };
  clientUrl = `${addr}#${await encodeData('c', data)}`;
  $('cx-client-url').value = clientUrl;
  $('cx-client-page').value = addr;
  $('cx-client-local').hidden = !localAddr(addr);
  $('cx-clientbox').hidden = false;
  window.studioComposer.lastClient = clientUrl;
  return clientUrl;
}
async function copyClient() {
  let copied = false;
  try { await navigator.clipboard.writeText(clientUrl); copied = true; } catch { $('cx-client-url').select(); }
  return copied;
}
function wireClient() {
  const remade = () => makeClientLink().then(() => page.report(T('cx.clientRemade')));
  $('cx-client').addEventListener('click', async () => {
    await makeClientLink();
    const copied = await copyClient();
    page.report([T(copied ? 'cx.clientCopied' : 'cx.clientReady'), clientUrl.length > 8000 ? T('cx.shareLong') : '', localAddr(clientPage()) ? T('cx.clientLocal') : ''].filter(Boolean).join(' · '));
  });
  $('cx-client-copy').addEventListener('click', async () => { if (clientUrl) page.report(T((await copyClient()) ? 'cx.clientCopied' : 'cx.clientReady')); });
  // The message is for the client, so it is in the site's language.
  $('cx-client-wa').addEventListener('click', () => {
    if (clientUrl) window.open(`https://wa.me/?text=${encodeURIComponent(`${t(site.lang, 'cx.clientMsg')}\n${clientUrl}`)}`, '_blank', 'noopener');
  });
  $('cx-client-notes').addEventListener('change', () => { if (!$('cx-clientbox').hidden) remade(); });
  $('cx-client-page').addEventListener('change', () => {
    const inp = $('cx-client-page'), v = inp.value.trim();
    let addr = '';
    if (v) {
      try { const u = new URL(v); if (/^https?:$/.test(u.protocol)) { if (u.pathname.endsWith('/')) u.pathname += 'client.html'; u.search = ''; u.hash = ''; addr = u.href; } } catch { /* not an address */ }
      if (!addr) { page.report(T('cx.clientBadAddr')); inp.focus(); return; }
    }
    clientAddr = addr;
    try { if (addr) localStorage.setItem(CLIENT_PAGE, addr); else localStorage.removeItem(CLIENT_PAGE); } catch { /* kept for this visit */ }
    remade();
  });
  const paste = $('cx-reply-text');
  $('cx-reply-add').addEventListener('click', async () => {
    if (!paste.value.trim()) { page.report(T('cx.replyEmpty')); paste.focus(); return; }
    const res = applyReply(await replyFromText(paste.value));
    if (res) paste.value = ''; else paste.focus();
  });
  paste.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('cx-reply-add').click(); } });
}
/** Replace the site being edited (a template, the new-site dialog or a file); Undo brings the previous one back. */
function loadSite(next, message) {
  giveId(next); // a file from before site ids: the same file gets the same id each time
  site = next;
  currentPage = HOME; selected = (site.sections[1] || site.sections[0] || {}).uid || null; editLang = site.lang || 'en';
  $('cx-lang').value = site.lang; $('cx-theme').value = site.theme; $('cx-accent').value = site.accent; $('cx-style').value = styleOf(site); $('cx-motion').value = motionOf(site); $('cx-progress').checked = progressOf(site);
  fillMeta(); fillBusiness(); save(); rebuildPreview(); renderPages(); renderPageSettings(); fillAddTypes(); renderList(); renderEditor();
  page.report(message);
}

// ------------------------------------------------------------------ several sites in this browser (D-077)
const SITE_WORDS = {
  title: ['My sites', 'האתרים שלי'], untitled: ['Untitled site', 'אתר ללא שם'], here: ['Open now', 'פתוח עכשיו'],
  note: ['Your sites are kept in this browser. Save a project file to keep one elsewhere.', 'האתרים שמורים בדפדפן הזה. כדי לשמור אתר במקום אחר, שמרו קובץ פרויקט.'],
  open: ['Open', 'פתיחה'], copy: ['Duplicate', 'שכפול'], rename: ['Rename', 'שינוי שם'], del: ['Delete', 'מחיקה'], close: ['Close', 'סגירה'],
  add: ['New site…', 'אתר חדש…'], fromFile: ['Open project…', 'פתיחת פרויקט…'],
  copyOf: ['{name} (copy)', '{name} (עותק)'], copyNote: ['A duplicate is a separate site, with the same pages and photos and without notes or status marks.', 'שכפול יוצר אתר נפרד, עם אותם עמודים ותמונות ובלי הערות וסימונים.'],
  name: ['Name in this list', 'השם ברשימה הזו'], save: ['Save', 'שמירה'], cancel: ['Cancel', 'ביטול'],
  pages: ['Pages: {n}', 'עמודים: {n}'], notes: ['Open notes: {n}', 'הערות פתוחות: {n}'],
  opened: ['Opened: {name}', 'נפתח: {name}'], copied: ['Duplicated. You are now editing {name}', 'שוכפל. עכשיו עורכים את {name}'],
  kept: ['"{name}" is kept in My sites', '"{name}" נשמר ב"האתרים שלי"'],
  keepNote: ['The site you are editing, "{name}", stays in My sites.', 'האתר שאתם עורכים, "{name}", נשאר ב"האתרים שלי".'],
  twinNote: ['This replaces "{name}" in My sites. Undo brings it back until the page is reloaded.', 'הפתיחה מחליפה את "{name}" ב"האתרים שלי". "ביטול פעולה" מחזיר אותו, עד שהעמוד נטען מחדש.'],
  twinDirty: ['"{name}" has changes that are not in a project file.', 'באתר "{name}" יש שינויים שלא נשמרו בקובץ פרויקט.'],
  modelToo: ['Other sites in My sites use it too: {names}', 'גם אתרים אחרים ב"האתרים שלי" משתמשים בו: {names}'],
  sure: ['Delete "{name}" from this browser? This cannot be undone.', 'למחוק את "{name}" מהדפדפן הזה? אי אפשר לבטל את זה.'],
  deleted: ['"{name}" was deleted.', '"{name}" נמחק.'],
  full: ['There is no room in this browser for another site. Save a project file and delete a site you no longer need.', 'אין בדפדפן הזה מקום לאתר נוסף. שמרו קובץ פרויקט ומחקו אתר שכבר לא צריך.'],
  gone: ['That site is no longer in this browser.', 'האתר הזה כבר לא נמצא בדפדפן.'],
  busy: ['Wait for the current task to finish.', 'חכו שהפעולה הנוכחית תסתיים.'],
  forReply: ['Opened "{name}", the site this reply is for', 'נפתח "{name}", האתר שהתשובה מיועדת לו'],
};
const SW = (k, o = {}) => SITE_WORDS[k][L() === 'he' ? 1 : 0].replace(/\{(\w+)\}/g, (_, x) => String(o[x] ?? ''));
const nameIn = (e) => e.name || siteName(e.site) || SW('untitled');
const thisSite = () => ({ ...slotNow, file: fileMark, json: JSON.stringify(site), site });
// A demo a client link was made from is kept too: the client's reply will name it.
const untouched = () => !fileMark && !linked && sigOf(JSON.stringify(site)) === pristine;

const otherSites = () => parkedSites().filter((e) => e.slot !== slotNow.slot);
function renderSitesButton() {
  const b = $('cx-sites'); if (!b) return;
  const words = [`${SW('title')} (${otherSites().length + 1})`, nameIn({ ...slotNow, site })];
  if (b.dataset.words === words.join('\n')) return;
  b.dataset.words = words.join('\n');
  b.replaceChildren(h('span', {}, words[0]), ' ', h('b', { dir: 'auto' }, words[1]));
}
let siteTrouble = ''; // why the last switch did not happen, for the list to say
const noSwitch = (k) => { siteTrouble = SW(k); page.report(siteTrouble); return false; };
/** Show `next` ({slot, name, file, json}) in place of the open site, which is kept in the list. */
function switchTo(next, message, { keep = true } = {}) {
  if ($('cx-export').disabled || $('cx-audit').disabled || savingFile) return noSwitch('busy');
  commitHist(); saveNow();
  const prev = thisSite();
  try { swap(keep ? { ...prev, at: Date.now() } : null, next, { behind: leftBehind() }); } catch { return noSwitch('full'); }
  slotNow = { slot: next.slot, name: next.name || '', at: Date.now() };
  fileMark = next.file || null; fileNote = null;
  editTimers.forEach((t) => clearTimeout(t)); editTimers.clear(); clearTimeout(bizTimer);
  reviewOpen.clear(); reviewShowDone.clear(); focusOpen.clear();
  lastAudit = null; renderAudit();
  clientUrl = ''; $('cx-clientbox').hidden = true; $('cx-sharebox').hidden = true;
  const s = JSON.parse(next.json); s.pages = cleanPages(s.pages);
  loadSite(s, message);
  clearTimeout(hist.timer); hist.timer = 0; hist.past = []; hist.future = []; hist.cur = JSON.stringify(site); histButtons();
  writeSite(); renderSitesButton(); renderStored();
  $('cx-preview').scrollTop = 0;
  return true;
}
function openParked(slot) {
  const e = parkedSite(slot);
  if (!e) return noSwitch('gone');
  return switchTo(e, SW('opened', { name: nameIn(e) }));
}
/** Bring in a new or opened site. Work in progress is kept in the list; an untouched demo, or the same site, is replaced as before. */
const keepsCurrent = (next) => !untouched() && !(next && next.id && next.id === site.id) && canKeep();
const parkedTwin = (next) => (next && next.id ? otherSites().find((e) => e.site.id === next.id) : null);
function bringIn(next, message, undoWords) {
  giveId(next);
  // The same site waiting in the list is opened and replaced there, so one site never has two places.
  const twin = next.id !== site.id && parkedTwin(next);
  if (twin && !switchTo(twin, '', { keep: !untouched() })) throw new Error('sites: not kept');
  if (!keepsCurrent(next)) { loadSite(next, undoWords ? `${message} · ${undoWords}` : message); return; }
  const was = nameIn({ ...slotNow, site });
  if (!switchTo({ slot: newSlot(), name: '', file: null, json: JSON.stringify(next) }, `${message} · ${SW('kept', { name: was })}`)) throw new Error('sites: not kept');
}
function duplicateSite(e) {
  const name = cleanSiteName(SW('copyOf', { name: nameIn(e) }));
  return switchTo({ slot: newSlot(), name, file: null, json: JSON.stringify(copyOfSite(e.site, newSiteId())) }, SW('copied', { name }));
}
function renameSite(e, name) {
  try {
    if (e.slot === slotNow.slot) {
      const was = slotNow; slotNow = { ...slotNow, name: cleanSiteName(name) };
      try { if (leftBehind()) park({ ...thisSite(), at: Date.now() }); else setOpenSlot(slotNow); } catch (err) { slotNow = was; throw err; }
    }
    else { const now = parkedSite(e.slot); if (now) park({ ...now, name }); }
  } catch { noSwitch('full'); }
  renderSitesButton();
}
function renderSites(focus = '', editing = '') {
  const dlg = $('cx-sitesdlg');
  const btn = (k, e, on, cls = '') => { const b = h('button', { type: 'button', class: `cx-btn ${cls}`, 'data-site-act': k, 'aria-label': e ? `${SW(k)}: ${nameIn(e)}` : false }, SW(k)); b.addEventListener('click', on); return b; };
  const leave = (done) => { if (done) { dlg.close(); $('cx-sites').focus(); } else renderSites('#cx-sites-close'); };
  const rows = [thisSite(), ...otherSites()].map((e, i) => {
    const list = pagesOf({ ...e.site, pages: cleanPages(e.site.pages) }), notes = reviewSummary(list).open;
    const facts = [i ? (e.at ? fmtWhen(e.at) : '') : SW('here'), SW('pages', { n: list.length }), notes ? SW('notes', { n: notes }) : ''].filter(Boolean).join(' · ');
    const dot = h('i', { class: 'cx-sites__dot', 'aria-hidden': 'true', style: /^#[0-9a-f]{6}$/i.test(e.site.accent || '') ? `background:${e.site.accent}` : false });
    const li = h('li', { class: 'cx-sites__row', 'data-slot': e.slot, 'aria-current': i ? false : 'true' }, dot);
    if (editing === e.slot) {
      const inp = h('input', { type: 'text', maxlength: '80', dir: 'auto', value: nameIn(e), 'aria-label': SW('name'), id: 'cx-site-name' });
      const form = h('form', { class: 'cx-sites__edit' }, inp, h('button', { type: 'submit', class: 'cx-btn cx-btn--primary' }, SW('save')), btn('cancel', null, () => renderSites(`[data-slot="${e.slot}"] [data-site-act=rename]`)));
      form.addEventListener('submit', (ev) => { ev.preventDefault(); renameSite(e, inp.value); renderSites(`[data-slot="${e.slot}"] [data-site-act=rename]`); });
      inp.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); renderSites(`[data-slot="${e.slot}"] [data-site-act=rename]`); } });
      li.append(form); return li;
    }
    li.append(h('div', { class: 'cx-sites__text' }, h('b', { dir: 'auto' }, nameIn(e)), h('small', {}, facts)),
      h('div', { class: 'cx-sites__acts' }, ...(i ? [btn('open', e, () => leave(openParked(e.slot)), 'cx-btn--primary')] : []),
        btn('copy', e, () => leave(i && !parkedSite(e.slot) ? noSwitch('gone') : duplicateSite(i ? parkedSite(e.slot) : thisSite()))),
        btn('rename', e, () => renderSites('#cx-site-name', e.slot)),
        ...(i ? [btn('del', e, () => { if (!confirm(SW('sure', { name: nameIn(e) }))) return; unpark(e.slot); renderSitesButton(); renderStored(); renderSites('#cx-sites-close'); $('cx-sites-said').textContent = SW('deleted', { name: nameIn(e) }); }, 'cx-btn--ghost')] : [])));
    return li;
  });
  const close = btn('close', null, () => dlg.close(), 'cx-btn--ghost'); close.id = 'cx-sites-close';
  dlg.replaceChildren(h('div', { class: 'cx-sites' }, h('h2', { id: 'cx-sites-h' }, SW('title')), h('p', { class: 'cx-muted' }, `${SW('note')} ${SW('copyNote')}`),
    h('ul', { class: 'cx-sites__list' }, ...rows), h('p', { id: 'cx-sites-said', class: 'cx-muted', role: 'status' }),
    h('div', { class: 'cx-wizard__actions' }, close, btn('fromFile', null, () => { dlg.close(); $('cx-open').focus(); $('cx-open').click(); }), btn('add', null, () => { dlg.close(); $('cx-new').focus(); $('cx-new').click(); }, 'cx-btn--primary'))));
  if (siteTrouble) { $('cx-sites-said').textContent = siteTrouble; siteTrouble = ''; }
  const n = focus && dlg.querySelector(focus); if (n) { n.focus(); if (n.select) n.select(); }
}
function wireSites() {
  $('cx-sites').addEventListener('click', () => { commitHist(); siteTrouble = ''; renderSites(); $('cx-sitesdlg').showModal(); });
  window.addEventListener('storage', (e) => { if (e.key && e.key.startsWith('studio-composer:s')) renderSitesButton(); });
  renderSitesButton();
}
/** The parked site a client's reply is for, by the site's id alone. */
const siteForReply = (reply) => parkedTwin({ id: reply && reply.site });

// ------------------------------------------------------------------ new site (D-048)
// One dialog: the kind of site, a style, the page language and the business details. The details go
// into site.business, and every section field they cover is left empty so it takes them.
function wireWizard() {
  const dlg = $('cx-wizard'), form = $('cx-wizard-form');
  const defaults = { local: 'friendly', demo: 'studio', launch: 'studio' };
  form.addEventListener('change', (e) => { if (e.target.name === 'tpl') form.elements.style.value = defaults[e.target.value] || 'studio'; });
  $('cx-new').addEventListener('click', () => {
    form.reset();
    const note = dlg.querySelector('[data-i18n="cx.wzNote"]');
    note.textContent = keepsCurrent(null) ? SW('keepNote', { name: nameIn({ ...slotNow, site }) }) : T('cx.wzNote');
    dlg.showModal();
  });
  dlg.addEventListener('close', () => { if (dlg.returnValue === 'create') createSite(new FormData(form)); dlg.returnValue = ''; });
}
function createSite(fd) {
  const v = (k) => String(fd.get(k) || '').trim();
  const lang = v('lang') === 'en' ? 'en' : 'he';
  const next = clone(TEMPLATES[v('tpl')] || DEMO_TEMPLATE); next.pages = cleanPages(next.pages); next.id = newSiteId();
  next.lang = lang; next.style = ['studio', 'editorial', 'friendly'].includes(v('style')) ? v('style') : 'studio';
  const b = next.business = { ...(next.business || {}) };
  const given = new Set();
  for (const k of BIZ_LANG) if (v(k)) { b[k] = { ...(b[k] && typeof b[k] === 'object' ? b[k] : {}), [lang]: v(k) }; given.add(k); }
  for (const k of BIZ_ONE) if (v(k)) { b[k] = v(k); given.add(k); }
  if (v('name')) next.title = { ...(next.title || {}), [lang]: v('name') };
  // The top of the home page (D-051): a photo instead of the 3D view keeps the words and the 3D settings.
  if (v('hero') === 'photo') for (const s of next.sections) if (s.type === 'hero3d') s.type = 'heroimage';
  // Fields the dialog filled are taken from the business details everywhere, not from a template's sample.
  for (const s of pagesOf(next).flatMap((p) => p.sections)) {
    const map = BUSINESS_FIELDS[s.type]; if (!map) continue;
    for (const [field2, key] of Object.entries(map)) if (given.has(key)) for (const l of ['en', 'he']) if (s.copy && s.copy[l]) delete s.copy[l][field2];
  }
  try { bringIn(next, T('cx.wzDone')); } catch { /* said already */ }
}

// ------------------------------------------------------------------ project files (D-054)
/**
 * A letter shortcut (Ctrl+S, Ctrl+Z) by its letter, or by its key on a non-Latin layout: with a Hebrew
 * layout, Ctrl+Z gives the key "ז", and only the physical key (KeyZ) says it is Z.
 */
function keyIs(e, letter) {
  const k = String(e.key || '').toLowerCase();
  return k === letter || (!/^[a-z]$/.test(k) && e.code === `Key${letter.toUpperCase()}`);
}
/** Start a download. Inside an open dialog the link goes in the dialog, as the rest of the page is inert. */
function download(blob, name) {
  const url = URL.createObjectURL(blob), a = h('a', { href: url, download: name, hidden: true });
  (document.querySelector('dialog[open]') || document.body).append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
let savingFile = null;
/** Save the whole site with its photos as one file: the button, Ctrl+S, and "Save it first" before opening another. Resolves to the file name, or '' on failure. */
function saveProjectFile() {
  if (savingFile) return savingFile;
  savingFile = (async () => {
    commitHist();
    const json = JSON.stringify(site), snap = JSON.parse(json), date = new Date();
    page.report(T('cx.savingFile'));
    try {
      const { data, photos, missing, films, filmsMissing, modelsMissing } = await buildProject(snap, { version: VERSION, date });
      const name = projectFileName(snap, L(), date);
      download(new Blob([data], { type: 'application/zip' }), name);
      markFile('saved', name, json, [['cx.photosNotHere', missing], ['cx.filmsLost', filmsMissing], ['cx.modelsLost', modelsMissing]]);
      window.studioComposer.lastProject = { name, bytes: data.length, photos, missing };
      page.report(`${T('cx.fileSaved')}: ${name} · ${T('cx.photos')}: ${photos}${missing ? ` · ${T('cx.photosNotHere')}: ${missing}` : ''}${films ? ` · ${T('cx.films')}: ${films}` : ''}${filmsMissing ? ` · ${T('cx.filmsLost')}: ${filmsMissing}` : ''}`);
      return name;
    } catch (e) { console.error(e); page.report(`${T('cx.saveFileFailed')}: ${e.message}`); fileError('cx.saveFileFailed'); return ''; }
    finally { savingFile = null; }
  })();
  return savingFile;
}
/** What the chosen file holds, before anything changes; resolves true when the person chooses Open. */
function confirmOpen(fileName, r) {
  const dlg = $('cx-opendlg'), s = r.site, list = pagesOf(s), notes = reviewSummary(list).open;
  giveId(s);
  const twin = s.id !== site.id && parkedTwin(s), keep = keepsCurrent(s), dirty = !keep && unsaved();
  const twinWords = () => { const name = nameIn(twin); return [!twin.file || twin.file.sig !== sigOf(twin.json) ? SW('twinDirty', { name }) : '', SW('twinNote', { name }), keep ? SW('keepNote', { name: nameIn({ ...slotNow, site }) }) : ''].filter(Boolean).join(' '); };
  $('cx-opendlg-replace').textContent = twin ? twinWords() : keep ? SW('keepNote', { name: nameIn({ ...slotNow, site }) }) : T('cx.openReplace');
  $('cx-opendlg-file').textContent = fileName;
  $('cx-opendlg-kind').textContent = T(r.kind === 'project' ? 'cx.kindProject' : r.kind === 'export' ? 'cx.kindExport' : 'cx.kindJson');
  const rows = [[T('cx.oSite'), siteName(s) || T('cx.oUntitled')], [T('cx.oPages'), list.length], [T('cx.oSections'), allSections(s).length], [T('cx.oPhotos'), r.photos.size]];
  if (r.used > r.photos.size) rows.push([T('cx.oPhotosOut'), r.used - r.photos.size]);
  if (r.films && r.films.size) rows.push([T('cx.films'), r.films.size]);
  if (r.models && r.models.size) rows.push([T('cx.models'), r.models.size]);
  if (notes) rows.push([T('cx.openNotes'), notes]);
  if (r.saved) rows.push([T('cx.oSaved'), `${fmtWhen(Date.parse(r.saved), true)}${r.app ? ` · FORM ${r.app}` : ''}`]);
  $('cx-opendlg-sum').replaceChildren(...rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', { dir: 'auto' }, String(v))]));
  $('cx-opendlg-unsaved').hidden = !dirty; $('cx-opendlg-done').textContent = '';
  // A hidden element named in aria-describedby is still read, so the warning is named only while it shows.
  dlg.setAttribute('aria-describedby', `cx-opendlg-kind cx-opendlg-sum${dirty ? ' cx-opendlg-unsaved' : ''} cx-opendlg-replace`);
  dlg.returnValue = '';
  dlg.showModal();
  $(dirty ? 'cx-opendlg-save' : 'cx-opendlg-go').focus();
  return new Promise((resolve) => dlg.addEventListener('close', () => resolve(dlg.returnValue === 'open'), { once: true }));
}
let opening = false;
/** Open a project file, an exported site or a site.json: read and check it, confirm, keep its photos here, then replace the site (Undo brings the old one back). */
async function openFile(file) {
  if (opening || !file || document.querySelector('dialog[open]')) return;
  opening = true;
  try {
    page.report(T('cx.reading'));
    if (fileNote && fileNote.error) { fileNote = null; renderFileState(); } // about an earlier file
    let r;
    try { r = await readProject(file); }
    catch (e) { const key = e && e.code === 'big' ? 'cx.openBig' : e && e.code === 'damaged' ? 'cx.openDamaged' : 'cx.openBad'; page.report(T(key)); fileError(key); return; }
    if (!(await confirmOpen(file.name || '', r))) { page.report(T('cx.openCancelled')); return; }
    page.report(T('cx.opening'));
    const line = $('cx-filestate');
    const res = await importProject(r, (i, n) => { line.textContent = `${T('cx.openingPhoto')} ${i + 1} / ${n}`; });
    commitHist();
    const msg = [`${T('cx.opened')}: ${siteName(res.site) || file.name}`, `${T('cx.photos')}: ${res.stored}`];
    if (res.failed) msg.push(`${T('cx.photosBad')}: ${res.failed}`);
    if (res.missing) msg.push(`${T('cx.photosOut')}: ${res.missing}`);
    if (res.films) msg.push(`${T('cx.films')}: ${res.films}`);
    if (res.filmsLost) msg.push(`${T('cx.filmsLost')}: ${res.filmsLost}`);
    await loadOwnFilms(); await loadOwnModels();
    if (res.models) msg.push(`${T('cx.models')}: ${res.models}`);
    if (res.modelsLost) msg.push(`${T('cx.modelsLost')}: ${res.modelsLost}`);
    try { bringIn(res.site, msg.join(' · '), T('cx.openUndo')); } catch { renderFileState(); return; }
    markFile('opened', file.name, undefined, [['cx.photosBad', res.failed], ['cx.photosOut', res.missing], ['cx.filmsLost', res.filmsLost], ['cx.modelsLost', res.modelsLost]]);
    window.studioComposer.lastOpen = { kind: r.kind, stored: res.stored, failed: res.failed, missing: res.missing };
    renderStored();
  } catch (e) { console.error(e); page.report(T('cx.openBad')); fileError('cx.openBad'); }
  finally { opening = false; }
}
function wireProject() {
  const input = $('cx-open-file');
  $('cx-open').addEventListener('click', () => { input.value = ''; input.click(); });
  input.addEventListener('change', () => { const f = input.files && input.files[0]; input.value = ''; if (f) openFile(f); });
  $('cx-save-file').addEventListener('click', () => { saveProjectFile(); });
  $('cx-opendlg-save').addEventListener('click', async () => {
    const name = await saveProjectFile(); if (!name) return;
    const dlg = $('cx-opendlg');
    $('cx-opendlg-unsaved').hidden = true; $('cx-opendlg-done').textContent = `${T('cx.fileSaved')}: ${name}`;
    dlg.setAttribute('aria-describedby', 'cx-opendlg-kind cx-opendlg-sum cx-opendlg-replace');
    $('cx-opendlg-go').focus();
  });
  // Ctrl+S anywhere, text fields included: the browser's own "Save page" would save the composer, not the site.
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || !keyIs(e, 's')) return;
    e.preventDefault();
    if (!document.querySelector('dialog[open]')) saveProjectFile();
  });
  // A file dropped anywhere: a project file opens; any other file is left to a part of the page that takes
  // it (a 3D view that takes a model), and otherwise the browser is kept from leaving the composer to show it.
  const veil = $('cx-drop'), hasFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  let veilTimer = 0;
  const hideVeil = () => { clearTimeout(veilTimer); veil.hidden = true; };
  window.addEventListener('dragover', (e) => {
    if (!hasFiles(e) || e.defaultPrevented) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    if (document.querySelector('dialog[open]')) return;
    veil.hidden = false; clearTimeout(veilTimer); veilTimer = setTimeout(hideVeil, 700);
  });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    const f = e.dataTransfer.files[0];
    if (!f || !/\.(zip|json)$/i.test(f.name)) return;
    e.preventDefault(); e.stopPropagation(); hideVeil();
    openFile(f);
  }, true);
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    hideVeil();
    if (!e.defaultPrevented) { e.preventDefault(); page.report(T('cx.dropOnlyProject')); fileError('cx.dropOnlyProject'); }
  });
}

// ------------------------------------------------------------------ photos kept in this browser (D-062)
// Photos stay stored after they leave the site, so Undo can bring them back (D-049). Here the owner sees how many
// there are and how much room they take, and can remove the ones nothing uses any more.
const bytesText = (n) => ltr(n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
/**
 * Every photo the site, its last saved copy, or a step Undo or Redo can bring back uses: these are never removed.
 * The whole of each is searched, not only its sections, so a photo kept anywhere in a site counts.
 */
function photosInUse() {
  const ids = new Set(refsIn(site).keys());
  const add = (json) => { try { for (const id of refsIn(JSON.parse(json)).keys()) ids.add(id); } catch { /* not JSON */ } };
  for (const json of [...hist.past, ...hist.future, hist.cur]) add(json);
  try { const saved = localStorage.getItem(STORE); if (saved) add(saved); } catch { /* storage blocked */ }
  for (const e of parkedSites()) add(e.json);
  return ids;
}
// Other composer tabs in this browser share its photos. Asked before the list is made and before a removal, each
// answers with the photos its site and its Undo steps use, so a removal here takes nothing another tab shows or can
// bring back. A tab that is opening a project file says so (`busy`): the file's photos are on their way in.
// Each tab holds a lock named for it while it is open (Web Locks), so the open tabs can be counted, a frozen one
// too: a closed or discarded tab loses its lock. The answers are awaited until every open tab has given one, and a
// tab that stays silent stops the removal. Where the browser has no Web Locks, answers are taken for 250 ms.
const TAB = 'studio-composer:tab:', me = TAB + Math.random().toString(36).slice(2, 10);
const locks = typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.query === 'function' ? navigator.locks : null;
if (locks) locks.request(me, () => new Promise(() => {})).catch(() => {});
const otherTabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('studio-composer:photos') : null;
if (otherTabs) otherTabs.addEventListener('message', (e) => { const m = e.data; if (m && typeof m.ask === 'string') otherTabs.postMessage({ re: m.ask, from: me, ids: [...photosInUse()], busy: opening }); });
/** The other composer tabs that are open, by the names of their locks, or null where the browser cannot say. */
async function tabsOpen() {
  if (!locks) return null;
  try {
    const { held = [] } = await locks.query();
    return new Set(held.map((l) => l.name).filter((n) => typeof n === 'string' && n.startsWith(TAB) && n !== me));
  } catch { return null; }
}
/** What the other open tabs use: `{ids, busy, silent}`, `silent` being how many open tabs did not answer in `max` ms. */
async function photosInOtherTabs({ wait = 250, max = 3000 } = {}) {
  if (!otherTabs) return { ids: [], busy: false, silent: 0 };
  const open = await tabsOpen();
  if (open && !open.size) return { ids: [], busy: false, silent: 0 };
  const ask = Math.random().toString(36).slice(2), ids = [], from = new Set();
  const waiting = () => (open ? [...open].filter((n) => !from.has(n)).length : 0);
  let busy = false;
  return new Promise((done) => {
    let timer = 0;
    // A tab that is still starting may answer before it holds its lock: its answer counts all the same.
    const take = (e) => {
      const m = e.data; if (!m || m.re !== ask) return;
      if (typeof m.from === 'string') from.add(m.from);
      if (m.busy === true) busy = true;
      if (Array.isArray(m.ids)) for (const id of m.ids) if (typeof id === 'string') ids.push(id);
      if (open && !waiting()) end();
    };
    const end = () => { clearTimeout(timer); otherTabs.removeEventListener('message', take); done({ ids, busy, silent: waiting() }); };
    otherTabs.addEventListener('message', take);
    otherTabs.postMessage({ ask });
    timer = setTimeout(end, open ? max : wait);
  });
}
/**
 * The photos in use here or in another open composer tab, worked out once the other tabs have answered; whether a
 * project file is opening here or there (`busy`); and how many open tabs did not answer (`silent`).
 */
async function photosInUseAnywhere() {
  const there = await photosInOtherTabs(), ids = photosInUse();
  for (const id of there.ids) ids.add(id);
  return { ids, busy: opening || there.busy, silent: there.silent };
}
let storedSeq = 0, removing = false;
/** The "Photos in this browser" line and its list of photos not in use. */
async function renderStored() {
  const box = $('cx-stored'); if (!box) return;
  const seq = ++storedSeq;
  let all, use;
  try { [all, use] = await Promise.all([listImages(), photosInUseAnywhere()]); } catch { box.hidden = true; return; }
  if (seq !== storedSeq) return;
  const spare = all.filter((p) => !use.ids.has(p.id)).sort((a, b) => a.added - b.added);
  const total = all.reduce((n, p) => n + p.bytes, 0), spareBytes = spare.reduce((n, p) => n + p.bytes, 0);
  box.hidden = !all.length;
  $('cx-stored-sum').textContent = `${all.length} · ${bytesText(total)}${spare.length ? ` · ${T('cx.storedSpare')}: ${spare.length}` : ''}`;
  const body = $('cx-stored-body');
  body.replaceChildren(h('p', { class: 'cx-muted' }, T('cx.storedNote')),
    h('p', { class: 'cx-stored__counts' }, `${T('cx.storedUsed')}: ${all.length - spare.length} · ${T('cx.storedSpare')}: ${spare.length}${spare.length ? ` (${bytesText(spareBytes)})` : ''}`));
  if (!spare.length) { body.append(h('p', { class: 'cx-muted' }, T('cx.storedNone'))); return; }
  if (use.silent) body.append(h('p', { class: 'cx-muted', 'data-stored-silent': '' }, T('cx.storedSilentNote')));
  const SHOW = 30;
  // The list scrolls when it is long, so it takes focus: a keyboard can scroll it too.
  body.append(h('ul', { class: 'cx-stored__list', tabindex: '0', 'aria-label': T('cx.storedList') }, ...spare.slice(0, SHOW).map((p) => {
    const im = h('img', { alt: '', width: '48', height: '36' });
    imageUrls(p).then((u) => { if (u) im.src = u.src; });
    return h('li', { 'data-stored-id': p.id }, im, h('span', { dir: 'auto' }, p.name || p.id), h('small', {}, `${ltr(`${p.w} × ${p.h}`)} · ${bytesText(p.bytes)}${p.added ? ` · ${ltr(fmtWhen(p.added))}` : ''}`));
  }), ...(spare.length > SHOW ? [h('li', { class: 'cx-muted' }, T('cx.storedMore').replace('{n}', spare.length - SHOW))] : [])));
  const btn = h('button', { type: 'button', class: 'cx-btn cx-btn--ghost', 'data-stored-remove': '' }, T('cx.storedRemove').replace('{n}', spare.length));
  btn.addEventListener('click', () => removeStored(spare));
  body.append(btn);
}
/**
 * Remove photos nothing uses, after asking. What is in use, here and in other tabs, is worked out again before the
 * question and after it, so a photo that came into use meanwhile stays. Nothing goes while a project file is
 * opening, here or in another tab: its photos are stored before its site replaces the one being edited, and
 * until then they would look unused. From the last check to the removal only promise steps run, no events, so
 * nothing can start storing a photo in between.
 */
async function removeStored(list) {
  if (removing) return;
  removing = true;
  try {
    commitHist();
    // Nothing goes while a file is opening or while an open tab has not said what it uses.
    const stop = (use) => (use.busy ? 'cx.storedBusy' : use.silent ? 'cx.storedSilent' : '');
    let use = await photosInUseAnywhere(), go = list.filter((p) => !use.ids.has(p.id));
    if (stop(use)) { page.report(T(stop(use))); return; }
    if (go.length) {
      // The answer no changes nothing, and focus stays on the button.
      if (!confirm(T(go.length === 1 ? 'cx.storedConfirmOne' : 'cx.storedConfirm').replace('{n}', go.length))) return;
      commitHist();
      use = await photosInUseAnywhere(); go = go.filter((p) => !use.ids.has(p.id));
      if (stop(use)) { page.report(T(stop(use))); return; }
    }
    if (!go.length) page.report(T('cx.storedNone'));
    else {
      let n = 0;
      try { n = await deleteImages(go.map((p) => p.id)); }
      catch { page.report(T('cx.storedFailed')); return; }
      page.report(T(n === 1 ? 'cx.storedRemovedOne' : 'cx.storedRemoved').replace('{n}', n).replace('{size}', bytesText(go.reduce((s, p) => s + p.bytes, 0))));
    }
    // The list is made again without the button that was pressed, so focus goes to the line that names it.
    await renderStored();
    const sum = document.querySelector('#cx-stored > summary'); if (sum) sum.focus();
  } finally { removing = false; }
}

function fillAddTypes() {
  // Other pages share the home page's header and footer, so they cannot add their own (D-040).
  const sel = $('cx-add-type'); const v = sel.value;
  const order = currentPage === HOME ? SECTION_ORDER : PAGE_SECTION_ORDER;
  sel.replaceChildren(...order.map((k) => h('option', { value: k }, L() === 'he' ? SECTION_TYPES[k].labelHe : SECTION_TYPES[k].label)));
  if (v && order.includes(v)) sel.value = v;
}

serveFilms(); serveModels();
// A browser whose storage does not answer must not hold the composer up.
await Promise.race([Promise.all([loadOwnFilms(), loadOwnModels()]), new Promise((r) => setTimeout(r, 1500))]);
/** Back from the film studio (composer.html?for=<section>&film=<id>): that story takes the film, as one Undo step. */
function takeStudioFilm() {
  const q = new URLSearchParams(location.search), film = q.get('film'), u = q.get('for'), to = q.get('site');
  if (!film) return;
  q.delete('film'); q.delete('for'); q.delete('site');
  history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
  // Made for another site than the one open now (D-077): it goes to that site, or nowhere when that one is gone.
  if (to && to !== site.id && ownFilms.has(film)) { const e = parkedTwin({ id: to }); if (!e || !openParked(e.slot)) return; }
  const rec = ownFilms.get(film), sec = allSections(site).find((s) => s.uid === u && s.type === 'story');
  if (!rec || !sec) return;
  commitHist();
  sec.params = { ...(sec.params || {}), film };
  save(); commitHist();
  const at = pageOfSection(site, u);
  if (at && at !== currentPage) showPage(at, { quiet: true }); else refreshSection(u, true);
  select(u, true);
  page.report(fillIn(T('cx.filmTo'), { name: fillIn(T('cx.filmOwn'), { name: rec.name || T('cx.filmUntitled') }) }));
}
onFilmsChange(async () => {
  const had = ownFilms;
  await loadOwnFilms();
  for (const it of viewItems()) {
    const id = it.sec && it.sec.type === 'story' && it.sec.params && it.sec.params.film;
    // Added, deleted, or rendered again under the same id (D-073).
    if (isOwnFilm(id) && (had.get(id) || {}).made !== (ownFilms.get(id) || {}).made) refreshSection(it.key, true);
  }
  const cur = secs().find((s) => s.uid === selected);
  if (cur && cur.type === 'story') renderEditor();
});
page = initControls({ onDir: () => { fillAddTypes(); fillPageTypes(); renderPages(); renderPageSettings(); renderList(); renderEditor(); renderAudit(); renderSaved(); renderFileState(); renderStored(); renderSitesButton(); }, onTheme: () => {} });
fillAddTypes(); fillPageTypes(); wireSettings(); wirePages(); wireList(); wirePreviewLinks(); wireBusiness(); wireWizard(); wireProject(); wireSites(); fillBusiness(); renderPages(); renderPageSettings(); renderList(); renderEditor(); rebuildPreview(); histButtons(); renderFileState();
$('cx-stored').addEventListener('toggle', () => { if ($('cx-stored').open) renderStored(); });
renderStored();
takeStudioFilm();
if (linkState === 'loaded') { save(); page.report(keptForLink ? `${T('cx.shareLoaded')} · ${SW('kept', { name: nameIn(keptForLink) })}` : T('cx.shareLoaded')); }
else if (linkState === 'bad') page.report(T('cx.shareBad'));
if (replyLink) applyReply(replyIn);
// A reply link opened in this tab while the composer is open (pasted in the address bar) changes only the fragment.
window.addEventListener('hashchange', async () => {
  if (!/^#reply=/.test(location.hash)) return;
  const raw = await decodeData('reply', location.hash);
  history.replaceState(null, '', location.pathname + location.search);
  applyReply(raw);
});
window.studioComposer = {
  get site() { return site; }, parts, select, add, move, remove, rebuildPreview, undo, redo, flushHistory: commitHist, flushSave: saveNow, get history() { return { past: hist.past.length, future: hist.future.length }; }, exportZip: buildExport, audit: runAudit, get lastAudit() { return lastAudit; },
  get page() { return currentPage; }, showPage, addPage, removePage, movePage, goTo,
  sites: { list: () => [thisSite(), ...otherSites()].map((e) => ({ slot: e.slot, name: nameIn(e), id: e.site.id })), open: openParked },
  saveProject: saveProjectFile, openFile, get fileState() { return fileMark; }, refreshStored: renderStored,
};
document.documentElement.dataset.ready = 'true';
