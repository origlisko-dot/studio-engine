# FORM / Studio Engine v0.28

A local-first starter for a premium interactive website studio, with no build step. FORM is a temporary working name, not a trademark clearance. The fourteen components are original procedural demonstrations, not production client websites. Eleven of them have no dependencies. The flagship `form/studio3d`, the scroll story `form/story3d` and the phone `form/device3d` use Three.js r187, vendored in `vendor/three/` (MIT), with no CDN (D-018).

## הפעלה ראשונה (ללא ידע בתכנות)
מאז גרסה 0.2 הקוד מחולק למודולים (`src/`), ודפדפנים **לא טוענים מודולים בפתיחת קובץ ישירות** (`file://`). לכן צריך שרת מקומי קטן. הוא מגיע עם Python (ב-Mac וב-Linux בדרך כלל כבר מותקן; ב-Windows יש להתקין מ-python.org). לא צריך להתקין שום דבר נוסף:

1. הורד או חלץ את הפרויקט לתיקייה במחשב.
2. פתח חלון טרמינל (Terminal / PowerShell) **בתוך התיקייה** והרץ:
   ```sh
   python3 -m http.server 8000
   ```
   ב-Windows אם הפקודה לא נמצאת נסה `py -m http.server 8000` או `python -m http.server 8000`.
3. פתח ב-Chrome או Edge את http://localhost:8000/ (המעבדה) או http://localhost:8000/catalog.html (קטלוג הרכיבים).
4. לעצירת השרת לחץ Ctrl+C בטרמינל.
5. אם פתחת את `index.html` ישירות מהתיקייה, תראה הודעה שמסבירה את אותם שלבים, וההדגמות לא יעבדו.

מה לנסות: לגרור את מודל התלת-ממד (או להשתמש בחצים כשהוא בפוקוס), לעצור סיבוב, לשנות פלטת צבעים ומהירות, ללחוץ על "הפחתת תנועה", ללחוץ על **עברית (RTL)** כדי להפוך את כל הדף ואת הרכיבים לעברית מימין לשמאל (אפשר גם לפתוח `?dir=rtl` בסוף הכתובת), ולעבור לקטלוג כדי לראות לכל רכיב את הפרמטרים, הדגמה חיה וכפתור "העתקת מזהה". אם WebGL אינו נתמך, תופעל תצוגת תלת-ממד באמצעות Canvas 2D; אם גם היא לא זמינה, תופיע הודעה. העתקת מזהה מעתיקה ללוח רק ב-localhost/HTTPS; אחרת המזהה מוצג בשורת המצב.

בונה העמודים נמצא ב-http://localhost:8000/composer.html. העבודה בו נשמרת לבד, אבל רק בדפדפן הזה: ניקוי נתוני הדפדפן או מחשב אחר מתחילים מחדש. כדי לשמור עותק עם התמונות וההערות, לחצו "שמירת קובץ פרויקט" (או Ctrl+S). הקובץ יורד לתיקיית ההורדות. כדי להמשיך ממנו, גם במחשב אחר, לחצו "פתיחת פרויקט…" או גררו את הקובץ לחלון.

## העלאה ל-GitHub
1. היכנס ל-https://github.com/new ובחר שם `studio-engine`, Private, ולחץ Create repository. אל תוסיף README אוטומטית אם אתה מעלה את התיקייה הקיימת.
2. להעלאה דרך האתר, בחר uploading an existing file, גרור את הקבצים והתיקיות (לא את ZIP עצמו) ולחץ Commit changes. לחלופין, פתח את התיקייה ב-Codex ובקש ממנו לבצע את פקודות Git הבאות, עם כתובת המאגר שלך.

```sh
git init
git add .
git commit -m "Initialize studio engine v0.1"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/studio-engine.git
git push -u origin main
```

אין לשתף API keys או סיסמאות. אפשר להריץ את המעבדה על המחשב ללא עלות. המאגר הפרטי נוצר ב-GitHub; לא בוצע פרסום מסחרי.

## Project contents
- `index.html`: the interaction lab (thirteen live components, global controls, LTR/RTL and theme toggles).
- `composer.html`: page composer: pick and reorder sections, edit English/Hebrew copy and params, live desktop/mobile preview, **Export site** downloads a standalone static folder as a zip (nothing is uploaded).
- `client.html` and `src/client.js`: the client page, where a client reviews the site and writes notes that go back to the composer as a link (D-065).
- `device.html`: the page the video tool opens to photograph `form/device3d` on a transparent ground (D-068).
- `src/core/timeline.js`: keyframes, easing library (including spring), time- and scroll-linked playback.
- `src/components/story3d.js`: scroll-driven 3D chapters (camera path, lighting, material, exploded parts, text) on the studio3d renderer.
- `films.html`, `src/filmstudio.js`, `src/filmstudio/` and `src/composer/films.js`: the film studio, and the films it keeps in this browser (D-070).
- `src/filmstudio/clip.js` and `encode.js`: a film as video, GIF or animated WebP (D-075).
- `src/composer/models.js` and `src/render/glb.js`: 3D models chosen for a site's live views (D-076).
- `src/composer/sites.js`: several sites in one browser (D-077).
- `src/composer/phone.js`: the composer's 3D phone and laptop sections, their screen buttons and their scroll (D-069, D-074).
- `src/components/device3d.js` + `src/render/phone.js`: the phone on the same stage, with an image on the screen and a flat CSS phone when WebGL 2 is unavailable. `src/render/laptop.js` is its laptop (D-074).
- `tools/perf/measure.py`: synthetic performance measurements (see `docs/performance.md`).
- `catalog.html`: component catalog: params, usage, live params editor, live demo, Copy ID, Destroy/Mount and Reset per component.
- `src/core.js`: shared runtime (param validation, cleanup scope, global motion preference, visibility-gated render loop).
- `src/components/studio3d.js` + `src/render/stage.js`: the Three.js studio renderer (physical materials, procedural image-based lighting, soft and contact shadows, GTAO/bloom/DOF/SMAA, progressive final render, GLB drag-and-drop, PNG export, turntable video export, quality tiers).
- `src/render/webm.js`: small WebM writer for the video export (no dependency).
- `src/composer/share.js`: share links (the page JSON, compressed, in the URL fragment).
- `src/composer/project.js` and `src/composer/zip.js`: project files, the whole site with its photos, notes and marks in one ZIP, saved and opened again (D-054).
- `src/composer/audit.js`: the quality check (SI 5568 / WCAG 2.0 AA checks, accessibility statement, content) and the exported `accessibility-report.html`. `src/composer/color.js`: contrast maths and readable accent colours.
- `vendor/three/`: Three.js r187 module build and the addons it uses, with LICENSE and README (imports rewritten to relative paths).
- `tools/blender/build_product.py`: headless Blender/Cycles script; it builds the demo product, renders stills and a turntable, and exports `assets/models/gas-cylinder.glb`.
- `tools/video/`: promo videos of an exported site, made on this computer with Remotion (D-066). A Node project of its own; the site and the composer do not depend on it.
- `tools/video/lib/device.mjs` and `tools/video/src/Device.jsx`: the phone's angle and screen on each frame, and the composition that puts its photographs over the video's backdrop (`device`, D-068; `laptop`, D-074).
- `tools/video/lib/product.mjs` and `tools/video/src/Product.jsx`: the product film scene (D-071). `tools/video/lib/anim.mjs`: GIF and animated WebP (D-072).
- `tools/video/lib/pages.mjs`, `lib/reel.mjs` and `src/Reel.jsx`: tours through inner pages and portfolio reels (D-078).
- `src/components/*.js`: the eleven no-dependency ES modules (`webgl`, `magnet`, `morph`, `material`, `type`, `scroll`, `field`, `spotlight`, `compare`, `marquee`, `counter`), each exporting `meta` (documented params) and `mount(el, params) -> { destroy() }`.
- `src/registry.js`: the component list used by the lab, the catalog and the tests.
- `src/i18n.js`, `src/controls.js`, `src/lab.js`, `src/catalog.js`: page code (English/Hebrew strings, palette/speed/reduced-motion/direction controls).
- `src/styles/components.css` (component styles) and `src/styles/lab.css` (page chrome).
- `AGENTS.md`: working contract for coding/design agents.
- `docs/production.md`: scope, pipeline, gates. `docs/components.md`: registry and component contract. `docs/decisions.md`: decision log. `docs/verification.md`: what was actually tested. `docs/performance.md`: synthetic performance numbers and how to read them. `docs/research-v0.7.md`: the sourced research behind v0.7.
- `tests/smoke.py`: real Chromium tests (Playwright), served by a local HTTP server.

