// The client page (client.html, v0.22, D-065): the site as its visitors will see it, for the business's client to
// review. Each part of a page has a "Notes" button; the builder's questions wait there to be answered. "Send my
// notes" makes a link that holds only what the client wrote, for the client to send back. Nothing is uploaded:
// the site came in the link's fragment, the notes stay on this device, and they leave only when the client sends them.
import { renderSite, copyOf } from './composer/render.js';
import { validateSite, decodeData, encodeData } from './composer/share.js';
import { pageView, pagesOf, nameOf as pageName, HOME } from './composer/pages.js';
import { SECTION_TYPES } from './composer/sections.js';
import { reviewOf, newId, cleanReply, cleanParts } from './composer/review.js';
import { t } from './i18n.js';
import { h } from './core.js';

const MAX_TEXT = 2000, MAX_NAME = 60, LONG = 60000, MAX_DRAFTS = 20;
const root = document.getElementById('site');
const sigOf = (s) => { let x = 0x811c9dc5; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193); } return (x >>> 0).toString(36); };

// The link: {v, site, back, from}. `back` is the builder's composer, where the reply opens; it is never fetched.
const data = await decodeData('c', location.hash);
const site = data && typeof data === 'object' ? validateSite(data.site) : null;
const back = (() => {
  const v = data && typeof data.back === 'string' && data.back.length <= 300 ? data.back : '';
  try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? `${u.origin}${u.pathname}` : ''; } catch { return ''; }
})();
const from = data && typeof data.from === 'string' ? data.from.trim().slice(0, MAX_NAME) : '';

let lang = site ? site.lang : (navigator.language || '').startsWith('he') ? 'he' : 'en';
const T = (k) => t(lang, k);
/** A sentence with its {names} filled in; what people wrote goes in as it is (no "$&" patterns). */
const fill = (k, vars) => T(k).replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
const dirOf = (l) => (l === 'he' ? 'rtl' : 'ltr');
const setDoc = () => { document.documentElement.lang = lang; document.documentElement.dir = dirOf(lang); };
const short = (s, n = 40) => (s.length > n ? `${s.slice(0, n - 3)}…` : s);

const sections = site ? pagesOf(site).flatMap((p) => p.sections) : [];
const byUid = new Map(sections.filter((s) => s.uid).map((s) => [s.uid, s]));
// The parts the client sees: the reply carries them, so the composer can tell which site it is for.
const parts = cleanParts([...byUid.keys()]);

// What the client writes is kept on this device until it is sent, and after: sending again sends it all, and the
// composer adds each entry once. One record per builder's composer (`back`) keeps a draft per site; a newer link
// to the same site (most of its parts the same) finds what was written on the last one.
const storage = (() => { try { const s = window.localStorage, k = 'studio-client:probe'; s.setItem(k, '1'); s.removeItem(k); return s; } catch { return null; } })();
const KEY = `studio-client:${sigOf(back || '-')}`;
let storeOk = !!storage;
const store = { me: '', drafts: [] };
try {
  const raw = storage && JSON.parse(storage.getItem(KEY) || 'null');
  if (raw && typeof raw === 'object') {
    store.me = typeof raw.me === 'string' ? raw.me.trim().slice(0, MAX_NAME) : '';
    store.drafts = (Array.isArray(raw.drafts) ? raw.drafts : []).slice(0, MAX_DRAFTS).map((d) => {
      const r = cleanReply(d);
      return r ? { on: cleanParts(d.on), notes: r.notes, replies: r.replies } : null;
    }).filter(Boolean);
  }
} catch { /* an unreadable record: start afresh */ }
const here = new Set(parts);
const shared = (d) => d.on.filter((u) => here.has(u)).length;
const draft = store.drafts.filter(shared).sort((a, b) => shared(b) - shared(a))[0] || { on: [], notes: [], replies: [] };
draft.on = parts;
function keep() {
  if (!storage) return;
  store.drafts = [draft, ...store.drafts.filter((d) => d !== draft)].filter((d) => d.notes.length || d.replies.length).slice(0, MAX_DRAFTS);
  try { storage.setItem(KEY, JSON.stringify(store)); }
  catch { if (storeOk) { storeOk = false; chrome(); say(T('cl.storeFail')); } }
}

