// A tour through several pages of one site (D-078, --pages): which pages, how the stops are shared among them,
// and how each page's stretch joins the one before. Plain functions, checked without a browser.
import { cleanPages, HOME, nameOf, pagesOf } from '../../../src/composer/pages.js';
import { canStop, chooseStops, playsThrough, TIMING, tourPlan, tourWords, WORTH } from './plan.mjs';

export const PAGES = { perPage: 2, most: 10, apart: 0.5 }; // stops per page and in all by default; screens between stops

/** Every page of an exported site, home first: {id, file, home, names, name, sections}. */
export function sitePages(site, lang = site.lang) {
  const l = lang === 'he' ? 'he' : 'en';
  return pagesOf({ ...site, pages: cleanPages(site.pages) }).map((p) => ({
    id: p.id === HOME ? HOME : p.slug, file: p.file, home: p.id === HOME, name: nameOf(p, l), names: [nameOf(p, 'en'), nameOf(p, 'he')],
    sections: p.sections.filter((s) => s && typeof s === 'object'),
  }));
}

/**
 * The pages `--pages` asks for, in that order. `all`: the home page and every page with a part worth a stop (so
 * not an empty page, nor one that holds only the accessibility statement). A page goes by its address
 * (about, about.html; home or index) or by its name.
 */
