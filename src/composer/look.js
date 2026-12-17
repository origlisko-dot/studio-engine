// Look and motion of sections (v0.17, D-056 and D-057): the choices, their checks and what "automatic"
// means, shared by the editor, the share-link and project-file checks (share.js) and the renderer.
//   site.motion     'off' | 'subtle' | 'lively'                              absent: 'subtle', the motion of v0.12–v0.16
//   sec.look.enter  'none' | 'fade' | 'rise' | 'zoom' | 'slide' | 'uncover'    absent: automatic, by the kind of section
//   sec.look.bg     'plain' | 'tint' | 'accent' | 'invert'                    absent: as the style lays the page out
//   sec.look.space  'compact' | 'roomy'                                       absent: the style's spacing
//   sec.look.align  'start' | 'center'                                        absent: the section's own
// Only choices that differ from automatic are stored, so most sections carry no `look` at all.

export const MOTIONS = ['off', 'subtle', 'lively'];
export const LOOK = {
  enter: ['none', 'fade', 'rise', 'zoom', 'slide', 'uncover'],
  bg: ['plain', 'tint', 'accent', 'invert'],
  space: ['compact', 'roomy'],
  align: ['start', 'center'],
};
export const motionOf = (site) => (MOTIONS.includes(site && site.motion) ? site.motion : 'subtle');

// Never wait to enter: the first screen, and the 3D story, which choreographs its own scroll (D-045).
const STILL = new Set(['header', 'hero3d', 'heroimage', 'story']);
// The openings and the 3D views take their colours from the page, so they keep its background.
const NO_BG = new Set(['hero3d', 'heroimage', 'story', 'configurator']);
const NO_SPACE = new Set(['header', 'story']);
// Centring suits headings and short texts; lists of details, forms and the statement's legal text stay at the start.
const ALIGN = new Set(['text', 'quote', 'statement', 'features', 'counter', 'gallery', 'compare', 'cta', 'footer']);

/** The look choices a kind of section offers, in the editor's order. */
export function lookFields(type) {
  return [!STILL.has(type) && 'enter', !NO_BG.has(type) && 'bg', !NO_SPACE.has(type) && 'space', ALIGN.has(type) && 'align'].filter(Boolean);
}

/** A section's look from outside (a share link, a file, an old save), checked: known choices only, or null. */
export function cleanLook(l) {
  if (!l || typeof l !== 'object' || Array.isArray(l)) return null;
  const out = {};
  for (const [k, list] of Object.entries(LOOK)) if (list.includes(l[k])) out[k] = l[k];
  return Object.keys(out).length ? out : null;
}

/** What "automatic" plays for a kind of section at a motion level. */
export function autoEnter(type, level = 'subtle') {
  if (STILL.has(type) || level === 'off') return 'none';
  const lively = level === 'lively';
  switch (type) {
    case 'image': case 'gallery': case 'compare': return lively ? 'uncover' : 'rise';
    case 'cta': return 'zoom';
    case 'text': case 'quote': case 'statement': case 'specs': case 'marquee': case 'access': case 'footer': return lively ? 'rise' : 'fade';
    default: return 'rise'; // features, figures, contact, form, configurator
  }
}

/** The entrance a section plays: its own choice, else automatic; none when the site's motion is off. */
export function enterOf(sec, level = 'subtle') {
  if (!sec || level === 'off' || STILL.has(sec.type)) return 'none';
  const own = sec.look && LOOK.enter.includes(sec.look.enter) ? sec.look.enter : '';
  return own || autoEnter(sec.type, level);
}

/** A look choice that this kind of section offers and that was made (else ''), for the renderer. */
export function lookValue(sec, key) {
  const v = sec && sec.look && sec.look[key];
  return LOOK[key] && LOOK[key].includes(v) && lookFields(sec.type).includes(key) ? v : '';
}
