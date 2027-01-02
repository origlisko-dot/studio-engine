// Renders a composed site (from the composer or an exported site.json) into a root element.
// Each section mounts its component lazily; destroy() releases every component.
import { SECTION_TYPES, finishOptions, modelOf, LINK_RE, isHero, isDeviceType, phoneChoices, phoneScreens } from './sections.js';
import { phoneSection } from './phone.js';
import { accentVars, bandVars } from './color.js';
import { styleOf, STYLE_BG } from './styles.js';
import { enterOf, lookValue, motionOf, progressOf, scrollOf, titleOf } from './look.js';
import { imageRef, imageFiles, focusOf } from './imageref.js';
import { openLightbox, destroyLightbox } from './lightbox.js';
import { h } from '../core.js';

// Literal paths so an exported site only ships the modules its sections use (the exporter
// crawls component files, not this map).
const LOADERS = {
  studio3d: () => import('../components/studio3d.js'),
  story3d: () => import('../components/story3d.js'),
  device3d: () => import('../components/device3d.js'),
  type: () => import('../components/type.js'),
  compare: () => import('../components/compare.js'),
  counter: () => import('../components/counter.js'),
  marquee: () => import('../components/marquee.js'),
  magnet: () => import('../components/magnet.js'),
};

// Section types whose copy is not only a heading block in front of the component.
const NO_PATCH = new Set(['header', 'features', 'footer', 'statement', 'story', 'specs', 'quote', 'faq', 'access', 'contact']);

