// Look and motion of sections (v0.17-v0.18, D-056, D-057, D-059): the choices, their checks and what "automatic"
// means, shared by the editor, the share-link and project-file checks (share.js) and the renderer.
//   site.motion     'off' | 'subtle' | 'lively'                              absent: 'subtle', the motion of v0.12–v0.16
//   sec.look.enter  'none' | 'fade' | 'rise' | 'zoom' | 'slide' | 'uncover'    absent: automatic, by the kind of section
//   sec.look.bg     'plain' | 'tint' | 'accent' | 'invert'                    absent: as the style lays the page out
//   sec.look.space  'compact' | 'roomy'                                       absent: the style's spacing
//   sec.look.align  'start' | 'center'                                        absent: the section's own
// v0.18 (D-059), motion graphics:
//   sec.look.title  'none' | 'words' | 'letters' | 'mask'    how the heading enters; absent: automatic
//   sec.look.scroll 'none' | 'depth' | 'zoom' | 'glide' | 'grow'   what moves with the scroll; absent: automatic
//   sec.look.edge   'wave' | 'curve' | 'slant' | 'line'      the section's top edge; absent: straight
//   site.progress   true                                     a reading progress line at the top of the page
// Only choices that differ from automatic are stored, so most sections carry no `look` at all.

export const MOTIONS = ['off', 'subtle', 'lively'];
export const LOOK = {
  enter: ['none', 'fade', 'rise', 'zoom', 'slide', 'uncover'],
  title: ['none', 'words', 'letters', 'mask'],
  scroll: ['none', 'depth', 'zoom', 'glide', 'grow'],
  bg: ['plain', 'tint', 'accent', 'invert'],
  edge: ['wave', 'curve', 'slant', 'line'],
  space: ['compact', 'roomy'],
  align: ['start', 'center'],
};
export const motionOf = (site) => (MOTIONS.includes(site && site.motion) ? site.motion : 'subtle');
export const progressOf = (site) => !!(site && site.progress === true);

// Never wait to enter: the first screen, and the 3D story, which choreographs its own scroll (D-045).
const STILL = new Set(['header', 'hero3d', 'heroimage', 'story']);
// The openings and the 3D views take their colours from the page, so they keep its background.
const NO_BG = new Set(['hero3d', 'heroimage', 'story', 'configurator']);
const NO_SPACE = new Set(['header', 'story']);
// Centring suits headings and short texts; lists of details, forms and the statement's legal text stay at the start.
const ALIGN = new Set(['text', 'quote', 'statement', 'features', 'counter', 'gallery', 'compare', 'cta', 'footer']);
// Headings that can enter word by word (D-059): a plain h2 at the top of the section. The statement has its own
// kinetic type, and the accessibility statement's heading stays plain.
const TITLE = new Set(['text', 'features', 'specs', 'faq', 'image', 'gallery', 'compare', 'counter', 'marquee', 'cta', 'contact', 'form', 'configurator']);
// What can move with the scroll, by kind of section: photos in depth or zooming as they come into view, big
// headings gliding. The opening photo is in view from the start, so it grows as the page scrolls on instead.
const SCROLL = {
  image: ['none', 'depth', 'zoom'], heroimage: ['none', 'depth', 'grow'], gallery: ['none', 'zoom'],
  statement: ['none', 'glide'], text: ['none', 'glide'], quote: ['none', 'glide'], cta: ['none', 'glide'],
};

/** The look choices a kind of section offers, in the editor's order. */
export function lookFields(type) {
  return [!STILL.has(type) && 'enter', TITLE.has(type) && 'title', SCROLL[type] && 'scroll', !NO_BG.has(type) && 'bg',
    !STILL.has(type) && 'edge', !NO_SPACE.has(type) && 'space', ALIGN.has(type) && 'align'].filter(Boolean);
}
/** The values of one choice that a kind of section offers (the scroll effects depend on what it shows). */
export function lookOptions(type, key) {
  if (!lookFields(type).includes(key)) return [];
  return key === 'scroll' ? SCROLL[type] : LOOK[key];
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
  if ((sec.type === 'phone' || sec.type === 'laptop') && sec.params && sec.params.role === 'hero') return 'none'; // an opening too (D-069)
  const own = sec.look && LOOK.enter.includes(sec.look.enter) ? sec.look.enter : '';
  return own || autoEnter(sec.type, level);
}

/** How "automatic" brings a heading in at a motion level: word by word when lively. */
export function autoTitle(type, level = 'subtle') {
  return level === 'lively' && TITLE.has(type) ? 'words' : 'none';
}
/** What "automatic" moves with the scroll at a motion level: photos in depth when lively (v0.17's drift). */
export function autoScroll(type, level = 'subtle') {
  return level === 'lively' && (type === 'image' || type === 'heroimage') ? 'depth' : 'none';
}
/** How a section's heading enters: its own choice, else automatic; none when the site's motion is off. */
export function titleOf(sec, level = 'subtle') {
  if (!sec || level === 'off') return 'none';
  return lookValue(sec, 'title') || autoTitle(sec.type, level);
}
/** What moves with the scroll in a section: its own choice, else automatic; nothing when the motion is off. */
export function scrollOf(sec, level = 'subtle') {
  if (!sec || level === 'off') return 'none';
  return lookValue(sec, 'scroll') || autoScroll(sec.type, level);
}

/** A look choice that this kind of section offers and that was made (else ''), for the renderer. */
export function lookValue(sec, key) {
  const v = sec && sec.look && sec.look[key];
  return v && sec && lookOptions(sec.type, key).includes(v) ? v : '';
}
