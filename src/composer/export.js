// "Export site": turns a composed site into a standalone static folder (as a ZIP) that runs
// from any static file server. Files are fetched from the running Studio Engine origin and
// the module graph is crawled so only what the chosen sections need is included.
import { SECTION_TYPES, filmOf, isDeviceType, isHero, isOwnFilm, ownFilmsIn, phoneScreens, modelOf, modelsIn, MODEL_KEYS } from './sections.js';
import { getFilm, filmEntries } from './films.js';
import { getModel, modelEntries } from './models.js';
import { zipFiles } from './zip.js';
import { checkFilm, filmFiles } from '../render/film.js';
import { copyOf, renderStatic, telDigits, EMAIL_RE, businessValue, siteVars } from './render.js';
import { motionOf } from './look.js';
import { inkOn, parseColor } from './color.js';
import { HOME, pagesOf, pageView, allSections } from './pages.js';
import { styleOf, styleBg, STYLE_FONTS } from './styles.js';
import { imageRef, imageFiles, refsIn, withFocus } from './imageref.js';
import { getImage } from './images.js';
import { withoutReview } from './review.js';

const STATIC_RE = /(?:^|[;\s])(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|(?:^|[;\s])import\s*['"]([^'"]+)['"]/g;
const DYNAMIC_RE = /import\(\s*['"]([^'"]+)['"]\s*\)/g;

const join = (from, spec) => {
  const parts = from.split('/'); parts.pop();
  for (const seg of spec.split('/')) { if (seg === '..') parts.pop(); else if (seg !== '.') parts.push(seg); }
  return parts.join('/');
};

/** Relative module specifiers imported by a JS source. */
export function importsOf(src, { dynamic = true } = {}) {
  const out = new Set();
  for (const m of src.matchAll(STATIC_RE)) { const s = m[1] || m[2]; if (s && s.startsWith('.')) out.add(s); }
  if (dynamic) for (const m of src.matchAll(DYNAMIC_RE)) if (m[1].startsWith('.')) out.add(m[1]);
  return [...out];
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * The site's own address (https://…/), normalised to its folder so page files resolve inside it
 * (…/site → …/site/, …/index.html → …/), or '' when none or not http(s).
 */
export function siteUrl(site) {
  try {
    const u = new URL(String(site.url || '').trim());
    if (!/^https?:$/.test(u.protocol)) return '';
    const path = /\.html?$/i.test(u.pathname) ? u.pathname.replace(/[^/]*$/, '') : u.pathname.replace(/\/?$/, '/');
    return u.origin + path;
  } catch { return ''; }
}
const textOf = (site, lang, key) => (site[key] && (site[key][lang] || site[key].en)) || '';
/** A page's preview image (D-037, D-051): its 3D opening's poster, or the photo of its photo opening. */
function previewImage(sections, lang) {
  const p3 = (sections.find((s) => s.type === 'hero3d' && s.poster) || {}).poster;
  if (p3) return p3;
  for (const s of sections) {
    if (isDeviceType(s.type) && isHero(s)) {
      const shot = phoneScreens(copyOf(s, lang)).map((x) => imageRef(x.image)).find(Boolean);
      if (shot) return { src: imageFiles(shot).full, w: shot.w, h: shot.h };
    }
    if (s.type !== 'heroimage') continue;
    const ref = imageRef(copyOf(s, lang).image);
    if (ref) return { src: imageFiles(ref).full, w: ref.w, h: ref.h };
  }
  return null;
}
const brandOf = (site, lang) => { const hd = site.sections.find((s) => s.type === 'header'); return (hd ? String(copyOf(hd, lang, site.business).brand || '').trim() : '') || businessValue(site.business, 'name', lang); };

/**
 * <head> lines for search engines and link previews (D-038): description, canonical address,
 * Open Graph / Twitter cards (the hero's poster as the preview image when the site address is
 * known, since previews need an absolute URL), a schema.org LocalBusiness from the contact
 * section, the generated favicon and the theme colour.
 * @param {Object} site  a one-page site, or one page of a site (pageView() in pages.js)
 * @param {string} lang
 * @param {{path?:string, poster?:Object|null, contact?:Object|null}} [page]  For a page of a multi-page
 *   site (D-040): path is its file ('' for home); poster its preview image (default: its own hero's);
 *   contact the section the LocalBusiness data comes from (default: its own; null for none).
 */
export function headMeta(site, lang, { path = '', poster: pagePoster, contact: pageContact } = {}) {
  const title = textOf(site, lang, 'title') || 'Site', desc = textOf(site, lang, 'description'), base = siteUrl(site);
  const url = base ? new URL(path, base).href : '';
  const poster = pagePoster !== undefined ? pagePoster : previewImage(site.sections, lang);
  const image = base && poster ? new URL(poster.src, base).href : '';
  const m = (k, v, attr = 'property') => (v ? `<meta ${attr}="${k}" content="${esc(v)}">` : '');
  const lines = [
    m('description', desc, 'name'),
    url ? `<link rel="canonical" href="${esc(url)}">` : '',
    m('og:type', 'website'), m('og:title', title), m('og:description', desc), m('og:locale', lang === 'he' ? 'he_IL' : 'en_US'), m('og:url', url),
    m('og:image', image), image ? m('og:image:width', String(poster.w)) : '', image ? m('og:image:height', String(poster.h)) : '',
    m('twitter:card', image ? 'summary_large_image' : 'summary', 'name'),
    '<link rel="icon" href="favicon.svg" type="image/svg+xml">',
    m('theme-color', styleBg(site), 'name'),
    // The style's main font is fetched early, so the headline does not change font after the first paint (D-044).
    ...STYLE_FONTS[styleOf(site)].slice(0, 1).map((f) => `<link rel="preload" href="vendor/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`),
  ];
  const contact = pageContact !== undefined ? pageContact : site.sections.find((s) => s.type === 'contact');
  if (contact) {
    const c = copyOf(contact, lang, site.business), mail = String(c.email || '').trim();
    const ld = { '@context': 'https://schema.org', '@type': 'LocalBusiness', name: brandOf(site, lang) || title, description: desc || undefined, url: url || undefined, image: image || undefined,
      telephone: telDigits(c.phone) ? String(c.phone).trim() : undefined, email: EMAIL_RE.test(mail) && !/@example\.(com|org|net)$/i.test(mail) ? mail : undefined, address: String(c.address || '').trim() || undefined };
    lines.push(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`);
  }
  const faqItems = site.sections.filter((s) => s.type === 'faq').flatMap((s) => {
    const items = copyOf(s, lang, site.business).items;
    return (Array.isArray(items) ? items : []).slice(0, 20);
  }).map((it) => ({ q: String((it && it.q) ?? '').trim(), a: String((it && it.a) ?? '').trim() })).filter((it) => it.q && it.a);
  if (faqItems.length) {
    const faq = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqItems.map((it) => ({ '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: it.a } })) };
    lines.push(`<script type="application/ld+json">${JSON.stringify(faq).replace(/</g, '\\u003c')}</script>`);
  }
  return lines.filter(Boolean).join('\n');
}

/** A favicon from the accent colour and the brand's first letter (no image file needed). */
export function faviconSvg(site, lang) {
  const acc = parseColor(site.accent) ? site.accent : '#d8fc83';
  const letter = Array.from((brandOf(site, lang) || textOf(site, lang, 'title') || 'S').replace(/[^\p{L}\p{N}]/gu, ''))[0] || 'S';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${esc(acc)}"/><text x="32" y="44" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="700" fill="${inkOn(parseColor(acc))}">${esc(letter.toUpperCase())}</text></svg>\n`;
}

/**
 * One exported page: real HTML content first (readable without JavaScript), then the page script.
 * `page` goes to headMeta(). The visitor's language choice is kept for the site's other pages
 * (sessionStorage, this tab only; D-040).
 */
export function siteHtml(site, lang, staticHtml = '', page = {}) {
  const title = textOf(site, lang, 'title') || 'Site';
  const theme = site.theme === 'light' ? 'light' : 'dark';
  const look = Object.entries(siteVars(site, styleBg(site))).map(([k, v]) => `${k}:${v}`).join(';');
  const json = JSON.stringify({ ...site, lang }).replace(/</g, '\\u003c');
  // Page transitions (D-059): only when the site moves, and only for visitors who have not asked for less motion.
  const level = motionOf(site);
  const pageMotion = level === 'off' ? '' : '\n<style>@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}</style>';
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'he' ? 'rtl' : 'ltr'}" data-motion="${level}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
${headMeta(site, lang, page)}
<link rel="stylesheet" href="src/styles/components.css">
<link rel="stylesheet" href="src/styles/site.css">${pageMotion}
</head>
<body>
<div id="filebanner" class="cx-banner" role="alert" hidden>This site uses ES modules, which browsers block from file://. Serve this folder, e.g. <code>python3 -m http.server 8000</code>, then open http://localhost:8000/ · האתר משתמש במודולי ES: הפעילו שרת מקומי בתיקייה.</div>
<script>if (location.protocol === 'file:') document.getElementById('filebanner').hidden = false;</script>
<main id="site" class="cx-site" lang="${lang}" dir="${lang === 'he' ? 'rtl' : 'ltr'}" data-theme="${theme}" data-style="${styleOf(site)}" data-motion="${motionOf(site)}" style="${esc(look)}">${staticHtml}</main>
<noscript><p class="cx-banner">${lang === 'he' ? 'תצוגות התלת-ממד והאנימציות דורשות JavaScript; כל התוכן מופיע גם בלעדיו.' : '3D views and animations need JavaScript; all the content is here without it.'}</p></noscript>
<script type="application/json" id="site-data">${json}</script>
<script type="module">
import { renderSite } from './src/composer/render.js';
const site = JSON.parse(document.getElementById('site-data').textContent);
const both = site.sections.some((s) => s.copy && s.copy.he && Object.keys(s.copy.he).length);
let lang = site.lang;
try { const l = sessionStorage.getItem('studio-site-lang'); if (both && (l === 'en' || l === 'he')) lang = l; } catch (e) { /* storage blocked */ }
const setDoc = (l) => { document.documentElement.lang = l; document.documentElement.dir = l === 'he' ? 'rtl' : 'ltr'; };
setDoc(lang);
renderSite(document.getElementById('site'), site, { lang, langSwitch: true, setTitle: true, skipLink: true, posterFirst: true, onLang: (l) => { setDoc(l); try { sessionStorage.setItem('studio-site-lang', l); } catch (e) { /* storage blocked */ } } });
document.documentElement.dataset.ready = 'true';
</script>
</body>
</html>
`;
}

function readme(site, files) {
  return `Static site exported from the Studio Engine composer (${new Date().toISOString().slice(0, 10)}).

Run it with any static file server from this folder, for example:
  python3 -m http.server 8000
then open http://localhost:8000/

Opening index.html directly (file://) does not work: browsers block ES modules there.
There is no build step and no network dependency; ${files.some((f) => f.startsWith('vendor/three/')) ? 'Three.js (MIT, see vendor/three/LICENSE) is included for the 3D sections.' : 'no third-party code is included.'}
${files.some((f) => f.startsWith('vendor/fonts/')) ? 'The fonts in vendor/fonts/ are under the SIL Open Font License 1.1; each licence is the -OFL.txt file next to its font.\n' : ''}${files.some((f) => f.startsWith('assets/models/model-')) ? 'assets/models/model-… holds a 3D model chosen in the composer. Visitors can download it; whoever published it answers for the rights to it.\n' : ''}${files.some((f) => f.startsWith('assets/films/film-')) ? 'assets/films/film-… holds a film rendered in the FORM film studio. Whoever made it answers for the rights to the model it shows.\n' : ''}${files.some((f) => f.startsWith('assets/films/') && !f.startsWith('assets/films/film-')) ? 'assets/films/ holds a film rendered in Blender by Studio Engine (tools/blender/build_film.py): original work, with no third-party models, textures or HDRIs.\n' : ''}
${files.includes('accessibility-report.html') ? `
accessibility-report.html is the quality check of this page at export time (automated checks
against SI 5568 level AA, plus the checks a person still has to do). It is evidence for a review,
not a certificate of compliance. Keep it with your records; do not publish it as a claim.
` : ''}
The demo template's text is sample copy. Replace it, and check every claim, before publishing.
${files.filter((f) => f.endsWith('.html') && f !== 'accessibility-report.html').length > 1 ? `Pages: ${files.filter((f) => f.endsWith('.html') && f !== 'accessibility-report.html').join(', ')}\n` : ''}Files: ${files.length}
`;
}

/**
 * Collect every file the exported site needs.
 * @param {Object} site     composer state ({sections, title, accent, theme, ...})
 * @param {{lang:string, base?:string, fetchFn?:typeof fetch,
 *          posters?:Record<string, {name:string, data:Uint8Array, w:number, h:number}>,
 *          extra?:{name:string, data:Uint8Array|string}[]}} opts
 *   posters: per section uid, an image shown before that section's 3D view loads (D-037);
 *   extra: more files for the folder, e.g. accessibility-report.html (D-035).
 * @returns {Promise<{name:string, data:Uint8Array|string}[]>}
 */
export async function collectSite(site, { lang, base = new URL('../../', import.meta.url).href, fetchFn = fetch, posters = {}, extra = [] }) {
  const files = new Map();
  const get = async (path) => {
    const r = await fetchFn(new URL(path, base).href, { cache: 'no-store' });
    if (!r.ok) throw new Error(`export: ${path} → HTTP ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  };
  const dec = new TextDecoder();
  async function crawl(path, dynamic) {
    if (files.has(path)) return;
    const data = await get(path); files.set(path, data);
    if (!path.endsWith('.js')) return;
    for (const spec of importsOf(dec.decode(data), { dynamic })) await crawl(join(path, spec), true);
  }
  // render.js holds a loader map for every component: crawl its static imports only.
  await crawl('src/composer/render.js', false);
  const every = allSections(site); // all pages (D-040)
  const keys = new Set(every.map((s) => SECTION_TYPES[s.type] && SECTION_TYPES[s.type].component).filter(Boolean));
  for (const k of keys) await crawl(`src/components/${k}.js`, true);
  for (const css of ['src/styles/components.css', 'src/styles/site.css']) files.set(css, await get(css));
  if ([...files.keys()].some((f) => f.startsWith('vendor/three/'))) files.set('vendor/three/LICENSE', await get('vendor/three/LICENSE'));
  // A GLB referenced by a hero section is shipped too when it is a file of this site. Its ZIP path is
  // the resolved path below the site folder, so "../" or "/\host" cannot write or fetch outside it.
  const root = new URL(base);
  for (const s of every) {
    const src = s.params && s.params.modelSrc;
    if (typeof src !== 'string' || !src.trim()) continue;
    let u; try { u = new URL(src, root); } catch { continue; }
    if (u.origin !== root.origin || !u.pathname.startsWith(root.pathname)) continue;
    let path; try { path = decodeURIComponent(u.pathname.slice(root.pathname.length)); } catch { continue; }
    if (path && !path.split('/').some((seg) => !seg || seg === '.' || seg === '..' || /[\\:]/.test(seg))) files.set(path, await get(path));
  }
  // A film chosen in a 3D story (D-060) is shipped whole, at the same place below the site folder: its
  // film.json and every frame of both shapes, listed from that film.json.
  // A film made in the film studio (D-070) comes from this browser. One that is not here is left out, and its
  // story keeps the live view.
  const ownFilms = new Set();
  for (const id of ownFilmsIn(every)) {
    const rec = await getFilm(id);
    if (!rec) continue;
    for (const e of await filmEntries(rec)) files.set(e.name, e.data);
    ownFilms.add(id);
  }
  // A model chosen for a live 3D view (D-076) ships with its still picture. One that is not here is left out.
  const models = new Set();
  for (const id of modelsIn(every)) {
    const rec = await getModel(id);
    if (!rec) continue;
    for (const e of await modelEntries(rec)) files.set(e.name, e.data);
    models.add(id);
  }
  for (const id of new Set(every.filter((s) => s.type === 'story' && s.params && filmOf(s.params.film) && !isOwnFilm(s.params.film)).map((s) => s.params.film))) {
    const dir = filmOf(id).src, manifest = await get(`${dir}film.json`);
    files.set(`${dir}film.json`, manifest);
    const names = filmFiles(checkFilm(JSON.parse(dec.decode(manifest))));
    for (let i = 0; i < names.length; i += 8) {
      const batch = names.slice(i, i + 8), data = await Promise.all(batch.map((n) => get(dir + n)));
      batch.forEach((n, k) => files.set(dir + n, data[k]));
    }
  }
  // Posters ride along in the page data, so the exported page can paint an image before any 3D code.
  const ok = (p) => p && /^assets\/poster-[\w-]+\.(webp|jpg|png)$/.test(p.name) && p.data && p.data.length;
  for (const p of Object.values(posters)) if (ok(p)) files.set(p.name, p.data);
  // Photos (D-049): the stored files of every image the sections use, full size and the copy for phones.
  // Size and type come from the stored image, not from the reference (a shared link could say anything).
  // An image that is not on this device (it came in a shared link) is left out, and so is its reference,
  // so the exported page requests no missing file.
  const stored = new Map();
  for (const ref of refsIn(every.map((s) => s.copy)).values()) {
    const rec = await getImage(ref.id);
    const own = rec && imageRef({ id: ref.id, w: rec.w, h: rec.h, ext: rec.ext });
    if (!own || !rec.full) continue;
    const f = imageFiles(own);
    if (f.small && !rec.small) continue;
    files.set(f.full, new Uint8Array(await rec.full.arrayBuffer()));
    if (f.small) files.set(f.small, new Uint8Array(await rec.small.arrayBuffer()));
    stored.set(ref.id, own);
  }
  // A reference keeps its focal point (D-061); withFocus() lets only numbers through.
  const fix = (v) => (Array.isArray(v) ? v.map(fix) : v && typeof v === 'object' ? (imageRef(v) ? withFocus(stored.get(v.id) || null, v) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]))) : v);
  // Review notes and marks (D-052) belong to the team, never to the published site or its site.json.
  const withPosters = (list) => list.map((s0) => {
    const s = { ...withoutReview(s0), copy: fix(s0.copy || {}) };
    if (s.type === 'story' && s.params && isOwnFilm(s.params.film) && !ownFilms.has(s.params.film)) { s.params = { ...s.params }; delete s.params.film; }
    if (s.params && MODEL_KEYS.some((k) => k in s.params) && !models.has(modelOf(s))) { s.params = { ...s.params }; for (const k of MODEL_KEYS) delete s.params[k]; }
    return ok(posters[s.uid]) ? { ...s, poster: { src: posters[s.uid].name, w: posters[s.uid].w, h: posters[s.uid].h } } : s;
  });
  const outSite = { ...site, sections: withPosters(site.sections), pages: (Array.isArray(site.pages) ? site.pages : []).map((p) => ({ ...p, sections: withPosters(p.sections) })) };
  for (const f of extra) if (f && /^[\w-]+\.(html|json|txt)$/.test(f.name)) files.set(f.name, f.data);
  // Publishing files (D-038): favicon, robots.txt, and a sitemap of every page when the site address is known.
  const url = siteUrl(site), day = new Date().toISOString().slice(0, 10);
  const pages = pagesOf(outSite);
  files.set('favicon.svg', faviconSvg(outSite, lang));
  // The style's fonts and their licences (D-044); the other fonts are never requested, so they are not shipped.
  for (const f of STYLE_FONTS[styleOf(site)]) { files.set(`vendor/fonts/${f}.woff2`, await get(`vendor/fonts/${f}.woff2`)); files.set(`vendor/fonts/${f}-OFL.txt`, await get(`vendor/fonts/${f}-OFL.txt`)); }
  files.set('robots.txt', `User-agent: *\nAllow: /\n${url ? `Sitemap: ${new URL('sitemap.xml', url).href}\n` : ''}`);
  if (url) files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.map((p) => `<url><loc>${esc(new URL(p.id === HOME ? '' : p.file, url).href)}</loc><lastmod>${day}</lastmod></url>`).join('')}</urlset>\n`);
  // One HTML file per page (D-040), each with its own head tags and static copy. A page without an
  // opening of its own uses the home page's preview image; the LocalBusiness data is on the home page.
  const homePoster = previewImage(outSite.sections, lang);
  // Business data for search engines (D-046): from the contact section, or from the business details alone.
  const hasBusiness = ['phone', 'email', 'address'].some((k) => businessValue(outSite.business, k, lang));
  const contact = allSections(outSite).find((s) => s.type === 'contact') || (hasBusiness ? { type: 'contact', copy: {} } : null);
  const out = pages.map((p) => {
    const view = pageView(outSite, p.id);
    const own = previewImage(view.sections, lang);
    const staticHtml = typeof document !== 'undefined' ? renderStatic(view, lang) : '';
    return { name: p.file, data: siteHtml(view, lang, staticHtml, { path: p.id === HOME ? '' : p.file, poster: own || homePoster, contact: p.id === HOME ? contact : null }) };
  });
  out.push({ name: 'site.json', data: JSON.stringify({ ...outSite, lang }, null, 2) });
  for (const [name, data] of [...files.entries()].sort((a, b) => a[0].localeCompare(b[0]))) out.push({ name, data });
  out.push({ name: 'README.txt', data: readme(site, out.map((f) => f.name)) });
  return out;
}

/** Build the ZIP bytes for a site. */
export async function exportZip(site, opts) {
  const files = await collectSite(site, opts);
  return { files, zip: zipFiles(files.map((f) => ({ name: `studio-site/${f.name}`, data: f.data }))) };
}