// Fixed page strings of an exported site (v0.7, D-036/D-037; v0.8 contact, D-039; v0.9 pages, D-040), in the page language.
export const PAGE_UI = {
  en: { skip: 'Skip to content', statement: 'Accessibility statement', updated: 'Last reviewed:', adjustments: 'Accessibility adjustments on this site', limitations: 'Known limitations', arrangements: 'Accessibility arrangements at our premises', contact: 'Contact us about accessibility', phone: 'Phone:', email: 'Email:', coordinator: 'Accessibility coordinator:', view3d: 'View in 3D',
    whatsapp: 'WhatsApp', call: 'Call', mail: 'Email', address: 'Address', directions: 'Directions:', hours: 'Opening hours', nav: 'Site pages',
    fName: 'Name', fPhone: 'Phone', fEmail: 'Email', fMessage: 'Message', required: '(required)', optional: '(optional)',
    sendWa: 'Send on WhatsApp', sendMail: 'Send by email', send: 'Send', sending: 'Sending…', sent: 'Thank you, your message was sent.', failed: 'The message was not sent. Please try again, or contact us directly.',
    errHead: 'Please check these fields:', errName: 'Enter your name.', errPhone: 'Enter a phone number we can call back.', errEmail: 'Enter a valid email address, or leave it empty.', errMessage: 'Write your message.',
    privacyLink: 'Privacy policy', intro: 'New inquiry from the website', hp: 'Leave this field empty', notSet: 'This form is not set up yet: add a WhatsApp number, an email address or a form service address.',
    previewOpen: 'Preview only. In the exported site this opens', previewPost: 'Preview only. In the exported site the details are sent to',
    reviewOpen: 'In this review the form does not send. On the site it opens', reviewPost: 'In this review the form does not send. On the site the details go to', photo: 'Photo',
    model: '3D model', cfgLegend: 'Choose a finish', cfgChosen: 'Selected', cfgAsk: 'Ask about this one on WhatsApp', cfgText: 'Hello, I would like details about {product}: {option}.',
    imgEmpty: 'Choose an image for this section in the editor.', imgMissing: 'This image is not on this device (it came in a shared link, or in a file without photos). Open the project file that has it, or choose it again.', viewPhoto: 'View full photo' },
  he: { skip: 'דילוג לתוכן העיקרי', statement: 'הצהרת נגישות', updated: 'עודכן לאחרונה:', adjustments: 'התאמות הנגישות באתר', limitations: 'מגבלות ידועות', arrangements: 'הסדרי נגישות במקום', contact: 'פנייה בנושא נגישות', phone: 'טלפון:', email: 'דוא״ל:', coordinator: 'רכז/ת נגישות:', view3d: 'תצוגה בתלת-ממד',
    whatsapp: 'וואטסאפ', call: 'חיוג', mail: 'דוא״ל', address: 'כתובת', directions: 'ניווט:', hours: 'שעות פתיחה', nav: 'עמודי האתר',
    fName: 'שם', fPhone: 'טלפון', fEmail: 'דוא״ל', fMessage: 'הודעה', required: '(חובה)', optional: '(רשות)',
    sendWa: 'שליחה בוואטסאפ', sendMail: 'שליחה בדוא״ל', send: 'שליחה', sending: 'שולחים…', sent: 'תודה, ההודעה נשלחה.', failed: 'ההודעה לא נשלחה. נסו שוב, או פנו אלינו ישירות.',
    errHead: 'נא לבדוק את השדות האלה:', errName: 'נא לכתוב שם.', errPhone: 'נא לכתוב מספר טלפון לחזרה.', errEmail: 'נא לכתוב כתובת דוא״ל תקינה, או להשאיר ריק.', errMessage: 'נא לכתוב את ההודעה.',
    privacyLink: 'מדיניות פרטיות', intro: 'פנייה חדשה מהאתר', hp: 'נא להשאיר שדה זה ריק', notSet: 'הטופס עדיין לא מוגדר: הוסיפו מספר וואטסאפ, כתובת דוא״ל או כתובת של שירות טפסים.',
    previewOpen: 'תצוגה מקדימה בלבד. באתר המיוצא זה פותח את', previewPost: 'תצוגה מקדימה בלבד. באתר המיוצא הפרטים נשלחים אל',
    reviewOpen: 'בתצוגה הזו הטופס לא נשלח. באתר עצמו הוא פותח את', reviewPost: 'בתצוגה הזו הטופס לא נשלח. באתר עצמו הפרטים נשלחים אל', photo: 'תמונה',
    model: 'מודל תלת-ממד', cfgLegend: 'בחרו גימור', cfgChosen: 'נבחר', cfgAsk: 'שאלו עליו בוואטסאפ', cfgText: 'שלום, אשמח לפרטים על {product}: {option}.',
    imgEmpty: 'בחרו תמונה למקטע הזה בעורך.', imgMissing: 'התמונה הזו לא נמצאת במכשיר הזה (היא הגיעה בקישור שיתוף, או בקובץ בלי תמונות). פתחו את קובץ הפרויקט שבו היא נמצאת, או בחרו אותה שוב.', viewPhoto: 'הצגת תמונה מלאה' },
};
export const STATEMENT_ID = 'accessibility';
export const EMAIL_RE = /^[^\s@<>()"'?&]+@[^\s@<>()"'?&]+\.[a-z]{2,}$/i;

/**
 * The first number in a field: an optional "+", then digits with spaces, dashes, dots or brackets
 * between them. What follows (an extension, a name, a second number) is not part of it.
 */
const firstNumber = (s) => (String(s || '').match(/\+?\d[\d\s().-]*/) || [''])[0];
/** A star or hash number such as *1234: iPhones do not dial these from a tel: link (D-039). */
export const isStarNumber = (s) => /^\s*[*#]\s*\d/.test(String(s || ''));
/**
 * Digits for a wa.me link: international format, no "+" and no leading zero. An Israeli local
 * number (05X…, 0X…) becomes 972…; "00972…" loses the call prefix and "+972 (0)5X…" the trunk 0,
 * as WhatsApp's click-to-chat instructions ask. Returns '' for anything that cannot be a number (all zeros).
 */
export function waNumber(s) {
  if (isStarNumber(s)) return '';
  let d = firstNumber(s).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (/^9720\d{8,9}$/.test(d)) d = '972' + d.slice(4);
  else if (/^0\d{8,9}$/.test(d)) d = '972' + d.slice(1);
  return d.length >= 10 && d.length <= 15 && !d.startsWith('0') && !/^(972)?0+$/.test(d) ? d : '';
}
/**
 * A dialable phone number for tel:, or '' (too short or too long, or all zeros as in the samples).
 * Only the first number counts, so an extension is not dialled as part of it. "00…" becomes "+…",
 * and the trunk 0 in "+972 (0)4…" is dropped because phones dial it. A star number (*1234) gives ''.
 */
export const telDigits = (s) => {
  const n = firstNumber(s), d = n.replace(/\D/g, '');
  if (isStarNumber(s) || d.length < 6 || d.length > 15 || /^0+$/.test(d)) return '';
  return n.replace(/[^\d+]/g, '').replace(/^00/, '+').replace(/^\+9720/, '+972');
};

const txt = (v) => (typeof v === 'string' ? v : '');

/**
 * Where a contact form's messages go (D-041), from its copy: a form service address if one is set
 * (https only; anything else is 'bad', never a silent fallback), else a WhatsApp number, else an
 * email address, else 'none'.
 * @returns {{kind:'service', url:string, host:string}|{kind:'whatsapp', number:string}|{kind:'email', email:string}|{kind:'bad'}|{kind:'none'}}
 */
export function formTarget(c) {
  const ep = txt(c.endpoint).trim();
  if (ep) { try { const u = new URL(ep); if (u.protocol === 'https:' && u.hostname) return { kind: 'service', url: u.href, host: u.host }; } catch { /* not a URL */ } return { kind: 'bad' }; }
  const wa = waNumber(c.whatsapp); if (wa) return { kind: 'whatsapp', number: wa };
  const mail = txt(c.email).trim(); if (EMAIL_RE.test(mail) && !/@example\.(com|org|net)$/i.test(mail)) return { kind: 'email', email: mail };
  return { kind: 'none' };
}
// A link the privacy notice may point at: http(s), a page of the site (privacy.html) or an #anchor.
const SAFE_LINK_RE = /^(https?:\/\/[^\s"'<>]+|[\w-]+\.html(#[\w-]+)?|#[\w-]+)$/i;

/**
 * Fields a section takes from the site's business details when its own is empty (v0.13, D-046), so a
 * phone number or an address is typed once. Section field -> business field.
 */
export const BUSINESS_FIELDS = {
  header: { brand: 'name' },
  contact: { whatsapp: 'whatsapp', phone: 'phone', email: 'email', address: 'address', hours: 'hours' },
  form: { whatsapp: 'whatsapp', email: 'email' },
  access: { contactPhone: 'phone', contactEmail: 'email' },
  configurator: { whatsapp: 'whatsapp' },
};
/** A business detail in `lang`: one string for every language (numbers, email) or {en, he} (falls back to English). */
export function businessValue(biz, key, lang) {
  const v = biz && biz[key];
  if (v && typeof v === 'object') return String(v[lang] || v.en || '').trim();
  return typeof v === 'string' ? v.trim() : '';
}

/**
 * Copy for a section in `lang`, falling back to English per field, then (for the fields in
 * BUSINESS_FIELDS) to the business details `biz`. A value in the section always wins.
 */
export function copyOf(sec, lang, biz) {
  const en = (sec.copy && sec.copy.en) || {}, cur = (sec.copy && sec.copy[lang]) || {};
  const out = { ...en };
  for (const [k, v] of Object.entries(cur)) if (v !== '' && v != null && !(Array.isArray(v) && !v.length)) out[k] = v;
  const map = biz && BUSINESS_FIELDS[sec.type];
  if (map) {
    for (const [k, f] of Object.entries(map)) {
      if (typeof out[k] === 'string' ? out[k].trim() : out[k] != null) continue;
      const v = businessValue(biz, f, lang); if (v) out[k] = v;
    }
  }
  return out;
}

/**
 * Theme, accent and direction on a site root. The accent reaches the components through --accent
 * (their own --fe-accent is derived from it), and two derived colours keep text readable for any
 * accent: --cx-accent-text (the accent as text on the page) and --fe-accent-ink (text on accent).
 */
export function applyLook(root, site, lang) {
  root.lang = lang; root.dir = lang === 'he' ? 'rtl' : 'ltr';
  root.dataset.theme = site.theme === 'light' ? 'light' : 'dark';
  // The style first (D-044): the accent's text colours are worked out against the style's background.
  root.dataset.style = styleOf(site);
  root.dataset.motion = motionOf(site); // D-056
  for (const [k, v] of Object.entries(siteVars(site, getComputedStyle(root).backgroundColor))) root.style.setProperty(k, v);
}
/**
 * The colours a site root carries, on the page background `bg`: the accent's (accentVars), the accent
 * band's, and the accent as text on an inverted band, worked out against the other theme's page (D-057).
 */
export function siteVars(site, bg) {
  const acc = site.accent || '#d8fc83';
  const inv = accentVars(acc, STYLE_BG[styleOf(site)][site.theme === 'light' ? 'dark' : 'light'])['--cx-accent-text'];
  return { ...accentVars(acc, bg), ...bandVars(acc), '--cx-inv-accent-text': inv };
}

const idle = (fn) => (typeof requestIdleCallback === 'function' ? { id: requestIdleCallback(fn, { timeout: 2500 }), idle: true } : { id: setTimeout(fn, 300), idle: false });
const cancelIdle = (t) => { if (!t) return; if (t.idle) cancelIdleCallback(t.id); else clearTimeout(t.id); };
const prefersStill = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || !!(navigator.connection && navigator.connection.saveData);

/**
 * A section's look and motion (D-056, D-057, D-059) as attributes on its element: data-bg, data-space, data-align,
 * data-edge (with its drawing, the first child), data-enter (the entrance it plays), data-title (how its heading
 * enters) and data-scroll (what moves with the scroll). Attributes, so the page without JavaScript has the look
 * too, and the composer can change them in place. An inverted band takes the other theme, which the components
 * inside it follow.
 * @param {HTMLElement} el
 * @param {Object} sec
 * @param {{motion?:string, theme?:string}} opts  the site's motion level and theme
 */
export function sectionLook(el, sec, { motion = 'subtle', theme = 'dark' } = {}) {
  for (const k of ['bg', 'space', 'align', 'edge']) { const v = lookValue(sec, k); if (v) el.dataset[k] = v; else delete el.dataset[k]; }
  if (el.dataset.bg === 'invert') el.dataset.theme = theme === 'light' ? 'dark' : 'light'; else delete el.dataset.theme;
  const enter = enterOf(sec, motion), title = titleOf(sec, motion), scroll = scrollOf(sec, motion);
  if (enter !== 'none') el.dataset.enter = enter; else delete el.dataset.enter;
  if (title !== 'none') el.dataset.title = title; else delete el.dataset.title;
  if (scroll !== 'none') el.dataset.scroll = scroll; else delete el.dataset.scroll;
  // The edge is drawn in the section's own top padding, in the colour of the section above (site.css, D-059).
  const old = el.querySelector(':scope > .cx-edge'), kind = el.dataset.edge;
  if (!kind) { if (old) old.remove(); }
  else if (!old || old.dataset.kind !== kind) { const svg = edgeSvg(kind); if (old) old.replaceWith(svg); else el.prepend(svg); }
}

// The top edges (D-059), on a 1440 × 80 box stretched to the section's width. A shape is the section above
// reaching down into this one; the line is drawn across, and draws itself as the section enters.
const EDGE_D = {
  wave: 'M0 0H1440V40C1290 80 1110 80 960 48C810 16 630 8 480 32C330 56 150 72 0 40Z',
  curve: 'M0 0H1440V16Q720 112 0 16Z',
  slant: 'M0 0H1440V8L0 72Z',
  line: 'M0 40C240 14 480 66 720 40S1200 14 1440 40',
};
function edgeSvg(kind) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  for (const [k, v] of [['class', `cx-edge cx-edge--${kind}`], ['data-kind', kind], ['viewBox', '0 0 1440 80'], ['preserveAspectRatio', 'none'], ['aria-hidden', 'true'], ['focusable', 'false']]) svg.setAttribute(k, v);
  path.setAttribute('d', EDGE_D[kind]);
  svg.append(path);
  return svg;
}

/**
 * Where the words of a "cover" opening go (D-061): away from the photo's focal point. x: the other side on wide
 * screens when the point is in the left or right 40% ('right' or 'left', physical, as the photo is never
 * mirrored); y: 'top' when the point is in the lower 40%. '' keeps the usual place (the start, at the bottom).
 * @param {{x:number, y:number}|null} fp
 */
export const wordsAway = (fp) => ({ x: !fp ? '' : fp.x < 40 ? 'right' : fp.x > 60 ? 'left' : '', y: fp && fp.y > 60 ? 'top' : '' });
/** Put a cover opening's words away from its focal point (attributes, so the page without JavaScript has it too). */
export function coverWords(el, fp) {
  const w = wordsAway(fp);
  if (w.x) el.dataset.wordsX = w.x; else delete el.dataset.wordsX;
  if (w.y) el.dataset.wordsY = w.y; else delete el.dataset.wordsY;
}

/**
 * Build one section. Returns immediately; the component mounts when its module has loaded.
 * opts.posterFirst (exported sites, D-037): a hero with a poster shows that image first and loads
 * its 3D view when it is near the viewport and the browser is idle, or on request under reduced
 * motion / Save-Data; a story mounts when it comes within a screen and a half of the viewport.
 * opts.preview (the composer, D-041): a contact form says where it would send instead of sending.
 * @returns {{el:HTMLElement, ready:Promise<void>, destroy:()=>void, handle:()=>Object|null}}
 */
export function renderSection(sec, lang, opts = {}) {
  const def = SECTION_TYPES[sec.type];
  const el = h('section', { class: `cx-sec cx-sec--${sec.type}`, 'data-type': sec.type, 'data-uid': sec.uid || '' });
  if (!def) { el.append(h('p', {}, `Unknown section type: ${sec.type}`)); return { el, ready: Promise.resolve(), destroy() {}, handle: () => null }; }
  sectionLook(el, sec, opts);
  const ui = PAGE_UI[lang === 'he' ? 'he' : 'en'];
  const c = copyOf(sec, lang, opts.business);
  const inner = h('div', { class: 'cx-inner' });
  el.append(inner);
  const head = (cls = 'cx-head') => {
    const box = h('div', { class: cls });
    if (c.eyebrow) box.append(h('span', { class: 'cx-eyebrow' }, txt(c.eyebrow)));
    if (c.heading) box.append(h(isHero(sec) ? 'h1' : 'h2', { class: 'cx-h' }, txt(c.heading)));
    if (c.body) box.append(h('p', { class: 'cx-body' }, txt(c.body)));
    return box.childNodes.length ? box : null;
  };
  // An image from a section's copy (D-049): sized (nothing moves when it loads), lazy, with an 800 px copy
  // for phones. The composer shows the stored file. The static copy keeps the addresses in data-static-*
  // (renderStatic() renames them), so building it does not request files that exist only in the export.
  // `first` (D-051): the page's largest image, at the top: fetched at once and before other images.
  // Its focal point (D-061) is what the frame keeps in view where it crops the photo (site.css).
  const picture = (value, alt, sizes, { first = false } = {}) => {
    const ref = imageRef(value); if (!ref) return null;
    // The client page (D-065) has the site but not its photos: each is a stand-in in the photo's own frame,
    // which says what the photo shows. Nothing is requested.
    if (opts.client) return h('div', { class: 'cx-img cx-img-standin', role: 'img', 'aria-label': alt ? `${ui.photo}: ${alt}` : ui.photo, style: `--cx-ratio:${ref.w} / ${ref.h}` }, h('span', {}, alt ? `${ui.photo}: ${alt}` : ui.photo));
    const f = imageFiles(ref), fp = focusOf(value);
    const img = h('img', { class: 'cx-img', alt: alt || '', width: String(ref.w), height: String(ref.h), ...(first ? { fetchpriority: 'high' } : { loading: 'lazy' }), decoding: 'async', sizes,
      style: fp ? `--cx-focus:${fp.x}% ${fp.y}%` : false });
    if (opts.preview) {
      img.dataset.img = ref.id;
      if (typeof opts.imageUrls === 'function') {
        opts.imageUrls(ref).then((u) => {
          if (u) { img.srcset = u.srcset; img.src = u.src; }
          else img.replaceWith(h('div', { class: 'cx-img-missing', role: 'img', 'aria-label': alt || '', 'data-img': ref.id }, ui.imgMissing));
        });
      }
    } else if (opts.static) { img.setAttribute('data-static-srcset', f.srcset); img.setAttribute('data-static-src', f.full); }
    else { img.srcset = f.srcset; img.src = f.full; }
    return img;
  };
  // handle: the mounted component; onMounted: run after it mounts (the configurator re-applies a choice made while it loaded).
  let slot = null, headEl = null, handle = null, onMounted = null, phone = null, phoneKey = '';
  const phoneChoicesKey = isDeviceType(sec.type) ? JSON.stringify(phoneChoices(sec.params, sec.type)) : '';
  const shotsOf = (copy) => phoneScreens(copy).filter((s) => imageRef(s.image));
  const keyOf = (copy) => JSON.stringify([shotsOf(copy).map((x) => imageRef(x.image)), phoneScreens(copy).length]);
  switch (sec.type) {
    case 'header': {
      inner.append(h('b', { class: 'cx-brand' }, txt(c.brand)), c.note ? h('span', { class: 'cx-note' }, txt(c.note)) : '');
      // The site's pages (D-040): a list of links, the current one marked for assistive technology.
      if (Array.isArray(opts.nav) && opts.nav.length > 1) {
        inner.append(h('nav', { class: 'cx-nav', 'aria-label': ui.nav }, h('ul', {}, ...opts.nav.map((it) => h('li', {},
          h('a', { href: it.href, 'data-page': it.page, 'aria-current': it.current ? 'page' : false }, txt(it.name && (it.name[lang] || it.name.en))))))));
      }
      if (opts.headerExtra) inner.append(h('span', { class: 'cx-headlinks' }, ...opts.headerExtra));
      if (opts.langSwitch) inner.append(opts.langSwitch);
      break;
    }
    case 'features': {
      const hd = head(); if (hd) inner.append(hd);
      const items = Array.isArray(c.items) ? c.items : [];
      inner.append(h('ul', { class: 'cx-features' }, ...items.slice(0, 6).map((it, i) => h('li', {}, h('span', { class: 'cx-num' }, String(i + 1).padStart(2, '0')), h('h3', {}, txt(it && it.title)), h('p', {}, txt(it && it.body))))));
      break;
    }
    case 'footer': {
      inner.append(h('p', {}, txt(c.text)));
      if (opts.footerExtra) inner.append(h('p', { class: 'cx-footlinks' }, ...opts.footerExtra));
      break;
    }
    case 'specs': {
      const hd = head(); if (hd) inner.append(hd);
      const rows = (Array.isArray(c.rows) ? c.rows : []).slice(0, 24).filter((r) => r && (r.label || r.value));
      if (rows.length) inner.append(h('dl', { class: 'cx-specs' }, ...rows.flatMap((r) => [h('dt', {}, txt(r.label)), h('dd', {}, txt(String(r.value ?? '')))])));
      if (c.note) inner.append(h('p', { class: 'cx-specs__note' }, txt(c.note)));
      break;
    }
    case 'quote': {
      inner.append(h('figure', { class: 'cx-quote' }, h('blockquote', {}, h('p', {}, txt(c.text))), c.cite ? h('figcaption', {}, txt(c.cite)) : ''));
      break;
    }
    case 'faq': {
      // Expandable questions and answers (v0.21, D-064): native <details>/<summary>, works with no JS.
      const hd = head(); if (hd) inner.append(hd);
      const items = (Array.isArray(c.items) ? c.items : []).slice(0, 20).filter((it) => it && (txt(it.q).trim() || txt(it.a).trim()));
      if (items.length) {
        inner.append(h('div', { class: 'cx-faq' }, ...items.map((it) => {
          const paras = txt(it.a).split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean).slice(0, 20);
          return h('details', { class: 'cx-faq__item' },
            h('summary', { class: 'cx-faq__q' }, h('span', {}, txt(it.q).trim()), h('span', { class: 'cx-faq__icon', 'aria-hidden': 'true' })),
            h('div', { class: 'cx-faq__a' }, ...paras.map((p) => h('p', {}, p))));
        })));
      }
      break;
    }
    case 'heroimage': {
      // The opening with a photo (D-051): the page's h1, an optional button, and the photo beside the text
      // or across the section. On "cover" the text sits on a panel of 62% black: white text there stays
      // above 6:1 even over a white photo, so it is readable over any picture.
      const layout = c.layout === 'cover' ? 'cover' : 'split';
      const img = picture(c.image, txt(c.alt), layout === 'cover' ? '100vw' : '(min-width: 860px) 55vw, 100vw', { first: true });
      const hd = head('cx-head cx-hero__text');
      const href = txt(c.href).trim(), label = txt(c.button).trim();
      // The page's main action: the solid accent button, whose text colour is worked out against the accent.
      const btn = label && href && LINK_RE.test(href) ? h('p', { class: 'cx-hero__actions' }, h('a', { class: 'cx-contact__btn cx-contact__btn--wa cx-hero__btn', href }, label)) : null;
      const text = hd || (btn ? h('div', { class: 'cx-head cx-hero__text' }) : null);
      if (text && btn) text.append(btn);
      const media = img || opts.preview ? h('div', { class: 'cx-hero__media' }, img || h('div', { class: 'cx-img-empty' }, ui.imgEmpty)) : null;
      const hero = h('div', { class: `cx-hero cx-hero--${layout}${img ? '' : ' cx-hero--nophoto'}` }, ...(text ? [text] : []), ...(media ? [media] : []));
      // On "cover" the words keep away from the photo's focal point (D-061), so they do not hide what it is for.
      if (layout === 'cover' && img) coverWords(hero, focusOf(c.image));
      inner.append(hero);
      break;
    }
    case 'image': {
      // A photo (D-049), wide under the text or beside it. An exported page shows no empty figure.
      // Clicking the photo opens the full-screen lightbox (v0.21, D-063) when JS runs; static HTML stays plain.
      // So does the client page (D-065): it has a stand-in, and no photo to show.
      const layout = ['wide', 'start', 'end'].includes(c.layout) ? c.layout : 'wide';
      const alt = txt(c.alt), cap = txt(c.caption).trim();
      const img = picture(c.image, alt, layout === 'wide' ? '(min-width: 1180px) 1100px, 100vw' : '(min-width: 860px) 50vw, 100vw');
      let pic = null;
      if (img) {
        if (opts.static || opts.client) pic = h('div', { class: 'cx-pic' }, img);
        else {
          const desc = alt.trim() || cap;
          const btn = h('button', { type: 'button', class: 'cx-pic cx-pic__btn', 'aria-label': desc ? `${ui.viewPhoto}: ${desc}` : ui.viewPhoto }, img);
          btn.addEventListener('click', () => {
            const src = img.isConnected ? (img.getAttribute('src') || img.currentSrc) : '';
            if (!src) return;
            const reduced = !!el.closest('.reduced') || document.documentElement.classList.contains('reduced');
            openLightbox([{ src, alt, caption: cap, trigger: btn }], 0, { lang, dir: lang === 'he' ? 'rtl' : 'ltr', trigger: btn, reduced });
          });
          pic = btn;
        }
      }
      // The frame clips the photo where it drifts (lively motion, D-056).
      const fig = img || opts.preview ? h('figure', { class: 'cx-figure' }, pic || h('div', { class: 'cx-img-empty' }, ui.imgEmpty), cap ? h('figcaption', {}, cap) : '') : null;
      const hd = head();
      if (layout === 'wide') { if (hd) inner.append(hd); if (fig) inner.append(fig); }
      else inner.append(h('div', { class: `cx-split cx-split--${layout}` }, h('div', { class: 'cx-split__text' }, ...(hd ? [hd] : [])), ...(fig ? [fig] : [])));
      break;
    }
    case 'gallery': {
      const hd = head(); if (hd) inner.append(hd);
      const ul = h('ul', { class: 'cx-gallery' });
      const entries = [];
      for (const it of (Array.isArray(c.items) ? c.items : []).slice(0, 12)) {
        const alt = txt(it && it.alt), cap = txt(it && it.caption).trim();
        const img = picture(it && it.image, alt, '(min-width: 860px) 33vw, 50vw');
        if (!img && !opts.preview) continue;
        let pic = null;
        if (img) {
          if (opts.static || opts.client) pic = h('div', { class: 'cx-pic' }, img);
          else {
            const desc = alt.trim() || cap;
            const btn = h('button', { type: 'button', class: 'cx-pic cx-pic__btn', 'aria-label': desc ? `${ui.viewPhoto}: ${desc}` : ui.viewPhoto }, img);
            const entry = { img, alt, caption: cap, trigger: btn };
            entries.push(entry);
            btn.addEventListener('click', () => {
              const ready = entries.map((e) => ({ src: e.img.isConnected ? (e.img.getAttribute('src') || e.img.currentSrc) : '', alt: e.alt, caption: e.caption, trigger: e.trigger })).filter((e) => e.src);
              const idx = ready.findIndex((e) => e.trigger === btn);
              if (idx < 0) return;
              const reduced = !!el.closest('.reduced') || document.documentElement.classList.contains('reduced');
              openLightbox(ready, idx, { lang, dir: lang === 'he' ? 'rtl' : 'ltr', trigger: btn, reduced });
            });
            pic = btn;
          }
        }
        ul.append(h('li', {}, h('figure', { class: 'cx-figure' }, pic || h('div', { class: 'cx-img-empty' }, ui.imgEmpty), cap ? h('figcaption', {}, cap) : '')));
      }
      if (ul.childNodes.length) inner.append(ul);
      break;
    }
    case 'text': {
      if (c.heading) inner.append(h('div', { class: 'cx-head' }, h('h2', { class: 'cx-h' }, txt(c.heading))));
      const paras = txt(c.body).split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean).slice(0, 40);
      if (paras.length) inner.append(h('div', { class: 'cx-prose' }, ...paras.map((p) => h('p', {}, p))));
      break;
    }
    case 'access': {
      // Regulation 35E: what was made accessible, who to contact and how. Phone and email stay
      // left-to-right inside a Hebrew page.
      el.id = STATEMENT_ID;
      inner.append(h('h2', { class: 'cx-h' }, txt(c.heading) || ui.statement));
      if (c.updated) inner.append(h('p', { class: 'cx-access__updated' }, `${ui.updated} `, h('span', { dir: 'auto' }, txt(c.updated))));
      if (c.body) inner.append(h('p', { class: 'cx-body' }, txt(c.body)));
      const adj = (Array.isArray(c.adjustments) ? c.adjustments : []).map((s) => String(s ?? '').trim()).filter(Boolean).slice(0, 30);
      if (adj.length) inner.append(h('h3', {}, ui.adjustments), h('ul', { class: 'cx-access__list' }, ...adj.map((s) => h('li', {}, s))));
      if (txt(c.limitations).trim()) inner.append(h('h3', {}, ui.limitations), h('p', {}, txt(c.limitations)));
      if (txt(c.arrangements).trim()) inner.append(h('h3', {}, ui.arrangements), h('p', {}, txt(c.arrangements)));
      const contact = [];
      if (txt(c.contactName).trim()) contact.push(h('li', {}, txt(c.contactName)));
      const phone = txt(c.contactPhone).trim(), tel = telDigits(phone);
      if (phone) contact.push(h('li', {}, `${ui.phone} `, tel ? h('a', { href: `tel:${tel}`, dir: 'ltr' }, phone) : h('span', { dir: 'ltr' }, phone)));
      const email = txt(c.contactEmail).trim();
      if (email) contact.push(h('li', {}, `${ui.email} `, EMAIL_RE.test(email) ? h('a', { href: `mailto:${email}`, dir: 'ltr' }, email) : h('span', { dir: 'ltr' }, email)));
      if (txt(c.coordinator).trim()) contact.push(h('li', {}, `${ui.coordinator} `, txt(c.coordinator)));
      if (contact.length || txt(c.response).trim()) {
        inner.append(h('h3', {}, ui.contact));
        if (txt(c.response).trim()) inner.append(h('p', {}, txt(c.response)));
        if (contact.length) inner.append(h('ul', { class: 'cx-access__contact' }, ...contact));
      }
      break;
    }
    case 'contact': {
      // Large tap targets; numbers and addresses stay left-to-right inside Hebrew. A value that is not
      // a usable number or address (the samples) is shown as text, not as a link.
      if (!el.id) el.id = 'contact';
      const hd = head(); if (hd) inner.append(hd);
      const item = (cls, label, value, href) => h('li', {}, href ? h('a', { class: `cx-contact__btn ${cls}`, href }, h('span', {}, label), ' ', h('span', { dir: 'ltr' }, value)) : h('span', { class: `cx-contact__btn is-text ${cls}` }, h('span', {}, label), ' ', h('span', { dir: 'ltr' }, value)));
      const acts = [];
      const waRaw = txt(c.whatsapp).trim(), wa = waNumber(waRaw), msg = txt(c.whatsappText).trim();
      if (waRaw) acts.push(item('cx-contact__btn--wa', ui.whatsapp, waRaw, wa ? `https://wa.me/${wa}${msg ? `?text=${encodeURIComponent(msg)}` : ''}` : null));
      const phone = txt(c.phone).trim(), tel = telDigits(phone);
      if (phone) acts.push(item('', ui.call, phone, tel ? `tel:${tel}` : null));
      const mail = txt(c.email).trim();
      if (mail) acts.push(item('', ui.mail, mail, EMAIL_RE.test(mail) ? `mailto:${mail}` : null));
      if (acts.length) inner.append(h('ul', { class: 'cx-contact__actions' }, ...acts));
      const addr = txt(c.address).trim();
      if (addr) {
        const q = encodeURIComponent(addr);
        inner.append(h('h3', {}, ui.address), h('p', { class: 'cx-contact__addr' }, addr),
          h('p', { class: 'cx-contact__nav' }, `${ui.directions} `, h('a', { href: `https://www.google.com/maps/search/?api=1&query=${q}` }, 'Google Maps'), ' · ', h('a', { href: `https://waze.com/ul?q=${q}&navigate=yes` }, 'Waze')));
      }
      const hours = txt(c.hours).split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 14);
      if (hours.length) inner.append(h('h3', {}, ui.hours), h('ul', { class: 'cx-contact__hours' }, ...hours.map((s) => h('li', {}, s))));
      break;
    }
    case 'form': {
      // A contact form with no server (D-041). Errors are named in text, listed in a summary that takes
      // focus and tied to their fields; the privacy notice (section 11) sits next to the button. An
      // exported page shows no form that cannot send; the composer shows it with a note.
      if (!el.id) el.id = 'form';
      const hd = head(); if (hd) inner.append(hd);
      const tg = formTarget(c);
      const live = tg.kind === 'whatsapp' || tg.kind === 'email' || tg.kind === 'service';
      if (!live && !opts.preview) break;
      const fid = (n) => `${sec.uid || 'form'}-${n}`;
      const msgName = tg.kind === 'whatsapp' ? 'text' : 'message';
      const errEls = new Map();
      const field = (name, label, ctrl, req) => {
        const err = h('p', { id: `${fid(name)}-err`, class: 'cx-form__err', hidden: true });
        errEls.set(name, err);
        ctrl.id = fid(name); ctrl.name = name; ctrl.setAttribute('aria-describedby', err.id); if (req) ctrl.required = true;
        return h('div', { class: 'cx-form__field' }, h('label', { for: ctrl.id }, `${label} `, h('span', { class: 'cx-form__req' }, req ? ui.required : ui.optional)), ctrl, err);
      };
      const fields = [
        field('name', ui.fName, h('input', { type: 'text', autocomplete: 'name', maxlength: '100' }), true),
        field('phone', ui.fPhone, h('input', { type: 'tel', autocomplete: 'tel', inputmode: 'tel', dir: 'ltr', maxlength: '30' }), true),
        ...(tg.kind === 'service' ? [field('email', ui.fEmail, h('input', { type: 'email', autocomplete: 'email', dir: 'ltr', maxlength: '120' }), false)] : []),
        field(msgName, ui.fMessage, h('textarea', { rows: '5', maxlength: '1000' }), true),
      ];
      const summary = h('div', { class: 'cx-form__errors', role: 'alert', tabindex: '-1', hidden: true });
      const status = h('p', { class: 'cx-form__status', role: 'status', 'aria-live': 'polite' });
      const btn = h('button', { type: 'submit', class: 'cx-contact__btn cx-contact__btn--wa' }, txt(c.button).trim() || (tg.kind === 'whatsapp' ? ui.sendWa : tg.kind === 'email' ? ui.sendMail : ui.send));
      const privacy = txt(c.privacy).trim(), privLink = txt(c.privacyLink).trim();
      const notice = h('p', { class: 'cx-form__privacy' });
      if (privacy) notice.append(privacy);
      if (SAFE_LINK_RE.test(privLink)) notice.append(privacy ? ' ' : '', h('a', { href: privLink }, ui.privacyLink));
      // A field people do not see: a bot that fills it in is dropped (service forms only).
      const hp = tg.kind === 'service' ? h('div', { class: 'cx-hp', 'aria-hidden': 'true' }, h('label', { for: fid('website') }, ui.hp), h('input', { id: fid('website'), name: 'website', type: 'text', tabindex: '-1', autocomplete: 'off' })) : '';
      // Without JavaScript the form still goes somewhere: wa.me reads ?text=, a service takes a normal POST.
      const action = tg.kind === 'whatsapp' ? { action: `https://wa.me/${tg.number}`, method: 'get' } : tg.kind === 'email' ? { action: `mailto:${tg.email}`, method: 'post', enctype: 'text/plain' } : tg.kind === 'service' ? { action: tg.url, method: 'post' } : {};
      const form = h('form', { class: 'cx-form', 'data-send': tg.kind, ...action }, summary, ...fields, hp, notice.childNodes.length ? notice : '', h('div', { class: 'cx-form__actions' }, btn), status);
      if (!live) form.prepend(h('p', { class: 'cx-form__notset' }, ui.notSet));
      inner.append(form);
      if (opts.static || !live) break; // the static copy keeps the browser's own check of required fields
      form.noValidate = true;
      const val = (n) => { const x = form.elements.namedItem(n); return x && 'value' in x ? String(x.value).trim() : ''; };
      const rules = {
        name: () => (val('name') ? '' : ui.errName),
        phone: () => (telDigits(val('phone')) ? '' : ui.errPhone),
        email: () => (!val('email') || EMAIL_RE.test(val('email')) ? '' : ui.errEmail),
        [msgName]: () => (val(msgName) ? '' : ui.errMessage),
      };
      const setErr = (n, msg) => {
        const x = form.elements.namedItem(n), e = errEls.get(n); if (!x || !e) return;
        if (msg) { x.setAttribute('aria-invalid', 'true'); e.textContent = msg; e.hidden = false; } else { x.removeAttribute('aria-invalid'); e.textContent = ''; e.hidden = true; }
      };
      // A corrected field loses its error as the visitor types.
      form.addEventListener('input', (ev) => { const n = ev.target && ev.target.name; if (rules[n] && ev.target.getAttribute('aria-invalid') === 'true') setErr(n, rules[n]()); });
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const errs = Object.keys(rules).filter((n) => errEls.has(n)).map((n) => [n, rules[n]()]).filter(([, m]) => m);
        for (const n of errEls.keys()) setErr(n, (errs.find(([k]) => k === n) || [])[1] || '');
        if (errs.length) {
          summary.replaceChildren(h('p', {}, ui.errHead), h('ul', {}, ...errs.map(([n, m]) => {
            const a = h('a', { href: `#${fid(n)}` }, m);
            a.addEventListener('click', (e2) => { e2.preventDefault(); e2.stopPropagation(); const x = form.elements.namedItem(n); if (x) x.focus(); });
            return h('li', {}, a);
          })));
          summary.hidden = false; status.textContent = ''; summary.focus();
          return;
        }
        summary.hidden = true; summary.replaceChildren();
        if (val('website')) { form.reset(); status.textContent = ui.sent; return; }
        const lines = [ui.intro, `${ui.fName}: ${val('name')}`, `${ui.fPhone}: ${val('phone')}`, ...(val('email') ? [`${ui.fEmail}: ${val('email')}`] : []), '', val(msgName)];
        let url = '';
        if (tg.kind === 'whatsapp') url = `https://wa.me/${tg.number}?text=${encodeURIComponent(lines.join('\n'))}`;
        else if (tg.kind === 'email') url = `mailto:${tg.email}?subject=${encodeURIComponent(`${ui.intro}: ${val('name')}`)}&body=${encodeURIComponent(lines.join('\r\n'))}`;
        if (url) {
          form.dataset.lastUrl = url;
          if (opts.preview || opts.client) { status.textContent = `${opts.client ? ui.reviewOpen : ui.previewOpen} ${tg.kind === 'whatsapp' ? ui.whatsapp : ui.mail}.`; return; }
          window.location.href = url;
          return;
        }
        form.dataset.lastUrl = tg.url;
        if (opts.preview || opts.client) { status.textContent = `${opts.client ? ui.reviewPost : ui.previewPost} ${tg.host}.`; return; }
        const data = new FormData(form); data.delete('website');
        btn.disabled = true; status.textContent = ui.sending; delete form.dataset.sent;
        fetch(tg.url, { method: 'POST', body: data, headers: { Accept: 'application/json' } })
          .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); form.reset(); status.textContent = ui.sent; form.dataset.sent = 'true'; })
          .catch(() => { status.textContent = ui.failed; form.dataset.sent = 'false'; })
          .finally(() => { btn.disabled = false; });
      });
      break;
    }
    case 'configurator': {
      // A product in 3D with a choice of finishes (D-042). The options are a radio group with names and
      // swatches (never colour alone). A choice recolours the view, updates its description, is
      // announced, and goes into the WhatsApp message. Without JavaScript: the list and the first option.
      if (!el.id) el.id = 'configure';
      const hd = head(); if (hd) inner.append(hd);
      const options = finishOptions(c, sec.params, lang), own = !!modelOf(sec);
      const product = txt(c.product).trim() || txt(c.heading).trim() || '3D';
      const wa = waNumber(c.whatsapp);
      const baseMaterial = (sec.params && sec.params.material) || undefined;
      // The static copy has no 3D, so its empty view box is hidden. The live box must keep its size even while
      // empty: the exported page mounts the 3D view when this box comes near the screen.
      slot = h('div', { class: 'cx-slot cx-config__view', 'data-static': !!opts.static });
      const group = `${sec.uid || 'cfg'}-opt`;
      const fs = h('fieldset', { class: 'cx-config__options' }, h('legend', {}, txt(c.optionsLabel).trim() || ui.cfgLegend));
      options.forEach((o, i) => {
        const id = `${group}-${i}`;
        fs.append(h('div', { class: 'cx-config__opt' }, h('input', { type: 'radio', name: group, id, value: String(i), checked: i === 0 }),
          h('label', { for: id }, h('span', { class: 'cx-config__swatch', 'aria-hidden': 'true', style: o.color ? `background:${o.color}` : false, 'data-original': !!o.original }), o.label)));
      });
      const chosen = h('p', { class: 'cx-config__chosen', 'aria-live': 'polite' });
      const ask = wa ? h('a', { class: 'cx-contact__btn cx-contact__btn--wa' }, txt(c.askLabel).trim() || ui.cfgAsk) : null;
      inner.append(h('div', { class: 'cx-config' }, slot, h('div', { class: 'cx-config__panel' }, ...(options.length ? [fs] : []), chosen, ...(ask ? [ask] : []))));
      let current = 0;
      const show = (i) => {
        const o = options[i]; if (!o) return;
        current = i;
        chosen.textContent = `${ui.cfgChosen}: ${o.label}`;
        if (ask) ask.href = `https://wa.me/${wa}?text=${encodeURIComponent((txt(c.askText).trim() || ui.cfgText).replace(/\{product\}/g, product).replace(/\{option\}/g, o.label))}`;
        // setLook first: the lightweight renderer is remounted, and its new canvas needs the new description too.
        if (handle && typeof handle.setLook === 'function') handle.setLook({ material: own ? o.material : o.material || baseMaterial, color: o.color });
        slot.querySelectorAll('canvas[aria-label], [role="img"][aria-label]').forEach((n) => n.setAttribute('aria-label', `${product}: ${o.label}`));
      };
      show(0);
      onMounted = () => { if (current || own) show(current); };
      fs.addEventListener('change', (e) => { if (e.target && e.target.name === group) show(Number(e.target.value)); });
      break;
    }
    case 'phone': case 'laptop': {
      const hero = isHero(sec), shots = shotsOf(c), wide = sec.type === 'laptop';
      phoneKey = keyOf(c);
      const words = () => {
        const href = txt(c.href).trim(), label = txt(c.button).trim(), hd = head();
        return [...(hd ? [hd] : []), ...(label && href && LINK_RE.test(href) ? [h('p', { class: 'cx-hero__actions' }, h('a', { class: 'cx-contact__btn cx-contact__btn--wa cx-hero__btn', href }, label))] : [])];
      };
      phone = phoneSection(el, {
        lang, hero, device: sec.type, choices: phoneChoices(sec.params, sec.type), opts, words, heading: () => txt(c.heading).trim(),
        blanks: !shots.length || shots.length < phoneScreens(c).length, empty: ui.imgEmpty,
        screens: shots.map((s, i) => {
          const ref = imageRef(s.image), f = imageFiles(ref);
          const img = picture(s.image, s.alt, wide ? '(min-width: 960px) 900px, 100vw' : '360px', { first: hero && i === 0 });
          // The 800 px copy is plenty for a phone's screen; a laptop's takes the full size.
          const url = () => (opts.client ? Promise.resolve('') : opts.preview ? (typeof opts.imageUrls === 'function' ? opts.imageUrls(ref).then((u) => (u ? (wide ? u.src : u.small || u.src) : '')) : Promise.resolve('')) : Promise.resolve(wide ? f.full : f.small || f.full));
          return { alt: s.alt, caption: s.caption, img, url };
        }),
      });
      inner.append(phone.el);
      slot = phone.el.querySelector('.cx-phone__view');
      break;
    }
    case 'statement': {
      slot = h('div', { class: 'cx-slot' }); inner.append(slot);
      if (c.body) inner.append(h('p', { class: 'cx-body' }, txt(c.body)));
      break;
    }
    case 'story': {
      if (c.heading) inner.append(h('div', { class: 'cx-head' }, h('h2', { class: 'cx-h' }, txt(c.heading))));
      slot = h('div', { class: 'cx-slot' }); el.append(slot); // full-bleed, outside .cx-inner
      break;
    }
    default: {
      const hd = head(); if (hd) inner.append(hd); headEl = hd;
      slot = h('div', { class: 'cx-slot' }); inner.append(slot);
    }
  }
  let dead = false, io = null, mo = null, idleT = null;
  let params = def.component ? def.toParams(c, sec.params || {}, lang) : null;
  // The client page has no files of the site, so a model of its own is a stand-in there (D-076).
  const modelAway = !!opts.client && !!modelOf(sec);
  const modelKey = (s) => `${modelOf(s)}|${!!(s.params && s.params.modelOriginal)}`, shownModel = modelKey(sec);
  // In the composer a call-to-action does not leave the page: it hands its link to the composer (D-043).
  // The client page (D-065) takes it the same way, to show another page of the site there.
  if ((opts.preview || opts.client) && sec.type === 'cta' && params && typeof params.onActivate === 'function') {
    const href = txt(c.href).trim();
    params.onActivate = () => { if (href && LINK_RE.test(href)) el.dispatchEvent(new CustomEvent('cx-preview-link', { bubbles: true, detail: { href } })); };
  }
  let resolveReady;
  const ready = new Promise((r) => { resolveReady = r; });
  function load(target) {
    return (LOADERS[def.component] ? LOADERS[def.component]() : Promise.reject(new Error('no loader')))
      .then((mod) => { if (dead) return; handle = mod.mount(target, params); if (onMounted) onMounted(); })
      .catch((e) => { if (!dead) { console.error(`composer: ${sec.type} failed`, e); target.textContent = `${def.label} could not load.`; } })
      .finally(() => resolveReady());
  }
  const poster = (opts.posterFirst || opts.static) && sec.type === 'hero3d' && sec.poster && typeof sec.poster.src === 'string' ? sec.poster : null;
  // In the static copy the address goes into data-static-src: an <img> with a src starts loading even
  // while detached, and the poster only exists inside the exported folder. renderStatic() renames it.
  const posterImg = () => h('img', { class: 'cx-poster__img', [opts.static ? 'data-static-src' : 'src']: poster.src, alt: params.label || '', width: String(poster.w || ''), height: String(poster.h || ''), fetchpriority: 'high', decoding: 'async' });
  if (phone) {
    // The flat phone is there at once; the 3D phone is fetched when the section comes near (D-069).
    const start = () => phone.first().then((first) => {
      if (dead) return;
      if (!first.ok) { phone.failed(); return; }
      return LOADERS.device3d().then((mod) => {
        if (dead) return;
        handle = mod.mount(phone.mount, { ...params, screen: first.screen, label: first.label, autoRotate: params.autoRotate && opts.motion !== 'off', ...(params.open ? { open: opts.motion !== 'off' } : {}) });
        phone.attach(handle);
      }).catch((e) => { if (!dead) { console.warn('composer: the 3D phone could not load', e); phone.failed(); } });
    });
    if (!phone.canMount) resolveReady();
    else if (!opts.posterFirst) start().finally(() => resolveReady());
    else {
      resolveReady();
      if (prefersStill()) phone.offer(start);
      else if (typeof IntersectionObserver === 'function') {
        slot.dataset.deferred = 'true';
        io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); io = null; idleT = idle(() => { if (dead) return; delete slot.dataset.deferred; start(); }); } }, { rootMargin: isHero(sec) ? '200px' : '100% 0px' });
        io.observe(slot);
      } else start();
    }
  } else if (opts.static && def.component) {
    // Export-time HTML (D-038): the page without scripts, for search engines, link previews and
    // readers without JavaScript. The page script replaces it with the interactive page.
    const list = (items, map) => h('ul', { class: 'cx-static-list' }, ...items.map((x) => h('li', {}, ...map(x))));
    if (sec.type === 'hero3d' && poster) { slot.classList.add('cx-slot--poster'); slot.append(h('div', { class: 'cx-mount' }), h('div', { class: 'cx-poster' }, posterImg())); }
    else if (sec.type === 'statement') slot.append(h('h2', { class: 'cx-h' }, txt(c.text)));
    else if (sec.type === 'story' && Array.isArray(c.chapters) && c.chapters.length) slot.append(h('ol', { class: 'cx-static-list cx-inner' }, ...c.chapters.map((x) => h('li', {}, h('h3', {}, txt(x && x.title)), h('p', {}, txt(x && x.body))))));
    else if (sec.type === 'counter' && Array.isArray(c.items)) { slot.append(list(c.items.slice(0, 6), (x) => [h('b', {}, `${txt(x && x.prefix)}${x && x.value != null ? x.value : ''}${txt(x && x.suffix)}`), ' ', txt(x && x.label)])); if (c.note) slot.append(h('p', { class: 'cx-body' }, txt(c.note))); }
    else if (sec.type === 'marquee' && Array.isArray(c.items)) slot.append(list(c.items, (x) => [String(x)]));
    else if (sec.type === 'cta') { const href = txt(c.href).trim(); if (href && LINK_RE.test(href)) slot.append(h('a', { class: 'cx-contact__btn cx-contact__btn--wa', href }, txt(c.button))); }
    resolveReady();
  } else if (!def.component) resolveReady();
  else if (modelAway) {
    slot.append(h('div', { class: 'cx-img cx-img-standin cx-model-standin', role: 'img', 'aria-label': `${ui.model}: ${params.label}` }, h('span', {}, `${ui.model}: ${params.label}`)));
    resolveReady();
  }
  else if (poster) {
    // The poster is a real <img> (an LCP candidate, unlike a canvas) in a box of the same size as the
    // 3D view, so nothing moves when the view takes over. The view replaces it after its first frame.
    slot.classList.add('cx-slot--poster');
    const mountEl = h('div', { class: 'cx-mount' });
    const img = posterImg();
    const fig = h('div', { class: 'cx-poster' }, img);
    slot.append(mountEl, fig);
    const live = () => { slot.dataset.poster = 'live'; img.alt = ''; fig.setAttribute('aria-hidden', 'true'); setTimeout(() => { if (!dead) fig.hidden = true; }, 700); };
    const start = () => {
      if (dead || slot.dataset.poster === 'loading' || slot.dataset.poster === 'live') return;
      slot.dataset.poster = 'loading';
      const btn = fig.querySelector('.cx-poster__go'); if (btn) btn.remove();
      load(mountEl).then(() => {
        if (dead) return;
        const check = () => {
          const eng = mountEl.dataset.engine;
          if (eng === 'error' || eng === 'still') { slot.dataset.poster = 'failed'; if (mo) { mo.disconnect(); mo = null; } }
          else if (eng === 'basic' || (eng === 'three' && Number(mountEl.dataset.feFrames || 0) >= 1)) { live(); if (mo) { mo.disconnect(); mo = null; } }
        };
        mo = new MutationObserver(check); mo.observe(mountEl, { attributes: true, attributeFilter: ['data-engine', 'data-fe-frames'] }); check();
      });
    };
    // Start the 3D only after the poster has loaded and been painted (two frames later): parsing
    // Three.js and compiling shaders before that delayed the poster's paint by seconds.
    const painted = new Promise((res) => {
      if (img.complete) res(); else { img.addEventListener('load', res, { once: true }); img.addEventListener('error', res, { once: true }); }
    }).then(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
    if (prefersStill()) {
      const btn = h('button', { type: 'button', class: 'cx-poster__go' }, ui.view3d);
      btn.addEventListener('click', start);
      fig.append(btn); slot.dataset.poster = 'still';
    } else if (typeof IntersectionObserver === 'function') {
      slot.dataset.poster = 'waiting';
      io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); io = null; painted.then(() => { if (!dead) idleT = idle(start); }); } }, { rootMargin: '200px' });
      io.observe(slot);
    } else painted.then(start);
  } else if (opts.posterFirst && (sec.type === 'story' || sec.type === 'configurator') && typeof IntersectionObserver === 'function') {
    // Below the fold: no WebGL context or lighting work during the first paint; it mounts when it
    // comes within a screen and a half of the viewport and the browser is idle.
    slot.dataset.deferred = 'true';
    io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); io = null; idleT = idle(() => { if (dead) return; delete slot.dataset.deferred; load(slot); }); } }, { rootMargin: '150% 0px' });
    io.observe(slot);
  } else load(slot);
  /**
   * Apply a copy edit without remounting the component when only the heading block (and the
   * component's accessible label) changed. Remounting a 3D section creates a new WebGL context,
   * which takes seconds on software GL, so typing a heading must not do it. Returns false when
   * the edit needs a full remount (any other component parameter changed).
   */
  function patchCopy(nextSec, nextLang) {
    if (dead || nextLang !== lang || !def.component || NO_PATCH.has(sec.type)) return false;
    const nc = copyOf(nextSec, nextLang, opts.business);
    // The configurator's panel is built from these fields, so a change to them needs a full render.
    if (sec.type === 'configurator' && modelKey(nextSec) !== shownModel) return false;
    if (sec.type === 'configurator' && ['options', 'optionsLabel', 'askLabel', 'askText', 'whatsapp', 'product'].some((k) => JSON.stringify(nc[k]) !== JSON.stringify(c[k]))) return false;
    const np = def.toParams(nc, nextSec.params || {}, nextLang);
    if (phone) {
      if (keyOf(nc) !== phoneKey || phoneChoicesKey !== JSON.stringify(phoneChoices(nextSec.params, sec.type))) return false;
      Object.assign(c, nc); for (const k of Object.keys(c)) if (!(k in nc)) delete c[k];
      phone.patch(shotsOf(c));
      return true;
    }
    if (Object.values(np).some((v) => typeof v === 'function')) return false;
    const strip = (o) => JSON.stringify({ ...o, label: undefined });
    if (strip(np) !== strip(params)) return false;
    Object.assign(c, nc); for (const k of Object.keys(c)) if (!(k in nc)) delete c[k];
    const hd = head();
    if (headEl && hd) headEl.replaceWith(hd); else if (headEl) headEl.remove(); else if (hd) inner.prepend(hd);
    headEl = hd;
    if (np.label !== params.label) slot.querySelectorAll('[aria-label]').forEach((n) => { if (n.getAttribute('aria-label') === params.label) n.setAttribute('aria-label', np.label); });
    params = np;
    return true;
  }
  return {
    el, ready, handle: () => handle, patchCopy,
    destroy() { dead = true; if (io) { io.disconnect(); io = null; } if (mo) { mo.disconnect(); mo = null; } cancelIdle(idleT); idleT = null; if (phone) phone.destroy(); if (handle) { handle.destroy(); handle = null; } el.remove(); },
  };
}

