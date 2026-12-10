// Share links: the whole composed page travels in the URL fragment (#s=…), deflate-compressed
// and base64url-encoded. The fragment never reaches a server, so nothing is uploaded (D-029).
// Older browsers without CompressionStream fall back to uncompressed JSON (#j=…).
import { SECTION_TYPES } from './sections.js';

const b64url = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64url = (str) => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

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
    if (bytes.length > 2_000_000) return null;
    if (m[1] === 's') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    return validate(JSON.parse(new TextDecoder().decode(bytes)));
  } catch { return null; }
}

function validate(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.sections)) return null;
  const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  // Params may not point the page at another host (e.g. a modelSrc on some server): a shared
  // link must not make the viewer's browser fetch from a third party.
  const safeParams = (p) => Object.fromEntries(Object.entries(plain(p)).filter(([, v]) => !(typeof v === 'string' && /^\s*(https?:|\/\/|data:|blob:|javascript:)/i.test(v))));
  const strs = (t) => Object.fromEntries(Object.entries(plain(t)).filter(([k, v]) => (k === 'en' || k === 'he') && typeof v === 'string'));
  const sections = o.sections.filter((s) => s && typeof s === 'object' && SECTION_TYPES[s.type]).slice(0, 40).map((s, i) => ({
    type: s.type, uid: typeof s.uid === 'string' && /^[\w-]{1,24}$/.test(s.uid) ? s.uid : `s${i}x${Math.random().toString(36).slice(2, 6)}`,
    copy: { en: plain(plain(s.copy).en), he: plain(plain(s.copy).he) }, params: safeParams(s.params),
  }));
  if (!sections.length) return null;
  const uids = new Set(); for (const s of sections) { while (uids.has(s.uid)) s.uid += 'x'; uids.add(s.uid); }
  return {
    title: strs(o.title),
    lang: o.lang === 'he' ? 'he' : 'en', theme: o.theme === 'light' ? 'light' : 'dark',
    accent: typeof o.accent === 'string' && /^#[0-9a-f]{6}$/i.test(o.accent) ? o.accent : '#d8fc83', sections,
  };
}
