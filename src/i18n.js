// Lab / catalog strings (English + Hebrew) and demo params per language.
// Hebrew strings are demo copy written for this lab, not client content.

export const LANGS = { ltr: 'en', rtl: 'he' };

const ui = {
  en: {
    'cx.title': 'FORM / Page composer', 'cx.tag': 'Page composer · v0.17', 'cx.panel': 'Composer', 'cx.site': 'Site', 'cx.lang': 'Page language', 'cx.theme': 'Theme', 'cx.dark': 'Dark', 'cx.light': 'Light', 'cx.accent': 'Accent',
    'cx.sections': 'Sections', 'cx.addType': 'Section type', 'cx.add': 'Add section', 'cx.export': 'Export site (.zip)', 'cx.json': 'Download site.json', 'cx.reset': 'Apply template', 'cx.template': 'Template', 'cx.tplDemo': 'Product page (demo)', 'cx.tplLaunch': 'Dark launch', 'cx.tplLocal': 'Local business (5 pages, Hebrew first)', 'cx.undo': 'Undo', 'cx.redo': 'Redo', 'cx.history': 'History', 'cx.undone': 'Undone', 'cx.redone': 'Redone', 'cx.share': 'Copy share link', 'cx.shareLabel': 'Share link (the whole page is inside the link; nothing is uploaded)', 'cx.shareCopied': 'Share link copied', 'cx.shareReady': 'Share link ready (copy it from the field)', 'cx.shareLoaded': 'Page loaded from a share link', 'cx.shareBad': 'The share link could not be read; your saved page was kept', 'cx.shareLong': 'The link is long; some apps may cut it',
    'cx.exportNote': 'The ZIP is a static folder: unzip it and serve it with any static server (python3 -m http.server). Nothing is uploaded or deployed.',
    'cx.preview': 'Live preview', 'cx.width': 'Preview width', 'cx.desktop': 'Desktop', 'cx.mobile': 'Mobile', 'cx.up': 'Move up', 'cx.down': 'Move down', 'cx.remove': 'Remove',
    'cx.moved': 'Section moved to position', 'cx.removed': 'Removed', 'cx.added': 'Added', 'cx.copy': 'Copy', 'cx.copyLang': 'Copy language', 'cx.params': 'Component params', 'cx.resetParams': 'Reset params',
    'cx.badjson': 'Invalid JSON — the preview keeps the last valid value', 'cx.defaultJson': 'Empty = the component\'s sample content', 'cx.fallbackEn': 'Empty = use the English value', 'cx.none': 'Select a section to edit it.',
    'cx.resetConfirm': 'Replace the current page with the selected template? (Undo can bring it back.)', 'cx.resetDone': 'Template restored', 'cx.exporting': 'Building the ZIP…', 'cx.exported': 'Site exported', 'cx.exportFailed': 'Export failed', 'cx.files': 'files',
    'cx.quality': 'Quality check', 'cx.qualityNote': 'Automated checks against SI 5568 (level AA), the accessibility statement and the content. Not a certificate: the report also lists what a person has to check.', 'cx.audit': 'Run the check', 'cx.auditDone': 'Quality check done', 'cx.auditShort': 'quality check',
    'cx.aFail': 'to fix', 'cx.aWarn': 'warnings', 'cx.aPass': 'passed', 'cx.aManual': 'manual checks', 'cx.aEngine': 'built into the engine', 'cx.go': 'Go to section', 'cx.reportIn': 'the ZIP includes accessibility-report.html', 'cx.fillAdj': 'Fill the adjustments from the quality check (only what passed)', 'cx.filledAdj': 'Adjustments filled from the quality check',
    'cx.pageTitle': 'Page title (browser tab and search results)', 'cx.desc': 'Description (search results and link previews)', 'cx.url': 'Site address (makes link previews and search work)',
    'cx.newSite': 'New site…', 'cx.wzTitle': 'New site', 'cx.wzType': 'What kind of site?', 'cx.wzLang': 'Page language', 'cx.wzBiz': 'Business details (optional; you can fill them in later)', 'cx.wzNote': 'This replaces the site you are editing. Undo brings it back.', 'cx.wzCreate': 'Create the site', 'cx.cancel': 'Cancel', 'cx.wzDone': 'New site created',
    'cx.business': 'Business details', 'cx.businessNote': 'Typed once and used across the site: contact details, the form, the accessibility statement, the header and the details for search engines. A value typed in a section wins.',
    'cx.bizName': 'Business name', 'cx.bizPhone': 'Phone', 'cx.bizWhatsapp': 'WhatsApp', 'cx.bizEmail': 'Email', 'cx.bizAddress': 'Address', 'cx.bizHours': 'Opening hours (one line per row)', 'cx.bizHint': 'Empty = from the business details', 'cx.bizHintNone': 'Can come from the business details above',
    'cx.reviewTitle': 'Notes and status', 'cx.mark': 'Status', 'cx.markNone': 'No status', 'cx.markCleared': 'Status cleared', 'cx.notes': 'Notes', 'cx.notesCount': 'Notes', 'cx.notesNone': 'No notes yet.',
    'cx.notesShowDone': 'Show resolved notes', 'cx.notesHideDone': 'Hide resolved notes', 'cx.noteNew': 'New note', 'cx.me': 'Your name (shown with your notes)', 'cx.noteAdd': 'Add note', 'cx.noteAdded': 'Note added',
    'cx.notesPrivate': 'Notes and status are for you and your client. They travel in share links and are never published.', 'cx.noName': 'No name', 'cx.noteResolved': 'resolved', 'cx.replies': 'Replies',
    'cx.replyDelete': 'Delete reply', 'cx.replyDeleted': 'Reply deleted', 'cx.noteReply': 'Reply', 'cx.noteDone': 'Mark as resolved', 'cx.noteReopen': 'Reopen', 'cx.noteDelete': 'Delete', 'cx.noteSend': 'Send',
    'cx.noteReplyLabel': 'Your reply', 'cx.noteReplied': 'Reply added', 'cx.noteReopenedMsg': 'Note reopened', 'cx.noteResolvedMsg': 'Note marked as resolved', 'cx.noteDeleted': 'Note deleted. Undo brings it back.',
    'cx.inbox': 'Notes and status', 'cx.inboxEmpty': 'Nothing open. To leave a note or mark a section, select it and open "Notes and status" at the top of the editor.', 'cx.inboxDone': 'Every note is resolved and every marked section is ready.', 'cx.openNotes': 'Open notes',
    'cx.saved': 'Saved in this browser', 'cx.savedAgain': 'Saved again', 'cx.saveFailed': 'Not saved: the browser blocked saving or is out of space. Save a project file now (Ctrl+S) to keep your work.',
    'cx.duplicate': 'Duplicate', 'cx.duplicated': 'Duplicated', 'cx.undoHint': 'Undo (Ctrl+Z) brings it back',
    'cx.areas': 'Composer areas', 'cx.jSite': 'Site', 'cx.jBiz': 'Business', 'cx.jPages': 'Pages', 'cx.jSections': 'Sections', 'cx.jEdit': 'Edit', 'cx.jReview': 'Notes', 'cx.jCheck': 'Check', 'cx.jExport': 'Export', 'cx.keysShort': 'Shortcuts',
    'cx.keys': 'Keyboard shortcuts', 'cx.kUndo': 'Undo (outside text fields, which keep their own undo)', 'cx.kRedo': 'Redo', 'cx.kNav': 'In the section list: the previous or the next section',
    'cx.kMove': 'In the section list: move the section up or down', 'cx.kDup': 'In the section list: duplicate the section', 'cx.kDel': 'In the section list: remove the section (Undo brings it back)',
    'cx.kNote': 'In a note or a reply: add it', 'cx.kHelp': 'Open this list (outside text fields)', 'cx.kMac': 'On a Mac, ⌘ works instead of Ctrl.', 'cx.close': 'Close',
    'cx.listKeys': 'In the list: ↑ ↓ move between sections, Alt+↑ ↓ moves one, Shift+Alt+↓ duplicates it, Delete removes it.',
    'cx.project': 'Project', 'cx.open': 'Open project…', 'cx.saveFile': 'Save project file', 'cx.kSave': 'Save a project file with the photos (in text fields too)',
    'cx.fileNone': 'This site is only in this browser. Save a project file to keep a copy with its photos.', 'cx.fileSaved': 'Project file saved', 'cx.fileOpened': 'Opened from a file', 'cx.fileChanged': 'changed since',
    'cx.savingFile': 'Making the project file…', 'cx.saveFileFailed': 'The project file could not be made', 'cx.photos': 'Photos', 'cx.photosNotHere': 'Photos not on this device, so not in it',
    'cx.reading': 'Reading the file…', 'cx.openTitle': 'Open project', 'cx.openGo': 'Open', 'cx.openCancelled': 'Not opened; nothing changed',
    'cx.kindProject': 'A FORM project file: the whole site with its photos, notes and status marks.', 'cx.kindExport': 'An exported site: its pages, words and photos. Notes and status marks are never part of an export.', 'cx.kindJson': 'A site file without photos: the pages and words only.',
    'cx.oSite': 'Site', 'cx.oUntitled': 'No name yet', 'cx.oPages': 'Pages', 'cx.oSections': 'Sections', 'cx.oPhotos': 'Photos in the file', 'cx.oPhotosOut': 'Photos the site uses that the file does not have', 'cx.oSaved': 'Saved',
    'cx.openUnsaved': 'The site you are editing has changes that are not in a project file.', 'cx.openSaveFirst': 'Save it first', 'cx.openReplace': 'Opening replaces the site you are editing. Undo brings it back until the page is reloaded.',
    'cx.opening': 'Opening: keeping the photos on this device', 'cx.openingPhoto': 'Opening: photo', 'cx.opened': 'Opened', 'cx.photosBad': 'Photos that could not be read', 'cx.photosOut': 'Photos not in the file', 'cx.openUndo': 'Undo brings back the site you were editing',
    'cx.openBad': 'This file cannot be opened: it is not a project file, an exported site or a site.json. Nothing changed.', 'cx.openBig': 'This file is larger than 300 MB. Nothing changed.', 'cx.openDamaged': 'This file is damaged: part of it does not match its checksum. Nothing changed.',
    'cx.dropHere': 'Drop the file to open the project', 'cx.dropOnlyProject': 'Only a project file, an exported site or a site.json can be dropped here',
    'cx.wzHero': 'Top of the home page', 'cx.wzHero3d': 'A 3D view (ready at once)', 'cx.wzHeroPhoto': 'A photo of your work, team or vehicles (you choose it next)',
    'cx.heroIs3d': 'The top of this page shows a 3D view. A photo of your work, your team or your vehicles often suits a local business better. The words stay when you switch.',
    'cx.heroIsPhoto': 'The top of this page shows a photo. You can switch back to the 3D view; the words stay.',
    'cx.heroUsePhoto': 'Use a photo instead', 'cx.heroUse3d': 'Use the 3D view instead', 'cx.heroToPhoto': 'The top of the page now shows a photo. Choose it below.', 'cx.heroTo3d': 'The top of the page now shows the 3D view.',
    'cx.imgChoose': 'Choose an image…', 'cx.imgReplace': 'Replace the image…', 'cx.imgOwn': 'Choose one for this page…', 'cx.imgHint': 'JPEG, PNG or WebP. It is resized and kept in this browser only, so keep your original.',
    'cx.imgRemove': 'Remove image', 'cx.imgRemoved': 'Image removed', 'cx.imgWorking': 'Preparing the image…', 'cx.imgAdded': 'Image added', 'cx.imgBad': 'The browser cannot read this file as an image. Try a JPEG, PNG or WebP file.',
    'cx.imgBig': 'This file is larger than 40 MB. Choose a smaller photo.', 'cx.imgStore': 'The browser could not keep the image on this device (private browsing, or no space left).', 'cx.imgMissingHere': 'This image is not on this device. Open the project file that has it, or choose it again.', 'cx.imgInherited': 'From the English page',
    'cx.listAdd': 'Add', 'cx.listJson': 'Advanced: edit as JSON', 'cx.listFallback': 'The Hebrew page shows the English items.', 'cx.listCopyEn': 'Copy the English items to translate them',
    'cx.style': 'Style', 'cx.styleStudio': 'Studio: dark, grotesk type', 'cx.styleEditorial': 'Magazine: serif headlines, paper tones', 'cx.styleFriendly': 'Friendly: rounded, warm, big buttons',
    'cx.motion': 'Motion', 'cx.motionOff': 'Off: nothing moves as the page scrolls', 'cx.motionSubtle': 'Subtle: sections enter gently (recommended)', 'cx.motionLively': 'Lively: more movement, photos drift',
    'cx.motionNote': 'Visitors whose device asks for less motion see none. The preview plays entrances only when you ask: ▶ Motion above the preview, or ▶ in a section\'s look and motion.',
    'cx.look': 'Look and motion', 'cx.auto': 'Automatic', 'cx.lookEnter': 'Entrance', 'cx.lookBg': 'Background', 'cx.lookSpace': 'Spacing', 'cx.lookAlign': 'Alignment',
    'cx.enterNone': 'None: shown at once', 'cx.enterFade': 'Fade in', 'cx.enterRise': 'Rise', 'cx.enterZoom': 'Grow into place', 'cx.enterSlide': 'Slide in from the side', 'cx.enterUncover': 'Uncover from the side', 'cx.enterOffSite': 'the site\'s motion is off',
    'cx.bgPlain': 'Page', 'cx.bgTint': 'Tinted', 'cx.bgAccent': 'Accent colour', 'cx.bgInvert': 'Inverted: light on a dark page, dark on a light one',
    'cx.spaceCompact': 'Compact', 'cx.spaceRoomy': 'Roomy', 'cx.alignStart': 'Start of the line', 'cx.alignCenter': 'Centre',
    'cx.play': '▶ Play the entrance', 'cx.playAll': '▶ Motion', 'cx.playing': 'Playing entrances', 'cx.playOff': 'The site\'s motion is off: nothing enters as the page scrolls.',
    'cx.playStill': 'Less motion is asked for (on this device, or with "Reduce motion"), so nothing moves here. Visitors who ask for it see no motion either.',
    'cx.playNone': 'Nothing to play here: the first screen never waits. Scroll the preview to the sections further down.',
    'cx.playNoneSec': 'This section\'s entrance is "None: shown at once", so there is nothing to play.',
    'cx.pages': 'Pages', 'cx.addPageType': 'Page type', 'cx.addPage': 'Add page',
    'cx.pg.about': 'About', 'cx.pg.services': 'Services', 'cx.pg.contact': 'Contact', 'cx.pg.accessibility': 'Accessibility statement', 'cx.pg.blank': 'Blank page',
    'cx.pageUp': 'Move page up', 'cx.pageDown': 'Move page down', 'cx.pageRemove': 'Delete page',
    'cx.homeNote': 'This is the home page (index.html). Its title and description are in the Site settings above.',
    'cx.sharedNote': 'Every page shows the home page\'s header and footer; edit them on the home page.',
    'cx.pageName': 'Page name (in the menu and as the page heading)', 'cx.pageSlug': 'Page address', 'cx.pageDesc': 'Description (search results and link previews)', 'cx.pageAt': 'Published at',
    'cx.slug.empty': 'Type an address.', 'cx.slug.format': 'Use lower-case English letters, digits and hyphens.', 'cx.slug.reserved': 'The export uses this name for its own files; choose another.', 'cx.slug.taken': 'Another page already has this address.', 'cx.slugTry': 'Try',
    'cx.pageAdded': 'Page added', 'cx.pageRemoved': 'Page deleted (Undo brings it back)', 'cx.pageMoved': 'Page moved to position', 'cx.pageShown': 'Editing page', 'cx.statementMoved': 'the accessibility statement moved to this page', 'cx.maxPages': 'A site can have up to 12 pages.',
    'cx.checkingPage': 'Checking page', 'cx.aPages': 'Pages checked', 'cx.goPage': 'Go to page', 'cx.linkHere': 'Links open in the exported site, not in the composer',
    'doc.title': 'FORM / Studio Engine — Motion Lab',
    'catalog.title': 'FORM / Studio Engine — Component catalog',
    'nav.lab': 'Lab', 'nav.catalog': 'Catalog', 'nav.composer': 'Composer',
    'brand.tag': 'Independent creative systems · R01',
    'brand.lab': 'LAB / 001',
    'intro.eyebrow': 'Studio engine / component library',
    'intro.h1a': 'Motion is', 'intro.h1b': 'material.',
    'intro.p': 'A working experiment in tactile interfaces, generative graphics and real-time product storytelling. Interact with each module.',
    'toolbar.label': 'Preview settings',
    'toolbar.palette': 'Palette', 'palette.acid': 'Acid / graphite', 'palette.cobalt': 'Cobalt / graphite', 'palette.copper': 'Copper / graphite',
    'toolbar.speed': 'Motion speed', 'toolbar.speedAria': 'Animation duration',
    'toolbar.reduce': 'Reduce motion', 'toolbar.live': 'Live preview', 'toolbar.reduced': 'Reduced motion',
    'toolbar.dir': 'עברית (RTL)', 'toolbar.dirBack': 'English (LTR)', 'toolbar.dirAria': 'Text direction',
    'grid.label': 'Component demonstrations',
    'copy': 'Copy ID', 'copied': 'Copied: ', 'idShown': 'Component ID: ',
    'studio3d.title': '00 / Studio renderer', 'studio3d.tag': 'THREE.JS · PBR · IBL · POST', 'studio3d.foot': 'Physically based materials, procedural studio lighting, soft shadows and a progressive final render. Drop your own .glb.',
    'story3d.title': '01 / Scroll story', 'story3d.tag': 'TIMELINE · SCROLL-LINKED CAMERA · CHAPTERS', 'story3d.foot': 'Scroll inside this frame: the camera follows a keyframed path, and each chapter switches light, material and the exploded view.',
    'webgl.title': '01 / Real-time object', 'webgl.tag': '3D · PROCEDURAL MESH', 'webgl.foot': 'Real geometry, lighting and drag interaction.',
    'magnet.title': '02 / Magnetic action', 'magnet.tag': 'POINTER / CSS', 'magnet.foot': 'Responsive motion with a bounded pull.',
    'morph.title': '03 / Morph CTA', 'morph.tag': 'SHAPE', 'morph.foot': 'Changes shape on hover or tap.',
    'material.title': '04 / Tactile surface', 'material.tag': 'LIGHT / TILT', 'material.foot': 'Pointer-driven material and depth.',
    'type.title': '05 / Kinetic type', 'type.tag': 'STAGGER', 'type.foot': 'Editorial character animation.',
    'scroll.title': '06 / Scroll narrative', 'scroll.tag': 'SCROLL INSIDE ↓', 'scroll.foot': 'Scroll-linked chapters, native scrolling.',
    'field.title': '07 / Generative field', 'field.tag': 'CANVAS / LIVE', 'field.foot': 'Procedural particles respond to your pointer.',
    'spotlight.title': '08 / Spotlight', 'spotlight.tag': 'CURSOR / LIGHT', 'spotlight.foot': 'A soft light follows the pointer and reveals a grid.',
    'compare.title': '09 / Before–after', 'compare.tag': 'COMPARE / RANGE', 'compare.foot': 'Drag, click or use the arrow keys.',
    'marquee.title': '10 / Marquee', 'marquee.tag': 'TICKER / LOOP', 'marquee.foot': 'Infinite ticker with a pause button; stops off screen.',
    'counter.title': '11 / Counters', 'counter.tag': 'NUMBERS / IN VIEW', 'counter.foot': 'Counts up when scrolled into view.',
    'toolbar.theme': 'Light theme', 'toolbar.themeBack': 'Dark theme',
    'status.compare': '09 / Comparison at ',
    'cat.editor': 'Live params', 'cat.reset': 'Reset', 'cat.callback': 'callback (set in code)', 'cat.badjson': 'Invalid JSON — keeping the last valid value', 'cat.jump': 'Jump to',
    'status.magnet': '02 / Magnetic action activated — demo only.',
    'status.morph.on': '03 / Shape state: expanded', 'status.morph.off': '03 / Shape state: default',
    'status.material': '04 / Surface activated — demo only.',
    'status.type': '05 / Typography animation replayed.',
    'pipe.title': 'Production pipeline', 'pipe.tag': 'Workflow / not autonomous yet',
    'pipe.1': 'Research & direction', 'pipe.1p': 'Source references, brief, storyboard and measurable goal.',
    'pipe.2': 'Design & assets', 'pipe.2p': 'Responsive frames, original geometry and motion rules.',
    'pipe.3': 'Engineering', 'pipe.3p': 'Reusable components, business logic and integrations.',
    'pipe.4': 'Quality gate', 'pipe.4p': 'Test accessibility, performance, mobile and core flows.',
    'cat.h1': 'Component catalog', 'cat.intro': 'Every component: its params, a live demo and its registry ID. Params are the same for every language; the demos follow the direction toggle.',
    'cat.params': 'Params', 'cat.usage': 'Usage', 'cat.colName': 'Name', 'cat.colType': 'Type', 'cat.colDefault': 'Default', 'cat.colDesc': 'Description',
    'cat.fallback': 'Fallback', 'cat.cleanup': 'destroy() releases', 'cat.limit': 'Limitation', 'cat.tech': 'Technology', 'cat.interaction': 'Interaction',
    'cat.destroy': 'Destroy', 'cat.mount': 'Mount', 'cat.mounted': 'mounted', 'cat.destroyed': 'destroyed',
  },
  he: {
    'cx.title': 'FORM / בונה עמודים', 'cx.tag': 'בונה עמודים · גרסה 0.17', 'cx.panel': 'בונה עמודים', 'cx.site': 'אתר', 'cx.lang': 'שפת העמוד', 'cx.theme': 'ערכת צבע', 'cx.dark': 'כהה', 'cx.light': 'בהירה', 'cx.accent': 'צבע הדגשה',
    'cx.sections': 'מקטעים', 'cx.addType': 'סוג מקטע', 'cx.add': 'הוספת מקטע', 'cx.export': 'ייצוא אתר (zip)', 'cx.json': 'הורדת site.json', 'cx.reset': 'החלת תבנית', 'cx.template': 'תבנית', 'cx.tplDemo': 'עמוד מוצר (הדגמה)', 'cx.tplLaunch': 'השקה כהה', 'cx.tplLocal': 'עסק מקומי (5 עמודים, בעברית)', 'cx.undo': 'ביטול פעולה', 'cx.redo': 'חזרה על פעולה', 'cx.history': 'היסטוריה', 'cx.undone': 'הפעולה בוטלה', 'cx.redone': 'הפעולה שוחזרה', 'cx.share': 'העתקת קישור לשיתוף', 'cx.shareLabel': 'קישור לשיתוף (כל העמוד נמצא בתוך הקישור; שום דבר לא מועלה)', 'cx.shareCopied': 'הקישור הועתק', 'cx.shareReady': 'הקישור מוכן (אפשר להעתיק מהשדה)', 'cx.shareLoaded': 'העמוד נטען מקישור שיתוף', 'cx.shareBad': 'לא ניתן לקרוא את קישור השיתוף; העמוד השמור נשאר', 'cx.shareLong': 'הקישור ארוך; אפליקציות מסוימות עלולות לקצר אותו',
    'cx.exportNote': 'קובץ ה-ZIP הוא תיקייה סטטית: חלצו אותה והריצו עם כל שרת סטטי (python3 -m http.server). שום דבר לא מועלה או נפרס.',
    'cx.preview': 'תצוגה חיה', 'cx.width': 'רוחב תצוגה', 'cx.desktop': 'מחשב', 'cx.mobile': 'נייד', 'cx.up': 'הזזה למעלה', 'cx.down': 'הזזה למטה', 'cx.remove': 'הסרה',
    'cx.moved': 'המקטע הוזז למיקום', 'cx.removed': 'הוסר', 'cx.added': 'נוסף', 'cx.copy': 'טקסט', 'cx.copyLang': 'שפת הטקסט', 'cx.params': 'פרמטרים של הרכיב', 'cx.resetParams': 'איפוס פרמטרים',
    'cx.badjson': 'JSON לא תקין — התצוגה שומרת את הערך התקין האחרון', 'cx.defaultJson': 'ריק = תוכן הדוגמה של הרכיב', 'cx.fallbackEn': 'ריק = הערך באנגלית', 'cx.none': 'בחרו מקטע לעריכה.',
    'cx.resetConfirm': 'להחליף את העמוד הנוכחי בתבנית שנבחרה? (אפשר לבטל עם "ביטול פעולה")', 'cx.resetDone': 'התבנית שוחזרה', 'cx.exporting': 'בונה את קובץ ה-ZIP…', 'cx.exported': 'האתר יוצא', 'cx.exportFailed': 'הייצוא נכשל', 'cx.files': 'קבצים',
    'cx.quality': 'בדיקת איכות', 'cx.qualityNote': 'בדיקות אוטומטיות מול ת״י 5568 (רמה AA), הצהרת הנגישות והתוכן. זה לא אישור: הדוח מפרט גם מה אדם צריך לבדוק.', 'cx.audit': 'הרצת הבדיקה', 'cx.auditDone': 'בדיקת האיכות הסתיימה', 'cx.auditShort': 'בדיקת איכות',
    'cx.aFail': 'לתיקון', 'cx.aWarn': 'אזהרות', 'cx.aPass': 'עברו', 'cx.aManual': 'בדיקות ידניות', 'cx.aEngine': 'מובנה במנוע', 'cx.go': 'מעבר למקטע', 'cx.reportIn': 'קובץ ה-ZIP כולל את accessibility-report.html', 'cx.fillAdj': 'מילוי ההתאמות מבדיקת האיכות (רק מה שעבר)', 'cx.filledAdj': 'ההתאמות מולאו מבדיקת האיכות',
    'cx.pageTitle': 'כותרת העמוד (בלשונית הדפדפן ובתוצאות חיפוש)', 'cx.desc': 'תיאור (בתוצאות חיפוש ובתצוגה מקדימה של קישורים)', 'cx.url': 'כתובת האתר (מאפשרת תצוגה מקדימה וחיפוש)',
    'cx.newSite': 'אתר חדש…', 'cx.wzTitle': 'אתר חדש', 'cx.wzType': 'איזה אתר?', 'cx.wzLang': 'שפת העמוד', 'cx.wzBiz': 'פרטי העסק (רשות; אפשר למלא גם אחר כך)', 'cx.wzNote': 'זה מחליף את האתר שעורכים עכשיו. "ביטול פעולה" מחזיר אותו.', 'cx.wzCreate': 'יצירת האתר', 'cx.cancel': 'ביטול', 'cx.wzDone': 'נוצר אתר חדש',
    'cx.business': 'פרטי העסק', 'cx.businessNote': 'מקלידים פעם אחת, והפרטים מופיעים בכל האתר: פרטי הקשר, הטופס, הצהרת הנגישות, הכותרת והפרטים למנועי חיפוש. ערך שמוקלד במקטע גובר.',
    'cx.bizName': 'שם העסק', 'cx.bizPhone': 'טלפון', 'cx.bizWhatsapp': 'וואטסאפ', 'cx.bizEmail': 'דוא״ל', 'cx.bizAddress': 'כתובת', 'cx.bizHours': 'שעות פתיחה (כל שורה מוצגת בנפרד)', 'cx.bizHint': 'ריק = מפרטי העסק', 'cx.bizHintNone': 'אפשר למלא בפרטי העסק למעלה',
    'cx.reviewTitle': 'הערות וסימון', 'cx.mark': 'סימון', 'cx.markNone': 'ללא סימון', 'cx.markCleared': 'הסימון הוסר', 'cx.notes': 'הערות', 'cx.notesCount': 'הערות', 'cx.notesNone': 'עדיין אין הערות.',
    'cx.notesShowDone': 'הצגת הערות שטופלו', 'cx.notesHideDone': 'הסתרת הערות שטופלו', 'cx.noteNew': 'הערה חדשה', 'cx.me': 'השם שלך (יופיע ליד ההערות שלך)', 'cx.noteAdd': 'הוספת הערה', 'cx.noteAdded': 'ההערה נוספה',
    'cx.notesPrivate': 'ההערות והסימון הם בשבילך ובשביל הלקוח. הם עוברים בקישורי שיתוף ולעולם לא מתפרסמים.', 'cx.noName': 'ללא שם', 'cx.noteResolved': 'טופלה', 'cx.replies': 'תשובות',
    'cx.replyDelete': 'מחיקת התשובה', 'cx.replyDeleted': 'התשובה נמחקה', 'cx.noteReply': 'השבה', 'cx.noteDone': 'סימון כטופלה', 'cx.noteReopen': 'פתיחה מחדש', 'cx.noteDelete': 'מחיקה', 'cx.noteSend': 'שליחה',
    'cx.noteReplyLabel': 'התשובה שלך', 'cx.noteReplied': 'התשובה נוספה', 'cx.noteReopenedMsg': 'ההערה נפתחה מחדש', 'cx.noteResolvedMsg': 'ההערה סומנה כטופלה', 'cx.noteDeleted': 'ההערה נמחקה. "ביטול פעולה" מחזיר אותה.',
    'cx.inbox': 'הערות וסימון', 'cx.inboxEmpty': 'אין משהו פתוח. כדי להשאיר הערה או לסמן מקטע, בחרו אותו ופתחו את "הערות וסימון" בראש העורך.', 'cx.inboxDone': 'כל ההערות טופלו וכל המקטעים המסומנים מוכנים.', 'cx.openNotes': 'הערות פתוחות',
    'cx.saved': 'נשמר בדפדפן הזה', 'cx.savedAgain': 'נשמר שוב', 'cx.saveFailed': 'לא נשמר: הדפדפן חסם את השמירה או שאין בו מקום. שמרו עכשיו קובץ פרויקט (\u2066Ctrl+S\u2069) כדי לשמור את העבודה.',
    'cx.duplicate': 'שכפול', 'cx.duplicated': 'שוכפל', 'cx.undoHint': 'ביטול פעולה (\u2066Ctrl+Z\u2069) מחזיר אותו',
    'cx.areas': 'אזורי בונה העמודים', 'cx.jSite': 'אתר', 'cx.jBiz': 'עסק', 'cx.jPages': 'עמודים', 'cx.jSections': 'מקטעים', 'cx.jEdit': 'עריכה', 'cx.jReview': 'הערות', 'cx.jCheck': 'בדיקה', 'cx.jExport': 'ייצוא', 'cx.keysShort': 'קיצורים',
    'cx.keys': 'קיצורי מקלדת', 'cx.kUndo': 'ביטול פעולה (מחוץ לשדות טקסט, שיש להם ביטול משלהם)', 'cx.kRedo': 'חזרה על הפעולה', 'cx.kNav': 'ברשימת המקטעים: המקטע הקודם או הבא',
    'cx.kMove': 'ברשימת המקטעים: הזזת המקטע למעלה או למטה', 'cx.kDup': 'ברשימת המקטעים: שכפול המקטע', 'cx.kDel': 'ברשימת המקטעים: הסרת המקטע (ביטול פעולה מחזיר אותו)',
    'cx.kNote': 'בהערה או בתשובה: הוספה', 'cx.kHelp': 'פתיחת הרשימה הזו (מחוץ לשדות טקסט)', 'cx.kMac': 'במק, ⌘ עובד במקום Ctrl.', 'cx.close': 'סגירה',
    'cx.listKeys': 'ברשימה: \u2066↑ ↓\u2069 עוברים בין מקטעים, \u2066Alt+↑ ↓\u2069 מזיז מקטע, \u2066Shift+Alt+↓\u2069 משכפל אותו, \u2066Delete\u2069 מסיר אותו.',
    'cx.project': 'פרויקט', 'cx.open': 'פתיחת פרויקט…', 'cx.saveFile': 'שמירת קובץ פרויקט', 'cx.kSave': 'שמירת קובץ פרויקט עם התמונות (גם מתוך שדה טקסט)',
    'cx.fileNone': 'האתר הזה שמור רק בדפדפן הזה. שמרו קובץ פרויקט כדי שיהיה עותק עם התמונות.', 'cx.fileSaved': 'קובץ פרויקט נשמר', 'cx.fileOpened': 'נפתח מקובץ', 'cx.fileChanged': 'יש שינויים מאז',
    'cx.savingFile': 'מכין את קובץ הפרויקט…', 'cx.saveFileFailed': 'לא ניתן היה ליצור את קובץ הפרויקט', 'cx.photos': 'תמונות', 'cx.photosNotHere': 'תמונות שאינן במכשיר הזה ולכן לא נכללו',
    'cx.reading': 'קורא את הקובץ…', 'cx.openTitle': 'פתיחת פרויקט', 'cx.openGo': 'פתיחה', 'cx.openCancelled': 'לא נפתח; שום דבר לא השתנה',
    'cx.kindProject': 'קובץ פרויקט של FORM: כל האתר, עם התמונות, ההערות והסימונים.', 'cx.kindExport': 'אתר מיוצא: העמודים, המילים והתמונות. הערות וסימונים אף פעם לא נכללים בייצוא.', 'cx.kindJson': 'קובץ אתר בלי תמונות: רק העמודים והמילים.',
    'cx.oSite': 'אתר', 'cx.oUntitled': 'עדיין בלי שם', 'cx.oPages': 'עמודים', 'cx.oSections': 'מקטעים', 'cx.oPhotos': 'תמונות בקובץ', 'cx.oPhotosOut': 'תמונות שהאתר משתמש בהן ואינן בקובץ', 'cx.oSaved': 'נשמר',
    'cx.openUnsaved': 'באתר שאתם עורכים יש שינויים שלא נשמרו בקובץ פרויקט.', 'cx.openSaveFirst': 'קודם לשמור אותו', 'cx.openReplace': 'הפתיחה מחליפה את האתר שאתם עורכים. "ביטול פעולה" מחזיר אותו, עד שהעמוד נטען מחדש.',
    'cx.opening': 'פותח: שומר את התמונות במכשיר הזה', 'cx.openingPhoto': 'פותח: תמונה', 'cx.opened': 'נפתח', 'cx.photosBad': 'תמונות שלא נקראו', 'cx.photosOut': 'תמונות שאינן בקובץ', 'cx.openUndo': '"ביטול פעולה" מחזיר את האתר הקודם',
    'cx.openBad': 'אי אפשר לפתוח את הקובץ: הוא לא קובץ פרויקט, אתר מיוצא או site.json. שום דבר לא השתנה.', 'cx.openBig': 'הקובץ גדול מ-300MB. שום דבר לא השתנה.', 'cx.openDamaged': 'הקובץ פגום: חלק ממנו לא תואם לסכום הביקורת שלו. שום דבר לא השתנה.',
    'cx.dropHere': 'שחררו את הקובץ כדי לפתוח את הפרויקט', 'cx.dropOnlyProject': 'אפשר לשחרר כאן רק קובץ פרויקט, אתר מיוצא או site.json',
    'cx.wzHero': 'בראש דף הבית', 'cx.wzHero3d': 'תצוגת תלת-ממד (מוכנה מיד)', 'cx.wzHeroPhoto': 'תמונה של העבודה, הצוות או הרכבים (בוחרים אותה אחר כך)',
    'cx.heroIs3d': 'בראש העמוד מוצגת תצוגת תלת-ממד. לעסק מקומי מתאימה לרוב יותר תמונה של העבודה, הצוות או הרכבים. הטקסט נשאר כשמחליפים.',
    'cx.heroIsPhoto': 'בראש העמוד מוצגת תמונה. אפשר לחזור לתצוגת התלת-ממד; הטקסט נשאר.',
    'cx.heroUsePhoto': 'להחליף לתמונה', 'cx.heroUse3d': 'להחליף לתלת-ממד', 'cx.heroToPhoto': 'בראש העמוד מוצגת עכשיו תמונה. בחרו אותה למטה.', 'cx.heroTo3d': 'בראש העמוד מוצגת עכשיו תצוגת התלת-ממד.',
    'cx.imgChoose': 'בחירת תמונה…', 'cx.imgReplace': 'החלפת התמונה…', 'cx.imgOwn': 'בחירת תמונה לעמוד הזה…', 'cx.imgHint': 'JPEG,\u200f PNG או WebP. התמונה מוקטנת ונשמרת רק בדפדפן הזה, אז שמרו את המקור.',
    'cx.imgRemove': 'הסרת התמונה', 'cx.imgRemoved': 'התמונה הוסרה', 'cx.imgWorking': 'מכינים את התמונה…', 'cx.imgAdded': 'התמונה נוספה', 'cx.imgBad': 'הדפדפן לא מצליח לקרוא את הקובץ כתמונה. נסו קובץ JPEG,\u200f PNG או WebP.',
    'cx.imgBig': 'הקובץ גדול מ-40MB. בחרו תמונה קטנה יותר.', 'cx.imgStore': 'הדפדפן לא הצליח לשמור את התמונה במכשיר הזה (גלישה בסתר, או שאין מקום).', 'cx.imgMissingHere': 'התמונה לא נמצאת במכשיר הזה. פתחו את קובץ הפרויקט שבו היא נמצאת, או בחרו אותה שוב.', 'cx.imgInherited': 'מהעמוד באנגלית',
    'cx.listAdd': 'הוספה', 'cx.listJson': 'מתקדם: עריכה כ-JSON', 'cx.listFallback': 'העמוד בעברית מציג את הפריטים באנגלית.', 'cx.listCopyEn': 'העתקת הפריטים מאנגלית לתרגום',
    'cx.style': 'סגנון', 'cx.styleStudio': 'סטודיו: כהה, טיפוגרפיה חדה', 'cx.styleEditorial': 'מגזין: כותרות סריף, גווני נייר', 'cx.styleFriendly': 'ידידותי: מעוגל, חם, כפתורים גדולים',
    'cx.motion': 'תנועה', 'cx.motionOff': 'כבויה: שום דבר לא זז בגלילה', 'cx.motionSubtle': 'עדינה: המקטעים נכנסים בעדינות (מומלץ)', 'cx.motionLively': 'חיה: יותר תנועה, התמונות נעות לאט',
    'cx.motionNote': 'מי שהמכשיר שלו מבקש פחות תנועה לא רואה תנועה בכלל. התצוגה מציגה כניסות רק כשמבקשים: "▶ תנועה" מעל התצוגה, או ▶ במראה ובתנועה של מקטע.',
    'cx.look': 'מראה ותנועה', 'cx.auto': 'אוטומטי', 'cx.lookEnter': 'כניסה', 'cx.lookBg': 'רקע', 'cx.lookSpace': 'מרווחים', 'cx.lookAlign': 'יישור',
    'cx.enterNone': 'בלי: מופיע מיד', 'cx.enterFade': 'הופעה הדרגתית', 'cx.enterRise': 'עלייה למקום', 'cx.enterZoom': 'גדילה למקום', 'cx.enterSlide': 'החלקה מהצד', 'cx.enterUncover': 'חשיפה מהצד', 'cx.enterOffSite': 'התנועה באתר כבויה',
    'cx.bgPlain': 'כמו העמוד', 'cx.bgTint': 'גוון עדין', 'cx.bgAccent': 'צבע ההדגשה', 'cx.bgInvert': 'הפוך: בהיר בעמוד כהה, כהה בעמוד בהיר',
    'cx.spaceCompact': 'צפוף', 'cx.spaceRoomy': 'מרווח', 'cx.alignStart': 'תחילת השורה', 'cx.alignCenter': 'מרכז',
    'cx.play': '▶ הצגת הכניסה', 'cx.playAll': '▶ תנועה', 'cx.playing': 'מציג כניסות', 'cx.playOff': 'התנועה באתר כבויה: שום דבר לא נכנס בגלילה.',
    'cx.playStill': 'התבקשה פחות תנועה (במכשיר הזה או ב"הפחתת תנועה"), ולכן שום דבר לא זז כאן. גם מבקרים שמבקשים זאת לא רואים תנועה.',
    'cx.playNone': 'אין כאן מה להציג: המסך הראשון אף פעם לא מחכה. גללו בתצוגה אל המקטעים שלמטה.',
    'cx.playNoneSec': 'הכניסה של המקטע הזה היא "בלי: מופיע מיד", ולכן אין מה להציג.',
    'cx.pages': 'עמודים', 'cx.addPageType': 'סוג עמוד', 'cx.addPage': 'הוספת עמוד',
    'cx.pg.about': 'אודות', 'cx.pg.services': 'שירותים', 'cx.pg.contact': 'יצירת קשר', 'cx.pg.accessibility': 'הצהרת נגישות', 'cx.pg.blank': 'עמוד ריק',
    'cx.pageUp': 'העברת העמוד למעלה', 'cx.pageDown': 'העברת העמוד למטה', 'cx.pageRemove': 'מחיקת העמוד',
    'cx.homeNote': 'זהו דף הבית (index.html). הכותרת והתיאור שלו נמצאים בהגדרות האתר למעלה.',
    'cx.sharedNote': 'בכל העמודים מופיעות הכותרת העליונה והתחתונה של דף הבית; עורכים אותן בדף הבית.',
    'cx.pageName': 'שם העמוד (בתפריט וככותרת העמוד)', 'cx.pageSlug': 'כתובת העמוד', 'cx.pageDesc': 'תיאור (בתוצאות חיפוש ובתצוגה מקדימה של קישורים)', 'cx.pageAt': 'יפורסם בכתובת',
    'cx.slug.empty': 'הקלידו כתובת.', 'cx.slug.format': 'השתמשו באותיות אנגליות קטנות, בספרות ובמקפים.', 'cx.slug.reserved': 'השם הזה שמור לקבצים של הייצוא; בחרו שם אחר.', 'cx.slug.taken': 'לעמוד אחר כבר יש את הכתובת הזו.', 'cx.slugTry': 'אפשר',
    'cx.pageAdded': 'נוסף עמוד', 'cx.pageRemoved': 'העמוד נמחק (ביטול פעולה מחזיר אותו)', 'cx.pageMoved': 'העמוד הועבר למקום', 'cx.pageShown': 'עורכים את העמוד', 'cx.statementMoved': 'הצהרת הנגישות הועברה לעמוד הזה', 'cx.maxPages': 'באתר יכולים להיות עד 12 עמודים.',
    'cx.checkingPage': 'בודקים את העמוד', 'cx.aPages': 'עמודים שנבדקו', 'cx.goPage': 'מעבר לעמוד', 'cx.linkHere': 'קישורים נפתחים באתר המיוצא, לא בבונה העמודים',
    'doc.title': 'FORM / Studio Engine — מעבדת תנועה',
    'catalog.title': 'FORM / Studio Engine — קטלוג רכיבים',
    'nav.lab': 'מעבדה', 'nav.catalog': 'קטלוג', 'nav.composer': 'בונה עמודים',
    'brand.tag': 'מערכות יצירתיות עצמאיות · R01',
    'brand.lab': 'מעבדה / 001',
    'intro.eyebrow': 'מנוע סטודיו / ספריית רכיבים',
    'intro.h1a': 'תנועה היא', 'intro.h1b': 'חומר.',
    'intro.p': 'ניסוי חי בממשקים מוחשיים, גרפיקה יוצרת וסיפור מוצר בזמן אמת. נסו כל רכיב בעצמכם.',
    'toolbar.label': 'הגדרות תצוגה',
    'toolbar.palette': 'פלטה', 'palette.acid': 'חומצה / גרפיט', 'palette.cobalt': 'קובלט / גרפיט', 'palette.copper': 'נחושת / גרפיט',
    'toolbar.speed': 'מהירות תנועה', 'toolbar.speedAria': 'משך האנימציה',
    'toolbar.reduce': 'הפחתת תנועה', 'toolbar.live': 'תצוגה חיה', 'toolbar.reduced': 'תנועה מופחתת',
    'toolbar.dir': 'עברית (RTL)', 'toolbar.dirBack': 'English (LTR)', 'toolbar.dirAria': 'כיוון הטקסט',
    'grid.label': 'הדגמות רכיבים',
    'copy': 'העתקת מזהה', 'copied': 'הועתק: ', 'idShown': 'מזהה רכיב: ',
    'studio3d.title': '00 / רנדרר סטודיו', 'studio3d.tag': 'THREE.JS · חומרים פיזיקליים · תאורת סביבה', 'studio3d.foot': 'חומרים מבוססי פיזיקה, תאורת סטודיו פרוצדורלית, צללים רכים ורינדור סופי מצטבר. אפשר לגרור קובץ glb משלכם.',
    'story3d.title': '01 / סיפור בגלילה', 'story3d.tag': 'ציר זמן · מצלמה מקושרת לגלילה · פרקים', 'story3d.foot': 'גללו בתוך המסגרת: המצלמה נעה במסלול, וכל פרק מחליף תאורה, חומר ותצוגה מפורקת.',
    'webgl.title': '01 / אובייקט בזמן אמת', 'webgl.tag': 'תלת-ממד · רשת פרוצדורלית', 'webgl.foot': 'גאומטריה, תאורה וגרירה אמיתיות.',
    'magnet.title': '02 / פעולה מגנטית', 'magnet.tag': 'מצביע / CSS', 'magnet.foot': 'תנועה רספונסיבית עם משיכה מוגבלת.',
    'morph.title': '03 / כפתור משתנה', 'morph.tag': 'צורה', 'morph.foot': 'משנה צורה במעבר עכבר או בהקשה.',
    'material.title': '04 / משטח מישושי', 'material.tag': 'אור / הטיה', 'material.foot': 'חומר ועומק לפי תנועת המצביע.',
    'type.title': '05 / טיפוגרפיה קינטית', 'type.tag': 'הדרגתי', 'type.foot': 'אנימציית אותיות בסגנון עריכה.',
    'scroll.title': '06 / סיפור בגלילה', 'scroll.tag': 'גללו בפנים ↓', 'scroll.foot': 'פרקים הקשורים לגלילה, גלילה מקורית.',
    'field.title': '07 / שדה גנרטיבי', 'field.tag': 'קנבס / חי', 'field.foot': 'חלקיקים פרוצדורליים מגיבים למצביע שלכם.',
    'spotlight.title': '08 / זרקור', 'spotlight.tag': 'סמן / אור', 'spotlight.foot': 'אור רך עוקב אחרי המצביע וחושף רשת.',
    'compare.title': '09 / לפני–אחרי', 'compare.tag': 'השוואה / מחוון', 'compare.foot': 'גררו, לחצו או השתמשו בחצים.',
    'marquee.title': '10 / סרט נע', 'marquee.tag': 'טיקר / לולאה', 'marquee.foot': 'סרט אינסופי עם כפתור עצירה; נעצר מחוץ למסך.',
    'counter.title': '11 / מונים', 'counter.tag': 'מספרים / בתצוגה', 'counter.foot': 'סופר כלפי מעלה כשהרכיב נכנס לתצוגה.',
    'toolbar.theme': 'ערכת צבעים בהירה', 'toolbar.themeBack': 'ערכת צבעים כהה',
    'status.compare': '09 / השוואה ב-',
    'cat.editor': 'פרמטרים חיים', 'cat.reset': 'איפוס', 'cat.callback': 'פונקציה (מוגדרת בקוד)', 'cat.badjson': 'JSON לא תקין — נשמר הערך התקין האחרון', 'cat.jump': 'מעבר אל',
    'status.magnet': '02 / הפעולה המגנטית הופעלה — הדגמה בלבד.',
    'status.morph.on': '03 / מצב הצורה: מורחב', 'status.morph.off': '03 / מצב הצורה: רגיל',
    'status.material': '04 / המשטח הופעל — הדגמה בלבד.',
    'status.type': '05 / אנימציית הטיפוגרפיה הופעלה מחדש.',
    'pipe.title': 'תהליך הפקה', 'pipe.tag': 'זרימת עבודה / עדיין לא אוטונומי',
    'pipe.1': 'מחקר וכיוון', 'pipe.1p': 'מקורות השראה, בריף, סטוריבורד ויעד מדיד.',
    'pipe.2': 'עיצוב ונכסים', 'pipe.2p': 'מסגרות רספונסיביות, גאומטריה מקורית וכללי תנועה.',
    'pipe.3': 'הנדסה', 'pipe.3p': 'רכיבים לשימוש חוזר, לוגיקה עסקית ואינטגרציות.',
    'pipe.4': 'שער איכות', 'pipe.4p': 'בדיקות נגישות, ביצועים, מובייל וזרימות מרכזיות.',
    'cat.h1': 'קטלוג רכיבים', 'cat.intro': 'כל רכיב: הפרמטרים שלו, הדגמה חיה והמזהה ברישום. הפרמטרים זהים בכל שפה; ההדגמות עוקבות אחרי מתג הכיוון.',
    'cat.params': 'פרמטרים', 'cat.usage': 'שימוש', 'cat.colName': 'שם', 'cat.colType': 'סוג', 'cat.colDefault': 'ברירת מחדל', 'cat.colDesc': 'תיאור',
    'cat.fallback': 'גיבוי', 'cat.cleanup': 'destroy() משחרר', 'cat.limit': 'מגבלה', 'cat.tech': 'טכנולוגיה', 'cat.interaction': 'אינטראקציה',
    'cat.destroy': 'הרס', 'cat.mount': 'הרכבה', 'cat.mounted': 'מורכב', 'cat.destroyed': 'הושמד',
  },
};