/** The main heading of a page that has no 3D hero (D-040): the page's name, as its h1. */
export function renderPageHead(name, lang) {
  const el = h('section', { class: 'cx-sec cx-sec--pagehead', 'data-type': 'pagehead', 'data-uid': '' },
    h('div', { class: 'cx-inner' }, h('h1', { class: 'cx-h' }, txt(name && (name[lang] || name.en)))));
  return { el, ready: Promise.resolve(), handle: () => null, patchCopy: () => false, destroy() { el.remove(); } };
}

/**
 * Render a whole site into root (sets lang/dir on root). Returns a controller.
 * opts.skipLink / opts.posterFirst are set by exported pages; when the site has an accessibility
 * statement, the header and footer link to it (regulation 35E: "in a prominent place").
 * @param {HTMLElement} root
 * @param {{sections:Object[], lang?:string, accent?:string, theme?:string, title?:Object, nav?:Object[], pageName?:Object, statementHref?:string}} site
 *   One page; pageView() in pages.js adds nav, pageName and statementHref for multi-page sites.
 * @param {{lang?:string, langSwitch?:boolean, setTitle?:boolean, skipLink?:boolean, posterFirst?:boolean, onLang?:(l:string)=>void,
 *   client?:boolean, onSection?:(part:Object, sec:Object, lang:string)=>void, onBuild?:(lang:string)=>void}} [opts]
 *   client (the client page, D-065): photos are stand-ins and forms do not send; onSection runs for each section
 *   as it is built, onBuild after each build (the first, and each change of language).
 */
