// Multi-page sites (v0.9, D-040). The home page is site.sections, so a site saved by v0.8 or earlier
// is a one-page site and nothing about it changes. Other pages are site.pages[]:
//   { uid, slug, name: {en, he}, description: {en, he}, sections: [] }
// Every page shows the home page's header and footer (unless it has its own); with more than one
// page, the header lists them. A page without a 3D hero gets its name as its main heading (h1).
import { STATEMENT_ID, copyOf } from './render.js';

export const HOME = 'home';
export const MAX_PAGES = 12;
/** A page address: lower-case Latin letters and digits, single hyphens between them (about, our-work). */
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Names of files and folders the export writes itself.
export const RESERVED_SLUGS = new Set(['index', 'accessibility-report', 'site', 'readme', 'favicon', 'robots', 'sitemap', 'assets', 'src', 'vendor']);
const HOME_NAME = { en: 'Home', he: 'דף הבית' };

/** Every page, home first: {id, slug, file, name, description, sections}. `sections` is the live array. */
export function pagesOf(site) {
  const extra = Array.isArray(site.pages) ? site.pages : [];
  return [
    { id: HOME, slug: '', file: 'index.html', name: HOME_NAME, description: site.description || {}, sections: site.sections },
    ...extra.map((p) => ({ id: p.uid, slug: p.slug, file: `${p.slug}.html`, name: p.name || {}, description: p.description || {}, sections: p.sections })),
  ];
}

/** The page's name in `lang` (falls back to English, then to its address). */
export function nameOf(pg, lang) {
  const n = pg.name && (pg.name[lang] || pg.name.en);
  return (typeof n === 'string' && n.trim()) || pg.slug || HOME_NAME[lang === 'he' ? 'he' : 'en'];
}

/** Every section of every page, home first. */
export const allSections = (site) => pagesOf(site).flatMap((p) => p.sections);

/** The id of the page that holds a section, or null. */
export function pageOfSection(site, uid) {
  const pg = pagesOf(site).find((p) => p.sections.some((s) => s.uid === uid));
  return pg ? pg.id : null;
}

/**
 * One page as a site of its own, the shape renderSite() and the export take: the page's sections
 * between the shared header and footer, plus `nav` (with two or more pages), `statementHref` (when
 * the accessibility statement is on another page), `pageName` (its h1 when it has no 3D hero) and
 * the page's own title and description.
 */
export function pageView(site, id) {
  const all = pagesOf(site);
  const pg = all.find((p) => p.id === id) || all[0];
  const home = all[0];
  const { pages, ...base } = site;
  const view = { ...base, page: pg.id, file: pg.file };
  if (pg.id === HOME) view.sections = home.sections;
  else {
    const header = !pg.sections.some((s) => s.type === 'header') && home.sections.find((s) => s.type === 'header');
    const footer = !pg.sections.some((s) => s.type === 'footer') && [...home.sections].reverse().find((s) => s.type === 'footer');
    view.sections = [header, ...pg.sections, footer].filter(Boolean);
    view.pageName = { en: nameOf(pg, 'en'), he: nameOf(pg, 'he') };
    const head = home.sections.find((s) => s.type === 'header');
    const brand = (l) => (head && String(copyOf(head, l, site.business).brand || '').trim()) || (site.title && (site.title[l] || site.title.en)) || '';
    view.title = { en: [view.pageName.en, brand('en')].filter(Boolean).join(' | '), he: [view.pageName.he, brand('he')].filter(Boolean).join(' | ') };
    view.description = pg.description;
  }
  if (all.length > 1) view.nav = all.map((p) => ({ page: p.id, href: p.file, name: { en: nameOf(p, 'en'), he: nameOf(p, 'he') }, current: p.id === pg.id }));
  const acc = all.find((p) => p.sections.some((s) => s.type === 'access'));
  if (acc) { view.statementPage = acc.id; if (acc.id !== pg.id) view.statementHref = `${acc.file}#${STATEMENT_ID}`; }
  return view;
}

/** A suggested address from any text: Latin letters and digits only (Hebrew gives ''). */
export function slugify(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
}

/** Why an address cannot be used: 'empty', 'format', 'reserved', 'taken', or null when it can. */
export function slugProblem(site, slug, selfUid) {
  if (!slug) return 'empty';
  if (slug.length > 40 || !SLUG_RE.test(slug)) return 'format';
  if (RESERVED_SLUGS.has(slug)) return 'reserved';
  if ((site.pages || []).some((p) => p.uid !== selfUid && p.slug === slug)) return 'taken';
  return null;
}

/** `base`, or base-2, base-3… when that is taken. */
export function freeSlug(site, base) {
  const b = slugify(base) || 'page';
  for (let i = 1; i < 100; i++) { const s = i === 1 ? b : `${b}-${i}`; if (!slugProblem(site, s)) return s; }
  return `${b}-${Date.now().toString(36)}`;
}

/**
 * Pages of a stored or shared site, cleaned: plain objects with a unique uid, a usable unique slug,
 * {en, he} strings and a sections array (sections are cleaned by `cleanSections`). Bad pages are dropped.
 */
export function cleanPages(list, cleanSections = (x) => (Array.isArray(x) ? x : [])) {
  if (!Array.isArray(list)) return [];
  const strs = (t) => Object.fromEntries(Object.entries(t && typeof t === 'object' && !Array.isArray(t) ? t : {}).filter(([k, v]) => (k === 'en' || k === 'he') && typeof v === 'string' && v.length <= 300));
  const out = [], uids = new Set([HOME]), slugs = new Set();
  for (const p of list.slice(0, MAX_PAGES - 1)) {
    if (!p || typeof p !== 'object') continue;
    const slug = typeof p.slug === 'string' ? p.slug : '';
    if (!SLUG_RE.test(slug) || slug.length > 40 || RESERVED_SLUGS.has(slug) || slugs.has(slug)) continue;
    let uid = typeof p.uid === 'string' && /^[\w-]{1,24}$/.test(p.uid) ? p.uid : 'p' + Math.random().toString(36).slice(2, 8);
    while (uids.has(uid)) uid += 'x';
    uids.add(uid); slugs.add(slug);
    out.push({ uid, slug, name: strs(p.name), description: strs(p.description), sections: cleanSections(p.sections) });
  }
  return out;
}
