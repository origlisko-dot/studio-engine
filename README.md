# FORM / Studio Engine v0.1

A no-dependency, local-first starter for a premium interactive website studio. FORM is a temporary working name, not a trademark clearance. The seven live modules are original procedural demonstrations, not production client websites.

## הפעלה ראשונה (ללא ידע בתכנות)
1. חלץ את קובץ ה-ZIP לתיקייה חדשה במחשב.
2. פתח את `index.html` בדפדפן Chrome או Edge. אין צורך בהתקנה או בחיבור לאינטרנט.
3. נסה לגרור את מודל התלת-ממד, לעצור סיבוב, לשנות צבע, ללחוץ על הכפתורים ולגלול בתוך רכיב הסיפור.
4. אם WebGL אינו נתמך, תופעל תצוגת תלת-ממד באמצעות Canvas 2D. אם גם היא לא זמינה, תופיע הודעה. העתקת מזהה רכיב עשויה לדרוש שרת מקומי/HTTPS.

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
- `index.html`: self-contained interaction lab; styles and JavaScript embedded for easy offline preview.
- `AGENTS.md`: working contract for coding/design agents.
- `docs/production.md`: scope, pipeline, gates, and first client project plan.
- `docs/components.md`: component registry with limitations and extraction plan.
- `tests/smoke.py`: real Chromium smoke checks (requires Python Playwright and Chromium).

## Tests
Use Python 3 with Playwright and an installed Chromium binary. On your own machine install with `pip install playwright` then `playwright install chromium`. Run `python tests/smoke.py`. If needed, set CHROMIUM_PATH to an installed executable. No tests automatically deploy code.

## Status / limitations
This is a starter interaction lab smoke-tested at 1440×1000 and 390×844 in headless Chromium using the Canvas software renderer. The WebGL path was not runtime-verified because WebGL was unavailable in the test browser. The HTML was loaded using set_content because local file navigation was blocked by the environment. It is not an autonomous multi-agent system. There is no backend, payment integration, user database, commercial hosting, or live client connection. 3D is a procedural illustrative object, not a photorealistic verified product asset. The lab is English-first; RTL and translated content are mandatory for Israeli client implementations. No third-party assets, fonts, CDN or libraries are included. Verify brand names and asset permissions before commercial use.