export function renderSite(root, site, opts = {}) {
  let lang = opts.lang || site.lang || 'en';
  let parts = [], revealIo = null, settleT = 0, settleRaf = 0;
  const stopSettle = () => { clearTimeout(settleT); cancelAnimationFrame(settleRaf); settleT = 0; settleRaf = 0; };
  function build() {
    parts.forEach((p) => p.destroy()); parts = [];
    stopSettle();
    if (revealIo) { revealIo.disconnect(); revealIo = null; }
    delete root.dataset.reveal;
    root.replaceChildren();
    root.classList.add('cx-site');
    applyLook(root, site, lang);
    const ui = PAGE_UI[lang === 'he' ? 'he' : 'en'];
    let sw = null;
    if (opts.langSwitch && !opts.static && site.sections.some((s) => s.copy && s.copy.he && Object.keys(s.copy.he).length)) {
      sw = h('button', { type: 'button', class: 'cx-lang', lang: lang === 'he' ? 'en' : 'he' }, lang === 'he' ? 'English' : 'עברית');
      sw.addEventListener('click', () => { lang = lang === 'he' ? 'en' : 'he'; build(); if (opts.onLang) opts.onLang(lang); });
    }
    // On a multi-page site the statement may be on another page: site.statementHref points there (D-040).
    const hasStatement = site.sections.some((s) => s.type === 'access') || !!site.statementHref;
    const statementLink = () => h('a', { class: 'cx-a11y', href: site.statementHref || `#${STATEMENT_ID}` }, ui.statement);
    // A statement on a page of its own is already in the header's page list; the footer still links to it.
    const statementInNav = Array.isArray(site.nav) && site.nav.length > 1 && !!site.statementPage && site.statementPage !== 'home' && site.nav.some((n) => n.page === site.statementPage);
    const ph = site.pageName && !site.sections.some(isHero) ? renderPageHead(site.pageName, lang) : null;
    if (ph && !site.sections.some((s) => s.type === 'header')) { parts.push(ph); root.append(ph.el); }
    for (const sec of site.sections) {
      const extra = hasStatement && sec.type !== 'access' ? [statementLink()] : null;
      const part = renderSection(sec, lang, { business: site.business, nav: sec.type === 'header' ? site.nav : null, langSwitch: sec.type === 'header' ? sw : null, headerExtra: sec.type === 'header' && !statementInNav ? extra : null, footerExtra: sec.type === 'footer' ? extra : null, posterFirst: !!opts.posterFirst, static: !!opts.static, client: !!opts.client, motion: motionOf(site), theme: site.theme });
      parts.push(part); root.append(part.el);
      // The client page (D-065) adds its note button to each section here.
      if (opts.onSection) opts.onSection(part, sec, lang);
      if (ph && sec.type === 'header' && !parts.includes(ph)) { parts.push(ph); root.append(ph.el); }
    }
    syncProgress(root, site);
    if (opts.skipLink) {
      // WCAG 2.4.1: the first focusable element jumps past the header to the first content section.
      const first = parts.find((p) => p.el.dataset.type !== 'header');
      if (first) {
        if (!first.el.id) first.el.id = 'cx-content';
        first.el.tabIndex = -1;
        root.prepend(h('a', { class: 'cx-skip', href: `#${first.el.id}` }, ui.skip));
      }
    }
    const t = site.title && (site.title[lang] || site.title.en);
    if (t && opts.setTitle) document.title = t;
    // Exported pages (D-045, D-056): sections that start below the first screen enter once as they come
    // into view, each with its entrance (data-enter, from the site's motion and the section's choice).
    // Nothing on the first screen waits, nothing under reduced motion, nothing when the motion is off;
    // the header, the openings, the page heading and the 3D story (which choreographs its own scroll) never.
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (opts.posterFirst && !opts.static && !still && motionOf(site) !== 'off' && typeof IntersectionObserver === 'function') {
      const below = (p) => (p.el.dataset.enter || p.el.dataset.title) && !('revealItem' in p.el.dataset) && p.el.getBoundingClientRect().top > (window.innerHeight || 800);
      const wait = (p) => {
        if (!revealIo) {
          revealIo = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { revealIo.unobserve(e.target); enterNow(e.target); } }, { rootMargin: '0px 0px -8% 0px' });
          // Keyboard first: a link, button or field that takes focus in a section still waiting shows it at once.
          root.addEventListener('focusin', onFocusIn);
        }
        root.dataset.reveal = '';
        splitTitle(p.el); markPieces(p.el); p.el.dataset.revealItem = ''; revealIo.observe(p.el);
      };
      parts.filter(below).forEach(wait);
      // The page settles as components load and fonts arrive: a section that was on the first screen when the
      // page was built and is now below it waits too. It is out of sight then, so nothing flickers; only in
      // the first seconds, and only while the visitor has not scrolled, so nothing already seen is hidden.
      const built = parts, t0 = Date.now(), y0 = window.scrollY;
      const settle = () => {
        settleRaf = 0;
        if (built !== parts || Date.now() - t0 > SETTLE_MS || Math.abs(window.scrollY - y0) > 2) return;
        parts.filter(below).forEach(wait);
      };
      const soon = () => { if (!settleRaf && built === parts) settleRaf = requestAnimationFrame(settle); };
      for (const p of parts) p.ready.then(soon);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
      settleT = setTimeout(soon, 1200);
    }
    if (opts.onBuild) opts.onBuild(lang);
  }
  function onFocusIn(e) {
    const sec = e.target && e.target.closest && e.target.closest('[data-reveal-item]:not(.is-in)');
    if (sec && root.contains(sec)) { if (revealIo) revealIo.unobserve(sec); enterNow(sec, { instant: true }); }
  }
  build();
  return {
    get parts() { return parts; },
    get lang() { return lang; },
    ready: () => Promise.all(parts.map((p) => p.ready)),
    setLang(l) { lang = l; build(); },
    rebuild: build,
    destroy() { destroyLightbox(); stopSettle(); if (revealIo) { revealIo.disconnect(); revealIo = null; } root.removeEventListener('focusin', onFocusIn); parts.forEach((p) => p.destroy()); parts = []; root.replaceChildren(); },
  };
}

