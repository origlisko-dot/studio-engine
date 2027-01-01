// The neutral demo template. Every visible string is labelled sample copy; nothing here
// describes a real company, product, client or result. Replace it before publishing.

// v0.7 (D-036): a sample accessibility statement. The contact details are placeholders on purpose:
// the quality check fails the statement until a real name, phone or email and a review date are in.
// example.com is reserved for examples (RFC 2606), so the sample address can never reach anyone.
const SAMPLE_EMAIL = ['access', 'example.com'].join('@');
const accessSection = (uid) => ({ uid, type: 'access', params: {}, copy: {
  en: {
    heading: 'Accessibility statement', updated: 'DD.MM.YYYY (sample date)',
    body: 'Sample statement. We work to make this website accessible to people with disabilities, in line with the Equal Rights for Persons with Disabilities (Service Accessibility Adjustments) Regulations, 2013, and Israeli Standard SI 5568 at level AA. Replace this text with your own after a review.',
    adjustments: [
      'The page language and reading direction are set in the code.',
      'Every section starts with a heading, and the headings follow in order.',
      'The site can be used with a keyboard alone, with a visible focus outline.',
      '3D views have a text description and turn with the arrow keys.',
      'Moving content has a pause button, and animation stops when the device asks for reduced motion.',
      'Text and background colours were checked against the minimum contrast in the standard.',
    ],
    limitations: '', arrangements: '',
    contactName: 'Sample name (replace)', contactPhone: '000-0000000', contactEmail: SAMPLE_EMAIL, coordinator: '',
    response: 'If you find something on this site that is not accessible, please tell us by phone or email and we will fix it as soon as we can.',
  },
  he: {
    heading: 'הצהרת נגישות', updated: 'DD.MM.YYYY (תאריך לדוגמה)',
    body: 'הצהרה לדוגמה. אנחנו פועלים להנגשת האתר לאנשים עם מוגבלות, בהתאם לתקנות שוויון זכויות לאנשים עם מוגבלות (התאמות נגישות לשירות), התשע״ג-2013, ולתקן הישראלי ת״י 5568 ברמה AA. החליפו את הטקסט בנוסח שלכם אחרי בדיקה.',
    adjustments: [
      'שפת העמוד וכיוון הקריאה מוגדרים בקוד.',
      'כל מקטע נפתח בכותרת, והכותרות מסודרות לפי הסדר.',
      'אפשר להשתמש באתר במקלדת בלבד, עם סימון פוקוס גלוי.',
      'לתצוגות התלת-ממד יש תיאור טקסט, ואפשר לסובב אותן בחיצי המקלדת.',
      'לתוכן נע יש כפתור עצירה, והאנימציה נעצרת כשהמכשיר מבקש להפחית תנועה.',
      'צבעי הטקסט והרקע נבדקו מול יחס הניגודיות המינימלי שבתקן.',
    ],
    limitations: '', arrangements: '',
    contactName: 'שם לדוגמה (להחלפה)', contactPhone: '000-0000000', contactEmail: SAMPLE_EMAIL, coordinator: '',
    response: 'אם מצאתם באתר משהו שאינו נגיש, נשמח שתספרו לנו בטלפון או בדוא״ל, ונטפל בכך בהקדם.',
  } } });

