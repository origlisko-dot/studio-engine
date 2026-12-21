// Review tools (v0.15, D-052): a status mark and notes with replies on each section, for the people
// building and approving a site. They live in the composer's data (sec.review), travel in share links
// so a client can answer, and are never part of an exported site.

export const MARKS = ['progress', 'review', 'client', 'ready'];
/** Each mark's sign (decoration only; the words carry the meaning) and its words in English and Hebrew. */
export const MARK_INFO = {
  progress: { sign: '✎', en: 'In progress', he: 'בעבודה' },
  review: { sign: '⚑', en: 'To review', he: 'לבדיקה' },
  client: { sign: '⌛', en: 'Waiting for the client', he: 'ממתין ללקוח' },
  ready: { sign: '✓', en: 'Ready', he: 'מוכן' },
};
const LIMITS = { notes: 50, replies: 50, text: 2000, by: 60 };
const ID_RE = /^n[a-z0-9]{4,12}$/;
/** A new note id (the client page makes its notes' ids with it too, D-065). */
export const newId = () => 'n' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join('');

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const time = (v) => (Number.isFinite(v) && v > 0 && v < 4102444800000 ? Math.round(v) : 0);

/**
 * A section's review data, cleaned: {mark?, notes[]}. Used for stored sites and for share links, so
 * every field has a type, a length limit and a count limit. Returns null when there is nothing to keep.
 */
export function cleanReview(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const mark = MARKS.includes(r.mark) ? r.mark : undefined;
  const entry = (x) => {
    if (!x || typeof x !== 'object') return null;
    const text = str(x.text, LIMITS.text).trim();
    if (!text) return null;
    return { id: ID_RE.test(x.id) ? x.id : newId(), by: str(x.by, LIMITS.by).trim(), at: time(x.at), text };
  };
  const notes = (Array.isArray(r.notes) ? r.notes : []).slice(0, LIMITS.notes).map((n) => {
    const e = entry(n); if (!e) return null;
    const replies = (Array.isArray(n.replies) ? n.replies : []).slice(0, LIMITS.replies).map(entry).filter(Boolean);
    return { ...e, ...(n.done === true ? { done: true } : {}), ...(replies.length ? { replies } : {}) };
  }).filter(Boolean);
  if (!mark && !notes.length) return null;
  return { ...(mark ? { mark } : {}), ...(notes.length ? { notes } : {}) };
}

/** The review data of a section, always in the same shape. */
export const reviewOf = (sec) => ({ mark: sec && sec.review && MARKS.includes(sec.review.mark) ? sec.review.mark : '', notes: (sec && sec.review && Array.isArray(sec.review.notes)) ? sec.review.notes : [] });
export const openNotes = (sec) => reviewOf(sec).notes.filter((n) => !n.done);

function write(sec, mark, notes) {
  const r = cleanReview({ mark, notes });
  if (r) sec.review = r; else delete sec.review;
}
export function setMark(sec, mark) { write(sec, MARKS.includes(mark) ? mark : undefined, reviewOf(sec).notes); }
/** Add a note; returns its id, or '' when the text is empty or the section has as many notes as it may. */
export function addNote(sec, { by = '', text = '' }) {
  const r = reviewOf(sec);
  if (!String(text).trim() || r.notes.length >= LIMITS.notes) return '';
  const id = newId();
  write(sec, r.mark, [...r.notes, { id, by: str(by, LIMITS.by).trim(), at: Date.now(), text: str(text, LIMITS.text).trim() }]);
  return id;
}
export function addReply(sec, noteId, { by = '', text = '' }) {
  const r = reviewOf(sec);
  if (!String(text).trim()) return false;
  let ok = false;
  const notes = r.notes.map((n) => {
    if (n.id !== noteId || (n.replies || []).length >= LIMITS.replies) return n;
    ok = true;
    return { ...n, replies: [...(n.replies || []), { id: newId(), by: str(by, LIMITS.by).trim(), at: Date.now(), text: str(text, LIMITS.text).trim() }] };
  });
  write(sec, r.mark, notes);
  return ok;
}
export function setDone(sec, noteId, done) {
  const r = reviewOf(sec);
  write(sec, r.mark, r.notes.map((n) => (n.id === noteId ? (done ? { ...n, done: true } : (({ done: _d, ...rest }) => rest)(n)) : n)));
}
export function deleteNote(sec, noteId) { const r = reviewOf(sec); write(sec, r.mark, r.notes.filter((n) => n.id !== noteId)); }
export function deleteReply(sec, noteId, replyId) {
  const r = reviewOf(sec);
  write(sec, r.mark, r.notes.map((n) => (n.id === noteId ? { ...n, replies: (n.replies || []).filter((x) => x.id !== replyId) } : n)));
}

