# FORM / Studio Engine v0.3

A no-dependency, local-first starter for a premium interactive website studio. FORM is a temporary working name, not a trademark clearance. The eleven components are original procedural demonstrations, not production client websites.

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
- `index.html`: the interaction lab (eleven live components, global controls, LTR/RTL and theme toggles).
- `catalog.html`: component catalog: params, usage, live params editor, live demo, Copy ID, Destroy/Mount and Reset per component.
- `src/core.js`: shared runtime (param validation, cleanup scope, global motion preference, visibility-gated render loop).
- `src/components/*.js`: the eleven no-dependency ES modules (`webgl`, `magnet`, `morph`, `material`, `type`, `scroll`, `field`, `spotlight`, `compare`, `marquee`, `counter`), each exporting `meta` (documented params) and `mount(el, params) -> { destroy() }`.
- `src/registry.js`: the component list used by the lab, the catalog and the tests.
- `src/i18n.js`, `src/controls.js`, `src/lab.js`, `src/catalog.js`: page code (English/Hebrew strings, palette/speed/reduced-motion/direction controls).
- `src/styles/components.css` (component styles) and `src/styles/lab.css` (page chrome).
- `AGENTS.md`: working contract for coding/design agents.
- `docs/production.md`: scope, pipeline, gates. `docs/components.md`: registry and component contract. `docs/decisions.md`: decision log. `docs/verification.md`: what was actually tested.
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
Use Python 3 with Playwright and a Chromium: `pip install playwright` then `playwright install chromium`, and run `python3 tests/smoke.py`. The test starts its own local server on a free port (no setup needed), uses software WebGL (SwiftShader) where available, and prints every check. Set `CHROMIUM_PATH` to use an installed Chrome/Chromium, `REQUIRE_WEBGL=1` to fail when a real WebGL context cannot be created, `SCREENSHOT_DIR=/some/folder` to save screenshots. No test deploys anything or contacts external services.

## Status / limitations
v0.3 has 11 components (new: spotlight, before/after compare, marquee, counter), upgraded params for all seven earlier ones, a live params editor in `catalog.html`, and a dark/light theme toggle. "Resume rotation" no longer turns off reduced motion globally. See `docs/components.md` for each component and `docs/verification.md` for exactly what was and was not verified (Chromium-based desktop browsers only; no real-GPU, mobile-device, Safari/Firefox or screen-reader testing).

בעברית: גרסה 0.3 כוללת 11 רכיבים, עורך פרמטרים חי בקטלוג ומצב בהיר/כהה. הטקסטים בעברית הם טקסט הדגמה שלא עבר הגהה.

It is not an autonomous multi-agent system. There is no backend, payment integration, user database, commercial hosting, or live client connection. 3D is a procedural illustrative object, not a photorealistic verified product asset. Counter figures in the demos are labelled samples, not real metrics. Hebrew strings are demo copy that has not been proofread by a native speaker. No third-party assets, fonts, CDN or libraries are included. Gate 2 (client site) has not been started: it needs real client assets and an art-direction decision.