export const DEMO_TEMPLATE = {
  version: 1,
  lang: 'en',
  theme: 'dark',
  style: 'studio',
  accent: '#d8fc83',
  title: { en: 'Sample product page — Studio Engine demo', he: 'עמוד מוצר לדוגמה — הדגמת Studio Engine' },
  // v0.8 (D-038): what search results and link previews show; the site address makes previews absolute.
  description: { en: 'Sample description for search results and link previews. Replace it with one or two real sentences about the page.', he: 'תיאור לדוגמה לתוצאות חיפוש ולתצוגה מקדימה של קישורים. החליפו במשפט או שניים אמיתיים על העמוד.' },
  url: '',
  sections: [
    { uid: 's1', type: 'header', params: {}, copy: {
      en: { brand: 'SAMPLE / BRAND', note: 'Demo template · all copy is sample text' },
      he: { brand: 'מותג / לדוגמה', note: 'תבנית הדגמה · כל הטקסטים לדוגמה' } } },
    { uid: 's2', type: 'hero3d', params: { shape: 'cylinder', material: 'carpaint', lighting: 'softbox', camera: 'threequarter', turntable: true }, copy: {
      en: { eyebrow: 'Sample copy', heading: 'A product page, composed from parts', body: 'This is placeholder text for a demo. Swap the object, the copy and the sections in the composer.' },
      he: { eyebrow: 'טקסט לדוגמה', heading: 'עמוד מוצר שמורכב מחלקים', body: 'זהו טקסט ממלא להדגמה. אפשר להחליף בבונה העמודים את האובייקט, הטקסט והמקטעים.' } } },
    { uid: 's3', type: 'statement', params: { effect: 'rise' }, copy: {
      en: { text: 'Built to move.', body: 'Sample copy: a kinetic headline that replays when it enters the screen.', replayLabel: 'Replay' },
      he: { text: 'נבנה כדי לזוז.', body: 'טקסט לדוגמה: כותרת בתנועה שמתנגנת כשהיא נכנסת למסך.', replayLabel: 'הפעלה חוזרת' } } },
    { uid: 's4', type: 'story', params: { shape: 'cylinder' }, copy: {
      en: { heading: '', sampleLabel: 'Sample copy', chapters: [] },
      he: { heading: '', sampleLabel: 'טקסט לדוגמה', chapters: [
        { eyebrow: '01 / צורה', title: 'אובייקט אחד, מכל זווית', body: 'טקסט לדוגמה: גללו כדי להזיז את המצלמה סביב המוצר.', lighting: 'softbox', material: 'carpaint', explode: 0, camera: { az: 34, el: 12, dist: 1.0, ty: 0 } },
        { eyebrow: '02 / חומר', title: 'אור שמראה את המשטח', body: 'טקסט לדוגמה: כל פרק יכול להחליף תאורה וחומר.', lighting: 'rim', material: 'metal', explode: 0, camera: { az: -28, el: 6, dist: 0.85, ty: 0.08 }, ease: 'inOutCubic' },
        { eyebrow: '03 / מבנה', title: 'מפורק לחלקים', body: 'טקסט לדוגמה: תצוגה מפורקת מסבירה את המבנה.', lighting: 'threepoint', material: 'ceramic', explode: 1, camera: { az: 62, el: 16, dist: 1.6, ty: 0.2 }, ease: 'inOutQuart' },
        { eyebrow: '04 / פרטים', title: 'קרוב לפרטים', body: 'טקסט לדוגמה: המצלמה מסתיימת על פרט.', lighting: 'sunset', material: 'iridescent', explode: 0.35, camera: { az: 120, el: 22, dist: 0.72, ty: 0.34 }, ease: 'expressive' },
        { eyebrow: '05 / מוכן', title: 'שוב בשלמותו', body: 'טקסט לדוגמה: סיימו על המוצר המורכב.', lighting: 'softbox', material: 'carpaint', explode: 0, camera: { az: -24, el: 8, dist: 1.12, ty: 0 }, ease: 'spring' },
      ] } } },
    { uid: 's5', type: 'features', params: {}, copy: {
      en: { heading: 'Sample feature grid', items: [
        { title: 'Feature one', body: 'Sample copy describing a benefit. Replace with a real, checked statement.' },
        { title: 'Feature two', body: 'Sample copy. Keep each point short and specific.' },
        { title: 'Feature three', body: 'Sample copy. Avoid claims you cannot support.' }] },
      he: { heading: 'רשת יתרונות לדוגמה', items: [
        { title: 'יתרון ראשון', body: 'טקסט לדוגמה שמתאר תועלת. החליפו בטענה אמיתית ובדוקה.' },
        { title: 'יתרון שני', body: 'טקסט לדוגמה. כל נקודה קצרה וספציפית.' },
        { title: 'יתרון שלישי', body: 'טקסט לדוגמה. בלי טענות שאי אפשר לגבות.' }] } } },
    { uid: 's6', type: 'compare', params: {}, copy: {
      en: { heading: 'Concept to render', body: 'Sample copy: drag the handle to compare two images (built-in demo panels until you add your own).', beforeLabel: 'Wireframe', afterLabel: 'Render', alt: 'Sample comparison: wireframe and rendered panel', handleLabel: 'Comparison position' },
      he: { heading: 'מקונספט להדמיה', body: 'טקסט לדוגמה: גררו את הידית כדי להשוות שתי תמונות (לוחות הדגמה מובנים עד שתוסיפו משלכם).', beforeLabel: 'שלד', afterLabel: 'הדמיה', alt: 'השוואה לדוגמה: שלד מול הדמיה', handleLabel: 'מיקום ההשוואה' } } },
    { uid: 's7', type: 'counter', params: {}, copy: {
      en: { heading: 'Sample figures', note: 'All three figures are sample values, not results.', replayLabel: 'Replay', items: [{ value: 12, label: 'Sample figure' }, { value: 3, label: 'Sample figure' }, { value: 99.9, label: 'Sample figure', suffix: '%', decimals: 1 }] },
      he: { heading: 'מספרים לדוגמה', note: 'שלושת המספרים הם ערכים לדוגמה, לא תוצאות.', replayLabel: 'הפעלה חוזרת', items: [{ value: 12, label: 'נתון לדוגמה' }, { value: 3, label: 'נתון לדוגמה' }, { value: 99.9, label: 'נתון לדוגמה', suffix: '%', decimals: 1 }] } } },
    { uid: 's8', type: 'marquee', params: { speed: 50 }, copy: {
      en: { label: 'Sample keywords', items: ['Sample keyword', 'Another keyword', 'Third keyword', 'Fourth keyword'], pauseLabel: 'Pause', playLabel: 'Play' },
      he: { label: 'מילות מפתח לדוגמה', items: ['מילת מפתח לדוגמה', 'מילה נוספת', 'מילה שלישית', 'מילה רביעית'], pauseLabel: 'עצירה', playLabel: 'הפעלה' } } },
    { uid: 's9', type: 'cta', params: {}, copy: {
      en: { heading: 'Sample call to action', body: 'Sample copy. Point the button at a real contact page before publishing.', button: 'Sample button', href: '' },
      he: { heading: 'קריאה לפעולה לדוגמה', body: 'טקסט לדוגמה. לפני פרסום חברו את הכפתור לעמוד יצירת קשר אמיתי.', button: 'כפתור לדוגמה', href: '' } } },
    accessSection('s11'),
    { uid: 's10', type: 'footer', params: {}, copy: {
      en: { text: 'Demo template made with Studio Engine. All text on this page is sample copy.' },
      he: { text: 'תבנית הדגמה שנבנתה עם Studio Engine. כל הטקסט בעמוד הוא לדוגמה.' } } },
  ],
};

