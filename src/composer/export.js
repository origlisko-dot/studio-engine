// "Export site": turns a composed site into a standalone static folder (as a ZIP) that runs
// from any static file server. Files are fetched from the running Studio Engine origin and
// the module graph is crawled so only what the chosen sections need is included.
import { SECTION_TYPES } from './sections.js';
import { zipFiles } from './zip.js';
import { copyOf, renderStatic, telDigits, EMAIL_RE } from './render.js';
import { accentVars, inkOn, parseColor } from './color.js';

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
const THEME_BG = { dark: '#111312', light: '#f2f0ea' }; // matches .cx-site in site.css

/** The site's own address (https://…), normalised, or '' when none or not http(s). */
export function siteUrl(site) {
  try { const u = new URL(String(site.url || '').trim()); return /^https?:$/.test(u.protocol) ? u.origin + u.pathname : ''; } catch { return ''; }
}
const textOf = (site, lang, key) => (site[key] && (site[key][lang] || site[key].en)) || '';
const brandOf = (site, lang) => { const hd = site.sections.find((s) => s.type === 'header'); return hd ? String(copyOf(hd, lang).brand || '').trim() : ''; };

/**
 * <head> lines for search engines and link previews (D-038): description, canonical address,
 * Open Graph / Twitter cards (the hero's poster as the preview image when the site address is
 * known, since previews need an absolute URL), a schema.org LocalBusiness from the contact
 * section, the generated favicon and the theme colour.
 */
