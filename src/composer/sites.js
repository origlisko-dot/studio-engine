// Several sites in one browser (v0.28, D-077). The open site stays where it always was (`studio-composer:v1`);
// each other site waits under a key of its own, `studio-composer:site:<slot>`, as {name, at, file, json}.
// A slot names a place in this list and outlives changes to the site's own id. Writes throw when storage is full.
const OPEN = 'studio-composer:v1', FILE = 'studio-composer:file';
const NOW = 'studio-composer:slot', PARKED = 'studio-composer:site:';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
export const newSlot = () => 'k' + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('');
export const cleanSiteName = (s) => Array.from(String(s ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 80).join('');

/** The open site's place: {slot, name, at}. */
export function openSlot() {
  const v = read(NOW);
  return v && typeof v.slot === 'string' ? { slot: v.slot, name: cleanSiteName(v.name), at: Number(v.at) || 0 } : { slot: 'main', name: '', at: 0 };
}
export const setOpenSlot = ({ slot, name = '', at = Date.now() }) => localStorage.setItem(NOW, JSON.stringify({ slot, name: cleanSiteName(name), at }));

function entry(slot) {
  const v = read(PARKED + slot);
  if (!v || typeof v.json !== 'string') return null;
  let site; try { site = JSON.parse(v.json); } catch { return null; }
  return site && Array.isArray(site.sections) ? { slot, name: cleanSiteName(v.name), at: Number(v.at) || 0, file: v.file || null, json: v.json, site } : null;
}
export const parkedSite = entry;
/** The sites that are not open, the latest first. */
export function parkedSites() {
  const out = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PARKED)) { const e = entry(k.slice(PARKED.length)); if (e) out.push(e); } } } catch { /* storage blocked */ }
  return out.sort((a, b) => b.at - a.at);
}
export const park = ({ slot, name = '', at = Date.now(), file = null, json }) => localStorage.setItem(PARKED + slot, JSON.stringify({ name: cleanSiteName(name), at, file, json }));
export const unpark = (slot) => localStorage.removeItem(PARKED + slot);

/** Whether this browser keeps anything at all: where it does not, there is no list to keep sites in. */
export function canKeep() { try { localStorage.setItem('studio-composer:probe', '1'); localStorage.removeItem('studio-composer:probe'); return true; } catch (e) { return !!e && e.name === 'QuotaExceededError'; } }

/**
 * Make `next` ({slot, name, file, json}) the open site, keeping `prev` in the list unless it is null. A tab left
 * behind (`behind`) by another tab that opened a different site keeps that one in the list too. When storage
 * refuses, everything is put back and the error is thrown.
 */
export function swap(prev, next, { behind = false } = {}) {
  const before = [OPEN, FILE, NOW].map((k) => [k, localStorage.getItem(k)]);
  const there = openSlot(), kept = [];
  try {
    if (behind && there.slot !== next.slot && before[0][1]) { park({ ...there, at: Date.now(), file: read(FILE), json: before[0][1] }); kept.push(there.slot); }
    if (prev) { park(prev); if (!behind) kept.push(prev.slot); }
    localStorage.setItem(OPEN, next.json);
    if (next.file) localStorage.setItem(FILE, JSON.stringify(next.file)); else localStorage.removeItem(FILE);
    setOpenSlot({ slot: next.slot, name: next.name, at: Date.now() });
  } catch (e) {
    for (const slot of kept) unpark(slot);
    for (const [k, v] of before) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* as it is */ } }
    throw e;
  }
  unpark(next.slot);
}

/** A copy of a site as a site of its own: a new id, so clients' replies stay apart, and no notes or marks. */
export function copyOfSite(site, id) {
  const s = JSON.parse(JSON.stringify(site)), strip = (list) => (Array.isArray(list) ? list.map(({ review: _r, ...rest }) => rest) : []);
  s.id = id; s.sections = strip(s.sections);
  s.pages = (Array.isArray(s.pages) ? s.pages : []).map((p) => ({ ...p, sections: strip(p.sections) }));
  return s;
}