// v0.6 (D-032): a darker "launch" template that uses the v0.6 materials and lighting (obsidian,
// pearl, frosted; noir and gallery) plus the specs and quote sections. Also sample copy only:
// the quote is labelled as a placeholder and the spec values are examples, not product data.
export const LAUNCH_TEMPLATE = {
  version: 1,
  lang: 'en',
  theme: 'dark',
  style: 'studio',
  accent: '#9cc4ff',
  title: { en: 'Sample launch page — Studio Engine demo', he: 'עמוד השקה לדוגמה — הדגמת Studio Engine' },
  description: { en: 'Sample description of a launch page for search results and link previews. Replace it before publishing.', he: 'תיאור לדוגמה של עמוד השקה לתוצאות חיפוש ולתצוגה מקדימה. החליפו לפני פרסום.' },
  url: '',
  sections: [
    { uid: 'l1', type: 'header', params: {}, copy: {
      en: { brand: 'SAMPLE / LAUNCH', note: 'Launch template · all copy is sample text' },
      he: { brand: 'השקה / לדוגמה', note: 'תבנית השקה · כל הטקסטים לדוגמה' } } },
    { uid: 'l2', type: 'hero3d', params: { shape: 'bottle', material: 'obsidian', lighting: 'noir', camera: 'hero', turntable: true }, copy: {
      en: { eyebrow: 'Sample launch', heading: 'Darker. Quieter. Sharper.', body: 'Placeholder copy for a launch page. One object, one hard light, nothing else on stage.' },
      he: { eyebrow: 'השקה לדוגמה', heading: 'כהה יותר. שקט יותר. חד יותר.', body: 'טקסט ממלא לעמוד השקה. אובייקט אחד, אור קשה אחד, ושום דבר אחר על הבמה.' } } },
    { uid: 'l3', type: 'statement', params: { effect: 'rise' }, copy: {
      en: { text: 'Made to be looked at.', body: 'Sample copy for the kinetic line.', replayLabel: 'Replay' },
      he: { text: 'נוצר כדי שיסתכלו עליו.', body: 'טקסט לדוגמה לשורה בתנועה.', replayLabel: 'הפעלה חוזרת' } } },
    { uid: 'l4', type: 'story', params: { shape: 'bottle' }, copy: {
      en: { heading: '', sampleLabel: 'Sample copy', chapters: [
        { eyebrow: '01 / Silhouette', title: 'Out of the dark', body: 'Sample copy: a single strip light draws the outline.', lighting: 'noir', material: 'obsidian', explode: 0, camera: { az: 30, el: 8, dist: 1.0, ty: 0 } },
        { eyebrow: '02 / Surface', title: 'Pearl under gallery light', body: 'Sample copy: an even overhead light shows the finish.', lighting: 'gallery', material: 'pearl', explode: 0, camera: { az: -35, el: 14, dist: 0.9, ty: 0.06 }, ease: 'inOutCubic' },
        { eyebrow: '03 / Inside', title: 'Every part, separated', body: 'Sample copy: the exploded view explains the build.', lighting: 'gallery', material: 'frosted', explode: 1, camera: { az: 60, el: 16, dist: 1.6, ty: 0.2 }, ease: 'inOutQuart' },
        { eyebrow: '04 / Ready', title: 'Back together', body: 'Sample copy: end on the assembled object.', lighting: 'noir', material: 'obsidian', explode: 0, camera: { az: -20, el: 6, dist: 1.1, ty: 0 }, ease: 'spring' },
      ] },
      he: { heading: '', sampleLabel: 'טקסט לדוגמה', chapters: [
        { eyebrow: '01 / צללית', title: 'מתוך החושך', body: 'טקסט לדוגמה: פס אור אחד משרטט את קו המתאר.', lighting: 'noir', material: 'obsidian', explode: 0, camera: { az: 30, el: 8, dist: 1.0, ty: 0 } },
        { eyebrow: '02 / משטח', title: 'פנינה באור גלריה', body: 'טקסט לדוגמה: אור עליון אחיד מראה את הגימור.', lighting: 'gallery', material: 'pearl', explode: 0, camera: { az: -35, el: 14, dist: 0.9, ty: 0.06 }, ease: 'inOutCubic' },
        { eyebrow: '03 / פנים', title: 'כל חלק בנפרד', body: 'טקסט לדוגמה: התצוגה המפורקת מסבירה את המבנה.', lighting: 'gallery', material: 'frosted', explode: 1, camera: { az: 60, el: 16, dist: 1.6, ty: 0.2 }, ease: 'inOutQuart' },
        { eyebrow: '04 / מוכן', title: 'שוב בשלמותו', body: 'טקסט לדוגמה: סיימו על האובייקט המורכב.', lighting: 'noir', material: 'obsidian', explode: 0, camera: { az: -20, el: 6, dist: 1.1, ty: 0 }, ease: 'spring' },
      ] } } },
    { uid: 'l5', type: 'specs', params: {}, copy: {
      en: { heading: 'Sample specifications', body: 'Example rows. Replace every value with checked product data.', note: 'All values above are examples, not measurements.', rows: [
        { label: 'Material', value: 'Sample value' }, { label: 'Finish', value: 'Sample value' }, { label: 'Height', value: '000 mm (example)' }, { label: 'Weight', value: '000 g (example)' }] },
      he: { heading: 'מפרט לדוגמה', body: 'שורות לדוגמה. החליפו כל ערך בנתון מוצר בדוק.', note: 'כל הערכים למעלה הם דוגמה, לא מדידות.', rows: [
        { label: 'חומר', value: 'ערך לדוגמה' }, { label: 'גימור', value: 'ערך לדוגמה' }, { label: 'גובה', value: '000 מ״מ (דוגמה)' }, { label: 'משקל', value: '000 גרם (דוגמה)' }] } } },
    { uid: 'l6', type: 'quote', params: {}, copy: {
      en: { text: 'Sample quote. Replace it with a real, approved quote or remove this section.', cite: 'Placeholder name, placeholder role' },
      he: { text: 'ציטוט לדוגמה. החליפו בציטוט אמיתי ומאושר או מחקו את המקטע.', cite: 'שם לדוגמה, תפקיד לדוגמה' } } },
    { uid: 'l7', type: 'cta', params: {}, copy: {
      en: { heading: 'Sample call to action', body: 'Sample copy. Point the button at a real page before publishing.', button: 'Sample button', href: '' },
      he: { heading: 'קריאה לפעולה לדוגמה', body: 'טקסט לדוגמה. לפני פרסום חברו את הכפתור לעמוד אמיתי.', button: 'כפתור לדוגמה', href: '' } } },
    accessSection('l9'),
    { uid: 'l8', type: 'footer', params: {}, copy: {
      en: { text: 'Launch template made with Studio Engine. All text on this page is sample copy.' },
      he: { text: 'תבנית השקה שנבנתה עם Studio Engine. כל הטקסט בעמוד הוא לדוגמה.' } } },
  ],
};



