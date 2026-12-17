// Image references in a site (v0.14, D-049). A section stores only {id, w, h, ext}; the files are in the
// composer's IndexedDB (images.js) and, after export, in assets/. The id and extension become file names,
// so a reference is checked before it is used: a shared link cannot point a page at another path.

export const IMG_ID_RE = /^img-[a-z0-9]{6,16}$/;
export const SMALL_WIDTH = 800;

/** A clean image reference, or null. */
export function imageRef(v) {
  if (!v || typeof v !== 'object') return null;
  const w = Math.round(Number(v.w)), h = Math.round(Number(v.h));
  if (!IMG_ID_RE.test(v.id) || !['webp', 'jpg'].includes(v.ext) || !(w > 0 && w <= 4000) || !(h > 0 && h <= 4000)) return null;
  return { id: v.id, w, h, ext: v.ext };
}

/** The image's files in the exported folder: full size (at most 1600 px wide) and the copy for phones. */
export function imageFiles(ref) {
  const sw = Math.min(SMALL_WIDTH, ref.w);
  return { full: `assets/${ref.id}.${ref.ext}`, small: `assets/${ref.id}-${SMALL_WIDTH}.${ref.ext}`, srcset: `assets/${ref.id}-${SMALL_WIDTH}.${ref.ext} ${sw}w, assets/${ref.id}.${ref.ext} ${ref.w}w` };
}

/** Every image reference in a value (copy fields and list items), each once. */
export function refsIn(value, out = new Map()) {
  if (Array.isArray(value)) { for (const v of value) refsIn(v, out); return out; }
  if (!value || typeof value !== 'object') return out;
  const r = imageRef(value);
  if (r) { out.set(r.id, r); return out; }
  for (const v of Object.values(value)) refsIn(v, out);
  return out;
}
