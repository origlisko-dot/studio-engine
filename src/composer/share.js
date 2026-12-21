// Share links: the whole composed page travels in the URL fragment (#s=…), deflate-compressed
// and base64url-encoded. The fragment never reaches a server, so nothing is uploaded (D-029).
// Older browsers without CompressionStream fall back to uncompressed JSON (#j=…).
import { SECTION_TYPES } from './sections.js';
import { cleanPages } from './pages.js';
import { STYLES } from './styles.js';
import { cleanReview, SITE_ID_RE } from './review.js';
import { cleanLook, MOTIONS } from './look.js';

const b64url = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64url = (str) => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

// A page is a few KB of JSON. A link may expand to at most this much, so a small link that
// decompresses to gigabytes (a "zip bomb") is refused before it can exhaust the tab's memory.
const MAX_JSON = 1_000_000;
async function inflate(bytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_JSON) { await reader.cancel(); throw new Error('share link expands too far'); }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

/** Encode a site object into a URL fragment (without the leading '#'). */
export async function encodeSite(site) {
  const json = new TextEncoder().encode(JSON.stringify(site));
  if (typeof CompressionStream === 'function') return 's=' + b64url(await pipe(json, new CompressionStream('deflate-raw')));
  return 'j=' + b64url(json);
}

/**
 * Decode a fragment produced by encodeSite. Returns a validated site or null. Unknown section
 * types are dropped, strings are kept as strings (they are rendered as text, never as HTML).
 */
export async function decodeSite(hash) {
  const m = /^#?([sj])=([A-Za-z0-9_-]+)$/.exec(hash || '');
  if (!m) return null;
  try {
    let bytes = unb64url(m[2]);
    if (bytes.length > MAX_JSON) return null;
    if (m[1] === 's') bytes = await inflate(bytes);
    return validateSite(JSON.parse(new TextDecoder().decode(bytes)));
  } catch { return null; }
}

// The client link and the client's reply (v0.22, D-065) travel the same way under their own names:
// #c=… opens the client page, #reply=… brings what the client wrote back to the composer. After the
// '=', "z" marks deflated data and "j" plain JSON (browsers without CompressionStream).
/** Encode `data` as a fragment (without the leading '#') under `name`. */
export async function encodeData(name, data) {
  const json = new TextEncoder().encode(JSON.stringify(data));
  if (typeof CompressionStream === 'function') return `${name}=z${b64url(await pipe(json, new CompressionStream('deflate-raw')))}`;
  return `${name}=j${b64url(json)}`;
}
/** The data under `name` in a fragment made by encodeData(), parsed but not checked, or null. */
export async function decodeData(name, hash) {
  const m = /^#?([a-z]+)=([zj])([A-Za-z0-9_-]+)$/.exec(hash || '');
  if (!m || m[1] !== name) return null;
  try {
    let bytes = unb64url(m[3]);
    if (bytes.length > MAX_JSON) return null;
    if (m[2] === 'z') bytes = await inflate(bytes);
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch { return null; }
}

/**
 * A site from outside (a share link, or a project file since v0.16), checked field by field, or null.
 * `maxSections` per page: a link stays short; a file may carry the longest page the composer can make.
 */
export function validateSite(o, { maxSections = 40 } = {}) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.sections)) return null;
  const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  // Params may not point the page at another host (e.g. a modelSrc on some server): a shared
  // link must not make the viewer's browser fetch from a third party. The browser's URL parser
  // decides, not a pattern: it accepts backslashes ("/\host"), tabs and leading control
  // characters, so a string is kept only if it resolves to an http(s) URL on this origin.
  const here = (v) => { try { const u = new URL(v, location.href); return /^https?:$/.test(u.protocol) && u.origin === location.origin; } catch { return false; } };
  const safeParams = (p) => Object.fromEntries(Object.entries(plain(p)).filter(([, v]) => typeof v !== 'string' || here(v)));
  const strs = (t) => Object.fromEntries(Object.entries(plain(t)).filter(([k, v]) => (k === 'en' || k === 'he') && typeof v === 'string'));
  // Review notes and marks (D-052) travel too, so a client can answer in the link; cleanReview() gives
  // every field a type and a limit. They are text only and are never exported.
  // Look and motion choices (D-056, D-057) are kept only when they are known values.
  const cleanSections = (list) => (Array.isArray(list) ? list : []).filter((s) => s && typeof s === 'object' && SECTION_TYPES[s.type]).slice(0, maxSections).map((s, i) => {
    const review = cleanReview(s.review), look = cleanLook(s.look);
    return {
      type: s.type, uid: typeof s.uid === 'string' && /^[\w-]{1,24}$/.test(s.uid) ? s.uid : `s${i}x${Math.random().toString(36).slice(2, 6)}`,
      copy: { en: plain(plain(s.copy).en), he: plain(plain(s.copy).he) }, params: safeParams(s.params), ...(look ? { look } : {}), ...(review ? { review } : {}),
    };
  });
  const sections = cleanSections(o.sections);
  if (!sections.length) return null;
  // Other pages (D-040): the same rules for their sections, plus a usable, unique address each.
  const pages = cleanPages(o.pages, cleanSections);
  const uids = new Set(); for (const s of [...sections, ...pages.flatMap((p) => p.sections)]) { while (uids.has(s.uid)) s.uid += 'x'; uids.add(s.uid); }
  // Business details (D-046): short strings only. They become link text and, through the same checks
  // as the sections (waNumber, telDigits, EMAIL_RE), links; nothing is fetched.
  const one = (v, max) => (typeof v === 'string' && v.length <= max ? v : '');
  const b = plain(o.business);
  const business = { name: strs(b.name), address: strs(b.address), hours: strs(b.hours), phone: one(b.phone, 40), whatsapp: one(b.whatsapp, 40), email: one(b.email, 120) };
  return {
    // The site's own id (D-065): a client's reply names it. It is random, and says nothing about the site.
    ...(typeof o.id === 'string' && SITE_ID_RE.test(o.id) ? { id: o.id } : {}),
    title: strs(o.title), description: strs(o.description),
    // The site address is only written into the exported page (canonical, previews); it is never fetched.
    url: typeof o.url === 'string' && o.url.length <= 300 && /^https?:\/\/[^\s"'<>]+$/i.test(o.url.trim()) ? o.url.trim() : '',
    lang: o.lang === 'he' ? 'he' : 'en', theme: o.theme === 'light' ? 'light' : 'dark', style: STYLES.includes(o.style) ? o.style : 'studio',
    accent: typeof o.accent === 'string' && /^#[0-9a-f]{6}$/i.test(o.accent) ? o.accent : '#d8fc83', sections, pages, business,
    ...(MOTIONS.includes(o.motion) ? { motion: o.motion } : {}),
    ...(o.progress === true ? { progress: true } : {}),
  };
}