const asks = (sec) => reviewOf(sec).notes.filter((n) => !n.done);
const entries = () => [...draft.notes, ...draft.replies];
const mine = (uid) => entries().filter((e) => e.uid === uid).length;
/** A part's name for people: its kind and its first words ("Gallery: Our work"). */
function partName(sec, l = lang) {
  const def = SECTION_TYPES[sec.type];
  const kind = def ? (l === 'he' && def.labelHe ? def.labelHe : def.label) : sec.type;
  const c = copyOf(sec, l, site.business);
  const words = [c.heading, c.brand, c.text, c.label].map((v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')).find(Boolean) || '';
  return words ? `${kind}: ${short(words, 48)}` : kind;
}
const when = (at) => (at ? new Intl.DateTimeFormat(lang === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(at) : '');

// ------------------------------------------------------------------ the dialog (a part's notes, all parts, sending)
// One dialog, whose content changes without closing it. Focus goes back to the button that opened it, found again
// by a selector: "All parts" opens a part on another page by building that page. While the dialog is open the page
// behind it is out of reach, screen readers included, so what happened is said inside it, in words on the screen too.
const status = document.getElementById('cl-status');
const dlgTitle = h('h2', { id: 'cl-dlg-h' });
const dlgX = h('button', { type: 'button', class: 'cl-x', 'data-cl-x': '' }, '×');
const dlgBody = h('div', { class: 'cl-dlg__body' });
const dlgSay = h('p', { class: 'cl-dlg__status', role: 'status', 'data-cl-say': '' });
const dlg = h('dialog', { class: 'cl-dlg', 'aria-labelledby': 'cl-dlg-h' }, h('div', { class: 'cl-dlg__head' }, dlgTitle, dlgX), dlgBody, dlgSay);
let backTo = '';
dlgX.addEventListener('click', () => dlg.close());
dlg.addEventListener('close', () => {
  const n = (backTo && document.querySelector(backTo)) || document.querySelector('[data-cl-all]');
  backTo = '';
  if (n) n.focus();
});
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // the dark backdrop
let sayT = 0;
function say(msg) {
  const out = dlg.open ? dlgSay : status;
  out.textContent = ''; clearTimeout(sayT);
  requestAnimationFrame(() => {
    out.textContent = msg;
    // Outside the dialog it shows just above the bar for a while (client.css), and is heard from the same region.
    if (out === status) sayT = setTimeout(() => { status.textContent = ''; }, 8000);
  });
}
function openDialog(title, body, focusSel, backSel = '') {
  dlg.lang = lang; dlg.dir = dirOf(lang);
  if (!dlg.open || dlgTitle.textContent !== title) { dlgSay.textContent = ''; dlgBody.scrollTop = 0; }
  dlgTitle.textContent = title;
  dlgX.setAttribute('aria-label', T('cl.close'));
  dlgBody.replaceChildren(...body);
  if (backSel) backTo = backSel;
  if (!dlg.open) {
    clearTimeout(sayT); status.textContent = '';
    // Closing gives the focus back to what had it when the dialog opened: that is made the button to come back
    // to, so the focus lands there at once (not first on "Go to the first question", up at the top of the page).
    const to = backTo && document.querySelector(backTo);
    if (to && document.activeElement !== to) to.focus({ preventScroll: true });
    dlg.showModal();
  }
  const f = focusSel && dlg.querySelector(focusSel); if (f) f.focus();
}

// ------------------------------------------------------------------ the page
let current = HOME, ctl = null, clean = false;
const intro = document.getElementById('cl-intro'), bar = document.getElementById('cl-bar');

function show(pageId, { hash = '', focusUid = '' } = {}) {
  current = pagesOf(site).some((p) => p.id === pageId) ? pageId : HOME;
  if (ctl) ctl.destroy();
  ctl = renderSite(root, pageView(site, current), {
    lang, langSwitch: true, skipLink: true, posterFirst: true, client: true,
    // The site's own language switch builds it again: each part's button, and then this page's words, follow.
    onSection: (part, sec, l) => { lang = l; addPill(part, sec); },
    onBuild: (l) => { lang = l; setDoc(); chrome(); },
  });
  const to = hash ? root.querySelector(`[id="${CSS.escape(hash)}"]`) : focusUid ? root.querySelector(`[data-uid="${CSS.escape(focusUid)}"]`) : null;
  if (to) to.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
}

/** The intro above the site and the bar at the bottom, in the page's language. */
function chrome() {
  const title = String((site.title && (site.title[lang] || site.title.en)) || '').trim();
  document.title = title ? `${T('cl.title')} · ${title}` : T('cl.title');
  for (const n of [intro, bar]) { n.lang = lang; n.dir = dirOf(lang); }
  const waiting = sections.filter((s) => asks(s).length), nAsks = waiting.reduce((n, s) => n + asks(s).length, 0);
  const first = h('button', { type: 'button', class: 'cl-btn', 'data-cl-first': '', 'aria-haspopup': 'dialog' }, T('cl.firstAsk'));
  first.addEventListener('click', () => goTo(waiting[0].uid));
  const tog = h('button', { type: 'button', class: 'cl-btn cl-btn--quiet', 'data-cl-clean': '', 'aria-pressed': String(clean) }, T('cl.clean'));
  tog.addEventListener('click', () => { clean = !clean; document.body.classList.toggle('cl-clean', clean); tog.setAttribute('aria-pressed', String(clean)); });
  intro.replaceChildren(
    h('h2', { class: 'cl-intro__h', id: 'cl-intro-h' }, T('cl.title')),
    h('p', {}, from ? fill('cl.introFrom', { from }) : T('cl.introAnon'), ' ', T('cl.introHow')),
    nAsks ? h('p', { class: 'cl-intro__asks' }, h('b', {}, fill('cl.asks', { n: nAsks })), first) : '',
    h('p', { class: 'cl-muted' }, T('cl.introPhotos'), ' ', T('cl.introPrivate')),
    storeOk ? '' : h('p', { class: 'cl-warn', 'data-cl-warn': '' }, T('cl.storeFail')),
    h('p', {}, tog));
  intro.hidden = false;
  renderBar();
}
// The bar's buttons are made once and keep their place (and the focus); their words follow the language.
let barCount = null, barAll = null, barSend = null;
function renderBar() {
  if (!barCount) {
    barCount = h('p', { class: 'cl-bar__count', 'data-cl-count': '' });
    barAll = h('button', { type: 'button', class: 'cl-btn', 'data-cl-all': '', 'aria-haspopup': 'dialog' });
    barAll.addEventListener('click', () => openList());
    barSend = h('button', { type: 'button', class: 'cl-btn cl-btn--main', 'data-cl-send': '', 'aria-haspopup': 'dialog' });
    barSend.addEventListener('click', () => openSend());
    bar.append(barCount, h('div', { class: 'cl-bar__acts' }, barAll, barSend));
  }
  const n = entries().length;
  barCount.textContent = n ? fill('cl.mineCount', { n }) : T('cl.none');
  barAll.textContent = T('cl.all'); barSend.textContent = T('cl.send');
  bar.setAttribute('aria-label', T('cl.barLabel'));
  bar.hidden = false;
}

/** A part's "Notes" button, on its top edge. The header has none: its notes are in "All parts". The page's first
 *  button sits inside its part, clear of the sticky header (client.css). */
function addPill(part, sec) {
  if (!sec.uid || sec.type === 'header') return;
  part.el.prepend(pill(sec, !root.querySelector('.cl-pill')));
}
const pillSel = (uid) => `[data-cl-pill="${CSS.escape(uid)}"]`;
function pill(sec, first = false) {
  const q = asks(sec).length, n = mine(sec.uid);
  const b = h('button', { type: 'button', class: `cl-pill${first ? ' cl-pill--first' : ''}${q ? ' is-ask' : ''}`, 'data-cl-pill': sec.uid, 'aria-haspopup': 'dialog', lang, dir: dirOf(lang) },
    h('span', { class: 'cl-pill__icon', 'aria-hidden': 'true' }, q ? '?' : '✎'),
    h('span', {}, q ? T('cl.askBadge') : T('cl.notesBtn')),
    n ? h('span', { class: 'cl-pill__n' }, ` · ${fill('cl.mineShort', { n })}`) : '',
    h('span', { class: 'cl-sr' }, ` · ${partName(sec)}`));
  b.addEventListener('click', () => openNotes(sec.uid, pillSel(sec.uid)));
  return b;
}
/** A part's button after a change, updated in place: the dialog gives focus back to this same button as it closes. */
function refreshPill(uid) {
  const old = root.querySelector(pillSel(uid)), sec = byUid.get(uid);
  if (old && sec) { const nb = pill(sec, old.classList.contains('cl-pill--first')); old.className = nb.className; old.replaceChildren(...nb.childNodes); }
  renderBar();
}

// Links inside the site: a page of the site opens here; an #anchor scrolls without touching the link's fragment
// (it holds the site); other web addresses open in a new tab so this page and its notes stay; phone and e-mail
// links work as on the site.
function follow(href, e) {
  if (!href) return;
  if (href.startsWith('#')) {
    if (e) e.preventDefault();
    let id = href.slice(1);
    try { id = decodeURIComponent(id); } catch { /* as written */ }
    const n = id ? root.querySelector(`[id="${CSS.escape(id)}"]`) : null;
    if (n) { n.scrollIntoView({ block: 'start' }); if (n.hasAttribute('tabindex') || n.tabIndex >= 0) n.focus({ preventScroll: true }); }
    return;
  }
  const [file, hash = ''] = href.split('#');
  const pg = pagesOf(site).find((p) => p.file === file);
  if (pg) { if (e) e.preventDefault(); show(pg.id, { hash }); return; }
  if (/^https?:/i.test(href)) { if (e) e.preventDefault(); window.open(href, '_blank', 'noopener'); return; }
  if (/^(tel|mailto|sms):/i.test(href)) { if (!e) window.location.href = href; return; }
  // A path on the site's own server ("/prices") is there, not here: this page stays, and says so.
  if (e) e.preventDefault();
  say(T('cl.linkThere'));
}
function wireLinks() {
  root.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || !root.contains(a)) return;
    if (a.dataset.page) { e.preventDefault(); show(a.dataset.page); return; }
    follow(a.getAttribute('href'), e);
  });
  root.addEventListener('cx-preview-link', (e) => follow(String((e.detail && e.detail.href) || '')));
}