// Sample copy for section types that no template includes, used when such a section is added.
// The values are placeholders on purpose: the quality check reports them until they are replaced.
const textSample = (uid, en, he) => ({ uid, type: 'text', params: {}, copy: { en, he } });
export const SECTION_SAMPLES = {
  // v0.21 (D-064): expandable questions and answers. Sample copy only; replace before publishing.
  faq: { uid: 'q1', type: 'faq', params: {}, copy: {
    en: { heading: 'Common questions (sample)', body: 'Sample copy: answer the questions customers ask most often before they call.',
      items: [
        { q: 'Sample question one: how does it work?', a: 'Sample copy: write a clear, specific answer in one or two short sentences.' },
        { q: 'Sample question two: what is included?', a: 'Sample copy: list only what is actually included, with no unsupported promises.' },
        { q: 'Sample question three: how long does it take?', a: 'Sample copy: give a realistic range, or explain what it depends on.' },
      ] },
    he: { heading: 'שאלות נפוצות (לדוגמה)', body: 'טקסט לדוגמה: ענו כאן על השאלות שלקוחות שואלים הכי הרבה לפני שהם פונים אליכם.',
      items: [
        { q: 'שאלה לדוגמה אחת: איך זה עובד?', a: 'טקסט לדוגמה: כתבו תשובה ברורה וספציפית במשפט אחד או שניים.' },
        { q: 'שאלה לדוגמה שתיים: מה כלול בשירות?', a: 'טקסט לדוגמה: פרטו רק מה שבאמת כלול, בלי הבטחות שאי אפשר לעמוד מאחוריהן.' },
        { q: 'שאלה לדוגמה שלישית: כמה זמן זה לוקח?', a: 'טקסט לדוגמה: תנו טווח מציאותי, או הסבירו במה זה תלוי.' },
      ] } } },
  // v0.11 (D-042): sample finishes for the configurator. The names are labelled; the colours are only examples.
  configurator: { uid: 'g1', type: 'configurator', params: { shape: 'bottle', material: 'carpaint', lighting: 'softbox', camera: 'threequarter' }, copy: {
    en: { heading: 'Choose your finish', body: 'Sample copy: pick a finish and see it on the product, then ask about it.', product: 'Sample product', optionsLabel: '',
      options: [{ label: 'Sample blue', color: '#2b5cff', material: 'carpaint' }, { label: 'Sample red', color: '#c8102e', material: 'carpaint' }, { label: 'Sample graphite', color: '#3b3f45', material: 'satin' }],
      whatsapp: '000-0000000', askLabel: '', askText: '' },
    he: { heading: 'בחרו גימור', body: 'טקסט לדוגמה: בחרו גימור, ראו אותו על המוצר ושאלו עליו.', product: 'מוצר לדוגמה',
      options: [{ label: 'כחול לדוגמה', color: '#2b5cff', material: 'carpaint' }, { label: 'אדום לדוגמה', color: '#c8102e', material: 'carpaint' }, { label: 'גרפיט לדוגמה', color: '#3b3f45', material: 'satin' }] } } },
  // v0.10 (D-041): the sample notice names every item section 11 lists; it stays labelled as a sample.
  form: { uid: 'f1', type: 'form', params: {}, copy: {
    en: { heading: 'Send us a message', body: 'Sample copy: say when you answer, for example within one working day.', whatsapp: '000-0000000', email: '', endpoint: '', privacyLink: '', button: '',
      privacy: 'Sample notice, replace it: [business name] receives the details you send here in order to answer you. Sending them is voluntary; without them we cannot reply. We do not pass them on to anyone else. You may ask to see the details we hold about you and to correct them: [phone or email].' },
    he: { heading: 'שלחו לנו הודעה', body: 'טקסט לדוגמה: כתבו מתי אתם עונים, למשל תוך יום עבודה אחד.',
      privacy: 'הודעה לדוגמה, להחלפה: [שם העסק] מקבל את הפרטים שתשלחו כאן כדי לחזור אליכם. מסירת הפרטים היא מרצון; בלעדיהם לא נוכל לחזור אליכם. איננו מעבירים אותם לאף גורם אחר. אפשר לבקש לעיין בפרטים שלכם שנמצאים אצלנו ולתקן אותם: [טלפון או דוא״ל].' } } },
  text: textSample('t1', { heading: 'Sample heading', body: 'Sample copy. Write a paragraph here; an empty line starts a new one.' }, { heading: 'כותרת לדוגמה', body: 'טקסט לדוגמה. כתבו כאן פסקה; שורה ריקה פותחת פסקה חדשה.' }),
  // v0.14 (D-049): photo sections come without photos. The composer shows each empty place, and the
  // quality check reports them and the sample copy until real photos and words replace them.
  // v0.15 (D-051): the opening with a photo. The editor's switch keeps the 3D hero's words instead.
  heroimage: { uid: 'h1', type: 'heroimage', params: {}, copy: {
    en: { eyebrow: 'Sample eyebrow', heading: 'Sample headline: what you do, in one line', body: 'Sample copy: who you serve and where. Choose a real photo of your work, your team or your vehicles.', alt: '', layout: 'split' },
    he: { eyebrow: 'כותרת קטנה לדוגמה', heading: 'כותרת לדוגמה: מה אתם עושים, במשפט אחד', body: 'טקסט לדוגמה: למי אתם נותנים שירות ואיפה. בחרו תמונה אמיתית של העבודה, הצוות או הרכבים.' } } },
  image: { uid: 'i1', type: 'image', params: {}, copy: {
    en: { heading: 'Sample heading', body: 'Sample copy: a sentence about what the photo shows. Choose a real photo that you have the right to use.', alt: '', layout: 'end' },
    he: { heading: 'כותרת לדוגמה', body: 'טקסט לדוגמה: משפט על מה שרואים בתמונה. בחרו תמונה אמיתית שמותר לכם להשתמש בה.' } } },
  gallery: { uid: 'i2', type: 'gallery', params: {}, copy: {
    en: { heading: 'Our work (sample)', items: [{}, {}, {}] },
    he: { heading: 'מהעבודה שלנו (לדוגמה)', items: [{}, {}, {}] } } },
  // v0.25 (D-069): the Hebrew page shares the English screenshots until it gets its own.
  phone: { uid: 'd1', type: 'phone', params: {}, copy: {
    en: { eyebrow: 'Sample eyebrow', heading: 'Sample heading for your app', body: 'Sample copy: what people do with it. Choose up to five screenshots taken on a phone.', screens: [{}, {}] },
    he: { eyebrow: 'כותרת קטנה לדוגמה', heading: 'כותרת לדוגמה לאפליקציה שלכם', body: 'טקסט לדוגמה: מה עושים בה. בחרו עד חמישה צילומי מסך שצולמו בטלפון.' } } },
  laptop: { uid: 'd2', type: 'laptop', params: {}, copy: {
    en: { eyebrow: 'Sample eyebrow', heading: 'Sample heading for your software', body: 'Sample copy: what people do with it. Choose up to five screenshots taken on a computer.', screens: [{}, {}] },
    he: { eyebrow: 'כותרת קטנה לדוגמה', heading: 'כותרת לדוגמה לתוכנה שלכם', body: 'טקסט לדוגמה: מה עושים בה. בחרו עד חמישה צילומי מסך שצולמו במחשב.' } } },
  contact: { uid: 'c1', type: 'contact', params: {}, copy: {
    en: { heading: 'Contact', body: 'Sample copy: how to reach the business. Replace every detail below with real, checked details.', whatsapp: '000-0000000', whatsappText: 'Hello, I have a question about…', phone: '000-0000000', email: SAMPLE_EMAIL, address: 'Sample street 1, Sample city', hours: 'Sun–Thu 09:00–17:00 (sample)\nFri 09:00–13:00 (sample)' },
    he: { heading: 'יצירת קשר', body: 'טקסט לדוגמה: איך יוצרים קשר עם העסק. החליפו כל פרט למטה בפרטים אמיתיים ובדוקים.', whatsappText: 'שלום, יש לי שאלה לגבי…', address: 'רחוב לדוגמה 1, עיר לדוגמה', hours: 'א׳–ה׳ 09:00–17:00 (לדוגמה)\nו׳ 09:00–13:00 (לדוגמה)' } } },
};

