// Quality check for composed pages (D-035). Automated accessibility checks mapped to the Israeli
// standard SI 5568 part 1 (2023 edition, level AA: WCAG 2.0 with national changes), the
// accessibility statement that regulation 35E requires, and content and loading checks.
//
// It runs on a rendered page (the composer preview) plus the site JSON. It is evidence for a
// review, not a certificate: automated checks cover only part of the standard, and every result
// lists the checks a person still has to do. Nothing here claims compliance.
import { parseColor, over, contrast } from './color.js';
import { SECTION_TYPES, filmOf, isDeviceType, isOwnFilm, phoneScreens } from './sections.js';
import { copyOf, waNumber, telDigits, isStarNumber, formTarget } from './render.js';
import { allSections, pagesOf } from './pages.js';
import { styleOf, STYLE_FONTS } from './styles.js';
import { refsIn, imageRef } from './imageref.js';
import { reviewSummary, MARK_INFO } from './review.js';
import { motionOf, progressOf, scrollOf } from './look.js';

const M = (en, he) => ({ en, he });
export const STANDARD = M('SI 5568 part 1 (2023 edition), level AA: WCAG 2.0 with the Israeli changes', 'ת״י 5568 חלק 1 (מהדורת 2023), רמה AA: WCAG 2.0 עם השינויים הישראליים');

// Page chrome and the keyword ticker are not content sections for 2.4.10.
const NO_HEADING_NEEDED = new Set(['header', 'footer', 'marquee']);
// Text drawn over 3D views or images: its background is a picture, so contrast is checked by eye.
const OVER_PICTURE = '.fe-studio3d__stage, .fe-studio3d__stillbox, .fe-story3d, .fe-compare, canvas, .cx-poster';
const INTERACTIVE = 'a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=link], [role=slider], [role=tab], [role=checkbox], [role=switch], [tabindex]:not([tabindex="-1"])';
const SAMPLE_RE = /\b(sample|placeholder|lorem ipsum|example)\b|לדוגמה|לדוגמא|להחלפה|ממלא/i;
const GENERIC_LINK_RE = /^(click here|here|read more|more|learn more|לחצו כאן|לחץ כאן|כאן|קראו עוד|קרא עוד|עוד|לפרטים)$/i;
const EMAIL_RE = /^[^\s@<>()"'?&]+@[^\s@<>()"'?&]+\.[a-z]{2,}$/i;
// A centred block longer than this (about three lines on a computer, five on a phone) is a long text (D-057).
const LONG_CENTRED = 200;

const uidOf = (n) => (n.closest('.cx-sec') ? n.closest('.cx-sec').dataset.uid || '' : '');
const ariaHidden = (n) => !!n.closest('[aria-hidden="true"]');
function shown(n) {
  if (!n || n.closest('[hidden]')) return false;
  const cs = getComputedStyle(n);
  return cs.display !== 'none' && cs.visibility !== 'hidden' && n.getClientRects().length > 0;
}
const snippet = (s) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > 60 ? s.slice(0, 57) + '…' : s; };

/** A simplified accessible-name computation (enough for the markup the engine produces). */
export function accName(n) {
  const by = n.getAttribute('aria-labelledby');
  if (by) { const t = by.split(/\s+/).map((id) => (n.ownerDocument.getElementById(id) || {}).textContent || '').join(' ').trim(); if (t) return t; }
  const al = (n.getAttribute('aria-label') || '').trim(); if (al) return al;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(n.tagName)) {
    if (n.id) { const l = n.ownerDocument.querySelector(`label[for="${CSS.escape(n.id)}"]`); if (l && l.textContent.trim()) return l.textContent.trim(); }
    const wrap = n.closest('label'); if (wrap && wrap.textContent.trim()) return wrap.textContent.trim();
    return (n.getAttribute('title') || '').trim();
  }
  if (n.tagName === 'IMG') return (n.getAttribute('alt') || '').trim();
  const t = (n.textContent || '').trim(); if (t) return t;
  const img = n.querySelector('img[alt]'); if (img && img.alt.trim()) return img.alt.trim();
  return (n.getAttribute('title') || '').trim();
}

function headingsIn(root) {
  return [...root.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]')].filter((n) => shown(n) && !ariaHidden(n)).map((n) => ({
    n, uid: uidOf(n), text: accName(n),
    level: n.getAttribute('role') === 'heading' ? Number(n.getAttribute('aria-level') || 2) : Number(n.tagName[1]),
  }));
}