// ------------------------------------------------------------------ notes
/** Notes on one part: the builder's questions to answer, what the client wrote there, and a new note. */
function openNotes(uid, backSel = '', focusSel = '') {
  const sec = byUid.get(uid); if (!sec) return;
  const qs = asks(sec), body = [];
  const redraw = (sel) => openNotes(uid, '', sel);
  if (qs.length) body.push(h('h3', {}, T('cl.questions')), h('ol', { class: 'cl-notes' }, ...qs.map((n) => question(sec, n))));
  // What the client wrote here: notes, and replies to questions no longer open (resolved or deleted since).
  const own = [...draft.notes.filter((n) => n.uid === uid), ...draft.replies.filter((r) => r.uid === uid && !qs.some((n) => n.id === r.note))];
  if (own.length) body.push(h('h3', {}, T('cl.yours')), h('ol', { class: 'cl-notes' }, ...own.map((e) => mineItem(e, () => redraw('[data-cl-new]')))));
  const id = `cl-new-${uid}`;
  const ta = h('textarea', { id, rows: '3', maxlength: String(MAX_TEXT), dir: 'auto', 'data-cl-new': '', 'aria-keyshortcuts': 'Control+Enter' });
  const add = h('button', { type: 'button', class: 'cl-btn cl-btn--main', 'data-cl-add': '' }, T('cl.add'));
  const ok = h('button', { type: 'button', class: 'cl-btn', 'data-cl-ok': '' }, T('cl.approve'));
  const addNote = (text) => {
    const v = String(text).trim().slice(0, MAX_TEXT);
    if (!v) { say(T('cl.empty')); ta.focus(); return; }
    draft.notes.push({ uid, id: newId(), at: Date.now(), text: v, about: partName(sec).slice(0, 160) });
    keep(); refreshPill(uid); redraw('[data-cl-new]'); say(T('cl.added'));
  };
  add.addEventListener('click', () => addNote(ta.value));
  ok.addEventListener('click', () => addNote(T('cl.approved')));
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); addNote(ta.value); } });
  body.push(h('div', { class: 'cl-new' }, h('label', { for: id }, T('cl.newNote')), ta, h('div', { class: 'cl-acts' }, add, ok)));
  openDialog(fill('cl.notesOn', { x: partName(sec) }), body, focusSel || (qs.length ? '[data-cl-reply]' : '[data-cl-new]'), backSel);
}
/** One of the builder's questions, the answers so far, the client's own answers, and a way to answer. */
function question(sec, n) {
  const li = h('li', { 'data-cl-ask': n.id });
  li.append(h('p', { class: 'cl-meta' }, h('b', { dir: 'auto' }, n.by || T('cl.builder')), n.at ? ` · ${when(n.at)}` : ''), h('p', { class: 'cl-text', dir: 'auto' }, n.text));
  for (const x of n.replies || []) li.append(h('div', { class: 'cl-reply' }, h('p', { class: 'cl-meta' }, h('b', { dir: 'auto' }, x.by || T('cl.builder'))), h('p', { class: 'cl-text', dir: 'auto' }, x.text)));
  const redraw = () => openNotes(sec.uid, '', `[data-cl-reply="${CSS.escape(n.id)}"]`);
  for (const r of draft.replies.filter((x) => x.note === n.id)) {
    li.append(h('div', { class: 'cl-reply is-mine', 'data-cl-mine': r.id }, h('p', { class: 'cl-meta' }, h('b', {}, T('cl.you'))), h('p', { class: 'cl-text', dir: 'auto' }, r.text), delBtn(r, redraw)));
  }
  const rid = `cl-r-${n.id}`;
  const open = h('button', { type: 'button', class: 'cl-btn', 'data-cl-reply': n.id, 'aria-expanded': 'false' }, T('cl.reply'));
  const ta = h('textarea', { id: rid, rows: '2', maxlength: String(MAX_TEXT), dir: 'auto', 'aria-keyshortcuts': 'Control+Enter' });
  const send = h('button', { type: 'button', class: 'cl-btn cl-btn--main', 'data-cl-reply-add': n.id }, T('cl.replyAdd'));
  const form = h('div', { class: 'cl-replyform', hidden: true }, h('label', { for: rid }, T('cl.replyLabel')), ta, h('div', { class: 'cl-acts' }, send));
  open.addEventListener('click', () => { form.hidden = false; open.setAttribute('aria-expanded', 'true'); ta.focus(); });
  const go = () => {
    const v = ta.value.trim().slice(0, MAX_TEXT);
    if (!v) { say(T('cl.empty')); ta.focus(); return; }
    draft.replies.push({ uid: sec.uid, note: n.id, id: newId(), at: Date.now(), text: v, about: n.text.slice(0, 160) });
    keep(); refreshPill(sec.uid); redraw(); say(T('cl.replied'));
  };
  send.addEventListener('click', go);
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); form.hidden = true; open.setAttribute('aria-expanded', 'false'); open.focus(); }
  });
  li.append(open, form);
  return li;
}
/** Something the client wrote (a note, or a reply with what it answers), with its Delete button. */
function mineItem(e, redraw) {
  return h('li', { 'data-cl-mine': e.id },
    e.note ? h('p', { class: 'cl-meta' }, fill('cl.replyTo', { x: short(e.about || '…', 90) })) : '',
    h('p', { class: 'cl-text', dir: 'auto' }, e.text), delBtn(e, redraw));
}
function delBtn(e, redraw) {
  const b = h('button', { type: 'button', class: 'cl-btn cl-btn--quiet', 'data-cl-del': e.id, 'aria-label': `${T('cl.delete')}: ${short(e.text)}` }, T('cl.delete'));
  b.addEventListener('click', () => {
    const kind = e.note ? 'replies' : 'notes';
    draft[kind] = draft[kind].filter((x) => x.id !== e.id);
    keep(); refreshPill(e.uid); redraw(); say(T('cl.deleted'));
  });
  return b;
}