/** A copy of a section without its review data (exports, duplicates). */
export function withoutReview(sec) { const { review: _r, ...rest } = sec; return rest; }

// ------------------------------------------------------------------ client replies (v0.22, D-065)
// The client answers on the client page and sends back a link that holds only what they wrote: new notes
// on sections, and replies to the owner's notes. Opening it adds those and changes nothing else.
const ABOUT = 160; // what an entry was about (the section's name, or the note it answers), for context
const MAX_ENTRIES = 300, MAX_PARTS = 400;
const UID_RE = /^[\w-]{1,24}$/;

/** The parts of the site a client saw (their section ids), cleaned: they tell which site a reply is for. */
export const cleanParts = (v) => (Array.isArray(v) ? [...new Set(v.filter((u) => typeof u === 'string' && UID_RE.test(u)))].slice(0, MAX_PARTS) : []);

// Which site a client link and its reply are for. Sites made from one template share their sections' ids, so
// every site also has an id of its own: a new site gets a new one; a site from before site ids gets one made
// from itself, so the same saved site, link or file gets the same id each time it is opened.
export const SITE_ID_RE = /^w[a-z0-9]{8,20}$/;
export const newSiteId = () => 'w' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');
/** The id of a site that has none, made from its JSON: two 32-bit hashes. */
export function siteIdFor(json) {
  let a = 0x811c9dc5, b = 0x2545f491;
  for (let i = 0; i < json.length; i++) { const c = json.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); }
  return `w${(a >>> 0).toString(36).padStart(7, '0')}${(b >>> 0).toString(36).padStart(7, '0')}`;
}

/**
 * A client's reply from outside, cleaned, or null when nothing in it can be used:
 * {site, by, on, notes: [{uid, id, at, text, about}], replies: [{uid, note, id, at, text, about}]}, where `site`
 * is the id of the site the link was made from ('' when the reply has none) and `on` lists the parts of the site
 * the client saw. Entries need well-formed ids: they are what makes opening the same reply twice add nothing.
 */
export function cleanReply(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const entry = (x) => {
    if (!x || typeof x !== 'object' || !UID_RE.test(x.uid) || !ID_RE.test(x.id)) return null;
    const text = str(x.text, LIMITS.text).trim();
    return text ? { uid: x.uid, id: x.id, at: time(x.at), text, about: str(x.about, ABOUT).trim() } : null;
  };
  const notes = (Array.isArray(o.notes) ? o.notes : []).slice(0, MAX_ENTRIES).map(entry).filter(Boolean);
  const replies = (Array.isArray(o.replies) ? o.replies : []).slice(0, MAX_ENTRIES)
    .map((x) => { const e = entry(x); return e && ID_RE.test(x.note) ? { ...e, note: x.note } : null; }).filter(Boolean);
  if (!notes.length && !replies.length) return null;
  return { site: typeof o.site === 'string' && SITE_ID_RE.test(o.site) ? o.site : '', by: str(o.by, LIMITS.by).trim(), on: cleanParts(o.on), notes, replies };
}

/**
 * Whether a cleaned reply is for this site (`siteId`). A reply that names its site must name this one. One that
 * does not (made by hand) fits when some part the client saw is here, or without that list, some entry's part
 * is. A reply for another site is not added: its notes would land on the wrong site.
 */
export function replyFits(sections, reply, siteId = '') {
  if (reply.site && siteId) return reply.site === siteId;
  const here = new Set(sections.map((s) => s.uid));
  return reply.on.length ? reply.on.some((u) => here.has(u)) : [...reply.notes, ...reply.replies].some((e) => here.has(e.uid));
}