// v0.9 (D-040): pages that can be added to a site, each with labelled sample copy. The composer gives
// every section a fresh uid. The accessibility page takes over a statement that is already on the
// site instead of adding a second one.
export const PAGE_TEMPLATES = {
  about: {
    slug: 'about', name: { en: 'About', he: 'אודות' },
    description: { en: 'Sample description of the About page for search results. Replace it with one or two real sentences.', he: 'תיאור לדוגמה של עמוד האודות לתוצאות חיפוש. החליפו במשפט או שניים אמיתיים.' },
    sections: [
      textSample('a1', { heading: 'Who we are (sample)', body: 'Sample copy: who you are, what you do and where you work. Replace it with your own story.\n\nSample copy: a second paragraph, for example how long you have been in the trade and what customers can expect.' },
        { heading: 'מי אנחנו (לדוגמה)', body: 'טקסט לדוגמה: מי אתם, מה אתם עושים ואיפה אתם עובדים. החליפו בסיפור שלכם.\n\nטקסט לדוגמה: פסקה שנייה, למשל כמה זמן אתם בתחום ומה לקוחות יכולים לצפות לקבל.' }),
      { uid: 'a2', type: 'quote', params: {}, copy: {
        en: { text: 'Sample quote. Replace it with a real, approved quote from a customer, or remove this section.', cite: 'Placeholder name, placeholder city' },
        he: { text: 'ציטוט לדוגמה. החליפו בציטוט אמיתי ומאושר של לקוח, או מחקו את המקטע.', cite: 'שם לדוגמה, עיר לדוגמה' } } },
    ],
  },
  services: {
    slug: 'services', name: { en: 'Services', he: 'שירותים' },
    description: { en: 'Sample description of the services page for search results. Replace it with one or two real sentences.', he: 'תיאור לדוגמה של עמוד השירותים לתוצאות חיפוש. החליפו במשפט או שניים אמיתיים.' },
    sections: [
      { uid: 'v1', type: 'features', params: {}, copy: {
        en: { heading: 'What we do (sample)', items: [
          { title: 'Sample service one', body: 'Sample copy: what the service is and who it is for.' },
          { title: 'Sample service two', body: 'Sample copy: keep each description short and specific.' },
          { title: 'Sample service three', body: 'Sample copy: say what is included, not what is promised.' }] },
        he: { heading: 'מה אנחנו עושים (לדוגמה)', items: [
          { title: 'שירות לדוגמה אחד', body: 'טקסט לדוגמה: מה השירות ולמי הוא מתאים.' },
          { title: 'שירות לדוגמה שני', body: 'טקסט לדוגמה: כל תיאור קצר וספציפי.' },
          { title: 'שירות לדוגמה שלישי', body: 'טקסט לדוגמה: כתבו מה כלול, לא מה מובטח.' }] } } },
      { uid: 'v2', type: 'cta', params: {}, copy: {
        en: { heading: 'Sample call to action', body: 'Sample copy. Point the button at your contact page, for example contact.html.', button: 'Sample button', href: '' },
        he: { heading: 'קריאה לפעולה לדוגמה', body: 'טקסט לדוגמה. חברו את הכפתור לעמוד יצירת הקשר, למשל contact.html.', button: 'כפתור לדוגמה', href: '' } } },
    ],
  },
  contact: {
    slug: 'contact', name: { en: 'Contact', he: 'יצירת קשר' },
    description: { en: 'Sample description of the contact page for search results. Replace it with the real ways to reach you.', he: 'תיאור לדוגמה של עמוד יצירת הקשר לתוצאות חיפוש. החליפו בדרכים האמיתיות ליצור איתכם קשר.' },
    sections: [SECTION_SAMPLES.contact, SECTION_SAMPLES.form],
  },
  accessibility: {
    slug: 'accessibility', name: { en: 'Accessibility', he: 'נגישות' },
    description: { en: 'The accessibility statement of this site: what was made accessible, known limitations, and how to reach us about accessibility.', he: 'הצהרת הנגישות של האתר: מה הונגש, מגבלות ידועות ואיך פונים אלינו בנושא נגישות.' },
    sections: [accessSection('x1')],
  },
  blank: {
    slug: 'page', name: { en: 'New page', he: 'עמוד חדש' }, description: { en: '', he: '' },
    sections: [SECTION_SAMPLES.text],
  },
};