/** The opaque colour behind an element, or {manual} when a picture or an unknown colour is involved. */
function backdrop(n) {
  const layers = [];
  for (let el = n; el && el.nodeType === 1; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (cs.backgroundImage && cs.backgroundImage !== 'none') return { manual: true };
    const c = parseColor(cs.backgroundColor);
    if (!c) return { manual: true };
    if (c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
  }
  let bg = [255, 255, 255, 1];
  for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
  return { color: bg };
}

/**
 * The colour of an element at rest: a running animation can pass through other colours (the
 * kinetic line flashes olive mid-move), so a moving element is measured by its still ancestor.
 */
function restingColor(el) {
  let n = el;
  while (n && n !== root0 && typeof n.getAnimations === 'function' && n.getAnimations().some((a) => a.playState === 'running' || a.playState === 'pending')) n = n.parentElement;
  return getComputedStyle(n || el).color;
}
let root0 = null;

/** WCAG 1.4.3 for every element that directly holds visible text. */
function contrastCheck(root) {
  root0 = root;
  const seen = new Set(), fails = [];
  let checked = 0, byEye = 0;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (/[\p{L}\p{N}]/u.test(t.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  while (walk.nextNode()) {
    // The kinetic line splits its text into animated letters; it is measured once, as one word.
    const el = walk.currentNode.parentElement && (walk.currentNode.parentElement.closest('.fe-type__word') || walk.currentNode.parentElement);
    if (!el || seen.has(el)) continue;
    seen.add(el);
    if (!shown(el)) continue;
    if (el.closest(OVER_PICTURE)) { byEye++; continue; }
    const cs = getComputedStyle(el), fg = parseColor(restingColor(el)), bd = backdrop(el);
    if (!fg || fg[3] === 0 || bd.manual) { byEye++; continue; }
    checked++;
    const ratio = contrast(over(fg, bd.color), bd.color);
    const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700;
    const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    if (ratio < need) fails.push({ uid: uidOf(el), text: `${snippet(el.textContent)} (${ratio.toFixed(2)}:1, ${need}:1)` });
  }
  return { fails, checked, byEye };
}

/** The phone/email/name/date problems of a statement, in the page language. */
function statementProblems(c) {
  const out = [];
  const name = String(c.contactName || '').trim();
  if (!name || SAMPLE_RE.test(name)) out.push(M('a real contact name', 'שם אמיתי של איש/אשת קשר'));
  // Same rules as the link (first number only, no star numbers, not all zeros), plus a full-length number.
  const phoneOk = telDigits(c.contactPhone).replace(/\D/g, '').length >= 9;
  const email = String(c.contactEmail || '').trim();
  const emailOk = EMAIL_RE.test(email) && !/@example\.(com|org|net)$/i.test(email);
  if (!phoneOk && !emailOk) out.push(M('a working phone number or email for accessibility requests', 'טלפון או דוא״ל אמיתיים לפניות נגישות'));
  const date = String(c.updated || '');
  if (!/\d/.test(date) || /DD|YYYY|sample|דוגמה/i.test(date)) out.push(M('the date of the last review', 'תאריך הבדיקה האחרונה'));
  if (SAMPLE_RE.test(String(c.body || ''))) out.push(M('your own opening text instead of the sample', 'נוסח פתיחה משלכם במקום הנוסח לדוגמה'));
  return out;
}

const item = (id, group, sc, status, title, detail, found = []) => ({ id, group, sc, status, title, detail, found });

/**
 * Run the automated checks.
 * @param {Object} site  composer state, or one page of it (pageView() in pages.js)
 * @param {HTMLElement} root  the rendered page (sections are .cx-sec[data-uid])
 * @param {{lang:'en'|'he', site?:Object}} opts  opts.site: the whole site, when `site` is one page of
 *   it: the statement, contact details, translations and CTAs are then checked across every page.
 * @returns {{date:string, lang:string, items:Object[], summary:{fail:number, warn:number, pass:number, manual:number}}}
 */
export function auditSite(site, root, { lang = site.lang || 'en', site: whole = null } = {}) {
  const items = [];
  const secs = site.sections || [];
  const every = whole ? allSections(whole) : secs;
  const subpage = !!site.page && site.page !== 'home';
  const biz = (whole || site).business; // business details fill empty contact fields (D-046)
  const label = (uid) => { const s = every.find((x) => x.uid === uid) || secs.find((x) => x.uid === uid); const d = s && SECTION_TYPES[s.type]; return d ? M(d.label, d.labelHe) : M(uid, uid); };

  // ---- automated accessibility checks
  items.push(item('lang', 'a11y', '3.1.1', root.lang === lang && /^(he|en)$/.test(lang) ? 'pass' : 'fail',
    M('Page language is set', 'שפת העמוד מוגדרת'), M(`lang="${root.lang}" dir="${root.dir}"`, `lang="${root.lang}" dir="${root.dir}"`)));
  const title = site.title && (site.title[lang] || site.title.en);
  items.push(item('title', 'a11y', '2.4.2', title && String(title).trim() ? 'pass' : 'fail',
    M('The page has a title', 'לעמוד יש כותרת (title)'), title ? M(snippet(title), snippet(title)) : M('Add a page title in the site settings.', 'הוסיפו כותרת לעמוד בהגדרות האתר.')));

  const hs = headingsIn(root);
  const h1 = hs.filter((x) => x.level === 1);
  items.push(item('h1', 'a11y', '1.3.1', h1.length === 1 ? 'pass' : h1.length ? 'warn' : 'fail',
    M('One main heading (h1)', 'כותרת ראשית אחת (h1)'),
    h1.length === 1 ? M(snippet(h1[0].text), snippet(h1[0].text)) : h1.length ? M(`${h1.length} main headings; keep one.`, `${h1.length} כותרות ראשיות; השאירו אחת.`) : M('No main heading. A 3D hero with a heading gives the page its h1.', 'אין כותרת ראשית. פתיח תלת-ממד עם כותרת נותן לעמוד h1.'),
    h1.length > 1 ? h1.map((x) => ({ uid: x.uid, text: snippet(x.text) })) : []));
  const skips = [];
  hs.forEach((x, i) => { const prev = i ? hs[i - 1].level : 0; if (prev && x.level > prev + 1) skips.push({ uid: x.uid, text: `h${prev} → h${x.level}: ${snippet(x.text)}` }); });
  items.push(item('heading-order', 'a11y', '1.3.1', skips.length ? 'fail' : 'pass',
    M('Heading levels follow in order', 'רמות הכותרות לפי הסדר'), skips.length ? M('A heading level is skipped. Give the section above it a heading.', 'יש דילוג ברמות הכותרות. הוסיפו כותרת למקטע שמעליה.') : null, skips));

  const noHead = [...root.querySelectorAll('.cx-sec')].filter((s) => !NO_HEADING_NEEDED.has(s.dataset.type) && shown(s) && !hs.some((x) => x.uid === s.dataset.uid));
  items.push(item('section-headings', 'a11y', '2.4.10', noHead.length ? 'fail' : 'pass',
    M('Every content section has a heading', 'לכל מקטע תוכן יש כותרת'),
    M('Required at level AA in Israel (SI 5568 raises 2.4.10 from AAA).', 'נדרש ברמה AA בישראל (ת״י 5568 מעלה את 2.4.10 מרמה AAA).'),
    noHead.map((s) => ({ uid: s.dataset.uid, text: label(s.dataset.uid)[lang] }))));

  const badImg = [];
  for (const img of root.querySelectorAll('img')) {
    if (!shown(img) || ariaHidden(img) || img.getAttribute('role') === 'presentation' || img.closest('.cx-phone__flat')) continue;
    if (!img.hasAttribute('alt') || !img.getAttribute('alt').trim()) badImg.push({ uid: uidOf(img), text: snippet(img.getAttribute('src')) });
  }
  for (const cv of root.querySelectorAll('canvas')) {
    if (!shown(cv) || ariaHidden(cv)) continue;
    // A canvas inside a labelled role="img" (the 3D story's stage) is covered by that label.
    const labelled = (n) => n && (n.getAttribute('aria-label') || '').trim();
    if (!labelled(cv) && !labelled(cv.closest('[role="img"]'))) badImg.push({ uid: uidOf(cv), text: 'canvas' });
  }
  // A 3D phone shows one screenshot at a time, so the others' descriptions are read from the site (D-069).
  for (const s of secs) {
    if (!isDeviceType(s.type)) continue;
    const def = SECTION_TYPES[s.type];
    phoneScreens(copyOf(s, lang, biz)).filter((x) => imageRef(x.image)).forEach((x, i) => {
      if (!x.alt) badImg.push({ uid: s.uid, text: lang === 'he' ? `${def.labelHe}: מסך ${i + 1}` : `${def.label}: screen ${i + 1}` });
    });
  }
  items.push(item('images', 'a11y', '1.1.1', badImg.length ? 'fail' : 'pass',
    M('Images and 3D views have a text alternative', 'לתמונות ולתצוגות התלת-ממד יש חלופת טקסט'), badImg.length ? M('Add a description (the compare section has an "Image description" field).', 'הוסיפו תיאור (במקטע לפני/אחרי יש שדה "תיאור התמונה").') : null, badImg));

  const unnamed = [], tabOrder = [];
  for (const n of root.querySelectorAll(INTERACTIVE)) {
    if (ariaHidden(n) || (!shown(n) && !/^(INPUT|SELECT)$/.test(n.tagName))) continue;
    if (!accName(n)) unnamed.push({ uid: uidOf(n), text: n.tagName.toLowerCase() + (n.className && typeof n.className === 'string' ? '.' + n.className.split(' ')[0] : '') });
    if (Number(n.getAttribute('tabindex')) > 0) tabOrder.push({ uid: uidOf(n), text: `tabindex=${n.getAttribute('tabindex')}` });
  }
  items.push(item('names', 'a11y', '4.1.2', unnamed.length ? 'fail' : 'pass', M('Every control has a name', 'לכל פקד יש שם'), null, unnamed));
  items.push(item('keyboard', 'a11y', '2.1.1', tabOrder.length ? 'fail' : 'pass', M('Keyboard order is not forced (no positive tabindex)', 'סדר המקלדת לא נכפה (אין tabindex חיובי)'), null, tabOrder));

  const generic = [...root.querySelectorAll('a[href]')].filter((a) => shown(a) && GENERIC_LINK_RE.test(accName(a).trim())).map((a) => ({ uid: uidOf(a), text: snippet(accName(a)) }));
  items.push(item('links', 'a11y', '2.4.4', generic.length ? 'warn' : 'pass', M('Link text says where it goes', 'טקסט הקישור אומר לאן הוא מוביל'), generic.length ? M('Words like "click here" do not say where a link goes.', 'מילים כמו "לחצו כאן" לא אומרות לאן הקישור מוביל.') : null, generic));

  const ct = contrastCheck(root);
  items.push(item('contrast', 'a11y', '1.4.3', ct.fails.length ? 'fail' : 'pass',
    M('Text contrast (4.5:1, large text 3:1)', 'ניגודיות טקסט (4.5:1, טקסט גדול 3:1)'),
    M(`${ct.checked} text elements measured; ${ct.byEye} over pictures or 3D views are left to a manual check.`, `נמדדו ${ct.checked} רכיבי טקסט; ${ct.byEye} שמעל תמונות או תלת-ממד נשארים לבדיקה ידנית.`), ct.fails.slice(0, 20)));

  const stuck = [];
  root.querySelectorAll('.fe-marquee').forEach((m) => { if (shown(m) && !m.querySelector('button')) stuck.push({ uid: uidOf(m), text: 'marquee' }); });
  root.querySelectorAll('.fe-studio3d').forEach((m) => { if (shown(m) && m.dataset.engine === 'three' && !m.querySelector('.fe-studio3d__orbit')) stuck.push({ uid: uidOf(m), text: 'turntable' }); });
  root.querySelectorAll('.fe-device3d').forEach((m) => { if (shown(m) && Number(m.dataset.turntable) > 0 && !m.querySelector('.fe-device3d__toggle')) stuck.push({ uid: uidOf(m), text: m.dataset.device === 'laptop' ? '3D laptop' : '3D phone' }); });
  items.push(item('motion', 'a11y', '2.2.2', stuck.length ? 'fail' : 'pass', M('Moving content can be paused', 'אפשר לעצור תוכן נע'), M('The ticker and the turntable have pause buttons; the kinetic line and the figures run once, under 5 seconds.', 'לסרט הרץ ולפטיפון יש כפתורי עצירה; השורה בתנועה והמספרים רצים פעם אחת, פחות מ-5 שניות.'), stuck));

  const media = [...root.querySelectorAll('video, audio, iframe')].filter(shown);
  items.push(item('media', 'a11y', '1.2.1–1.2.3', media.length ? 'manual' : 'pass', M('Audio and video have captions or a transcript', 'לאודיו ולווידאו יש כתוביות או תמליל'),
    media.length ? M('SI 5568 raises 1.2.1–1.2.3 to level AA: check captions, a transcript and audio description.', 'ת״י 5568 מעלה את 1.2.1–1.2.3 לרמה AA: בדקו כתוביות, תמליל ותיאור קולי.') : M('The page has no audio or video.', 'אין בעמוד אודיו או וידאו.'),
    media.map((n) => ({ uid: uidOf(n), text: n.tagName.toLowerCase() }))));

  // ---- the accessibility statement (regulation 35E)
  const acc = every.find((s) => s.type === 'access');
  if (!acc) items.push(item('statement', 'law', '35E', 'fail', M('Accessibility statement', 'הצהרת נגישות'),
    M('Add the "Accessibility statement" section. Regulation 35E requires one, in a prominent place, from anyone who must make the site accessible (an exempt dealer, or a turnover up to ILS 100,000, is exempt).', 'הוסיפו את המקטע "הצהרת נגישות". תקנה 35ה מחייבת הצהרה במקום בולט מכל מי שחייב להנגיש את האתר (עוסק פטור, או מחזור עד 100,000 ₪, פטורים).')));
  else {
    const probs = statementProblems(copyOf(acc, lang, biz));
    items.push(item('statement', 'law', '35E', probs.length ? 'fail' : 'pass', M('Accessibility statement', 'הצהרת נגישות'),
      probs.length ? M('Still missing: ' + probs.map((p) => p.en).join('; ') + '.', 'חסר עדיין: ' + probs.map((p) => p.he).join('; ') + '.') : M('Contact details, a review date and your own text are filled in; the exported page links to it from the header and footer.', 'פרטי קשר, תאריך בדיקה ונוסח משלכם מולאו; העמוד המיוצא מקשר אליה מהכותרת העליונה והתחתונה.'),
      [{ uid: acc.uid, text: label(acc.uid)[lang] }]));
  }

  // ---- content
  const sample = new Map();
  root.querySelectorAll('.cx-sec').forEach((s) => { if (SAMPLE_RE.test(s.textContent || '')) sample.set(s.dataset.uid, label(s.dataset.uid)[lang]); });
  if (title && SAMPLE_RE.test(title)) sample.set('', lang === 'he' ? 'כותרת העמוד' : 'Page title');
  const desc = String((site.description && (site.description[lang] || site.description.en)) || '').trim();
  if (desc && SAMPLE_RE.test(desc)) sample.set('desc', lang === 'he' ? 'תיאור העמוד' : 'Page description');
  // Photos (D-049): an image that is not on this device is left out of the export; an image section without one shows nothing.
  const byUid = (sel) => [...new Map([...root.querySelectorAll(sel)].map((n) => [uidOf(n), { uid: uidOf(n), text: label(uidOf(n))[lang] }])).values()];
  const missingImgs = byUid('.cx-img-missing'), emptyImgs = byUid('.cx-img-empty');
  const lostFilms = byUid('[data-film-missing]');
  if (lostFilms.length) items.push(item('film-files', 'content', '', 'fail', M('Every film is in this browser', 'כל הסרטים נמצאים בדפדפן הזה'),
    M('A 3D story uses a film from the film studio that is not in this browser, so the export uses the live 3D view instead. Open the project file that holds the film, or choose another.', 'סיפור תלת-ממד משתמש בסרט מסטודיו הסרטים שלא נמצא בדפדפן הזה, ולכן הייצוא ישתמש בתצוגה החיה. פתחו את קובץ הפרויקט שמכיל את הסרט, או בחרו סרט אחר.'), lostFilms));
  const lostModels = byUid('[data-model-missing]'), heavyModels = byUid('[data-model-heavy]');
  if (lostModels.length) items.push(item('model-files', 'content', '', 'fail', M('Every 3D model is in this browser', 'כל מודלי התלת-ממד נמצאים בדפדפן הזה'),
    M('A section uses a 3D model that is not in this browser, so the export uses a ready shape instead. Open the project file that holds the model, or choose it again.', 'מקטע משתמש במודל תלת-ממד שלא נמצא בדפדפן הזה, ולכן הייצוא ישתמש בצורה מוכנה במקומו. פתחו את קובץ הפרויקט שמכיל את המודל, או בחרו אותו שוב.'), lostModels));
  if (heavyModels.length) items.push(item('model-weight', 'perf', '', 'warn', M('3D models are light enough for phones', 'מודלי התלת-ממד קלים מספיק לטלפונים'),
    M('Every visitor downloads this model, which is over 8 MB or 300,000 triangles. A lighter model, or a film from the film studio, loads faster.', 'כל מבקר מוריד את המודל הזה, שגדול מ-8 מגה-בייט או מ-300,000 משולשים. מודל קל יותר, או סרט מסטודיו הסרטים, ייטען מהר יותר.'), heavyModels));
  if (missingImgs.length) items.push(item('image-files', 'content', '', 'fail', M('Every image is on this device', 'כל התמונות נמצאות במכשיר הזה'),
    M('These images are not stored on this device (they came in a shared link, or in a file without photos), so the export leaves them out. Open the project file that has them, or choose them again.', 'התמונות האלה לא שמורות במכשיר הזה (הן הגיעו בקישור שיתוף, או בקובץ בלי תמונות), ולכן הייצוא משמיט אותן. פתחו את קובץ הפרויקט שבו הן נמצאות, או בחרו אותן שוב.'), missingImgs));
  if (emptyImgs.length) items.push(item('image-empty', 'content', '', 'warn', M('Image sections have their images', 'למקטעי התמונות יש תמונות'),
    M('Choose an image, or remove the section or the gallery item. An empty one shows nothing on the published page.', 'בחרו תמונה, או הסירו את המקטע או את הפריט בגלריה. ריק לא יוצג בעמוד המפורסם.'), emptyImgs));
  items.push(item('sample', 'content', '', sample.size ? 'warn' : 'pass', M('No sample copy left', 'לא נשאר טקסט לדוגמה'),
    sample.size ? M('Replace sample text, figures and contact details with real, checked content before publishing.', 'לפני פרסום החליפו טקסט, מספרים ופרטי קשר לדוגמה בתוכן אמיתי ובדוק.') : null, [...sample].map(([uid, text]) => ({ uid, text }))));
  // Review (D-052): only on a site that uses notes or marks. Open notes and sections not marked ready
  // are reminders before publishing; the notes themselves are never exported.
  const rv = reviewSummary(whole ? pagesOf(whole) : [{ id: 'home', sections: secs }]);
  if (rv.used) {
    const snip = (n) => `${n.by ? `${n.by}: ` : ''}${snippet(n.text)}`;
    items.push(item('review-notes', 'content', '', rv.open ? 'warn' : 'pass', M('No open notes', 'אין הערות פתוחות'),
      rv.open ? M(`${rv.open} notes are still open. Resolve or delete them before publishing; notes are never published.`, `${rv.open} הערות עדיין פתוחות. סמנו אותן כטופלו או מחקו אותן לפני פרסום; ההערות לא מתפרסמות.`) : null,
      rv.rows.flatMap((r) => r.open.map((n) => ({ uid: r.uid, text: `${label(r.uid)[lang]}: ${snip(n)}` })))));
    const notReady = rv.rows.filter((r) => r.mark && r.mark !== 'ready');
    if (notReady.length || rv.marks.ready) items.push(item('review-marks', 'content', '', notReady.length ? 'warn' : 'pass', M('Marked sections are ready', 'המקטעים המסומנים מוכנים'),
      notReady.length ? M('These sections are marked as not ready yet.', 'המקטעים האלה מסומנים כלא מוכנים עדיין.') : null,
      notReady.map((r) => ({ uid: r.uid, text: `${label(r.uid)[lang]}: ${MARK_INFO[r.mark][lang === 'he' ? 'he' : 'en']}` }))));
  }
  // Centred text (D-057), on a page with a centred section: each line starts in a different place, which
  // is fine for a heading or a short text and hard work in a long one, more so with dyslexia or low vision.
  const centred = [...root.querySelectorAll('.cx-sec[data-align=center]')];
  if (centred.length) {
    const long = [];
    for (const s of centred) {
      for (const n of s.querySelectorAll('p, li, blockquote, dd')) {
        const t = (n.textContent || '').replace(/\s+/g, ' ').trim();
        if (t.length <= LONG_CENTRED || !shown(n) || getComputedStyle(n).textAlign !== 'center') continue;
        long.push({ uid: s.dataset.uid, text: `${label(s.dataset.uid)[lang]}: ${snippet(t)}` });
        break;
      }
    }
    items.push(item('centred', 'content', '', long.length ? 'warn' : 'pass', M('Long texts are not centred', 'טקסטים ארוכים לא ממורכזים'),
      long.length ? M('These texts are centred and longer than about three lines. Centred lines each start in a different place, which makes a long text harder to read, especially with dyslexia or low vision. Keep centring for headings and short texts: in the section\'s look and motion, set Alignment to "Start of the line".', 'הטקסטים האלה ממורכזים וארוכים מכשלוש שורות בערך. בטקסט ממורכז כל שורה מתחילה במקום אחר, וזה מקשה לקרוא טקסט ארוך, במיוחד עם דיסלקציה או ראייה ירודה. השאירו מירכוז לכותרות ולטקסטים קצרים: במראה ובתנועה של המקטע, ב"יישור" בחרו "תחילת השורה".') : null, long));
  }
  const bilingual = every.some((s) => s.copy && s.copy.he && Object.values(s.copy.he).some((v) => v !== '' && v != null && !(Array.isArray(v) && !v.length)));
  if (bilingual) {
    const gaps = [];
    for (const s of every) {
      const def = SECTION_TYPES[s.type]; if (!def) continue;
      const has = (l, k) => { const v = s.copy && s.copy[l] && s.copy[l][k]; return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length); };
      // An image or a layout is shared by both pages on purpose (D-049); text is what needs translating.
      const miss = def.copy.filter((f) => f.kind !== 'image' && f.kind !== 'select' && has('en', f.name) && !has('he', f.name)).map((f) => f.name);
      if (miss.length) gaps.push({ uid: s.uid, text: `${label(s.uid)[lang]}: ${miss.join(', ')}` });
    }
    items.push(item('translation', 'content', '', gaps.length ? 'warn' : 'pass', M('Hebrew copy is complete', 'הטקסט בעברית מלא'),
      gaps.length ? M('These fields have no Hebrew text, so the Hebrew page shows the English.', 'לשדות האלה אין טקסט בעברית, ולכן העמוד בעברית מציג את האנגלית.') : null, gaps));
  }
  // ---- publishing (D-038, D-039)
  items.push(item('description', 'content', '', desc.length >= 50 && desc.length <= 160 ? 'pass' : 'warn', M('A description for search results and link previews', 'תיאור לתוצאות חיפוש ולתצוגה מקדימה של קישורים'),
    desc ? M(`${desc.length} characters; 50–160 shows best in search results.`, `${desc.length} תווים; 50–160 מוצגים הכי טוב בתוצאות חיפוש.`)
      : subpage ? M('Add one or two sentences in the page settings (under Pages).', 'הוסיפו משפט או שניים בהגדרות העמוד (תחת "עמודים").') : M('Add one or two sentences in the Site settings.', 'הוסיפו משפט או שניים בהגדרות האתר.')));
  let url = ''; try { const u = new URL(String(site.url || '').trim()); if (/^https?:$/.test(u.protocol)) url = u.href; } catch { /* no address */ }
  items.push(item('site-url', 'content', '', url ? 'pass' : 'warn', M('The site address is set', 'כתובת האתר מוגדרת'),
    url ? M(url, url) : M('Without it there is no canonical address, no sitemap and no preview image when the link is shared.', 'בלעדיה אין כתובת קנונית, אין מפת אתר ואין תמונה בתצוגה המקדימה כשמשתפים את הקישור.')));
  const contactSec = every.find((s) => s.type === 'contact');
  if (contactSec) {
    const c = copyOf(contactSec, lang, biz), bad = [];
    const mail = String(c.email || '').trim(), mailOk = EMAIL_RE.test(mail) && !/@example\.(com|org|net)$/i.test(mail);
    if (String(c.whatsapp || '').trim() && !waNumber(c.whatsapp)) bad.push(M('WhatsApp number', 'מספר וואטסאפ'));
    if (String(c.phone || '').trim() && !telDigits(c.phone)) bad.push(M('phone number', 'מספר טלפון'));
    if (mail && !mailOk) bad.push(M('email address', 'כתובת דוא״ל'));
    const usable = !!waNumber(c.whatsapp) || !!telDigits(c.phone) || mailOk;
    items.push(item('contact', 'content', '', usable && !bad.length ? 'pass' : usable ? 'warn' : 'fail', M('Contact details work', 'פרטי הקשר עובדים'),
      bad.length ? M('No link for: ' + bad.map((b) => b.en).join(', ') + '. Visitors get a link only for a real, complete number or address.'
          + (isStarNumber(c.phone) ? ' A star number such as *1234 is shown as text, because iPhones do not dial one from a link: add a regular number for the call button.' : ''),
        'אין קישור עבור: ' + bad.map((b) => b.he).join(', ') + '. מבקרים מקבלים קישור רק למספר או לכתובת אמיתיים ומלאים.'
          + (isStarNumber(c.phone) ? ' מספר כוכבית מוצג כטקסט, כי אייפון לא מחייג אותו מקישור: הוסיפו מספר רגיל לכפתור החיוג.' : '')) : null,
      [{ uid: contactSec.uid, text: label(contactSec.uid)[lang] }]));
  }
  // Contact forms (D-041): each one must be able to send, and must show the section 11 notice.
  const forms = every.filter((s) => s.type === 'form');
  if (forms.length) {
    const bad = [], dest = [];
    for (const f of forms) {
      const c = copyOf(f, lang, biz), tg = formTarget(c), name = label(f.uid)[lang];
      if (tg.kind === 'bad') bad.push({ uid: f.uid, text: `${name}: ${lang === 'he' ? 'כתובת שירות הטפסים חייבת להתחיל ב-https://' : 'the form service address must start with https://'}` });
      else if (tg.kind === 'none') bad.push({ uid: f.uid, text: `${name}: ${lang === 'he' ? 'אין מספר וואטסאפ, דוא״ל או שירות טפסים שעובדים' : 'no working WhatsApp number, email or form service'}` });
      else dest.push(tg.kind === 'service' ? tg.host : tg.kind === 'whatsapp' ? `WhatsApp ${tg.number}` : tg.email);
      const priv = String(c.privacy || '').trim();
      if (!priv || SAMPLE_RE.test(priv) || /\[[^\]]+\]/.test(priv)) bad.push({ uid: f.uid, text: `${name}: ${lang === 'he' ? 'הודעת הפרטיות חסרה, או שהיא עדיין לדוגמה' : 'the privacy notice is missing or still the sample'}` });
    }
    items.push(item('form', 'law', 'PPL §11', bad.length ? 'fail' : 'pass', M('Contact forms can send and show a privacy notice', 'טופסי יצירת קשר שולחים ומציגים הודעת פרטיות'),
      bad.length ? M('Section 11 of the Privacy Protection Law: next to the button, say who receives the details and how to reach them, why, that sending them is voluntary and what happens without them, who else gets them, and that people may see and correct them.', 'סעיף 11 לחוק הגנת הפרטיות: ליד הכפתור כתבו מי מקבל את הפרטים ואיך יוצרים איתו קשר, לשם מה, שהמסירה מרצון ומה קורה בלעדיה, למי עוד הם מועברים, ושאפשר לעיין בהם ולתקן אותם.')
        : M(`Messages go to: ${dest.join(', ')}. Check that this is right.`, `ההודעות נשלחות אל: ${dest.join(', ')}. ודאו שזה נכון.`), bad));
  }
  const ctas = every.filter((s) => s.type === 'cta' && !String(copyOf(s, lang, biz).href || '').trim());
  // A link to a page of the site (contact.html) must name a page that exists (D-043).
  const files = pagesOf(whole || site).map((p) => p.file);
  const broken = every.filter((s) => { if (s.type !== 'cta') return false; const m = /^([\w-]+\.html)(#|$)/i.exec(String(copyOf(s, lang, biz).href || '').trim()); return !!m && !files.includes(m[1].toLowerCase()); });
  const ctaBad = [...ctas.map((s) => ({ uid: s.uid, text: label(s.uid)[lang] })), ...broken.map((s) => ({ uid: s.uid, text: `${label(s.uid)[lang]}: ${String(copyOf(s, lang, biz).href).trim()}` }))];
  items.push(item('cta', 'content', '', ctaBad.length ? 'warn' : 'pass', M('Call-to-action buttons lead somewhere', 'כפתורי הקריאה לפעולה מובילים ליעד'),
    ctaBad.length ? M('Add a link (a page of the site such as contact.html, a phone tel:, an email mailto: or an #anchor). A link to a page must name a page of this site.', 'הוסיפו קישור (עמוד באתר כמו contact.html, טלפון tel:, דוא״ל mailto: או #עוגן). קישור לעמוד חייב להיות לעמוד שקיים באתר.') : null, ctaBad));

  // ---- loading (D-037)
  // A story that shows a film (D-060) draws pictures on a 2D canvas: no 3D view on the visitor's device.
  const film = (s) => s.type === 'story' && !!filmOf(s.params && s.params.film);
  const threeD = secs.filter((s) => s.type === 'hero3d' || (s.type === 'story' && !film(s)) || s.type === 'configurator' || isDeviceType(s.type));
  items.push(item('webgl', 'perf', '', threeD.length > 2 ? 'warn' : 'pass', M('A reasonable number of 3D views', 'מספר סביר של תצוגות תלת-ממד'),
    M(`${threeD.length} 3D section(s). Each one costs graphics memory and start-up time on phones; two is a sensible limit.`, `${threeD.length} מקטעי תלת-ממד. כל אחד עולה בזיכרון גרפי ובזמן עלייה בטלפון; שניים הם גבול הגיוני.`)));

  // ---- built into every exported page (verified by the test suite, not measured here)
  const engine = [
    ['skip', '2.4.1', M('A "skip to content" link is the first thing a keyboard reaches', 'קישור "דילוג לתוכן" הוא הדבר הראשון שהמקלדת מגיעה אליו')],
    ['focus', '2.4.7', M('Keyboard focus is always visible (an outline in the accent colour)', 'הפוקוס של המקלדת תמיד גלוי (מסגרת בצבע ההדגשה)')],
    ['flash', '2.3.1', M('Nothing flashes', 'שום דבר לא מהבהב')],
    ['reduced', '', M('Animation stops when the device asks for reduced motion (beyond the standard)', 'האנימציה נעצרת כשהמכשיר מבקש להפחית תנועה (מעבר לנדרש בתקן)')],
    ['accent', '1.4.3', M('Text on and in the accent colour is adjusted to stay readable for any accent', 'טקסט על צבע ההדגשה ובצבע ההדגשה מותאם כך שיישאר קריא בכל צבע')],
    ['poster', '', M('A 3D hero shows a still image first and loads its 3D view after the first paint', 'פתיח תלת-ממד מציג תמונה סטטית קודם, ואת התלת-ממד טוען אחרי הציור הראשון')],
    ['publish', '', M('The exported page is real HTML that reads without JavaScript, with a description, link-preview tags, business details for search engines, a favicon, robots.txt and (with the site address) a sitemap', 'העמוד המיוצא הוא HTML אמיתי שנקרא גם בלי JavaScript, עם תיאור, תגיות לתצוגה מקדימה, פרטי עסק למנועי חיפוש, סמליל, robots.txt ו(עם כתובת האתר) מפת אתר')],
  ];
  if (acc) engine.push(['statement-link', '35E', M('The header and footer link to the accessibility statement', 'הכותרת העליונה והתחתונה מקשרות להצהרת הנגישות')]);
  if (every.some((s) => film(s) && isOwnFilm(s.params.film))) engine.push(['own-film', '', M('A film from the film studio loads only when its section comes near, its chapter pictures first; with less motion or data saving asked for, only those pictures load, with descriptions', 'סרט מסטודיו הסרטים נטען רק כשהמקטע שלו מתקרב, ותמונות הפרקים קודם; למי שביקש פחות תנועה או חיסכון בנתונים נטענות רק התמונות האלה, עם תיאור')]);
  if (every.some((s) => film(s) && !isOwnFilm(s.params.film))) engine.push(['film', '', M('A film made in Blender loads only when its section comes near, its chapter pictures first; with less motion or data saving asked for, only those pictures load, with descriptions', 'סרט מבלנדר נטען רק כשהמקטע שלו מתקרב, ותמונות הפרקים קודם; למי שביקש פחות תנועה או חיסכון בנתונים נטענות רק התמונות האלה, עם תיאור')]);
  if (every.some((s) => s.type === 'phone')) engine.push(['phone', '', M('A 3D phone shows its screenshots in a flat phone first and without 3D; each screen has a button, and screens never change with the scroll under reduced motion', 'טלפון בתלת-ממד מציג את צילומי המסך קודם בטלפון שטוח, וגם בלי תלת-ממד; לכל מסך יש כפתור, ובהפחתת תנועה המסכים לא מתחלפים בגלילה')]);
  if (every.some((s) => s.type === 'laptop')) engine.push(['laptop', '', M('A 3D laptop shows its screenshots in a flat laptop first and without 3D; each screen has a button, and under reduced motion its lid does not open and screens never change with the scroll', 'מחשב נייד בתלת-ממד מציג את צילומי המסך קודם במחשב שטוח, וגם בלי תלת-ממד; לכל מסך יש כפתור, ובהפחתת תנועה המכסה לא נפתח והמסכים לא מתחלפים בגלילה')]);
  if (STYLE_FONTS[styleOf(whole || site)].length) engine.push(['fonts', '', M('The fonts are part of the site (no requests to other servers) and are under the SIL Open Font License', 'הגופנים הם חלק מהאתר (בלי פניות לשרתים אחרים) והם ברישיון SIL Open Font License')]);
  if (refsIn(every.map((s) => s.copy)).size) engine.push(['images', '', M('Images are resized in the browser (WebP, at most 1600 px wide, and an 800 px copy for phones when wider), have their width and height so nothing moves, and load when they come near the screen', 'התמונות מוקטנות בדפדפן (WebP, עד 1600 פיקסלים ברוחב, ועותק ברוחב 800 לטלפונים כשהתמונה רחבה יותר), יש להן רוחב וגובה כך ששום דבר לא זז, והן נטענות כשהן מתקרבות למסך')]);
  // Motion (D-056): what the chosen level does on the exported page.
  const level = motionOf(whole || site);
  engine.push(level === 'off'
    ? ['reveal', '', M('The motion is off: sections are shown as they are, and nothing enters as the page scrolls', 'התנועה כבויה: המקטעים מוצגים כמו שהם, ושום דבר לא נכנס בגלילה')]
    : ['reveal', '', M('Sections below the first screen enter once, piece by piece, as they come into view, and a section that keyboard focus reaches is shown at once. A heading that enters word by word stays whole for screen readers. Never under reduced motion; without JavaScript nothing is hidden', 'מקטעים שמתחת למסך הראשון נכנסים פעם אחת, חלק אחר חלק, כשהם מגיעים למסך, ומקטע שהפוקוס של המקלדת מגיע אליו מוצג מיד. כותרת שנכנסת מילה אחר מילה נשארת שלמה לקוראי מסך. אף פעם לא כשמבקשים להפחית תנועה; בלי JavaScript שום דבר לא מוסתר')]);
  // v0.18 (D-059): what moves with the scroll, page transitions and the progress line, only where they apply.
  if (every.some((s) => scrollOf(s, level) !== 'none')) engine.push(['drift', '', M('Photos and headings that move with the scroll move only while they are in view, in browsers that tie animation to scrolling (CSS, no script), and never under reduced motion', 'תמונות וכותרות שזזות עם הגלילה זזות רק כשהן במסך, בדפדפנים שקושרים אנימציה לגלילה (CSS, בלי סקריפט), ואף פעם לא כשמבקשים להפחית תנועה')]);
  if (level !== 'off' && (pagesOf(whole || site).length > 1 || (Array.isArray(site.nav) && site.nav.length > 1))) engine.push(['pages', '', M('Moving between pages fades (and rises, when lively) in browsers that support page transitions, never under reduced motion; the header stays in place', 'המעבר בין העמודים נעשה בהתמוססות (ובעלייה קלה, כשהתנועה חיה) בדפדפנים שתומכים במעברי עמודים, אף פעם לא כשמבקשים להפחית תנועה; הכותרת העליונה נשארת במקומה')]);
  if (level !== 'off' && progressOf(whole || site)) engine.push(['progress', '', M('The reading progress line fills with the scroll (CSS, no script); it is decorative, so screen readers skip it, and it stays empty under reduced motion', 'קו התקדמות הקריאה מתמלא עם הגלילה (CSS, בלי סקריפט); הוא קישוטי, ולכן קוראי מסך מדלגים עליו, והוא נשאר ריק כשמבקשים להפחית תנועה')]);
  for (const [id, sc, title2] of engine) items.push(item('engine-' + id, 'engine', sc, 'pass', title2, null));

  // ---- what a person has to check (cannot be automated)
  const manual = [
    ['alt-quality', '1.1.1', M('Each text alternative describes what matters in the image', 'כל חלופת טקסט מתארת את מה שחשוב בתמונה')],
    ['order', '1.3.2, 2.4.3', M('Reading order and Tab order make sense', 'סדר הקריאה וסדר המעבר ב-Tab הגיוניים')],
    ['keyboard-walk', '2.1.1, 2.1.2', M('Everything works with a keyboard alone, with no trap', 'הכול עובד במקלדת בלבד, בלי מלכודת')],
    ['colour-only', '1.4.1', M('Colour is never the only way information is given', 'צבע אף פעם אינו הדרך היחידה להעביר מידע')],
    ['zoom', '1.4.4', M('The page works zoomed to 200%', 'העמוד עובד בהגדלה ל-200%')],
    ['screen-reader', '4.1.2', M('A screen reader pass: NVDA with Chrome or Firefox on Windows, VoiceOver on an iPhone', 'מעבר עם קורא מסך: NVDA עם Chrome או Firefox ב-Windows, VoiceOver ב-iPhone')],
    ['over-picture', '1.4.3', M('Contrast of text over pictures and 3D views', 'ניגודיות של טקסט מעל תמונות ותצוגות תלת-ממד')],
    ['premises', '34(a)(4), 35E', M('If you serve the public at a place, the statement describes its accessibility arrangements', 'אם אתם מקבלים קהל במקום פיזי, ההצהרה מתארת את הסדרי הנגישות בו')],
    ['coordinator', '§19MB', M('With 25 or more employees, the statement names the accessibility coordinator', 'עם 25 עובדים או יותר, ההצהרה מציינת את רכז/ת הנגישות')],
    ['expert', '', M('A review by an accessibility professional before you rely on the result', 'בדיקה של איש/אשת מקצוע בתחום הנגישות לפני שמסתמכים על התוצאה')],
  ];
  if (forms.length) manual.push(['form-test', '', M('Send a test message through each contact form and check that it arrives', 'שלחו הודעת ניסיון בכל טופס יצירת קשר וודאו שהיא מגיעה')]);
  for (const [id, sc, title3] of manual) items.push(item('manual-' + id, 'manual', sc, 'manual', title3, null));

  const summary = { fail: 0, warn: 0, pass: 0, manual: 0 };
  for (const it of items) summary[it.status] = (summary[it.status] || 0) + 1;
  return { date: new Date().toISOString(), lang, items, summary };
}

const RANK = { pass: 0, manual: 1, warn: 2, fail: 3 };
// Checked once for the whole site (they already look at every page), not page by page.
const SITE_WIDE = new Set(['statement', 'translation', 'site-url', 'contact', 'form', 'cta', 'review-notes', 'review-marks']);

/**
 * The results of every page of a site as one result (D-040). A page check takes its worst page's
 * status; its findings are listed with the page they are on, and a page that fails a check without a
 * finding (no h1, no description) is listed by name. `pages` lists the pages checked.
 * @param {{page:{id:string, file:string, name:{en:string, he:string}}, result:Object}[]} runs
 */
export function mergeAudits(runs) {
  const first = runs[0].result, lang = first.lang;
  // Every check that any page ran, in the order they first appear: a check that runs only where it applies
  // (an empty image, a centred long text) is kept when the first page does not have it.
  const ids = [...new Set(runs.flatMap((r) => r.result.items.map((x) => x.id)))];
  const items = ids.map((id) => {
    const it0 = runs.map((r) => r.result.items.find((x) => x.id === id)).find(Boolean);
    if (SITE_WIDE.has(it0.id) || it0.group === 'engine' || it0.group === 'manual') return it0;
    const per = runs.map((r) => ({ page: r.page, it: r.result.items.find((x) => x.id === it0.id) })).filter((x) => x.it);
    const worst = per.reduce((a, b) => (RANK[b.it.status] > RANK[a.it.status] ? b : a));
    const found = [];
    for (const { page, it } of per) {
      if (it.status === 'pass') continue;
      const name = page.name[lang] || page.name.en;
      if (it.found && it.found.length) for (const f of it.found) found.push({ ...f, page: page.id, text: `${name}: ${f.text}` });
      else found.push({ uid: '', page: page.id, text: it.detail ? `${name}: ${it.detail[lang] || it.detail.en}` : name });
    }
    const n = per.length;
    return { ...worst.it, detail: worst.it.status === 'pass' && n === runs.length ? M(`All ${n} pages pass.`, `כל ${n} העמודים עוברים.`) : worst.it.detail, found };
  });
  const summary = { fail: 0, warn: 0, pass: 0, manual: 0 };
  for (const it of items) summary[it.status] = (summary[it.status] || 0) + 1;
  return { date: first.date, lang, items, summary, pages: runs.map((r) => ({ ...r.page, summary: r.result.summary })) };
}

// Sentences for the statement's "adjustments made" list, each kept only when every check behind it
// passed: the statement then says what was verified, nothing more (D-036).
const ADJUSTMENTS = [
  [['lang'], M('The page language and reading direction are set in the code.', 'שפת העמוד וכיוון הקריאה מוגדרים בקוד.')],
  [['h1', 'heading-order', 'section-headings'], M('Every section starts with a heading, and the headings follow in order.', 'כל מקטע נפתח בכותרת, והכותרות מסודרות לפי הסדר.')],
  [['names', 'keyboard', 'engine-skip', 'engine-focus'], M('The site can be used with a keyboard alone: a "skip to content" link comes first, and the focus is always visible.', 'אפשר להשתמש באתר במקלדת בלבד: קישור "דילוג לתוכן" מגיע ראשון, והפוקוס תמיד גלוי.')],
  [['images'], M('Images and 3D views have a text description.', 'לתמונות ולתצוגות התלת-ממד יש תיאור טקסט.')],
  [['motion', 'engine-reduced'], M('Moving content has a pause button, and animation stops when the device asks for reduced motion.', 'לתוכן נע יש כפתור עצירה, והאנימציה נעצרת כשהמכשיר מבקש להפחית תנועה.')],
  [['contrast'], M('Text contrast meets the minimum in the standard (4.5:1; large text 3:1), checked automatically.', 'ניגודיות הטקסט עומדת במינימום שבתקן (4.5:1; טקסט גדול 3:1), בבדיקה אוטומטית.')],
];
/** The adjustment sentences that a check result supports, in `lang`. */
export function adjustmentsFrom(result, lang) {
  const ok = new Set(result.items.filter((i) => i.status === 'pass').map((i) => i.id));
  return ADJUSTMENTS.filter(([ids]) => ids.every((id) => ok.has(id))).map(([, m]) => m[lang === 'he' ? 'he' : 'en']);
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** A standalone, accessible HTML report for the export folder (in the page language). */
export function reportHtml(result, { site, lang = result.lang, version = '' } = {}) {
  const he = lang === 'he', L = (m) => (m ? m[he ? 'he' : 'en'] : '');
  const T = he ? {
    title: 'דוח בדיקת איכות', page: 'עמוד', date: 'תאריך הבדיקה', engine: 'מנוע', standard: 'תקן', disclaimer: 'זה אינו אישור עמידה בתקן ואינו ייעוץ משפטי.',
    note: 'בדיקות אוטומטיות מכסות רק חלק מהתקן. הפריטים בפרק "בדיקות ידניות" חייבים בדיקה של אדם, ומומלץ שאיש/אשת מקצוע בתחום הנגישות יבדקו את האתר לפני שמסתמכים על התוצאה.',
    pages: 'עמודים שנבדקו', summary: 'סיכום', fail: 'לתיקון', warn: 'אזהרות', pass: 'עבר', manual: 'בדיקות ידניות', engine2: 'מובנה במנוע', where: 'איפה', sc: 'סעיף',
    log: 'יומן פניות נגישות', logNote: 'לפי תקנה 35א(ד), סטייה מהתקן אינה הפרה אם תוקנה תוך זמן סביר ולא יאוחר מ-60 יום מקבלת הודעה, ובינתיים יש לתת התאמה חלופית. תיעוד כל פנייה הוא קו ההגנה הראשון. (מידע כללי, לא ייעוץ משפטי.)',
    cols: ['תאריך קבלה', 'מאת', 'מה דווח', 'התאמה חלופית בינתיים', 'תוקן בתאריך', 'הערות'],
  } : {
    title: 'Quality check report', page: 'Page', date: 'Checked on', engine: 'Engine', standard: 'Standard', disclaimer: 'This is not a certificate of compliance and not legal advice.',
    note: 'Automated checks cover only part of the standard. The items under "Manual checks" need a person, and an accessibility professional should review the site before you rely on the result.',
    pages: 'Pages checked', summary: 'Summary', fail: 'To fix', warn: 'Warnings', pass: 'Passed', manual: 'Manual checks', engine2: 'Built into the engine', where: 'Where', sc: 'Ref.',
    log: 'Accessibility request log', logNote: 'Under regulation 35A(d), a deviation from the standard is not a breach if it is fixed within a reasonable time and no later than 60 days from receiving a notice; meanwhile an alternative arrangement must be offered. A record of each request is the first line of defence. (General information, not legal advice.)',
    cols: ['Received on', 'From', 'What was reported', 'Interim arrangement', 'Fixed on', 'Notes'],
  };
  const title = (site && site.title && (site.title[lang] || site.title.en)) || '';
  const row = (it) => `<li class="${it.status}"><b>${esc(L(it.title))}</b>${it.sc ? ` <span class="sc">${esc(T.sc)} ${esc(it.sc)}</span>` : ''}${it.detail ? `<br>${esc(L(it.detail))}` : ''}${it.found && it.found.length ? `<ul>${it.found.map((f) => `<li>${esc(f.text)}</li>`).join('')}</ul>` : ''}</li>`;
  const block = (head, list) => (list.length ? `<h2>${esc(head)} (${list.length})</h2><ul class="items">${list.map(row).join('')}</ul>` : '');
  const by = (pred) => result.items.filter(pred);
  return `<!doctype html>
<html lang="${he ? 'he' : 'en'}" dir="${he ? 'rtl' : 'ltr'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(T.title)}${title ? ' · ' + esc(title) : ''}</title>
<style>body{margin:0;background:#f6f5f1;color:#161714;font:16px/1.55 system-ui,"Segoe UI",Arial,sans-serif}main{max-width:860px;margin:0 auto;padding:32px 20px 64px}h1{font-size:30px;margin:0 0 8px}h2{font-size:20px;margin:32px 0 10px}.meta{color:#4a4b46;margin:0}.note{border-inline-start:4px solid #8a5a00;background:#fff4dd;padding:12px 14px;margin:20px 0}.items{list-style:none;padding:0;margin:0}.items>li{background:#fff;border:1px solid #dcdad2;border-radius:10px;padding:10px 14px;margin:8px 0}.items>li.fail{border-inline-start:6px solid #b3261e}.items>li.warn{border-inline-start:6px solid #8a5a00}.items>li.pass{border-inline-start:6px solid #1e6b34}.items>li.manual{border-inline-start:6px solid #34507a}.sc{color:#4a4b46;font-size:13px}table{border-collapse:collapse;width:100%;background:#fff}th,td{border:1px solid #b9b7ae;padding:8px;text-align:start;vertical-align:top;height:28px}th{background:#ecebe5}</style></head>
<body><main>
<h1>${esc(T.title)}</h1>
<p class="meta">${esc(T.page)}: ${esc(title)} · ${esc(T.date)}: ${esc(new Date(result.date).toLocaleString(he ? 'he-IL' : 'en-GB'))} · ${esc(T.engine)}: Studio Engine ${esc(version)}</p>
<p class="meta">${esc(T.standard)}: ${esc(L(STANDARD))}</p>
${result.pages ? `<p class="meta">${esc(T.pages)}: ${result.pages.map((p) => `${esc(p.name[he ? 'he' : 'en'] || p.name.en)} (${esc(p.file)})`).join(' · ')}</p>` : ''}
<p class="note"><strong>${esc(T.disclaimer)}</strong> ${esc(T.note)}</p>
<h2>${esc(T.summary)}</h2>
<ul><li>${esc(T.fail)}: ${result.summary.fail}</li><li>${esc(T.warn)}: ${result.summary.warn}</li><li>${esc(T.pass)}: ${result.summary.pass}</li><li>${esc(T.manual)}: ${result.summary.manual}</li></ul>
${block(T.fail, by((i) => i.status === 'fail'))}
${block(T.warn, by((i) => i.status === 'warn'))}
${block(T.pass, by((i) => i.status === 'pass' && i.group !== 'engine'))}
${block(T.engine2, by((i) => i.group === 'engine'))}
${block(T.manual, by((i) => i.status === 'manual'))}
<h2>${esc(T.log)}</h2>
<p>${esc(T.logNote)}</p>
<table><thead><tr>${T.cols.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: 8 }, () => `<tr>${T.cols.map(() => '<td></td>').join('')}</tr>`).join('')}</tbody></table>
</main></body></html>
`;
}