// ------------------------------------------------------------------ entrances (D-056)
// A section enters piece by piece: its heading block, then each card of a grid, each photo of a gallery,
// or the text and then the photo of a split. Containers whose children enter one after another:
const PIECE_GROUPS = '.cx-features, .cx-gallery, .cx-split, .cx-faq';
/**
 * Mark the pieces of a section, in order; the sixth and later share the sixth's delay. When the heading enters
 * on its own (data-title), the heading block's eyebrow, heading and text are pieces of their own.
 */
export function markPieces(el) {
  const inner = el.querySelector(':scope > .cx-inner') || el;
  const groups = el.dataset.title ? `${PIECE_GROUPS}, .cx-head` : PIECE_GROUPS;
  const pieces = [];
  for (const c of inner.children) { if (c.matches(groups)) pieces.push(...c.children); else pieces.push(c); }
  pieces.slice(0, 24).forEach((p, i) => { p.dataset.piece = ''; p.style.setProperty('--cx-i', String(Math.min(i, 6))); });
  return pieces;
}
/** The longest an entrance takes, with the slowest style and the last step: after it the pieces are let go. */
const ENTER_MS = 2200;
/** How long after the page is built a section pushed below the first screen (components, fonts) still starts waiting. */
const SETTLE_MS = 4000;
const enterTimers = new WeakMap();
/**
 * Play a section's entrance now (it must have data-enter or data-title and be marked with data-reveal-item).
 * `instant` shows it without moving (focus reached it first). The entrance's own transition is dropped when it
 * ends, so hover and focus effects run without its delays, and a split heading is whole again.
 */
