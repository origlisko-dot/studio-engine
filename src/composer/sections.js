// Section types for the page composer and exported sites. Each type says which component
// it mounts (if any), which fields are per-language copy, and how copy + params become the
// component's params. Text that a visitor reads lives in `copy[lang]`; everything else in `params`.

const STUDIO_UI_HE = {
  stillOnly: 'תמונה קבועה: תצוגת התלת-ממד אינה זמינה כאן.',
  hud: 'גררו לסיבוב · גלגלת או צביטה לזום', loading: 'טוען את מנוע הרינדור…', fallback: 'מוצג הרנדרר הקל',
  pause: 'עצירת סיבוב', resume: 'פטיפון', final: 'רינדור סופי', finalOn: 'רינדור סופי פעיל', exportPng: 'ייצוא PNG', exportVideo: 'ייצוא וידאו', recording: 'מקליט סיבוב {pct}%', videoDone: 'הווידאו נשמר: {s} שנ׳, {fps} פריימים לשנייה', videoUnsupported: 'הדפדפן הזה לא יכול להקליט וידאו', videoFailed: 'ייצוא הווידאו נכשל', load: 'טעינת glb',
  drop: 'גררו לכאן קובץ glb', badFile: 'לא ניתן לקרוא את הקובץ כמודל glb.', loaded: 'המודל נטען',
  progress: 'רינדור סופי {n}/{total}', done: 'הרינדור הסופי הושלם ({total} דגימות)',
};
const PHONE_UI_HE = { loading: 'טוען את הטלפון בתלת-ממד…', pause: 'עצירת תנועה', resume: 'המשך תנועה', unavailable: 'תצוגת התלת-ממד אינה זמינה' };
const STORY_UI_HE = { loading: 'טוען את סיפור התלת-ממד…', nav: 'פרקים', chapter: 'פרק {n}', still: 'תמונת פרק {n}: {title}', rendering: 'מרנדר תמונות לפרקים…' };

// The studio3d material presets (MATERIALS in src/components/studio3d.js; the configurator test checks
// that the two lists match). Kept here so pages without 3D do not load the component to read them.
const MATERIAL_NAMES = ['glass', 'frosted', 'metal', 'brushed', 'gold', 'carpaint', 'pearl', 'obsidian', 'ceramic', 'rubber', 'fabric', 'iridescent', 'satin', 'clay'];
/**
 * A configurator's options (D-042), cleaned: up to 8, each with a name, and a colour (#rgb or #rrggbb)
 * and/or a material preset; anything else is dropped.
 * @returns {{label:string, color:string, material:string}[]}
 */
export function configOptions(c) {
  return (Array.isArray(c && c.options) ? c.options : [])
    .filter((o) => o && typeof o.label === 'string' && o.label.trim())
    .map((o) => ({ label: o.label.trim().slice(0, 60), color: /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(o.color || '') ? o.color : '', material: MATERIAL_NAMES.includes(o.material) ? o.material : '' }))
    .filter((o) => o.color || o.material).slice(0, 8);
}
export { MATERIAL_NAMES };
/**
 * Films rendered in Blender that a 3D story can show instead of its live 3D view (D-060), by id. Each is a
 * folder made by tools/blender/build_film.py. name: the choice in the composer; label: what the film shows,
 * for screen readers (the stage's name when the section has no heading). Both [English, Hebrew].
 */
export const FILMS = {
  cylinder: {
    src: 'assets/films/cylinder/',
    name: ['Gas cylinder: a film rendered in Blender', 'בלון גז: סרט שרונדר בבלנדר'],
    label: ['A red gas cylinder, seen from above and all around, taken apart and put back together as the page scrolls', 'בלון גז אדום, מלמעלה ומכל הצדדים, מתפרק לחלקיו ומתחבר בחזרה בזמן הגלילה'],
  },
};
/**
 * The film a site names, or null. Only FILMS' own entries count: a site from a link or a file may carry any
 * string, and a name such as "constructor" or "toString" would otherwise find what every object inherits.
 */