/** Every part of every page, to reach its notes from one list (the header's too: it has no button of its own). */
function openList() {
  const pages = pagesOf(site), body = [];
  for (const p of pages) {
    if (pages.length > 1) body.push(h('h3', {}, `${T('cl.page')}: ${pageName(p, lang)}`));
    body.push(h('ul', { class: 'cl-list' }, ...p.sections.filter((s) => s.uid).map((s) => {
      const q = asks(s).length, n = mine(s.uid);
      const b = h('button', { type: 'button', class: 'cl-listbtn', 'data-cl-go': s.uid },
        h('span', {}, partName(s)), q ? h('span', { class: 'cl-badge' }, T('cl.askBadge')) : '', n ? h('span', { class: 'cl-muted' }, fill('cl.mineShort', { n })) : '');
      b.addEventListener('click', () => goTo(s.uid));
      return h('li', {}, b);
    })));
  }
  // Written on parts that a newer link no longer has: it is sent too, and the builder sees what it was about.
  const gone = entries().filter((e) => !byUid.has(e.uid));
  if (gone.length) body.push(h('h3', {}, T('cl.goneH')), h('p', { class: 'cl-muted' }, T('cl.goneNote')), h('ol', { class: 'cl-notes', 'data-cl-gone': '' }, ...gone.map((e) => mineItem(e, () => openList()))));
  openDialog(T('cl.allTitle'), body, '[data-cl-go]', '[data-cl-all]');
}
/** Show a part and open its notes. A part on the page shown is scrolled to (the shared header and footer are on
 *  every page); another page opens first. Closing goes back to its button (the header: to "All parts"). */