/**
 * Add a cleaned reply to the site's sections (all pages): notes and replies, nothing else. An entry already
 * there (the same id), or in `before` (added earlier, perhaps deleted since), is skipped: a client may send
 * everything again with a new note, and what the owner deleted must not come back. A reply reopens the note
 * it answers. A note on a section that is gone, or a reply to a note that is gone, becomes a note on
 * `fallback`, or on its section, with a line saying what it was about first.
 * Returns {notes, replies, known, moved, full, added, handled}: counts added, added earlier, placed elsewhere
 * and refused (limits); the ids added, and the ids added or added earlier (refused ones may come again).
 * @param {Object[]} sections  allSections(site), changed in place
 * @param {{by:string, notes:Object[], replies:Object[]}} reply  from cleanReply()
 * @param {Object|null} fallback  the section that takes notes whose section is gone
 * @param {{gone:(about:string)=>string, answered:(about:string)=>string}} words  the lines put first
 * @param {Iterable<string>|null} [before]  ids of entries added from replies before
 */
export function mergeReply(sections, reply, fallback, words, before = null) {
  const res = { notes: 0, replies: 0, known: 0, moved: 0, full: 0, added: new Set(), handled: new Set() };
  const byUid = new Map(sections.map((s) => [s.uid, s]));
  const seen = new Set(sections.flatMap((s) => reviewOf(s).notes.flatMap((n) => [n.id, ...(n.replies || []).map((x) => x.id)])));
  for (const id of before || []) seen.add(id);
  const by = reply.by;
  const took = (e) => { seen.add(e.id); res.added.add(e.id); res.handled.add(e.id); };
  const addTo = (sec, e, text) => {
    const r = reviewOf(sec);
    if (r.notes.length >= LIMITS.notes) { res.full++; return false; }
    write(sec, r.mark, [...r.notes, { id: e.id, by, at: e.at || Date.now(), text: str(text, LIMITS.text).trim() }]);
    took(e);
    return true;
  };
  for (const e of reply.notes) {
    if (seen.has(e.id)) { res.known++; res.handled.add(e.id); continue; }
    const sec = byUid.get(e.uid);
    if (sec) { if (addTo(sec, e, e.text)) res.notes++; }
    else if (fallback) { if (addTo(fallback, e, `${words.gone(e.about)}\n${e.text}`)) { res.notes++; res.moved++; } }
    else res.full++;
  }
  for (const e of reply.replies) {
    if (seen.has(e.id)) { res.known++; res.handled.add(e.id); continue; }
    const sec = byUid.get(e.uid);
    const note = sec && reviewOf(sec).notes.find((n) => n.id === e.note);
    if (note) {
      if ((note.replies || []).length >= LIMITS.replies) { res.full++; continue; }
      const r = reviewOf(sec);
      write(sec, r.mark, r.notes.map((n) => {
        if (n.id !== e.note) return n;
        const { done: _d, ...open } = n;
        return { ...open, replies: [...(n.replies || []), { id: e.id, by, at: e.at || Date.now(), text: e.text }] };
      }));
      took(e);
      res.replies++;
      continue;
    }
    // The note was deleted after the link went out: the answer becomes a note that quotes it.
    const home = sec || fallback;
    if (!home) { res.full++; continue; }
    if (addTo(home, e, `${words.answered(e.about)}\n${e.text}`)) { res.notes++; res.moved++; }
  }
  return res;
}

/**
 * A copy of the site for the client link (D-065): the open notes only, without the marks (they are the
 * builder's own) and without notes already resolved; with `notes` false, no review data at all.
 */
export function forClient(site, { notes = true } = {}) {
  const strip = (sec) => {
    const open = notes ? openNotes(sec) : [];
    const rest = withoutReview(sec);
    return open.length ? { ...rest, review: { notes: open } } : rest;
  };
  return { ...site, sections: site.sections.map(strip), pages: (site.pages || []).map((p) => ({ ...p, sections: (p.sections || []).map(strip) })) };
}

/**
 * Everything still open on a site, page by page: sections with open notes or a mark other than ready.
 * @param {{id:string, sections:Object[]}[]} pages  pagesOf(site)
 */
export function reviewSummary(pages) {
  const rows = [], marks = { progress: 0, review: 0, client: 0, ready: 0 };
  let open = 0, total = 0;
  for (const p of pages) {
    for (const s of p.sections) {
      const r = reviewOf(s), o = r.notes.filter((n) => !n.done);
      if (r.mark) marks[r.mark]++;
      total += r.notes.length; open += o.length;
      if (o.length || (r.mark && r.mark !== 'ready')) rows.push({ page: p.id, uid: s.uid, type: s.type, mark: r.mark, open: o });
    }
  }
  return { rows, marks, open, total, used: total > 0 || Object.values(marks).some(Boolean) };
}
