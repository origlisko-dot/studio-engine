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

const pct = (n) => (typeof n === 'number' && n >= 0 && n <= 100 ? Math.round(n) : null);
/**
 * The part of a photo to keep in view where a section crops it (v0.20, D-061): {x, y}, whole per cent from
 * the left and from the top, or null for the centre. It is kept on the reference, so it follows the photo:
 * the Hebrew page that shows the English photo keeps its point too. Only numbers from 0 to 100 count,
 * because the point becomes CSS on the page.
 */
export function focusOf(v) {
  const f = v && typeof v === 'object' && v.focus && typeof v.focus === 'object' ? v.focus : null;
  const x = f ? pct(f.x) : null, y = f ? pct(f.y) : null;
  return x === null || y === null || (x === 50 && y === 50) ? null : { x, y };
}
/** `ref` with the focal point of `from`, for a reference made again from the stored photo (null stays null). */
export function withFocus(ref, from) {
  const f = ref ? focusOf(from) : null;
  return f ? { ...ref, focus: f } : ref;
}

/**
 * The image's files in the exported folder and its srcset: full size, and an 800 px wide copy for phones
 * when the image is wider than that (`small` is null otherwise).
 */
export function imageFiles(ref) {
  const full = `assets/${ref.id}.${ref.ext}`;
  if (ref.w <= SMALL_WIDTH) return { full, small: null, srcset: `${full} ${ref.w}w` };
  const small = `assets/${ref.id}-${SMALL_WIDTH}.${ref.ext}`;
  return { full, small, srcset: `${small} ${SMALL_WIDTH}w, ${full} ${ref.w}w` };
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