export function pickPages(site, want) {
  const all = sitePages(site), inner = all.slice(1);
  const listed = inner.length ? `Its pages: ${all.map((p) => `${p.id} (${p.name})`).join(', ')}` : 'This site has only its home page.';
  if (want.length === 1 && want[0].toLowerCase() === 'all') {
    const shown = inner.filter((p) => p.sections.some((s) => WORTH[s.type]));
    if (!shown.length) throw new Error(`--pages all: there is no other page to visit. ${listed}`);
    return [all[0], ...shown];
  }
  const out = [];
  for (const w of want) {
    const k = w.trim().toLowerCase().replace(/^\.?\//, '').replace(/\.html?$/, '');
    const hit = all.find((p) => p.id === k || (p.home && k === 'index')) || all.find((p) => p.names.some((n) => n.toLowerCase() === w.trim().toLowerCase()));
    if (!hit) throw new Error(`--pages: "${w}" is not a page of this site. ${listed}`);
    if (!out.includes(hit)) out.push(hit);
  }
  return out;
}

/** How many stops each page gets: one each at least, the rest one by one from the first page on. */
export function shareStops(room, total) {
  const got = room.map((r) => (r > 0 ? 1 : 0));
  let left = total - got.reduce((a, b) => a + b, 0);
  while (left > 0) {
    let given = false;
    for (let i = 0; i < got.length && left > 0; i++) if (got[i] < room[i]) { got[i]++; left--; given = true; }
    if (!given) break;
  }
  return got;
}

/** The stops an inner page offers: its top first, then its other parts, the most telling first, apart from each other. */
function innerStops(device) {
  const { sections, h } = device, maxY = Math.max(0, device.height - h), y = (s) => Math.max(0, Math.min(maxY, s.top - (device.header || 0)));
  const cands = sections.filter(canStop), head = sections.find((s) => s.type === 'pagehead');
  if (!cands.length) return [];
  // A story or a device right under the page's name is entered directly, so it plays.
  const entry = head && !(playsThrough(cands[0], h) && cands[0].top < h * 0.6) ? head : cands[0];
  const out = [entry], from = entry === head ? 0 : y(entry);
  const rest = cands.filter((s) => s !== entry && s.type !== 'form').sort((a, b) => WORTH[b.type] - WORTH[a.type] || a.top - b.top);
  for (const s of rest) if (Math.abs(y(s) - from) >= h * PAGES.apart && out.every((o) => o === entry || Math.abs(y(s) - y(o)) >= h * PAGES.apart)) out.push(s);
  return out;
}

/**
 * The stops of a tour through several pages, in visiting order: {uid, type, heading, page, pageName, entry?}.
 * @param {{page:Object, device:Object}[]} visits  each chosen page with what was read from it on one device
 * @param {{want?:string[], max?:number|null}} o  max: stops in all; by default two a page, ten at most
 */
export function pageStops(visits, { want = [], max = null } = {}) {
  const stop = (page, s, entry) => ({ uid: s.uid, type: s.type, heading: entry ? page.name : s.heading, page: page.id, pageName: page.name, ...(entry ? { entry: true } : {}) });
  if (want.length) {
    const out = visits.flatMap(({ page, device }) => device.sections.filter((s) => want.includes(s.uid) || want.includes(s.type)).map((s) => stop(page, s, false)));
    if (!out.length) throw new Error(`None of the parts asked for (${want.join(', ')}) is on these pages. Their parts: ${visits.map(({ page, device }) => `${page.id}: ${device.sections.map((s) => `${s.type} (${s.uid})`).join(', ')}`).join('; ')}`);
    return out;
  }
  const offers = visits.map(({ page, device }) => (page.home ? device.sections.filter(canStop) : innerStops(device)));
  const share = shareStops(offers.map((o) => o.length), max || (visits.length === 1 ? 5 : Math.min(PAGES.most, PAGES.perPage * visits.length)));
  return visits.flatMap(({ page, device }, i) => {
    if (!share[i]) return [];
    if (page.home) return chooseStops(device.sections, { max: share[i] }).map((s) => stop(page, s, false));
    const [entry, ...more] = offers[i];
    return [stop(page, entry, true), ...more.slice(0, share[i] - 1).sort((a, b) => a.top - b.top).map((s) => stop(page, s, false))];
  });
}

/** The stops chosen on another device that are worth a move on this one: on a short page the top may show it all. */
export function stopsOn(device, stops) {
  const { h } = device, maxY = Math.max(0, device.height - h);
  const y = (s) => { const sec = device.sections.find((x) => x.uid === s.uid); return !sec || sec.type === 'pagehead' ? 0 : Math.max(0, Math.min(maxY, sec.top - (device.header || 0))); };
  if (!stops.length || !stops[0].entry) return stops;
  const out = [stops[0]];
  for (const s of stops.slice(1)) if (Math.abs(y(s) - y(out[out.length - 1])) >= h * PAGES.apart * 0.6) out.push(s);
  return out;
}

/** One page's stretch of the tour. Only the tour's first stretch waits for the device to arrive. */
export function pagePlan(device, stops, t = TIMING, first = true) {
  // The page's name heads the page: the tour shows it from the very top.
  const sections = device.sections.map((s) => (s.type === 'pagehead' ? { ...s, top: 0 } : s));
  return tourPlan({ ...device, sections }, stops, first ? t : { ...t, intro: 0 });
}

/**
 * Join the pages' stretches into one tour. Each later page begins with a jump (`turns`, also among `cuts`).
 * @param {{page:Object, stops:Object[], plan:Object, chapters?:Object[]}[]} parts
 */
export function joinPlans(parts) {
  const count = parts.reduce((n, p) => n + p.stops.length, 0);
  const out = { frames: 0, cuts: [], turns: [], holds: [], words: [], pages: [] };
  let before = 0;
  for (const { page, stops, plan, chapters } of parts) {
    const at = out.frames;
    if (!plan.frames.length) continue;
    if (at > 0) { out.cuts.push(at); out.turns.push(at); }
    out.cuts.push(...plan.cuts.map((c) => c + at));
    out.holds.push(...plan.holds.map((h) => ({ from: h.from + at, to: h.to + at })));
    for (const w of tourWords(plan, stops, chapters || [])) {
      const s = stops[w.stop];
      out.words.push({ ...w, from: w.from + at, to: w.to + at, stop: w.stop + before, count, ...(s.entry || w.text === page.name ? {} : { tag: page.name }) });
    }
    out.pages.push({ id: page.id, file: page.home ? '' : page.file, from: at });
    out.frames += plan.frames.length; before += stops.length;
  }
  return out;
}

/** The closing card's details: the home page's, and what it lacks from the pages visited. */
export function joinEnd(home, others) {
  const end = { ...home };
  for (const k of ['brand', 'phone', 'whatsapp']) for (const o of others) if (!end[k] && o[k]) end[k] = o[k];
  if (!end.heading && !end.button) { const o = others.find((x) => x.heading || x.button); if (o) { end.heading = o.heading; end.button = o.button; } }
  return end;
}
