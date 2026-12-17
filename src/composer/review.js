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
const newId = () => 'n' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join('');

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