// v0.11 (D-043): a site for a local service business (delivery, installation, repairs). Hebrew first,
// five pages: WhatsApp-first contact with a form, and the accessibility statement on a page of its
// own. Every string is labelled sample copy and describes no real business.
const localText = (uid, en, he) => ({ uid, type: 'text', params: {}, copy: { en, he } });
// A copy of a sample section without the fields the business details fill.
const strip = (sec, fields) => { const s = JSON.parse(JSON.stringify(sec)); for (const l of ['en', 'he']) for (const f of fields) if (s.copy && s.copy[l]) delete s.copy[l][f]; return s; };
export const LOCAL_TEMPLATE = {
  version: 1,
  lang: 'he',
  theme: 'light',
  style: 'friendly',
  accent: '#1f5fd6',
  title: { en: 'Sample local business — Studio Engine template', he: 'עסק מקומי לדוגמה — תבנית Studio Engine' },
  description: { en: 'Sample description of a local service business for search results and link previews. Replace it with one or two real sentences.', he: 'תיאור לדוגמה של עסק שירות מקומי לתוצאות חיפוש ולתצוגה מקדימה של קישורים. החליפו במשפט או שניים אמיתיים.' },
  url: '',
  sections: [
    { uid: 'b1', type: 'header', params: {}, copy: {
      en: { note: 'Local business template · sample text' },
      he: { note: 'תבנית עסק מקומי · טקסט לדוגמה' } } },
    { uid: 'b2', type: 'hero3d', params: { shape: 'cylinder', material: 'satin', lighting: 'softbox', camera: 'threequarter', turntable: true }, copy: {
      en: { eyebrow: 'Sample copy', heading: 'Your service, at your door', body: 'Sample copy: one sentence on what the business does and where. Replace it with your own.' },
      he: { eyebrow: 'טקסט לדוגמה', heading: 'השירות שלכם, עד הדלת', body: 'טקסט לדוגמה: משפט אחד על מה העסק עושה ואיפה. החליפו בנוסח שלכם.' } } },
    { uid: 'b3', type: 'features', params: {}, copy: {
      en: { heading: 'Why customers call us (sample)', items: [
        { title: 'Sample reason one', body: 'Sample copy: a specific benefit that a customer can check.' },
        { title: 'Sample reason two', body: 'Sample copy: for example your service area or your hours.' },
        { title: 'Sample reason three', body: 'Sample copy: write only what you can stand behind.' }] },
      he: { heading: 'למה פונים אלינו (לדוגמה)', items: [
        { title: 'סיבה לדוגמה אחת', body: 'טקסט לדוגמה: יתרון ספציפי שלקוח יכול לבדוק.' },
        { title: 'סיבה לדוגמה שתיים', body: 'טקסט לדוגמה: למשל אזור השירות או שעות הפעילות.' },
        { title: 'סיבה לדוגמה שלוש', body: 'טקסט לדוגמה: כתבו רק מה שאפשר לעמוד מאחוריו.' }] } } },
    { uid: 'b4', type: 'cta', params: {}, copy: {
      en: { heading: 'Need us today? (sample)', body: 'Sample copy: the contact page has WhatsApp, phone and a form.', button: 'To the contact page', href: 'contact.html' },
      he: { heading: 'צריכים אותנו היום? (לדוגמה)', body: 'טקסט לדוגמה: בעמוד יצירת הקשר יש וואטסאפ, טלפון וטופס.', button: 'לעמוד יצירת הקשר', href: 'contact.html' } } },
    { uid: 'b5', type: 'footer', params: {}, copy: {
      en: { text: 'Local business template made with Studio Engine. All text on this site is sample copy.' },
      he: { text: 'תבנית עסק מקומי שנבנתה עם Studio Engine. כל הטקסט באתר הוא לדוגמה.' } } },
  ],
  pages: [
    { uid: 'bp1', slug: 'services', name: { en: 'Services', he: 'שירותים' }, description: PAGE_TEMPLATES.services.description,
      sections: [{ ...PAGE_TEMPLATES.services.sections[0], uid: 'bs1' },
        localText('bs2', { heading: 'Where we work (sample)', body: 'Sample copy: list the towns and neighbourhoods you actually serve, and your hours.' }, { heading: 'איפה אנחנו עובדים (לדוגמה)', body: 'טקסט לדוגמה: פרטו את הערים והשכונות שבהן אתם נותנים שירות בפועל, ואת שעות הפעילות.' })] },
    { uid: 'bp2', slug: 'about', name: { en: 'About', he: 'אודות' }, description: PAGE_TEMPLATES.about.description,
      sections: [{ ...PAGE_TEMPLATES.about.sections[0], uid: 'ba1' },
        // v0.14 (D-049): a place for a real photo of the team; the composer shows it as "choose an image" until then.
        { uid: 'ba3', type: 'image', params: {}, copy: {
          en: { heading: 'Our team (sample)', body: 'Sample copy: a sentence about the people who come to your door. Add a real photo of the team, with their permission.', alt: '', layout: 'end' },
          he: { heading: 'הצוות שלנו (לדוגמה)', body: 'טקסט לדוגמה: משפט על האנשים שמגיעים אליכם. הוסיפו תמונה אמיתית של הצוות, באישורם.' } } },
        { ...PAGE_TEMPLATES.about.sections[1], uid: 'ba2' }] },
    { uid: 'bp3', slug: 'contact', name: { en: 'Contact', he: 'יצירת קשר' }, description: PAGE_TEMPLATES.contact.description,
      sections: [strip({ ...SECTION_SAMPLES.contact, uid: 'bc1' }, ['whatsapp', 'phone', 'email', 'address', 'hours']), strip({ ...SECTION_SAMPLES.form, uid: 'bc2' }, ['whatsapp', 'email'])] },
    { uid: 'bp4', slug: 'accessibility', name: { en: 'Accessibility', he: 'נגישות' }, description: PAGE_TEMPLATES.accessibility.description,
      sections: [strip(accessSection('bx1'), ['contactPhone', 'contactEmail'])] },
  ],
  // v0.13 (D-046): typed once, shown wherever a section leaves the field empty. Sample values, labelled.
  business: {
    name: { en: 'SAMPLE / BUSINESS', he: 'עסק / לדוגמה' },
    phone: '000-0000000', whatsapp: '000-0000000', email: SAMPLE_EMAIL,
    address: { en: 'Sample street 1, Sample city', he: 'רחוב לדוגמה 1, עיר לדוגמה' },
    hours: { en: 'Sun–Thu 09:00–17:00 (sample)\nFri 09:00–13:00 (sample)', he: 'א׳–ה׳ 09:00–17:00 (לדוגמה)\nו׳ 09:00–13:00 (לדוגמה)' },
  },
};

export const TEMPLATES = { demo: DEMO_TEMPLATE, launch: LAUNCH_TEMPLATE, local: LOCAL_TEMPLATE };
