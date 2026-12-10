// The neutral demo template. Every visible string is labelled sample copy; nothing here
// describes a real company, product, client or result. Replace it before publishing.

export const DEMO_TEMPLATE = {
  version: 1,
  lang: 'en',
  theme: 'dark',
  accent: '#d8fc83',
  title: { en: 'Sample product page — Studio Engine demo', he: 'עמוד מוצר לדוגמה — הדגמת Studio Engine' },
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
        { eyebrow: '05 / מוכן', title: 'שוב בשלמותו', body: 'טקסט לדוגמה: סיימו על המוצר המורכב.', lighting: 'softbox', material: 'carpaint', explode: 0, camera: { az: 200, el: 8, dist: 1.12, ty: 0 }, ease: 'spring' },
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
    { uid: 's10', type: 'footer', params: {}, copy: {
      en: { text: 'Demo template made with Studio Engine. All text on this page is sample copy.' },
      he: { text: 'תבנית הדגמה שנבנתה עם Studio Engine. כל הטקסט בעמוד הוא לדוגמה.' } } },
  ],
};