export const filmOf = (id) => (typeof id !== 'string' ? null : Object.prototype.hasOwnProperty.call(FILMS, id) ? FILMS[id] : isOwnFilm(id) ? ownFilm(id) : null);
/** Films made in the film studio (v0.26, D-070) and kept in this browser. The id alone makes their folder. */
export const FILM_ID_RE = /^film-[a-z0-9]{8,16}$/;
export const isOwnFilm = (id) => typeof id === 'string' && FILM_ID_RE.test(id);
const ownFilm = (id) => ({ own: true, src: `assets/films/${id}/`, name: ['A film made in the film studio', 'סרט שנוצר בסטודיו הסרטים'], label: ['A film of the product that moves as the page scrolls', 'סרט של המוצר שזז בזמן הגלילה'] });
/** The ids of the studio films these sections use, each once. */
export const ownFilmsIn = (sections) => [...new Set(sections.filter((s) => s && s.type === 'story' && s.params && isOwnFilm(s.params.film)).map((s) => s.params.film))];
/** 3D models chosen for the live 3D opening or the configurator (v0.28, D-076). The id alone makes their file names. */
export const MODEL_ID_RE = /^model-[a-z0-9]{8,16}$/;
export const MODEL_TYPES = ['hero3d', 'configurator'];
/** The id of the model a section shows, or ''. */
export const modelOf = (sec) => (sec && MODEL_TYPES.includes(sec.type) && sec.params && typeof sec.params.model === 'string' && MODEL_ID_RE.test(sec.params.model) ? sec.params.model : '');
export const modelsIn = (sections) => [...new Set(sections.map(modelOf).filter(Boolean))];
export const MODEL_KEYS = ['model', 'modelDress', 'modelPart', 'modelOriginal'];
/** A section's params as the 3D component takes them. */
function modelParams(type, p) {
  const out = { ...p };
  for (const k of [...MODEL_KEYS, 'modelUse', 'still']) delete out[k];
  const id = modelOf({ type, params: p });
  if (!id) return out;
  Object.assign(out, { shape: 'model', modelSrc: `assets/models/${id}.glb`, still: `assets/models/${id}.png`, applyMaterialToModel: false, allowDrop: false });
  if (type === 'configurator') Object.assign(out, { modelUse: 'finish', modelPart: Number.isInteger(p.modelPart) && p.modelPart >= 0 ? p.modelPart : -1 });
  else out.modelUse = p.modelDress === true ? 'dress' : 'own';
  return out;
}
/** A configurator's options; with a model of its own, the model's original look can come first. */
export function finishOptions(c, p, lang) {
  const list = configOptions(c);
  return modelOf({ type: 'configurator', params: p }) && p.modelOriginal === true ? [{ label: lang === 'he' ? 'מקורי' : 'Original', color: '', material: '', original: true }, ...list] : list;
}
const modelHidden = (p) => (modelOf({ type: 'hero3d', params: p }) ? ['shape', 'modelSrc', 'allowDrop', 'applyMaterialToModel', ...(p.modelDress === true ? [] : ['material', 'color'])] : []);