## Run (developers)
```sh
python3 -m http.server 8000   # ES modules need http(s); file:// is blocked by browsers
# open http://localhost:8000/ and http://localhost:8000/catalog.html
```
Using a component elsewhere:
```html
<link rel="stylesheet" href="src/styles/components.css">
<div id="slot"></div>
<script type="module">
  import { mount } from './src/components/magnet.js';
  const handle = mount(document.querySelector('#slot'), { label: 'Explore' });
  // handle.destroy() removes its listeners, animation frames, observers and DOM
</script>
```

## Tests
Use Python 3 with Playwright and a Chromium: `pip install playwright` then `playwright install chromium`, and run `python3 tests/smoke.py`. The test starts its own local server on a free port (no setup needed), uses software WebGL (SwiftShader) where available, and prints every check. Set `CHROMIUM_PATH` to use an installed Chrome/Chromium, `REQUIRE_WEBGL=1` to fail when a real WebGL context cannot be created, `SCREENSHOT_DIR=/some/folder` to save screenshots, `ONLY=studio3d,composer` to run a subset of steps. No test deploys anything or contacts external services. It runs on Linux (CI) and on Windows: on Windows use `py tests/smoke.py`; the Playwright version must match the browsers that `playwright install` downloaded.

## Blender / Cycles (optional, offline)
```sh
blender -b -P tools/blender/build_product.py -- --product cylinder --out renders --glb assets/models/gas-cylinder.glb --samples 128 --res 1600x1200 --views hero,front,close --turntable 24
blender -b -P tools/blender/build_product.py -- --product bottle --out renders --samples 160 --views hero,close
blender -b --factory-startup -P tools/blender/build_film.py -- --out assets/films/cylinder
blender -b --factory-startup -P tools/blender/build_film.py -- --out renders/film-test --frames 5 --samples 8 --sets wide
```
This needs Blender 4.x (tested with 4.5 LTS, CPU); `build_film.py` was made and tested with Blender 5.3.0 only. It downloads nothing; geometry, materials and lights are all generated in code. CI does not run it. `build_film.py` renders the scroll film of D-060: 120 frames in two shapes, which took 6.6 hours on a 4-core laptop with no graphics card that Cycles can use (about 2¼ minutes a wide frame and 1 minute a tall one). `--frames 5` renders one frame per chapter for a quick look. A stopped run goes on where it stopped.