export function enterNow(el, { instant = false } = {}) {
  clearTimeout(enterTimers.get(el));
  if (instant) { el.classList.add('is-in', 'is-entered'); unsplitTitle(el); return; }
  el.classList.add('is-in');
  enterTimers.set(el, setTimeout(() => { enterTimers.delete(el); el.classList.add('is-entered'); unsplitTitle(el); }, ENTER_MS));
}

// ------------------------------------------------------------------ headings that enter (D-059)
// Only while a section waits and enters: the heading's words (or letters, kept whole as graphemes, so a
// Hebrew letter keeps its points) are copied into spans that screen readers skip, beside the full text for them.
// The whole heading comes back when the entrance ends. The whole heading enters within about 0.8 s.
const TITLE_SPAN = { words: 800, letters: 800, mask: 700 }, TITLE_STEP = { words: 70, letters: 28, mask: 80 };
let graphemeSeg = null;
const graphemes = (s) => {
  if (!graphemeSeg && typeof Intl === 'object' && Intl.Segmenter) graphemeSeg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return graphemeSeg ? Array.from(graphemeSeg.segment(s), (g) => g.segment) : Array.from(s);
};
/** Split the heading of a section that will enter with data-title; nothing when it has none, or is split already. */
export function splitTitle(el) {
  const mode = el.dataset.title, head = mode && TITLE_STEP[mode] ? el.querySelector('.cx-h') : null;
  if (!head || head.dataset.split === mode) return;
  if (head.dataset.split) unsplitTitle(el); // split another way a moment ago (a choice made while it played)
  const text = head.textContent, words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return;
  const show = h('span', { class: 'cx-words', 'aria-hidden': 'true' });
  let n = 0;
  words.forEach((w, i) => {
    if (i) show.append(' ');
    const word = h('span', { class: 'cx-w' });
    if (mode === 'letters') for (const g of graphemes(w)) { const l = h('span', { class: 'cx-l' }, g); l.style.setProperty('--cx-k', String(n++)); word.append(l); }
    else { word.style.setProperty('--cx-k', String(n++)); word.append(mode === 'mask' ? h('span', { class: 'cx-wi' }, w) : w); }
    show.append(word);
  });
  head.style.setProperty('--cx-ks', `${Math.round(Math.min(TITLE_STEP[mode], TITLE_SPAN[mode] / Math.max(1, n - 1)))}ms`);
  head.dataset.split = mode;
  head.replaceChildren(h('span', { class: 'cx-heading-sr' }, text), show);
}
/** The heading whole again, with its text (or the text it was given meanwhile). */
export function unsplitTitle(el) {
  const head = el.querySelector('.cx-h[data-split]');
  if (!head) return;
  const sr = head.querySelector(':scope > .cx-heading-sr');
  head.replaceChildren(sr ? sr.textContent : head.textContent);
  delete head.dataset.split; head.style.removeProperty('--cx-ks');
}

/** The reading progress line (D-059): decorative, moved by CSS only, never when the site's motion is off. */
export function syncProgress(root, site) {
  const old = root.querySelector(':scope > .cx-progress');
  if (progressOf(site) && motionOf(site) !== 'off') { if (!old) root.prepend(h('div', { class: 'cx-progress', 'aria-hidden': 'true' })); }
  else if (old) old.remove();
}

/** The page as plain HTML, without scripts or components, for the exported index.html (D-038). */
export function renderStatic(site, lang) {
  const root = document.createElement('main');
  const ctl = renderSite(root, site, { lang, static: true, skipLink: true });
  const html = root.innerHTML.replace(/ data-static-src="/g, ' src="').replace(/ data-static-srcset="/g, ' srcset="');
  ctl.destroy();
  return html;
}