function goTo(uid) {
  const s = root.querySelector(`[data-uid="${CSS.escape(uid)}"]`);
  if (s) s.scrollIntoView({ block: 'start' });
  else { const pg = pagesOf(site).find((p) => p.sections.some((x) => x.uid === uid)); if (pg) show(pg.id, { focusUid: uid }); }
  openNotes(uid, root.querySelector(pillSel(uid)) ? pillSel(uid) : '[data-cl-all]');
}

// ------------------------------------------------------------------ sending
/** The reply: only what the client wrote, as a link to the builder's composer (or as text to paste there). */
async function replyText() {
  // `site`: the id of the site this link was made from, so the composer adds the notes to that site only.
  const code = await encodeData('reply', { v: 1, ...(site.id ? { site: site.id } : {}), by: store.me, on: parts, notes: draft.notes, replies: draft.replies });
  const link = back ? `${back}#${code}` : code;
  const title = String((site.title && (site.title[lang] || site.title.en)) || '').trim();
  return { link, message: `${T('cl.msgHead')}${title ? ` "${title}"` : ''}${store.me ? ` · ${store.me}` : ''}:\n${link}` };
}
async function openSend() {
  const n = draft.notes.length, r = draft.replies.length;
  if (!n && !r) { openDialog(T('cl.sendTitle'), [h('p', {}, T('cl.nothing'))], '[data-cl-x]', '[data-cl-send]'); return; }
  const nameId = 'cl-me', linkId = 'cl-link';
  const name = h('input', { id: nameId, type: 'text', maxlength: String(MAX_NAME), autocomplete: 'name', dir: 'auto', 'data-cl-me': '' }); name.value = store.me;
  const out = h('textarea', { id: linkId, rows: '3', readonly: true, dir: 'ltr', 'data-cl-link': '' });
  const long = h('p', { class: 'cl-muted', 'data-cl-long': '', hidden: true }, T('cl.long'));
  let cur = await replyText(), made = 0;
  // Typing the name makes the link again on each key: only the newest one is kept, whichever is ready first.
  const update = async () => {
    const mine = ++made, next = await replyText();
    if (mine !== made) return;
    cur = next; out.value = back ? cur.link : cur.message; long.hidden = cur.message.length <= LONG;
  };
  name.addEventListener('input', () => { store.me = name.value.trim().slice(0, MAX_NAME); keep(); update(); });
  const wa = h('button', { type: 'button', class: 'cl-btn cl-btn--main', 'data-cl-wa': '' }, T('cl.sendWa'));
  wa.addEventListener('click', () => { window.open(`https://wa.me/?text=${encodeURIComponent(cur.message)}`, '_blank', 'noopener'); say(T('cl.after')); });
  const copy = h('button', { type: 'button', class: 'cl-btn', 'data-cl-copy': '' }, T('cl.copy'));
  copy.addEventListener('click', async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(cur.message); ok = true; } catch { out.focus(); out.select(); }
    say(ok ? T('cl.copied') : T('cl.copyHand'));
  });
  const acts = [wa];
  if (typeof navigator.share === 'function') {
    const share = h('button', { type: 'button', class: 'cl-btn', 'data-cl-share': '' }, T('cl.share'));
    share.addEventListener('click', async () => { try { await navigator.share({ text: cur.message }); say(T('cl.after')); } catch { /* closed without sharing */ } });
    acts.push(share);
  }
  acts.push(copy);
  await update();
  openDialog(T('cl.sendTitle'), [
    h('p', {}, fill('cl.sendWhat', { n, r })),
    h('div', { class: 'cl-field' }, h('label', { for: nameId }, T('cl.name')), name),
    h('div', { class: 'cl-acts' }, ...acts),
    h('div', { class: 'cl-field' }, h('label', { for: linkId }, T(back ? 'cl.linkLabel' : 'cl.codeLabel')), out), long,
    h('p', { class: 'cl-muted' }, T('cl.sendNote'), ' ', T('cl.again')),
  ], '[data-cl-me]', '[data-cl-send]');
}

// ------------------------------------------------------------------ start
document.body.append(dlg);
setDoc();
if (!site) {
  root.classList.add('cl-bad');
  root.replaceChildren(h('div', { class: 'cl-bad__box', role: 'alert' }, h('h1', {}, T('cl.title')), h('p', {}, T('cl.bad'))));
  document.title = T('cl.title');
} else {
  wireLinks();
  show(HOME);
  if (!storeOk) say(T('cl.storeFail'));
}
window.studioClient = { get draft() { return draft; }, get page() { return current; }, get lang() { return lang; }, show, openNotes, openList, goTo, replyText };
document.documentElement.dataset.ready = 'true';