## Promo videos (optional, Node)
```sh
cd tools/video
npm ci
npx playwright-core install chromium-headless-shell
node make.mjs path/to/studio-site.zip --studio      # in Remotion's Studio, to watch and render (Windows: double-click studio.cmd)
node make.mjs path/to/studio-site.zip --preview     # a quick look: a few frames of each video, as pictures
node make.mjs path/to/studio-site.zip               # the videos, in all five formats
node make.mjs path/to/studio-site.zip --style device # the opening, the site in the 3D phone, and the closing card
node make.mjs path/to/studio-site.zip --style laptop # the same on a 3D laptop
node make.mjs path/to/studio-site.zip --style product --output webp # the site's product film, as an animated WebP
node make.mjs path/to/studio-site.zip --pages all   # a tour through the inner pages too
node make.mjs --reel a.zip b.zip c.zip --brand "My studio" --contact studio.com # one reel of several sites
```
`--style` takes `combined`, `phone`, `camera`, `kinetic`, `device`, `laptop`, `product` or `all`. The command defaults to `combined`; the Studio shows every style the site allows. `tools/video/README.md` explains the formats and options, the Studio (with a how-to in Hebrew), and the licences (Remotion's Free License covers companies of up to 3 people; no licence key is set, so its renderer sends nothing).

## Status / limitations
v0.28 brings four additions:
- **Clips from the film studio** (D-075): "Video or GIF" downloads a kept film as MP4 (or WebM), GIF or animated WebP, made in the browser.
- **Your client's 3D model, live** (D-076): a GLB in the 3D opening and in the configurator, which can recolour one part of it.
- **My sites** (D-077): several sites in the composer at once, with switching, duplicating and renaming.
- **Reels and inner pages** (D-078): `--reel` makes one portfolio video of several sites, and `--pages` takes a tour through inner pages.

v0.28 מוסיפה ארבעה דברים: הורדת סרט מסטודיו הסרטים כסרטון, GIF או WebP מונפש ("סרטון או GIF"); מודל תלת-ממד של הלקוח (GLB) בפתיח החי ובמגדיר המוצר; "האתרים שלי" בבונה העמודים, עם כמה אתרים במקביל, מעבר ביניהם ושכפול; וריל תיק עבודות מכמה אתרים (`--reel`) וסיור שעובר גם בעמודים הפנימיים (`--pages all`).

v0.27 brings four additions:
- **The product film in promo videos** (D-071): the `product` style shows a site's scroll film large, with its chapter titles. `--with-product` adds it before the tour in other styles.
- **GIF and animated WebP** (D-072): `--output gif` or `--output webp` makes smaller looping pictures for messages.
- **A fuller film studio** (D-073): edit a kept film, give each chapter its own light, and continue a stopped render.
- **A 3D laptop** (D-074): the `laptop` video style and a "3D laptop" section in the composer.

v0.27 מוסיפה ארבעה דברים: סגנון `product` שמציג את סרט המוצר בסרטוני הקידום; ייצוא GIF ו-WebP מונפש (`--output gif,webp`); עריכת סרט קיים, תאורה לכל פרק והמשך רינדור שנעצר בסטודיו הסרטים; ומחשב נייד בתלת-ממד, כסגנון `laptop` בסרטונים וכמקטע "מחשב נייד בתלת-ממד" בבונה העמודים.

v0.26 adds the film studio (D-070), at `films.html`:
- **Make a scroll film of your own product** in the browser: choose a GLB model or a ready shape, its material and light, and a camera move you can adjust chapter by chapter.
- **Render** it for computers and phones, with progress and a Stop button. Nothing is uploaded.
- **Use it** in any 3D scroll story in the composer. Project files carry the films a site uses, and the export ships only their frames.

v0.26 מוסיפה את סטודיו הסרטים (D-070): בוחרים מודל GLB של המוצר או צורה מוכנה, קובעים חומר, תאורה ותנועת מצלמה, ומרנדרים בדפדפן סרט גלילה. בבונה העמודים, במקטע "סיפור גלילה בתלת-ממד", לוחצים "יצירת סרט בסטודיו הסרטים".

v0.25 brings the 3D phone into the composer (D-069):
- **3D phone (`phone`):** words and an optional button beside a phone that shows one to five screenshots. Use it as the page's opening or anywhere in the page, with the phone on either side.
- **Changing screens:** as the page scrolls, the phone stays in view and shows the next screen; numbered buttons and the arrow keys work too. Under reduced motion only the buttons change screens.
- **Without 3D** the same screenshots show in a flat phone, and without JavaScript they are all listed.

v0.25 מוסיפה לבונה העמודים מקטע "טלפון בתלת-ממד" (D-069): טקסט וכפתור ליד טלפון שמציג עד חמישה צילומי מסך. אפשר להשתמש בו כפתיח או בכל מקום בעמוד. המסכים מתחלפים בזמן הגלילה, וגם בכפתורים ובמקלדת.

v0.24 adds the 3D phone (D-068). In the lab and catalog it is `form/device3d`, a phone on the studio's stage with a screen that shows an image. In the `device` video the screen shows the site's phone tour, using the photographs the tool already made. The flat `phone` style stays.

v0.23.1 follows the owner's choices for the promo videos (D-067). Only `tools/video/` changes; the composer and the sites it exports do not.
- **In Remotion's Studio:** double-click `tools/video/studio.cmd`, or run `node make.mjs <site> --studio`. The Studio opens in the browser with every video of the site, by style and format. There you watch each one and render it on this computer, with the tool's own settings and file names. `tools/video/README.md` has a how-to in Hebrew.
- **Kept to this computer:** Remotion's Studio listens on the whole network; here it answers this computer only. Web pages cannot send it a licence key, and the tool stops if the Studio has updated Remotion.
- **All five formats** by default, and **silent**, as the owner chose.
- **A fix:** in v0.23 every export was named "object-Object", so each site's videos replaced the last site's. They are now named after the site's title.

בעברית: גרסה 0.23.1 מיישמת את מה שהבעלים בחר לסרטוני הקידום. רק הכלי שב-`tools/video/` משתנה, ולא הבונה או האתרים שהוא מייצא:
- ב-Remotion Studio: לחיצה כפולה על `tools/video/studio.cmd`, או `node make.mjs <האתר> --studio`. ה-Studio נפתח בדפדפן עם כל הסרטונים של האתר, לפי סגנון ופורמט. שם צופים בכל סרטון ויוצרים אותו במחשב הזה, בהגדרות ובשמות של הכלי. ב-`tools/video/README.md` יש הוראות בעברית.
- רק במחשב הזה: ה-Studio של Remotion פתוח לכל הרשת, וכאן הוא עונה רק למחשב הזה. אתרים לא יכולים לשלוח לו מפתח רישיון, והכלי עוצר אם ה-Studio עדכן את Remotion.
- כל חמשת הפורמטים כברירת מחדל, ובלי קול, כמו שהבעלים בחר.
- תיקון: בגרסה 0.23 כל ייצוא קיבל את השם "object-Object", ולכן הסרטונים של כל אתר החליפו את אלה של האתר הקודם. עכשיו השם הוא הכותרת של האתר.

v0.23 adds promo videos of a finished site (D-066), made on this computer by a tool beside the composer (`tools/video/`):
- **From the site itself:** export the site, and the tool makes short videos of it: an opening line of the site's own words, word by word; a tour of the site in a phone, or of its computer layout in a browser window that a slow camera moves around; and a closing card with the business's name, its call to action and how to reach it. Nothing on screen is written for the video, and a detail the site does not give is left out.
- **The site moves as it does for a visitor:** it is photographed frame by frame at the video's own pace, so the 3D, the scroll film and the entrances play, not frozen. The tour stops at the site's most telling parts, each with its own heading, and plays a 3D story through, chapter by chapter.
- **Ready for the apps:** 9:16 for Reels, TikTok, Shorts and Stories, and WhatsApp Status (by default), and the feed's 4:5 and 1:1 and YouTube's 16:9. Our words stay where the apps leave the picture clear, on both sides for Hebrew; a frame with a word outside that area stops the render. Silent, with a cover picture and the post's text.
- **Honest:** a site that still has sample copy is refused, or every frame says "Sample content".
- **Private:** nothing is uploaded, there is no account, and no licence key is set, so Remotion sends nothing.

בעברית: גרסה 0.23 מוסיפה סרטוני קידום לאתר גמור, שנוצרים במחשב הזה בכלי שליד הבונה (`tools/video/`):
- מתוך האתר עצמו: מייצאים את האתר, והכלי יוצר ממנו סרטונים קצרים: משפט פתיחה מהמילים של האתר, מילה אחר מילה; סיור באתר בתוך טלפון, או בגרסת המחשב שלו בחלון דפדפן שמצלמה איטית נעה סביבו; וכרטיס סיום עם שם העסק, הקריאה לפעולה ודרכי ההתקשרות. שום דבר על המסך לא נכתב בשביל הסרטון, ופרט שאין באתר לא מופיע.
- האתר זז כמו אצל גולש: הוא מצולם פריים אחר פריים בקצב של הסרטון, כך שהתלת-ממד, סרט הגלילה והכניסות מתנגנים ולא קפואים. הסיור עוצר בחלקים החשובים של האתר, כל אחד עם הכותרת שלו, ומנגן את סיפור התלת-ממד פרק אחר פרק.
- מוכן לאפליקציות: 9:16 לרילס, טיקטוק, שורטס וסטוריז, וסטטוס בוואטסאפ (ברירת המחדל), וגם 4:5 ו-1:1 לפיד ו-16:9 ליוטיוב. המילים שלנו נשארות באזור שהאפליקציות משאירות פנוי, משני הצדדים בעברית; פריים עם מילה מחוץ לאזור עוצר את היצירה. בלי קול, עם תמונת שער וטקסט לפוסט.
- הוגן: אתר שעדיין יש בו טקסט לדוגמה נדחה, או שבכל פריים כתוב "תוכן לדוגמה".
- פרטי: שום דבר לא עולה לאינטרנט, אין חשבון, ולא מוגדר מפתח רישיון, כך ש-Remotion לא שולח כלום.

v0.22 adds a page where the client writes their notes on the site (D-065):
- **A link for the client:** under "Notes and status", "Link for the client" sends the site as its visitors will see it, with a Notes button on each part. Your open notes can go with it, for the client to answer. Photos stay on your device: in their place the page says what each one shows. Forms do not send from it.
- **The client answers there,** on a phone or a computer, in English or Hebrew: a note on any part, a reply to a question, or "This part is fine as it is". What they write stays on their device until they press "Send my notes". That makes a link, for WhatsApp or to copy, that holds only what they wrote.
- **Back in the composer:** open the link, or paste the message under "The client's reply". The client's notes and replies are added to the site as it is now, as one Undo step. Nothing else changes, and sending the same notes again adds nothing twice. Each site has an id of its own, so a reply for one client's site is not added to another's, even when both were made from the same template.
- **Where the client page must be:** a composer opened on this computer makes links that only this computer opens, and it says so. The client page is published with GitHub Pages at https://origlisko-dot.github.io/studio-engine/client.html (switched on with the owner's approval on 21 Dec 2026). The composer at https://origlisko-dot.github.io/studio-engine/composer.html makes links to it by itself; a composer on this computer can be given that address once, under "Link for the client".
- **Fixed:** a change made in the last moments before the composer's tab closed was not saved.

בעברית: גרסה 0.22 מוסיפה דף שבו הלקוח כותב הערות על האתר:
- קישור ללקוח: תחת "הערות וסימון", הכפתור "קישור ללקוח" שולח ללקוח את האתר כמו שהגולשים יראו אותו, עם כפתור "הערות" בכל חלק. אפשר לצרף את ההערות הפתוחות שלכם, כדי שהלקוח יענה עליהן. התמונות נשארות במכשיר שלכם: במקומן כתוב בדף מה רואים בכל אחת. טפסים לא נשלחים מהדף הזה.
- הלקוח עונה שם, בטלפון או במחשב, בעברית או באנגלית: הערה על כל חלק, תשובה לשאלה, או "החלק הזה בסדר כמו שהוא". מה שהוא כותב נשמר במכשיר שלו עד שהוא לוחץ "שליחת ההערות". אז נוצר קישור, לוואטסאפ או להעתקה, שיש בו רק את מה שהוא כתב.
- חזרה לבונה: פותחים את הקישור, או מדביקים את ההודעה בשדה "התשובה של הלקוח". ההערות והתשובות של הלקוח נוספות לאתר כמו שהוא עכשיו, כפעולה אחת שאפשר לבטל. שום דבר אחר לא משתנה, ושליחה חוזרת של אותן הערות לא מוסיפה אף הערה פעמיים. לכל אתר יש מזהה משלו, כך שתשובה לאתר של לקוח אחד לא נוספת לאתר של לקוח אחר, גם כששניהם נבנו מאותה תבנית.
- איפה דף הלקוח צריך להיות: בונה שפתוח במחשב הזה יוצר קישורים שנפתחים רק במחשב הזה, והוא אומר את זה. דף הלקוח פורסם ב-GitHub Pages, בכתובת https://origlisko-dot.github.io/studio-engine/client.html (הופעל באישור הבעלים ב-21 בדצמבר 2026). הבונה שבכתובת https://origlisko-dot.github.io/studio-engine/composer.html יוצר אליו קישורים מעצמו, ולבונה שפתוח במחשב הזה אפשר לתת את הכתובת הזו פעם אחת, תחת "קישור ללקוח".
- תוקן: שינוי שנעשה ברגעים האחרונים לפני שלשונית הבונה נסגרה לא נשמר.
v0.21 adds a full-screen photo lightbox and an expandable Questions & Answers section (D-063, D-064):
- **Photo lightbox:** clicking any photo in a gallery or image section opens a native `<dialog>` viewer showing the whole, uncropped photo with its caption and counter. Keyboard navigation (`ArrowLeft`/`ArrowRight`, `Home`/`End`, `Escape`) follows the page's reading direction (LTR/RTL) and restores focus to the photo button on close. Static HTML without JavaScript stays plain without inert buttons.
- **Questions & Answers (`faq`):** a new expandable accordion section built on native `<details>`/`<summary>` (up to 20 items). Works without JavaScript, supports all visual styles and RTL/Hebrew, and emits `schema.org/FAQPage` JSON-LD on export.

בעברית: גרסה 0.21 מוסיפה תצוגת מסך מלא לתמונות ומקטע שאלות ותשובות נפתח:
- תצוגת תמונות במסך מלא (Lightbox): לחיצה על כל תמונה בגלריה או במקטע תמונה פותחת חלון `<dialog>` עם התמונה המלאה בלי חיתוך, כיתוב ומונה. ניווט במקלדת (חצים, `Home`/`End`, `Escape`) מותאם לכיוון הקריאה (עברית RTL ואנגלית LTR) ומחזיר את הפוקוס לתמונה בסגירה. בלי JavaScript ה־HTML נשאר נקי בלי כפתורים ריקים.
- שאלות ותשובות (`faq`): מקטע אקורדיון חדש מבוסס `<details>`/`<summary>` (עד 20 שאלות). עובד גם בלי JavaScript, מותאם לכל הסגנונות ולעברית, ומוציא נתונים מובנים מסוג `schema.org/FAQPage` בייצוא.

v0.20 adds a focal point for photos, and a way to clear the photos kept in the browser (D-061, D-062):
- **Focal point:** where a section crops a photo (the opening's photo across the top, and each gallery photo), the owner chooses what stays in view. A click or a tap on the photo, or two number fields from the keyboard. Frames show about what a phone and a computer keep.
- **The words keep away from it:** on the opening across the top, the words move to the other side of a point near an edge (on a computer) and to the top when the point is low. This is in the page's HTML, so it holds without JavaScript.
- **Kept everywhere:** the export, project files and share links keep the point. Only numbers from 0 to 100 reach the page.
- **Photos in this browser:** a panel under the project buttons says how many photos are kept and how much room they take. Opened, it lists the ones nothing uses (not the site, Undo or Redo, or another open tab of the composer) and removes them after asking.
- **Hebrew:** sizes, names and times in Hebrew text keep their left-to-right order ("1600 × 960").

בעברית: גרסה 0.20 מוסיפה נקודת מיקוד לתמונות, ודרך לנקות תמונות שנשמרו בדפדפן:
- נקודת מיקוד: איפה שמקטע חותך תמונה (תמונת הפתיחה לרוחב, וכל תמונה בגלריה), בעל האתר בוחר מה יישאר בתמונה. לוחצים או מקישים על התמונה, או מקלידים שני מספרים במקלדת. מסגרות מראות בערך מה ייראה בטלפון ובמחשב.
- הטקסט מתרחק מהנקודה: בפתיחה עם תמונה לרוחב, במחשב הטקסט עובר לצד השני כשהנקודה קרובה לקצה, ולמעלה כשהנקודה נמוכה. זה כתוב ב-HTML של העמוד, כך שזה עובד גם בלי JavaScript.
- נשמר בכל מקום: הייצוא, קובצי הפרויקט וקישורי השיתוף שומרים את הנקודה. רק מספרים מ-0 עד 100 מגיעים לעמוד.
- תמונות בדפדפן הזה: שורה מתחת לכפתורי הפרויקט אומרת כמה תמונות שמורות וכמה מקום הן תופסות. כשפותחים אותה, היא מראה את התמונות שאף אחד לא משתמש בהן (לא האתר, לא ביטול או חזרה, ולא לשונית אחרת של הבונה שפתוחה) ומסירה אותן אחרי שאלה.
- עברית: מידות, שמות קבצים ושעות בתוך טקסט בעברית נשארים בסדר משמאל לימין ("1600 × 960").

v0.19 adds 3D that moves with the scroll, as a film rendered in Blender (D-060):
- **The film:** a gas cylinder that the camera comes down to, circles, takes apart and puts back together, every frame rendered in Cycles (`tools/blender/build_film.py`). It is transparent around the product, so the site's background shows, in a wide shape and a tall one for phones held upright.
- **In the 3D story:** the scroll picks the frame, on a 2D canvas, with no Three.js and no WebGL. The chapter frames load first, then the rest, nearest first. On wide screens the product moves beside the text.
- **In the composer:** "What the scroll moves" in the 3D story's editor: the live 3D view or the film, with the film's frames and weight under the choice.
- **Accessibility and data:** with reduced motion or Save-Data the chapters are a list with the chapter frames as described pictures, and the film is not downloaded. A film that does not load leaves the chapters as text.
- **Weight:** 4.1 MB on a wide screen, 4.8 MB on a phone, loaded only when the section comes near. The export ships both shapes.
- **Open:** the two Blender scripts use Blender's Python API, which Blender's FAQ ties to the GPL when they are published; the owner decides their licence (D-060).

בעברית: גרסה 0.19 מוסיפה תלת-ממד שזז בגלילה, כסרט שרונדר בבלנדר:
- הסרט: בלון גז שהמצלמה יורדת אליו, מקיפה אותו, מפרקת ומחברת אותו בחזרה. כל פריים רונדר ב-Cycles. הרקע שקוף, כך שרואים את הרקע של האתר, ויש צורה רחבה וצורה גבוהה לטלפון שמוחזק לאורך.
- בסיפור התלת-ממד הגלילה בוחרת את הפריים, על קנבס דו-ממדי, בלי Three.js ובלי WebGL. פריימי הפרקים נטענים קודם, ואחריהם השאר, הקרובים קודם. במסך רחב המוצר זז לצד הטקסט.
- בעורך: "מה זז בגלילה" בסיפור התלת-ממד, תצוגת תלת-ממד חיה או הסרט, ומתחת לבחירה מספר הפריימים והמשקל של הסרט.
- נגישות ונתונים: למי שביקש פחות תנועה או חיסכון בנתונים, הפרקים מוצגים כרשימה עם תמונת הפרק ותיאור שלה, והסרט לא יורד. אם הסרט לא נטען, הפרקים מוצגים כטקסט.
- משקל: 4.1 מגה-בייט במסך רחב, 4.8 מגה-בייט בטלפון, ורק כשמגיעים קרוב למקטע. הייצוא כולל את שתי הצורות.
- פתוח להחלטה: שני הסקריפטים של בלנדר משתמשים בממשק הפייתון של בלנדר, ולפי השאלות הנפוצות של בלנדר הם צריכים להיות ברישיון GPL כשמפרסמים אותם; הבעלים מחליט על הרישיון שלהם (D-060).

v0.18 adds motion graphics, built without animation libraries (D-058, D-059):
- **Headings that enter:** word by word, letter by letter (a Hebrew letter keeps its vowel points) or rising from behind a line. Word by word is automatic when the site's motion is lively. Screen readers always get the whole heading.
- **On scroll:** photos in depth or settling into place, the opening photo growing, big headings gliding toward where reading starts. CSS scroll-driven animations, no script; where the browser does not run them, nothing moves.
- **Top edges:** a wave, a curve, a slant or a line that draws itself, in the colour of the section above.
- **A reading progress line** at the top of the page, and **page transitions** between the pages of a site, where the browser supports them.
- **Not GSAP:** its free licence excludes tools that build animations without code, as this one does (D-058). Remotion, for promotional videos, is planned as a separate tool.
- **Accessibility:** nothing splits or moves with reduced motion, without JavaScript or in print; the progress line and the edges are hidden from screen readers.
- **Two fixes to v0.17's motion:** the photo drift did not move, and the uncover entrance appeared at once instead of wiping in. Both move now, and the tests measure the movement itself.

בעברית: גרסה 0.18 מוסיפה מושן גרפיקס, שנבנו בלי ספריות אנימציה:
- כותרות שנכנסות מילה אחר מילה, אות אחר אות (אות בעברית שומרת על הניקוד) או עולות מאחורי קו. כשהתנועה "חיה", כותרות נכנסות מילה אחר מילה מעצמן. קוראי מסך תמיד מקבלים את הכותרת השלמה.
- תנועה בגלילה: תמונות בעומק או בהתקרבות, תמונת הפתיחה שגדלה, וכותרות גדולות שגולשות לצד שבו מתחילים לקרוא. רק CSS, בלי סקריפט; בדפדפן שלא תומך בזה שום דבר לא זז.
- קצה עליון למקטע: גל, קשת, אלכסון או קו שמצייר את עצמו, בצבע המקטע שמעליו.
- קו התקדמות קריאה בראש העמוד, ומעברים בין עמודי האתר בדפדפנים שתומכים בזה.
- בלי GSAP: הרישיון החינמי שלו לא מתיר שימוש בכלים שבונים אנימציות בלי קוד, כמו הכלי הזה (D-058).
- מי שמבקש פחות תנועה לא רואה פיצול או תנועה; קו ההתקדמות והקצוות מוסתרים מקוראי מסך.
- שני תיקונים לתנועה של גרסה 0.17: התמונות שאמורות לנוע בגלילה לא זזו, והכניסה "חשיפה" הופיעה בבת אחת במקום להיחשף מהצד. עכשיו שתיהן זזות, והבדיקות מודדות את התנועה עצמה.

v0.17 adds motion and look options:
- **The site's motion (D-056):** off, subtle (the default) or lively, in the Site block. Sections below the first screen enter once, piece by piece: the heading, then each card or photo. Lively also lifts cards further under the pointer and lets photos drift slowly while in view, where the browser supports scroll-driven animations (CSS, no script).
- **Each section's entrance:** automatic, or one of none, fade, rise, grow, slide or uncover. Slides and uncovers start on the side the reading starts: the right in Hebrew, the left in English.
- **Each section's look (D-057):** background (page, tinted, accent or inverted), spacing (compact or roomy) and alignment (start or centre). Text keeps its contrast on every background; the quality check measures it, and warns when a long text is centred.
- **In the composer:** the preview never moves while you edit. "▶ Play the entrance" and "▶ Motion" show the entrances on request.
- **Accessibility:** nothing is hidden or moves with reduced motion, without JavaScript or in print, and keyboard focus shows a section at once.

בעברית: גרסה 0.17 מוסיפה תנועה ואפשרויות מראה:
- תנועה לכל האתר: כבויה, עדינה (ברירת המחדל) או חיה. מקטעים שמתחת למסך הראשון נכנסים פעם אחת, חלק אחר חלק. ברמה "חיה" גם התמונות נעות לאט בזמן הגלילה.
- כניסה לכל מקטע: אוטומטית, או אחת מ: בלי, הופעה הדרגתית, עלייה, גדילה, החלקה או חשיפה. החלקה וחשיפה מתחילות מהצד שבו מתחילים לקרוא: מימין בעברית.
- מראה לכל מקטע: רקע (כמו העמוד, גוון עדין, צבע ההדגשה או הפוך), מרווחים (צפוף או מרווח) ויישור (תחילת השורה או מרכז). הטקסט נשאר קריא על כל רקע, ובדיקת האיכות מזהירה כשטקסט ארוך ממורכז.
- בבונה העמודים התצוגה לא זזה בזמן העבודה. הכפתורים "▶ הצגת הכניסה" ו"▶ תנועה" מציגים את הכניסות כשמבקשים.
- מי שמבקש פחות תנועה לא רואה תנועה בכלל, ופוקוס של המקלדת מציג מקטע מיד.

v0.16 lets the work leave the browser (D-054):
- **Save project file** (or Ctrl+S) puts the whole site in one ZIP: the pages, words and settings, the photos, the notes and the status marks.
- **Open project…** (or a file dropped on the composer) opens it on any computer, with its photos. It also opens an exported site or a `site.json`. A dialog first shows what the file holds and warns when the open site has unsaved changes.
- **A line under the buttons** says whether the site has changed since the last project file.
- **Checked like a share link:** every photo is checked and kept byte for byte, and never replaces a different photo.
- **Shortcuts with a Hebrew keyboard (D-055):** Ctrl+Z and Ctrl+S work with a Hebrew keyboard layout too.

בעברית: גרסה 0.16 מוציאה את העבודה מהדפדפן:
- "שמירת קובץ פרויקט" (או Ctrl+S) שומרת את כל האתר בקובץ אחד: העמודים, המילים, התמונות, ההערות והסימונים.
- "פתיחת פרויקט…" (או גרירת הקובץ לבונה העמודים) פותחת אותו בכל מחשב, עם התמונות. לפני הפתיחה מוצג מה יש בקובץ, ויש אזהרה אם יש שינויים שלא נשמרו.
- שורה מתחת לכפתורים אומרת אם יש שינויים מאז קובץ הפרויקט האחרון.
- קיצורי המקלדת עובדים גם כשהמקלדת על עברית.

v0.15 makes the composer a place to work with a client:
- **A photo at the top of the page (D-051):** a photo opening (beside the text, or across the section with the words on a readable panel) as an alternative to the 3D view. A switch in the editor goes between the two and keeps the words. The photo loads first, and a site without 3D ships no 3D code.
- **Notes and status (D-052):** each section can be marked In progress, To review, Waiting for the client or Ready, and can carry notes with replies. They show in the section list, as a tag in the preview, in an open-notes list and in the quality check. They travel in share links, so a client can answer, and are never exported.
- **Workflow (D-053):**
  - duplicating a section;
  - keyboard control of the section list, and a shortcuts list ("?");
  - quick links to each area of the panel;
  - a save line that warns when the browser refuses to save.

בעברית: גרסה 0.15 הופכת את בונה העמודים למקום לעבוד בו עם לקוח:
- תמונה בראש העמוד במקום התלת-ממד, עם מעבר בלחיצה אחת בין השניים.
- הערות ותשובות על כל מקטע, וסימון מצב ("בעבודה", "לבדיקה", "ממתין ללקוח", "מוכן"). הם עוברים בקישור שיתוף ולא מתפרסמים לעולם.
- שכפול מקטעים, קיצורי מקלדת (רשימה מלאה ב-"?"), קישורים מהירים בין אזורי הפאנל, והתראה אם השמירה נכשלה.

v0.14 adds photos:
- **Sections:** an Image section (wide, or beside the text) and a Gallery of up to 12 photos.
- **Processing:** a chosen photo is resized in the browser (WebP, at most 1600 px wide, plus an 800 px copy for phones when it is wider) and kept in this browser; nothing is uploaded. Keep the originals: clearing the browser's data deletes the stored copies.
- **On the page:** photos have their size and load when near the screen. Every photo needs a description, and the quality check enforces it.
- **Export and shared links:** the export ships the photos in `assets/`. A shared link carries references only; on another device the composer says which photos to choose again.
- **A phone preview that matches a phone (D-050):** the composer's Mobile button used to narrow the frame while the site kept its desktop layout and type sizes. Now the frame shows the phone layout for every section. Exported pages are unchanged.

D-049, D-050.

בעברית: גרסה 0.14 מוסיפה תמונות:
- מקטע "תמונה" (רחבה או ליד הטקסט) ומקטע "גלריה" עם עד 12 תמונות.
- התמונה מוקטנת בדפדפן ונשמרת במחשב עצמו, ושום דבר לא עולה לשרת.
- לכל תמונה צריך תיאור לקורא מסך, ובדיקת האיכות מוודאת שיש.
- התמונות נטענות מהר ולא מזיזות את העמוד בזמן הטעינה.
- כפתור "נייד" בבונה העמודים מציג עכשיו את האתר כמו בטלפון אמיתי.

v0.13 makes the composer fit for building business sites:
- **New site…** asks for the kind of site, a style, the language and the business details, then creates the whole site.
- **Business details** (name, phone, WhatsApp, email, address, hours) are typed once and appear wherever they are needed. A value typed in a section wins.
- **Lists** (features, specifications, figures, options and more) are edited in forms with add, move and remove; JSON stays under "Advanced".
- **Hebrew:** every editing field has a Hebrew label.

D-046, D-047, D-048.

בעברית: גרסה 0.13 מתאימה את בונה העמודים לבניית אתרים לעסקים:
- "אתר חדש" שואל איזה אתר, באיזה סגנון ובאיזו שפה, ומה פרטי העסק, ובונה את כל האתר.
- פרטי העסק (שם, טלפון, וואטסאפ, דוא״ל, כתובת ושעות) מוקלדים פעם אחת ומופיעים בכל מקום באתר.
- רשימות נערכות בטפסים רגילים עם כפתורי הוספה, הזזה והסרה, בלי JSON.
- לכל שדה עריכה יש שם בעברית.

v0.12 adds three visual styles, chosen per site:
- **Studio:** the original look.
- **Magazine:** serif headlines, paper tones.
- **Friendly:** rounded, warm, big buttons.

Each style has its own Hebrew and Latin fonts (Frank Ruhl Libre, Assistant, Rubik; SIL Open Font License), shipped inside the site. On exported pages, sections rise gently into view, never under reduced motion. D-044, D-045.

בעברית: גרסה 0.12 מוסיפה שלושה סגנונות עיצוב, ובוחרים אחד לכל אתר:
- סטודיו: המראה המקורי.
- מגזין: כותרות סריף וגווני נייר.
- ידידותי: מעוגל, חם, עם כפתורים גדולים.

לכל סגנון גופנים בעברית ובאנגלית שנשמרים בתוך האתר עצמו, ברישיון חופשי. באתר המיוצא, מקטעים נכנסים בתנועה עדינה כשגוללים אליהם, אבל לא כשמבקשים להפחית תנועה.

v0.11 adds:
- **A 3D product configurator.** Customers choose a finish from a list of named options, see it on the 3D product, and can ask about that option on WhatsApp. It works with the keyboard and with a screen reader.
- **A "Local business" template.** Five pages, Hebrew first: home, services, about, contact with a form, and accessibility.
- **Buttons that link to pages of the site.** For example, to `contact.html`.

D-042, D-043.

בעברית: גרסה 0.11 מוסיפה:
- מגדיר מוצר בתלת-ממד: הלקוח בוחר גימור מרשימה עם שמות, רואה אותו על המוצר ושולח שאלה בוואטסאפ על מה שבחר. עובד גם במקלדת וגם עם קורא מסך.
- תבנית "עסק מקומי" בעברית עם חמישה עמודים: בית, שירותים, אודות, יצירת קשר עם טופס, ונגישות.
- כפתורים שמקשרים לעמודים באתר.

v0.10 adds a contact form that needs no server:
- **Where it sends:** to the business's WhatsApp, to an email address, or to a form service the owner chose (https only).
- **Accessibility:** clear error messages, a summary that takes focus, and labels that say what is required.
- **Privacy:** the notice required by section 11 of the Privacy Protection Law sits next to the button. The quality check fails a form that cannot send or still has the sample notice, and says where messages go.
- **Without JavaScript:** the form still works.

D-041.

בעברית: גרסה 0.10 מוסיפה טופס יצירת קשר שלא צריך שרת:
- הפנייה נשלחת לוואטסאפ של העסק, לדוא״ל, או לשירות טפסים שבעל האתר בחר.
- הודעות השגיאה ברורות ונגישות.
- ליד הכפתור מופיעה הודעת הפרטיות שסעיף 11 לחוק הגנת הפרטיות דורש. בדיקת האיכות מוודאת שהטופס עובד ושההודעה אינה טקסט לדוגמה.

v0.9 adds sites with several pages:
- **Pages:** add About, Services, Contact, Accessibility statement or blank pages, each with its own address, name and description.
- **Shared header and footer:** every page shows the home page's header and footer, and the header lists the pages.
- **Export:** one HTML file per page, each with its own title, description and canonical address. The sitemap lists every page, and the visitor's language choice carries over between pages.
- **Quality check:** it checks every page and names the page of each finding.

D-040.

בעברית: גרסה 0.9 מוסיפה אתרים עם כמה עמודים:
- אפשר להוסיף עמודי אודות, שירותים, יצירת קשר, הצהרת נגישות או עמוד ריק, ולכל עמוד כתובת, שם ותיאור משלו.
- בכל העמודים מופיעות הכותרת העליונה והתחתונה של דף הבית, עם תפריט של כל העמודים.
- כל עמוד מיוצא לקובץ משלו, ומפת האתר כוללת את כולם.
- בדיקת האיכות עוברת על כל העמודים, ומציינת באיזה עמוד נמצאה כל בעיה.

v0.8 makes the exported site ready to publish:
- **Real content:** the page is real HTML, readable without JavaScript.
- **Search and sharing:** a description, a canonical address, link-preview tags with the 3D poster as the image, and business details for search engines.
- **Files:** a favicon in the brand colour, plus `robots.txt` and `sitemap.xml`.
- **Contact section:** WhatsApp (an Israeli number is converted for wa.me), phone, email, Google Maps and Waze directions, and opening hours.
- **Composer:** the page title, description and site address can now be edited.

D-038, D-039.

בעברית: גרסה 0.8 הופכת את האתר המיוצא למוכן לפרסום:
- התוכן הוא HTML אמיתי שנקרא גם בלי JavaScript.
- יש תיאור לחיפוש ותצוגה מקדימה עם תמונת התלת-ממד כשמשתפים קישור בוואטסאפ או בפייסבוק.
- פרטי העסק כתובים כך שמנועי חיפוש קוראים אותם, ויש סמליל בצבע המותג.
- נוסף מקטע יצירת קשר עם וואטסאפ, חיוג, דוא״ל, ניווט ב-Waze וב-Google Maps ושעות פתיחה.

v0.7 makes accessibility and speed part of how pages are built, aimed at the Israeli requirement (SI 5568 level AA plus an accessibility statement, regulation 35E). Sources are in docs/research-v0.7.md.
- A quality check in the composer runs automated checks against the standard, including the Israeli requirement for section headings. It also checks the statement and the content (sample text, missing Hebrew, CTA links), and lists the ten checks that need a person.
- Every export includes the dated `accessibility-report.html`, with a request log for the 60-day process.
- A new accessibility-statement section has the fields the regulation names. Exported pages link to it from the header and footer and start with a skip link.
- Exported 3D heroes paint a poster image first and load the 3D afterwards: in a synthetic run the poster was the largest paint at 0.6 s.
- Accent colours stay readable automatically.
- The check found and fixed two bugs: the kinetic statement line was nearly invisible on the dark theme, and the chosen accent never reached the components.

It is evidence for a review, not a certificate of compliance. D-035–D-037.

בעברית: גרסה 0.7 מוסיפה בדיקת איכות מובנית לפי ת״י 5568 (רמה AA), מקטע הצהרת נגישות עם השדות שתקנה 35ה דורשת, דוח בדיקה מתוארך שמצורף לכל ייצוא ופתיח תלת-ממד שנטען מהר (תמונה קודם, תלת-ממד אחר כך). הבדיקה אינה אישור עמידה בתקן: היא מפרטת גם מה אדם צריך לבדוק ידנית.

v0.6 adds composer undo/redo (D-028), share links that carry the whole page in the URL fragment with nothing uploaded (D-029), specs and quote sections plus a "Dark launch" template and a template picker (D-032), three more materials (frosted glass, pearl, obsidian) and two lighting rigs (gallery, noir) (D-030), and a turntable video export from studio3d (D-031, D-033). The video is rendered frame by frame with WebCodecs and saved as WebM, so it is smooth and complete on any machine; a slow GPU only makes the export take longer. Browsers without WebCodecs record in real time with MediaRecorder and say so when nothing was recorded. A review before merging hardened share links and the site export against URLs that point at other servers (D-034). All template copy is still sample text.

v0.5 adds the timeline engine, `form/story3d` and the page composer with static export (D-024–D-026). Exported sites need a static server like the lab does (ES modules do not load from `file://`; the exported page says so). Performance numbers in `docs/performance.md` are synthetic (SwiftShader on one machine, D-027). The composer template is sample copy only.

v0.4.1 is a fix release on top of v0.4. It answers the review comments on the merged PRs #1–#3: reduced motion stops a count-up that is already running, the static marquee wraps in a narrow column, compare and the field fallback restore the host on `destroy()`, and the studio renderer resets a finished final render when the scene changes, frees the PMREM target on a lighting change, zooms in on `+`, refits the camera after a resize, and redraws after `snapshot()`. `form/webgl` with `engine:'auto'` keeps `zoom`, `enableZoom`, `rotationSpeed` and `autoQuality`; a custom key-light angle or intensity stays on the lightweight renderer. See `docs/decisions.md` (D-023) and `docs/verification.md`.

v0.4 adds `form/studio3d`, a Three.js studio renderer, and makes it the lab's hero. It has 11 physically based material presets (transmission glass, clearcoat car paint with flakes, anisotropic brushed metal, sheen fabric, iridescence and more), 5 procedural lighting rigs, soft VSM shadows plus a contact shadow, ACES/AgX tone mapping, GTAO, bloom, depth of field, SMAA/FXAA and a vignette. It also has camera presets with damped orbit, a turntable, a progressive "final render", 2× PNG export, GLB loading by drag-and-drop or `modelSrc`, and low/medium/high/ultra quality tiers with a DPR cap. The final render is supersampling with a jittered area-like key light, not path tracing (D-020); real path-traced renders come from the Blender script. The Three.js bundle is about 2.6 MB unminified and loads only when studio3d mounts.

v0.3 notes:
v0.3 has 11 components (new: spotlight, before/after compare, marquee, counter), upgraded params for all seven earlier ones, a live params editor in `catalog.html`, and a dark/light theme toggle. "Resume rotation" no longer turns off reduced motion globally. See `docs/components.md` for each component and `docs/verification.md` for exactly what was and was not verified (Chromium-based desktop browsers only; no real-GPU, mobile-device, Safari/Firefox or screen-reader testing).

בעברית: גרסה 0.3 כוללת 11 רכיבים, עורך פרמטרים חי בקטלוג ומצב בהיר/כהה. הטקסטים בעברית הם טקסט הדגמה שלא עבר הגהה.

It is not an autonomous multi-agent system. There is no backend, payment integration, user database, commercial hosting, or live client connection. 3D is a procedural illustrative object, not a photorealistic verified product asset. Counter figures in the demos are labelled samples, not real metrics. Hebrew strings are demo copy that has not been proofread by a native speaker. No third-party assets, fonts or CDN are used. The only library is the vendored Three.js for the 3D path. Gate 2 (client site) has not been started: it needs real client assets and an art-direction decision.