/** Where a call-to-action may lead: a web address, mailto:, tel:, an #anchor, a path, or a page of the site (contact.html, D-043). */
export const LINK_RE = /^(https?:|mailto:|tel:|#|\/|\.)|^[\w-]+\.html(#[\w-]+)?$/i;

/**
 * The 3D phone section's choices (v0.25, D-069), kept in its params so both languages share them. The first
 * value of each is the default. `group`: 'place' is edited above the copy, 'look' below it.
 */
export const PHONE_MAX = 5;
export const PHONE_CHOICES = [
  { name: 'role', group: 'place', label: ['Use as', 'שימוש'], values: { section: ['A section in the page', 'מקטע בתוך העמוד'], hero: ["The page's opening (main heading)", 'פתיח העמוד (כותרת ראשית)'] } },
  { name: 'side', group: 'place', label: ['Where the phone stands', 'איפה הטלפון'], values: { end: ['After the text', 'אחרי הטקסט'], start: ['Before the text', 'לפני הטקסט'] } },
  { name: 'advance', group: 'place', label: ['How the screens change', 'איך המסכים מתחלפים'], values: { scroll: ['As the page scrolls, and by buttons', 'בזמן הגלילה, וגם בכפתורים'], buttons: ['By buttons only', 'בכפתורים בלבד'] } },
  { name: 'lighting', group: 'look', label: ['Lighting', 'תאורה'], values: { softbox: ['Softbox', 'סופטבוקס'], gallery: ['Gallery', 'גלריה'], threepoint: ['Three-point', 'שלוש נקודות'], rim: ['Rim light', 'אור קצה'], noir: ['Noir', 'נואר'], sunset: ['Sunset', 'שקיעה'], room: ['Room', 'חדר'] } },
  { name: 'camera', group: 'look', label: ['Camera angle', 'זווית מצלמה'], values: { threequarter: ['Slightly from the side', 'מעט מהצד'], front: ['Front', 'חזית'], hero: ['Further from the side', 'יותר מהצד'], high: ['From above', 'מלמעלה'] } },
];
// v0.27 (D-074): the 3D laptop section has the same choices, and can also stand large below its text.
export const LAPTOP_CHOICES = PHONE_CHOICES.map((ch) => (ch.name !== 'side' ? ch : { ...ch, label: ['Where the laptop stands', 'איפה המחשב'],
  values: { below: ['Below the text, large', 'מתחת לטקסט, בגדול'], ...ch.values } }));
export const PHONE_STEEL = '#b9bcc0';
/** Whether a section type shows screenshots on a 3D device: the phone or the laptop. */
export const isDeviceType = (type) => type === 'phone' || type === 'laptop';
export const deviceChoices = (type) => (type === 'laptop' ? LAPTOP_CHOICES : PHONE_CHOICES);
/** A phone or laptop section's choices, checked: an unknown value is the default. */
export function phoneChoices(p, type = 'phone') {
  const o = p && typeof p === 'object' ? p : {};
  const out = {};
  for (const ch of deviceChoices(type)) out[ch.name] = typeof o[ch.name] === 'string' && Object.prototype.hasOwnProperty.call(ch.values, o[ch.name]) ? o[ch.name] : Object.keys(ch.values)[0];
  out.color = typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '';
  out.autoRotate = o.autoRotate !== false;
  if (type === 'laptop') out.open = o.open !== false;
  return out;
}
/** A phone section's screenshots as written, at most PHONE_MAX: [{image, alt, caption}]. The image is not checked here. */
export function phoneScreens(c) {
  const s = (v) => (typeof v === 'string' ? v.trim() : '');
  return (Array.isArray(c && c.screens) ? c.screens : []).slice(0, PHONE_MAX).map((it) => ({ image: it && typeof it === 'object' ? it.image : null, alt: s(it && it.alt), caption: s(it && it.caption) }));
}

/**
 * @typedef {Object} CopyField
 * @property {string} name
 * @property {'text'|'textarea'|'json'} kind
 * @property {string} label
 */
/**
 * @typedef {Object} SectionType
 * @property {string} type
 * @property {string} label           English name in the composer.
 * @property {string} labelHe
 * @property {string|null} component  Registry key of the component it mounts.
 * @property {CopyField[]} copy
 * @property {string[]} copyParams    Component params the section fills itself, from its copy or a choice of its own (hidden from the params editor).
 * @property {(copy:Object, params:Object, lang:string)=>Object} toParams
 * @property {(params:Object)=>string[]} [hideParams]  Params that do not apply with these params (hidden from the params editor).
 */

/** @type {Record<string, SectionType>} */
export const SECTION_TYPES = {
  header: {
    type: 'header', label: 'Header', labelHe: 'כותרת עליונה', component: null,
    copy: [{ name: 'brand', kind: 'text', label: 'Brand' }, { name: 'note', kind: 'text', label: 'Note' }],
    copyParams: [], toParams: () => ({}),
  },
  hero3d: {
    type: 'hero3d', label: 'Hero 3D', labelHe: 'פתיח תלת-ממד', component: 'studio3d',
    copy: [{ name: 'eyebrow', kind: 'text', label: 'Eyebrow' }, { name: 'heading', kind: 'text', label: 'Heading' }, { name: 'body', kind: 'textarea', label: 'Body' }],
    // A site's visitors get the view and its pause button, not the studio's render and export tools (D-044).
    copyParams: ['label', 'ui', 'tools', 'modelUse', 'modelPart', 'still'],
    hideParams: modelHidden,
    toParams: (c, p, lang) => ({ controls: false, allowDrop: false, ...modelParams('hero3d', p), tools: false, label: c.heading || '3D product view', ...(lang === 'he' ? { ui: STUDIO_UI_HE } : {}) }),
  },
  // v0.15 (D-051): the same opening with a photo instead of the 3D view. It ships no 3D code, and the
  // photo is loaded first (it is the page's largest image). The editor switches between the two.
  heroimage: {
    type: 'heroimage', label: 'Hero with photo', labelHe: 'פתיח עם תמונה', component: null,
    copy: [
      { name: 'eyebrow', kind: 'text', label: 'Eyebrow' },
      { name: 'heading', kind: 'text', label: 'Heading' },
      { name: 'body', kind: 'textarea', label: 'Body' },
      // crop: the frame that crops the photo, so the composer offers its focal point (D-061); only "cover" crops it.
      { name: 'image', kind: 'image', label: 'Photo', crop: 'cover' },
      { name: 'alt', kind: 'text', label: 'What the photo shows, for screen readers (required)' },
      { name: 'layout', kind: 'select', label: 'Layout', values: ['split', 'cover'],
        valueLabels: { split: ['Photo beside the text', 'תמונה ליד הטקסט'], cover: ['Photo across the top, text on a dark panel', 'תמונה לרוחב, הטקסט על רקע כהה'] } },
      { name: 'button', kind: 'text', label: 'Button (optional)' },
      { name: 'href', kind: 'text', label: 'Button link (a page such as contact.html, tel:…, https://…)' },
    ],
    copyParams: [], toParams: () => ({}),
  },
  story: {
    type: 'story', label: '3D scroll story', labelHe: 'סיפור גלילה בתלת-ממד', component: 'story3d',
    copy: [{ name: 'heading', kind: 'text', label: 'Heading (optional)' }, { name: 'sampleLabel', kind: 'text', label: 'Sample badge' }, { name: 'chapters', kind: 'json', label: 'Chapters (JSON)' }],
    // params.film is a FILMS id, chosen in the composer above the copy (D-060); the component gets its folder.
    copyParams: ['chapters', 'sampleLabel', 'ui', 'label', 'film'],
    toParams: (c, p, lang) => {
      const film = filmOf(p.film);
      return { ...p, film: film ? film.src : '', ...(Array.isArray(c.chapters) && c.chapters.length ? { chapters: c.chapters } : {}), sampleLabel: c.sampleLabel || '',
        label: c.heading || (film ? film.label[lang === 'he' ? 1 : 0] : '3D product story'), ...(lang === 'he' ? { ui: STORY_UI_HE } : {}) };
    },
    // A film is fixed when it is rendered, so the live view's settings are not offered with it.
    hideParams: (p) => (filmOf(p && p.film) ? ['shape', 'color', 'quality'] : []),
  },
  // v0.11 (D-042): a product in 3D with a choice of finishes. The choice recolours the view, is
  // announced, and goes into an optional "ask about this one" WhatsApp message.
  configurator: {
    type: 'configurator', label: '3D configurator', labelHe: 'מגדיר מוצר בתלת-ממד', component: 'studio3d',
    copy: [
      { name: 'heading', kind: 'text', label: 'Heading' },
      { name: 'body', kind: 'textarea', label: 'Text' },
      { name: 'product', kind: 'text', label: 'Product name (in the 3D description and the message)' },
      { name: 'optionsLabel', kind: 'text', label: 'Question above the options (empty = "Choose a finish")' },
      { name: 'options', kind: 'json', label: 'Options (JSON: [{"label":"…","color":"#rrggbb","material":"carpaint"}], up to 8)' },
      { name: 'whatsapp', kind: 'text', label: 'WhatsApp number for "Ask about this one" (optional)' },
      { name: 'askLabel', kind: 'text', label: 'Button (empty = "Ask about this one on WhatsApp")' },
      { name: 'askText', kind: 'text', label: 'Message ({product} and {option} are filled in; empty = a standard sentence)' },
    ],
    copyParams: ['label', 'ui', 'color', 'material', 'controls', 'allowDrop', 'tools', 'modelUse', 'modelPart', 'still'],
    hideParams: (p) => (modelOf({ type: 'configurator', params: p }) ? ['shape', 'modelSrc', 'applyMaterialToModel'] : []),
    toParams: (c, p, lang) => {
      const o = finishOptions(c, p, lang)[0] || {};
      const name = String(c.product || c.heading || '3D product').trim();
      return { turntable: true, ...modelParams('configurator', p), controls: false, allowDrop: false, tools: false, label: o.label ? `${name}: ${o.label}` : name,
        ...(o.color ? { color: o.color } : {}), ...(o.material ? { material: o.material } : {}), ...(lang === 'he' ? { ui: STUDIO_UI_HE } : {}) };
    },
  },
  // v0.25 (D-069): the 3D phone showing up to five screenshots. Only the choices in PHONE_CHOICES reach the
  // component; the renderer gives it its pictures. The section keeps a flat phone of its own for when 3D fails.
  phone: {
    type: 'phone', label: '3D phone', labelHe: 'טלפון בתלת-ממד', component: 'device3d',
    copy: [
      { name: 'eyebrow', kind: 'text', label: 'Eyebrow (optional)' },
      { name: 'heading', kind: 'text', label: 'Heading' },
      { name: 'body', kind: 'textarea', label: 'Text (optional)' },
      { name: 'screens', kind: 'json', label: 'Screenshots' },
      { name: 'button', kind: 'text', label: 'Button (optional)' },
      { name: 'href', kind: 'text', label: 'Button link (a page such as contact.html, tel:…, https://…)' },
    ],
    copyParams: ['label', 'ui', 'screen'],
    toParams: (c, p, lang) => {
      const o = phoneChoices(p), left = (o.side === 'start') !== (lang === 'he');
      return { color: o.color, lighting: o.lighting, camera: o.camera, autoRotate: o.autoRotate, mirror: left, rotateSpeed: 0.0001, sway: 12,
        transparent: true, contactShadow: false, enableZoom: false, fill: 0.9, engine: 'three',
        label: (phoneScreens(c).find((s) => s.image) || {}).alt || (typeof c.heading === 'string' && c.heading) || (lang === 'he' ? 'טלפון' : 'Phone'),
        ...(lang === 'he' ? { ui: PHONE_UI_HE } : {}) };
    },
  },
  // v0.27 (D-074): the same section with a 3D laptop for screenshots taken on a computer.
  laptop: {
    type: 'laptop', label: '3D laptop', labelHe: 'מחשב נייד בתלת-ממד', component: 'device3d',
    copy: [
      { name: 'eyebrow', kind: 'text', label: 'Eyebrow (optional)' },
      { name: 'heading', kind: 'text', label: 'Heading' },
      { name: 'body', kind: 'textarea', label: 'Text (optional)' },
      { name: 'screens', kind: 'json', label: 'Screenshots' },
      { name: 'button', kind: 'text', label: 'Button (optional)' },
      { name: 'href', kind: 'text', label: 'Button link (a page such as contact.html, tel:…, https://…)' },
    ],
    copyParams: ['label', 'ui', 'screen'],
    toParams: (c, p, lang) => {
      const o = phoneChoices(p, 'laptop'), left = (o.side === 'start') !== (lang === 'he');
      return { device: 'laptop', open: o.open, color: o.color, lighting: o.lighting, camera: o.camera, autoRotate: o.autoRotate, mirror: left, rotateSpeed: 0.00008, sway: 8,
        transparent: true, contactShadow: false, enableZoom: false, fill: 0.96, engine: 'three',
        label: (phoneScreens(c).find((s) => s.image) || {}).alt || (typeof c.heading === 'string' && c.heading) || (lang === 'he' ? 'מחשב נייד' : 'Laptop'),
        ...(lang === 'he' ? { ui: { ...PHONE_UI_HE, loading: 'טוען את המחשב בתלת-ממד…' } } : {}) };
    },
  },
  statement: {
    type: 'statement', label: 'Kinetic statement', labelHe: 'משפט בתנועה', component: 'type',
    copy: [{ name: 'text', kind: 'text', label: 'Statement' }, { name: 'body', kind: 'textarea', label: 'Body' }, { name: 'replayLabel', kind: 'text', label: 'Replay button' }],
    copyParams: ['text', 'replayLabel'],
    // The line titles its section, so it is a level-2 heading (SI 5568 2.4.10, section headings, is AA in Israel).
    toParams: (c, p) => ({ autoplay: true, headingLevel: 2, ...p, text: c.text || ' ', replayLabel: c.replayLabel || 'Replay' }),
  },
  features: {
    type: 'features', label: 'Feature grid', labelHe: 'רשת יתרונות', component: null,
    copy: [{ name: 'heading', kind: 'text', label: 'Heading' }, { name: 'items', kind: 'json', label: 'Items (JSON: [{title, body}])' }],
    copyParams: [], toParams: () => ({}),
  },
  compare: {
    type: 'compare', label: 'Before / after', labelHe: 'לפני / אחרי', component: 'compare',
    copy: [{ name: 'heading', kind: 'text', label: 'Heading' }, { name: 'body', kind: 'textarea', label: 'Body' }, { name: 'beforeLabel', kind: 'text', label: 'Before label' }, { name: 'afterLabel', kind: 'text', label: 'After label' }, { name: 'alt', kind: 'text', label: 'Image description' }, { name: 'handleLabel', kind: 'text', label: 'Slider label' }],
    copyParams: ['beforeLabel', 'afterLabel', 'alt', 'handleLabel'],
    toParams: (c, p) => ({ height: 340, ...p, beforeLabel: c.beforeLabel || '', afterLabel: c.afterLabel || '', alt: c.alt || '', handleLabel: c.handleLabel || 'Comparison position' }),
  },
  counter: {
    type: 'counter', label: 'Figures', labelHe: 'מספרים', component: 'counter',
    copy: [{ name: 'heading', kind: 'text', label: 'Heading' }, { name: 'items', kind: 'json', label: 'Figures (JSON)' }, { name: 'note', kind: 'text', label: 'Note (say which figures are samples)' }, { name: 'replayLabel', kind: 'text', label: 'Replay button' }],
    copyParams: ['items', 'note', 'replayLabel'],
    toParams: (c, p, lang) => ({ ...p, ...(Array.isArray(c.items) ? { items: c.items.slice(0, 6) } : {}), note: c.note || '', replayLabel: c.replayLabel || 'Replay', locale: p.locale || (lang === 'he' ? 'he-IL' : 'en-US') }),
  },
  marquee: {
    type: 'marquee', label: 'Marquee', labelHe: 'סרט רץ', component: 'marquee',
    copy: [{ name: 'label', kind: 'text', label: 'Accessible label' }, { name: 'items', kind: 'json', label: 'Items (JSON array of strings)' }, { name: 'pauseLabel', kind: 'text', label: 'Pause button' }, { name: 'playLabel', kind: 'text', label: 'Play button' }],
    copyParams: ['label', 'items', 'pauseLabel', 'playLabel'],
    toParams: (c, p) => ({ ...p, label: c.label || 'Marquee', ...(Array.isArray(c.items) && c.items.length ? { items: c.items.map(String) } : {}), pauseLabel: c.pauseLabel || 'Pause', playLabel: c.playLabel || 'Play' }),
  },
  cta: {
    type: 'cta', label: 'Call to action', labelHe: 'קריאה לפעולה', component: 'magnet',
    copy: [{ name: 'heading', kind: 'text', label: 'Heading' }, { name: 'body', kind: 'textarea', label: 'Body' }, { name: 'button', kind: 'text', label: 'Button' }, { name: 'href', kind: 'text', label: 'Link (URL or #anchor; empty = none)' }],
    copyParams: ['label', 'onActivate'],
    toParams: (c, p) => ({ ...p, label: c.button || 'Get in touch', onActivate: () => { const href = (c.href || '').trim(); if (href && LINK_RE.test(href)) window.location.assign(href); } }),
  },
  // v0.6 (D-032): text-only sections, no component (cheap to render, nothing to load).
  specs: {
    type: 'specs', label: 'Specifications', labelHe: 'מפרט', component: null,
    copy: [{ name: 'heading', kind: 'text', label: 'Heading' }, { name: 'body', kind: 'textarea', label: 'Body' }, { name: 'rows', kind: 'json', label: 'Rows (JSON: [{"label":"…","value":"…"}])' }, { name: 'note', kind: 'text', label: 'Note under the table' }],
    copyParams: [], toParams: () => ({}),
  },
  quote: {
    type: 'quote', label: 'Quote', labelHe: 'ציטוט', component: null,
    copy: [{ name: 'text', kind: 'textarea', label: 'Quote' }, { name: 'cite', kind: 'text', label: 'Who said it' }],
    copyParams: [], toParams: () => ({}),
  },
  // v0.21 (D-064): expandable questions and answers, built on native <details>/<summary> (no JS required).
  faq: {
    type: 'faq', label: 'Questions & answers', labelHe: 'שאלות ותשובות', component: null,
    copy: [{ name: 'heading', kind: 'text', label: 'Heading' }, { name: 'body', kind: 'textarea', label: 'Intro text (optional)' }, { name: 'items', kind: 'json', label: 'Questions' }],
    copyParams: [], toParams: () => ({}),
  },
  // v0.14 (D-049): photos. The composer resizes a chosen file and keeps it on this device; the site
  // stores a reference ({id, w, h, ext}) and the export writes the files to assets/.
  image: {
    type: 'image', label: 'Image', labelHe: 'תמונה', component: null,
    copy: [
      { name: 'heading', kind: 'text', label: 'Heading (optional)' },
      { name: 'body', kind: 'textarea', label: 'Text (optional)' },
      { name: 'image', kind: 'image', label: 'Image' },
      { name: 'alt', kind: 'text', label: 'What the image shows, for screen readers (required)' },
      { name: 'caption', kind: 'text', label: 'Caption under the image (optional)' },
      { name: 'layout', kind: 'select', label: 'Layout', values: ['wide', 'start', 'end'],
        valueLabels: { wide: ['Wide, under the text', 'רחבה, מתחת לטקסט'], start: ['Beside the text, before it', 'ליד הטקסט, לפניו'], end: ['Beside the text, after it', 'ליד הטקסט, אחריו'] } },
    ],
    copyParams: [], toParams: () => ({}),
  },
  gallery: {
    type: 'gallery', label: 'Gallery', labelHe: 'גלריה', component: null,
    copy: [{ name: 'heading', kind: 'text', label: 'Heading' }, { name: 'items', kind: 'json', label: 'Images' }],
    copyParams: [], toParams: () => ({}),
  },
  // v0.9 (D-040): plain text, for pages such as About. An empty line starts a new paragraph.
  text: {
    type: 'text', label: 'Text', labelHe: 'טקסט', component: null,
    copy: [{ name: 'heading', kind: 'text', label: 'Heading' }, { name: 'body', kind: 'textarea', label: 'Text (an empty line starts a new paragraph)' }],
    copyParams: [], toParams: () => ({}),
  },
  // v0.8 (D-039): how a local business is reached: WhatsApp, phone, email, address (Google Maps and
  // Waze links) and opening hours. Text only; numbers are entered once (the Hebrew page falls back
  // to the English value of a field that is empty in Hebrew).
  contact: {
    type: 'contact', label: 'Contact', labelHe: 'יצירת קשר', component: null,
    copy: [
      { name: 'heading', kind: 'text', label: 'Heading' },
      { name: 'body', kind: 'textarea', label: 'Text' },
      { name: 'whatsapp', kind: 'text', label: 'WhatsApp number (050-1234567 or 972501234567)' },
      { name: 'whatsappText', kind: 'text', label: 'First message in WhatsApp (optional)' },
      { name: 'phone', kind: 'text', label: 'Phone' },
      { name: 'email', kind: 'text', label: 'Email' },
      { name: 'address', kind: 'text', label: 'Address' },
      { name: 'hours', kind: 'textarea', label: 'Opening hours (one line per row)' },
    ],
    copyParams: [], toParams: () => ({}),
  },
  // v0.10 (D-041): a contact form with no server. Where messages go follows from what is filled in:
  // a form service address (https) if set, else a WhatsApp number, else an email address. The privacy
  // notice that section 11 of the Privacy Protection Law requires is shown next to the send button.
  form: {
    type: 'form', label: 'Contact form', labelHe: 'טופס יצירת קשר', component: null,
    copy: [
      { name: 'heading', kind: 'text', label: 'Heading' },
      { name: 'body', kind: 'textarea', label: 'Text' },
      { name: 'whatsapp', kind: 'text', label: 'Send to WhatsApp number (the message opens in the visitor\'s WhatsApp)' },
      { name: 'email', kind: 'text', label: 'Or send to email (the message opens in the visitor\'s email app)' },
      { name: 'endpoint', kind: 'text', label: 'Or a form service address (https://…; only if you set one up and approved where the data goes)' },
      { name: 'privacy', kind: 'textarea', label: 'Privacy notice next to the button (who receives the details, why, voluntary, the right to see and correct them)' },
      { name: 'privacyLink', kind: 'text', label: 'Link to the full privacy policy (optional)' },
      { name: 'button', kind: 'text', label: 'Button (empty = a label that says where the message goes)' },
    ],
    copyParams: [], toParams: () => ({}),
  },
  // v0.7 (D-036): the accessibility statement that regulation 35E requires on the site of anyone who
  // must make it accessible. Text only; the exported page links to it from the header and footer.
  access: {
    type: 'access', label: 'Accessibility statement', labelHe: 'הצהרת נגישות', component: null,
    copy: [
      { name: 'heading', kind: 'text', label: 'Heading' },
      { name: 'updated', kind: 'text', label: 'Last reviewed (date)' },
      { name: 'body', kind: 'textarea', label: 'Opening paragraph' },
      { name: 'adjustments', kind: 'json', label: 'Adjustments made (JSON array of sentences; keep only what is true for this site)' },
      { name: 'limitations', kind: 'textarea', label: 'Known limitations (empty = none listed)' },
      { name: 'arrangements', kind: 'textarea', label: 'Accessibility arrangements at your premises (if you serve the public there)' },
      { name: 'contactName', kind: 'text', label: 'Contact person for accessibility' },
      { name: 'contactPhone', kind: 'text', label: 'Phone' },
      { name: 'contactEmail', kind: 'text', label: 'Email' },
      { name: 'coordinator', kind: 'text', label: 'Accessibility coordinator (required with 25 or more employees)' },
      { name: 'response', kind: 'textarea', label: 'How accessibility requests are handled' },
    ],
    copyParams: [], toParams: () => ({}),
  },
  footer: {
    type: 'footer', label: 'Footer', labelHe: 'כותרת תחתונה', component: null,
    copy: [{ name: 'text', kind: 'textarea', label: 'Text' }],
    copyParams: [], toParams: () => ({}),
  },
};

// v0.13 (D-047): every editing field has a Hebrew label, and list fields are edited as lists (one form
// per item, with add, move and remove) instead of JSON; JSON stays available as an advanced view.
const FIELD_HE = {
  heading: 'כותרת', body: 'טקסט', eyebrow: 'כותרת קטנה מעל', text: 'טקסט', note: 'הערה', brand: 'שם המותג או העסק',
  replayLabel: 'כפתור הפעלה חוזרת', label: 'תיאור לקורא מסך', button: 'כפתור', href: 'קישור (כתובת, עמוד כמו contact.html, או #עוגן; ריק = בלי)',
  whatsapp: 'מספר וואטסאפ', whatsappText: 'הודעה ראשונה בוואטסאפ (רשות)', phone: 'טלפון', email: 'דוא״ל', address: 'כתובת', hours: 'שעות פתיחה (כל שורה מוצגת בנפרד)',
  sampleLabel: 'תווית "לדוגמה"', chapters: 'פרקים (JSON)', beforeLabel: 'תווית "לפני"', afterLabel: 'תווית "אחרי"', alt: 'תיאור התמונה', handleLabel: 'תווית ידית ההשוואה',
  cite: 'מי אמר', pauseLabel: 'כפתור עצירה', playLabel: 'כפתור הפעלה', product: 'שם המוצר (בתיאור התלת-ממד ובהודעה)',
  optionsLabel: 'השאלה מעל האפשרויות (ריק = "בחרו גימור")', askLabel: 'כפתור (ריק = "שאלו עליו בוואטסאפ")', askText: 'ההודעה ({product} ו-{option} מתמלאים לבד; ריק = משפט רגיל)',
  endpoint: 'או כתובת של שירות טפסים (https://…; רק אם הגדרתם ואישרתם לאן המידע הולך)', privacy: 'הודעת פרטיות ליד הכפתור (מי מקבל את הפרטים, לשם מה, שזה מרצון, והזכות לעיין ולתקן)',
  privacyLink: 'קישור למדיניות הפרטיות המלאה (רשות)', updated: 'תאריך הבדיקה האחרונה', limitations: 'מגבלות ידועות (ריק = לא צוינו)', arrangements: 'הסדרי נגישות במקום (אם מקבלים שם קהל)',
  contactName: 'איש או אשת קשר לנגישות', contactPhone: 'טלפון', contactEmail: 'דוא״ל', coordinator: 'רכז או רכזת נגישות (חובה מ-25 עובדים)', response: 'איך מטפלים בפניות נגישות',
  'statement.text': 'המשפט', 'quote.text': 'הציטוט', 'faq.body': 'טקסט פתיחה (רשות)', 'story.heading': 'כותרת (רשות)', 'counter.note': 'הערה (ציינו אילו מספרים הם דוגמה)', 'text.body': 'טקסט (שורה ריקה פותחת פסקה חדשה)',
  'form.whatsapp': 'שליחה למספר וואטסאפ (ההודעה נפתחת בוואטסאפ של המבקר)', 'form.email': 'או שליחה לדוא״ל (ההודעה נפתחת בתוכנת הדוא״ל של המבקר)', 'form.button': 'כפתור (ריק = נוסח שאומר לאן ההודעה נשלחת)',
  'configurator.whatsapp': 'מספר וואטסאפ לכפתור "שאלו עליו" (רשות)',
  image: 'תמונה', caption: 'כיתוב מתחת לתמונה (רשות)', layout: 'פריסה', 'image.heading': 'כותרת (רשות)', 'image.body': 'טקסט (רשות)', 'image.alt': 'מה רואים בתמונה, לקורא מסך (חובה)',
  'phone.eyebrow': 'כותרת קטנה מעל (רשות)', 'phone.body': 'טקסט (רשות)', 'phone.button': 'כפתור (רשות)', 'phone.href': 'קישור הכפתור (עמוד כמו contact.html, קישור טלפון tel:… או https://…)',
  'heroimage.alt': 'מה רואים בתמונה, לקורא מסך (חובה)', 'heroimage.button': 'כפתור (רשות)', 'heroimage.href': 'קישור הכפתור (עמוד כמו contact.html, קישור טלפון tel:… או https://…)',
};
const sub = (name, kind, label, labelHe, extra = {}) => ({ name, kind, label, labelHe, ...extra });
const LISTS = {
  'features.items': { label: 'Items', labelHe: 'פריטים', max: 6, item: [sub('title', 'text', 'Title', 'כותרת'), sub('body', 'textarea', 'Text', 'טקסט')] },
  'specs.rows': { label: 'Rows', labelHe: 'שורות', max: 24, item: [sub('label', 'text', 'Label', 'תווית'), sub('value', 'text', 'Value', 'ערך')] },
  'faq.items': { label: 'Questions', labelHe: 'שאלות', max: 20, itemLabel: 'Question', itemLabelHe: 'שאלה', item: [sub('q', 'text', 'Question', 'שאלה'), sub('a', 'textarea', 'Answer', 'תשובה')] },
  'counter.items': { label: 'Figures', labelHe: 'מספרים', max: 6, item: [sub('value', 'number', 'Number', 'מספר'), sub('label', 'text', 'Label', 'תיאור'), sub('prefix', 'text', 'Before the number (₪, +)', 'לפני המספר (₪, +)'), sub('suffix', 'text', 'After the number (%, K)', 'אחרי המספר (%, K)'), sub('decimals', 'number', 'Decimal places', 'ספרות אחרי הנקודה')] },
  'marquee.items': { label: 'Items', labelHe: 'פריטים', max: 12, itemKind: 'text', itemLabel: 'Item', itemLabelHe: 'פריט' },
  'configurator.options': { label: 'Options', labelHe: 'אפשרויות', max: 8, item: [sub('label', 'text', 'Name', 'שם'), sub('color', 'color', 'Colour', 'צבע'), sub('material', 'select', 'Finish', 'גימור', { values: ['', ...MATERIAL_NAMES] })] },
  'gallery.items': { label: 'Images', labelHe: 'תמונות', max: 12, itemLabel: 'Image', itemLabelHe: 'תמונה',
    item: [sub('image', 'image', 'Image', 'תמונה', { crop: 'gallery' }), sub('alt', 'text', 'What the image shows (required)', 'מה רואים בתמונה (חובה)'), sub('caption', 'text', 'Caption (optional)', 'כיתוב (רשות)')] },
  'phone.screens': { label: 'Screenshots (up to 5; 390 × 844 fits exactly)', labelHe: 'צילומי מסך (עד 5; יחס של 390 × 844 מתאים בדיוק)', max: PHONE_MAX, itemLabel: 'Screen', itemLabelHe: 'מסך',
    item: [sub('image', 'image', 'Screenshot', 'צילום מסך'), sub('alt', 'text', 'What the screen shows (required)', 'מה רואים במסך (חובה)'), sub('caption', 'text', 'Caption (optional)', 'כיתוב (רשות)')] },
  'access.adjustments': { label: 'Adjustments made (keep only what is true for this site)', labelHe: 'התאמות שבוצעו (השאירו רק מה שנכון לאתר הזה)', max: 30, itemKind: 'text', multiline: true, itemLabel: 'Sentence', itemLabelHe: 'משפט' },
};
LISTS['laptop.screens'] = { ...LISTS['phone.screens'], label: 'Screenshots (up to 5; 1440 × 900 fits exactly)', labelHe: 'צילומי מסך (עד 5; יחס של 1440 × 900 מתאים בדיוק)',
  item: LISTS['phone.screens'].item.map((x) => ({ ...x })) };
for (const def of Object.values(SECTION_TYPES)) {
  for (const f of def.copy) {
    const he = FIELD_HE[`${def.type === 'laptop' ? 'phone' : def.type}.${f.name}`] || FIELD_HE[f.name];
    if (he && !f.labelHe) f.labelHe = he;
    const list = LISTS[`${def.type}.${f.name}`];
    if (list) Object.assign(f, { kind: 'list' }, list);
  }
}

/** The page openings: each gives its page the h1, so a page that has one shows no page heading (D-040, D-051). */
export const HERO_TYPES = ['hero3d', 'heroimage'];
/** Whether a section is its page's opening: one of HERO_TYPES, or a 3D phone used as one (D-069). */
export const isHero = (sec) => !!sec && (HERO_TYPES.includes(sec.type) || (isDeviceType(sec.type) && phoneChoices(sec.params, sec.type).role === 'hero'));
export const SECTION_ORDER = ['header', 'hero3d', 'heroimage', 'statement', 'text', 'image', 'gallery', 'story', 'configurator', 'phone', 'laptop', 'features', 'specs', 'quote', 'faq', 'compare', 'counter', 'marquee', 'cta', 'contact', 'form', 'access', 'footer'];
// Every page shares the home page's header and footer, so other pages cannot add their own (D-040).
export const PAGE_SECTION_ORDER = SECTION_ORDER.filter((t) => t !== 'header' && t !== 'footer');