/** @param {'en'|'he'} lang */
export const t = (lang, key) => ui[lang][key] ?? ui.en[key] ?? key;

/**
 * Demo params for a component in a language.
 * @param {string} key  Component key.
 * @param {'en'|'he'} lang
 * @param {(msg:string)=>void} report  Status reporter (aria-live line).
 */
export function demoParams(key, lang, report) {
  const he = lang === 'he';
  switch (key) {
    case 'studio3d': {
      // ?quality=high (etc.) pins the tier for screenshots or slow machines; default stays 'auto'.
      const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('quality') : null;
      const quality = ['low', 'medium', 'high', 'ultra'].includes(q) ? { quality: q } : {};
      return { ...quality, ...(he ? {
        label: 'תצוגת מוצר תלת-ממדית אינטראקטיבית',
        ui: {
          hud: 'גררו לסיבוב · גלגלת או צביטה לזום', loading: 'טוען את מנוע הרינדור…', fallback: 'מוצג הרנדרר הקל',
          pause: 'עצירת סיבוב', resume: 'פטיפון', final: 'רינדור סופי', finalOn: 'רינדור סופי פעיל', exportPng: 'ייצוא PNG', exportVideo: 'ייצוא וידאו', recording: 'מקליט סיבוב {pct}%', videoDone: 'הווידאו נשמר: {s} שנ׳, {fps} פריימים לשנייה', videoUnsupported: 'הדפדפן הזה לא יכול להקליט וידאו', videoFailed: 'ייצוא הווידאו נכשל', load: 'טעינת glb',
          drop: 'גררו לכאן קובץ glb', badFile: 'לא ניתן לקרוא את הקובץ כמודל glb.', loaded: 'המודל נטען',
          progress: 'רינדור סופי {n}/{total}', done: 'הרינדור הסופי הושלם ({total} דגימות)',
          material: 'חומר', lighting: 'תאורה', camera: 'מצלמה', quality: 'איכות',
          m_glass: 'זכוכית', m_frosted: 'זכוכית חלבית', m_pearl: 'פנינה', m_obsidian: 'אובסידיאן', m_metal: 'מתכת מלוטשת', m_brushed: 'מתכת מוברשת', m_gold: 'זהב', m_carpaint: 'צבע רכב', m_ceramic: 'קרמיקה', m_rubber: 'גומי', m_fabric: 'בד', m_iridescent: 'ססגוני', m_satin: 'סאטן', m_clay: 'חימר',
          l_softbox: 'סופטבוקס', l_threepoint: 'שלוש נקודות', l_rim: 'אור קצה', l_gallery: 'גלריה', l_noir: 'נואר', l_sunset: 'שקיעה', l_room: 'חדר',
          c_threequarter: 'שלושה רבעים', c_front: 'חזית', c_hero: 'גיבור (נמוך)', c_high: 'גבוה', c_close: 'תקריב',
        },
      } : {}) };
    }
    case 'story3d':
      return he ? {
        label: 'סיפור מוצר בתלת-ממד', sampleLabel: 'טקסט לדוגמה',
        ui: { loading: 'טוען את סיפור התלת-ממד…', nav: 'פרקים', chapter: 'פרק {n}', still: 'תמונת פרק {n}: {title}', rendering: 'מרנדר תמונות לפרקים…' },
        chapters: [
          { eyebrow: '01 / צורה', title: 'אובייקט אחד, מכל זווית', body: 'טקסט לדוגמה: גללו כדי להזיז את המצלמה סביב המוצר. החליפו בטקסט שלכם.', lighting: 'softbox', material: 'carpaint', explode: 0, camera: { az: 34, el: 12, dist: 1.0, ty: 0 } },
          { eyebrow: '02 / חומר', title: 'אור שמראה את המשטח', body: 'טקסט לדוגמה: כל פרק יכול להחליף תאורה וחומר.', lighting: 'rim', material: 'metal', explode: 0, camera: { az: -28, el: 6, dist: 0.85, ty: 0.08 }, ease: 'inOutCubic' },
          { eyebrow: '03 / מבנה', title: 'מפורק לחלקים', body: 'טקסט לדוגמה: תצוגה מפורקת מפרידה את החלקים כדי להסביר את המבנה.', lighting: 'threepoint', material: 'ceramic', explode: 1, camera: { az: 62, el: 16, dist: 1.6, ty: 0.2 }, ease: 'inOutQuart' },
          { eyebrow: '04 / פרטים', title: 'קרוב לפרטים', body: 'טקסט לדוגמה: המצלמה יכולה להסתיים על כל פרט שתרצו להבליט.', lighting: 'sunset', material: 'iridescent', explode: 0.35, camera: { az: 120, el: 22, dist: 0.72, ty: 0.34 }, ease: 'expressive' },
          { eyebrow: '05 / מוכן', title: 'שוב בשלמותו', body: 'טקסט לדוגמה: סיימו על המוצר המורכב ועל הקריאה לפעולה.', lighting: 'softbox', material: 'carpaint', explode: 0, camera: { az: -24, el: 8, dist: 1.12, ty: 0 }, ease: 'spring' },
        ],
      } : {};
    case 'webgl':
      // The catalog demos the lightweight engine on its own; form/studio3d has its own card.
      return he ? {
        engine: 'basic',
        label: 'בקבוק תלת-ממדי מסתובב', hudText: 'גררו או השתמשו בחצים כדי לסובב / אובייקט הדגמה', hudTextSoftware: 'גררו או השתמשו בחצים כדי לסובב / תלת-ממד תוכנתי',
        pauseLabel: 'עצירת סיבוב', resumeLabel: 'המשך סיבוב', fallbackText: 'תצוגת תלת-ממד אינה זמינה בדפדפן הזה.',
      } : { engine: 'basic' };
    case 'magnet':
      return { ...(he ? { label: 'גלו את האובייקט' } : {}), onActivate: () => report(t(lang, 'status.magnet')) };
    case 'morph':
      return { ...(he ? { label: 'גלו עוד' } : {}), states: ['rect', 'pill', 'blob', 'circle'], onToggle: (v) => report(t(lang, v ? 'status.morph.on' : 'status.morph.off')) };
    case 'material':
      return { ...(he ? { eyebrow: 'מוצר / פרט', title: 'דיוק בתנועה ↗' } : {}), onActivate: () => report(t(lang, 'status.material')) };
    case 'type':
      return { ...(he ? { text: 'תנועה חיה', replayLabel: 'הפעלה חוזרת' } : {}), onReplay: () => report(t(lang, 'status.type')) };
    case 'scroll':
      return he ? {
        label: 'גללו בין שלושת פרקי הסיפור',
        chapters: [
          { title: 'נוצר כדי לזוז.', label: 'פרק 01 / מקור' },
          { title: 'נבנה מתוך כוונה.', label: 'פרק 02 / צורה' },
          { title: 'מוכן לחיים.', label: 'פרק 03 / פעולה' },
          { title: 'מתוכנן להחזיק.', label: 'פרק 04 / תחזוקה' },
        ],
      } : {};
    case 'field':
      return he ? { label: 'שדה חלקיקים גנרטיבי שמגיב לתנועת המצביע' } : {};
    case 'spotlight':
      return he ? { eyebrow: 'סטודיו / אור', title: 'האור הולך אחרי הכוונה.', text: 'הזיזו את המצביע על פני הלוח.' } : {};
    case 'compare':
      return { ...(he ? { beforeLabel: 'שלד', afterLabel: 'הדמיה', alt: 'קונספט מוצר, שלד מול גרסה מוצגת', handleLabel: 'מיקום ההשוואה' } : {}), onChange: (v) => report(t(lang, 'status.compare') + Math.round(v) + '%') };
    case 'marquee':
      return he ? { label: 'יכולות הסטודיו', items: ['מערכות תנועה', 'תלת-ממד בזמן אמת', 'טיפוגרפיה עריכתית', 'אמנות גנרטיבית', 'סיפורי גלילה', 'מוכן לימין-לשמאל'], pauseLabel: 'עצירה', playLabel: 'הפעלה' } : {};
    case 'counter':
      return he ? { items: [{ value: 7, label: 'רכיבים בגרסה 0.2' }, { value: 11, label: 'רכיבים בגרסה 0.3' }, { value: 98.5, label: 'ציון לדוגמה', suffix: '%', decimals: 1 }], replayLabel: 'הפעלה חוזרת', note: 'הנתון השלישי הוא ערך לדוגמה.' } : {};
    default:
      return {};
  }
}