export function headMeta(site, lang) {
  const title = textOf(site, lang, 'title') || 'Site', desc = textOf(site, lang, 'description'), url = siteUrl(site);
  const poster = (site.sections.find((s) => s.type === 'hero3d' && s.poster) || {}).poster;
  const image = url && poster ? new URL(poster.src, url).href : '';
  const m = (k, v, attr = 'property') => (v ? `<meta ${attr}="${k}" content="${esc(v)}">` : '');
  const lines = [
    m('description', desc, 'name'),
    url ? `<link rel="canonical" href="${esc(url)}">` : '',
    m('og:type', 'website'), m('og:title', title), m('og:description', desc), m('og:locale', lang === 'he' ? 'he_IL' : 'en_US'), m('og:url', url),
    m('og:image', image), image ? m('og:image:width', String(poster.w)) : '', image ? m('og:image:height', String(poster.h)) : '',
    m('twitter:card', image ? 'summary_large_image' : 'summary', 'name'),
    '<link rel="icon" href="favicon.svg" type="image/svg+xml">',
    m('theme-color', THEME_BG[site.theme === 'light' ? 'light' : 'dark'], 'name'),
  ];
  const contact = site.sections.find((s) => s.type === 'contact');
  if (contact) {
    const c = copyOf(contact, lang), mail = String(c.email || '').trim();
    const ld = { '@context': 'https://schema.org', '@type': 'LocalBusiness', name: brandOf(site, lang) || title, description: desc || undefined, url: url || undefined, image: image || undefined,
      telephone: telDigits(c.phone) ? String(c.phone).trim() : undefined, email: EMAIL_RE.test(mail) && !/@example\.(com|org|net)$/i.test(mail) ? mail : undefined, address: String(c.address || '').trim() || undefined };
    lines.push(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`);
  }
  return lines.filter(Boolean).join('\n');
}

/** A favicon from the accent colour and the brand's first letter (no image file needed). */
export function faviconSvg(site, lang) {
  const acc = parseColor(site.accent) ? site.accent : '#d8fc83';
  const letter = Array.from((brandOf(site, lang) || textOf(site, lang, 'title') || 'S').replace(/[^\p{L}\p{N}]/gu, ''))[0] || 'S';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${esc(acc)}"/><text x="32" y="44" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="700" fill="${inkOn(parseColor(acc))}">${esc(letter.toUpperCase())}</text></svg>\n`;
}

/** The exported index.html: real HTML content first (readable without JavaScript), then the page script. */
export function siteHtml(site, lang, staticHtml = '') {
  const title = textOf(site, lang, 'title') || 'Site';
  const theme = site.theme === 'light' ? 'light' : 'dark';
  const look = Object.entries(accentVars(site.accent || '#d8fc83', THEME_BG[theme])).map(([k, v]) => `${k}:${v}`).join(';');
  const json = JSON.stringify({ ...site, lang }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'he' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
${headMeta(site, lang)}
<link rel="stylesheet" href="src/styles/components.css">
<link rel="stylesheet" href="src/styles/site.css">
</head>
<body>
<div id="filebanner" class="cx-banner" role="alert" hidden>This site uses ES modules, which browsers block from file://. Serve this folder, e.g. <code>python3 -m http.server 8000</code>, then open http://localhost:8000/ · האתר משתמש במודולי ES: הפעילו שרת מקומי בתיקייה.</div>
<script>if (location.protocol === 'file:') document.getElementById('filebanner').hidden = false;</script>
<main id="site" class="cx-site" lang="${lang}" dir="${lang === 'he' ? 'rtl' : 'ltr'}" data-theme="${theme}" style="${esc(look)}">${staticHtml}</main>
<noscript><p class="cx-banner">${lang === 'he' ? 'תצוגות התלת-ממד והאנימציות דורשות JavaScript; כל התוכן מופיע גם בלעדיו.' : '3D views and animations need JavaScript; all the content is here without it.'}</p></noscript>
<script type="application/json" id="site-data">${json}</script>
<script type="module">
import { renderSite } from './src/composer/render.js';
const site = JSON.parse(document.getElementById('site-data').textContent);
renderSite(document.getElementById('site'), site, { lang: site.lang, langSwitch: true, setTitle: true, skipLink: true, posterFirst: true, onLang: (l) => { document.documentElement.lang = l; document.documentElement.dir = l === 'he' ? 'rtl' : 'ltr'; } });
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
${files.includes('accessibility-report.html') ? `
accessibility-report.html is the quality check of this page at export time (automated checks
against SI 5568 level AA, plus the checks a person still has to do). It is evidence for a review,
not a certificate of compliance. Keep it with your records; do not publish it as a claim.
` : ''}
The demo template's text is sample copy. Replace it, and check every claim, before publishing.
Files: ${files.length}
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
  const keys = new Set(site.sections.map((s) => SECTION_TYPES[s.type] && SECTION_TYPES[s.type].component).filter(Boolean));
  for (const k of keys) await crawl(`src/components/${k}.js`, true);
  for (const css of ['src/styles/components.css', 'src/styles/site.css']) files.set(css, await get(css));
  if ([...files.keys()].some((f) => f.startsWith('vendor/three/'))) files.set('vendor/three/LICENSE', await get('vendor/three/LICENSE'));
  // A GLB referenced by a hero section is shipped too when it is a file of this site. Its ZIP path is
  // the resolved path below the site folder, so "../" or "/\host" cannot write or fetch outside it.
  const root = new URL(base);
  for (const s of site.sections) {
    const src = s.params && s.params.modelSrc;
    if (typeof src !== 'string' || !src.trim()) continue;
    let u; try { u = new URL(src, root); } catch { continue; }
    if (u.origin !== root.origin || !u.pathname.startsWith(root.pathname)) continue;
    let path; try { path = decodeURIComponent(u.pathname.slice(root.pathname.length)); } catch { continue; }
    if (path && !path.split('/').some((seg) => !seg || seg === '.' || seg === '..' || /[\\:]/.test(seg))) files.set(path, await get(path));
  }
  // Posters ride along in the page data, so the exported page can paint an image before any 3D code.
  const ok = (p) => p && /^assets\/poster-[\w-]+\.(webp|jpg|png)$/.test(p.name) && p.data && p.data.length;
  for (const p of Object.values(posters)) if (ok(p)) files.set(p.name, p.data);
  const outSite = { ...site, sections: site.sections.map((s) => (ok(posters[s.uid]) ? { ...s, poster: { src: posters[s.uid].name, w: posters[s.uid].w, h: posters[s.uid].h } } : s)) };
  for (const f of extra) if (f && /^[\w-]+\.(html|json|txt)$/.test(f.name)) files.set(f.name, f.data);
  // Publishing files (D-038): favicon, robots.txt, and a sitemap when the site address is known.
  const url = siteUrl(site);
  files.set('favicon.svg', faviconSvg(outSite, lang));
  files.set('robots.txt', `User-agent: *\nAllow: /\n${url ? `Sitemap: ${new URL('sitemap.xml', url).href}\n` : ''}`);
  if (url) files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${esc(url)}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod></url></urlset>\n`);
  const staticHtml = typeof document !== 'undefined' ? renderStatic(outSite, lang) : '';
  const out = [{ name: 'index.html', data: siteHtml(outSite, lang, staticHtml) }, { name: 'site.json', data: JSON.stringify({ ...outSite, lang }, null, 2) }];
  for (const [name, data] of [...files.entries()].sort((a, b) => a[0].localeCompare(b[0]))) out.push({ name, data });
  out.push({ name: 'README.txt', data: readme(site, out.map((f) => f.name)) });
  return out;
}

/** Build the ZIP bytes for a site. */
export async function exportZip(site, opts) {
  const files = await collectSite(site, opts);
  return { files, zip: zipFiles(files.map((f) => ({ name: `studio-site/${f.name}`, data: f.data }))) };
}
