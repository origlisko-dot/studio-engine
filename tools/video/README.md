# Promo videos of a site (v0.28, D-066 to D-068, D-071, D-072, D-074, D-078)

A tool beside the composer. It takes a site exported by the composer ("Export site", the ZIP) and makes short promo videos of it for Reels, TikTok, Shorts, Stories, WhatsApp Status, the feed and YouTube. Everything runs on this computer: the site is photographed in a browser here and the videos are rendered here with [Remotion](https://www.remotion.dev). Nothing is uploaded, and no account is needed.

The owner chose (21 Dec 2026, D-067) to watch and render the videos in **Remotion's Studio**, to make **all five formats** unless asked otherwise, and to keep them **silent**. The command that renders every video at once is still here.

The composer and the sites it exports stay as they are, with no build step and no dependency. Only this tool has a `package.json`.

In Hebrew: [below](#בעברית-סרטוני-קידום-ב-remotion-studio).

## What a video shows
Every word, colour, font and picture comes from the site itself. Nothing is written for it.
- **The opening ("headlines in motion"):** a line of the site's own words, word by word, very large, its last word in the site's accent colour; then the site's first screen arrives on a card.
- **The tour:** the site as a visitor sees it, photographed frame by frame while it scrolls, so 3D parts, the scroll film, counters and entrances play as they do on the site. It stops at the site's most telling parts (the opening first, the call to action or contact last, at most 5), each with its own heading beside it. A 3D story is played through, chapter by chapter, with each chapter's title. A part far away is reached by a cross-fade, not a fast scroll.
- **The closing card:** the business's name, the call to action's heading and button, and how to reach it (phone, WhatsApp, the site's address), as the site gives them. A detail the site does not give is left out.

Seven styles:
| `--style` | What it is |
|---|---|
| `combined` (the command's default) | The opening, then the tour in a flat phone, then the closing card |
| `phone` | The tour in a flat phone, then the closing card |
| `camera` | The computer layout in a browser window that a slow camera moves around, then the closing card |
| `kinetic` | The opening and the closing card only |
| `device` | The opening, then the tour on the screen of a 3D phone under studio light, then the closing card |
| `laptop` | The opening while a 3D laptop opens, then the computer tour on its screen, then the closing card |
| `product` | The opening, then the site's product film large, resting on each chapter with its title, then the closing card |

`--style all` makes them all, `product` only when the site has a film. The Studio shows them all unless `--style` says otherwise.

**The product film (D-071).** The tool takes the first 3D story that shows a film, made in the film studio or in Blender, on the home page or else on another page. Its frames are used as they are. `--with-product` plays a shorter cut of it before the tour in the other styles too.

**GIF and animated WebP (D-072).** `--output gif`, `--output webp`, `--output mp4,gif` or `--output all`. Both loop at 15 frames a second; a GIF is 400 px on its shorter side and a WebP 600 px. WebP is lighter and sharper; GIF plays in more apps. These come from the command only.

**Inner pages (D-078).** `--pages all` takes the tour from the home page through the other pages, leaving out empty ones and the accessibility page. `--pages home,services,about` chooses them and their order, by address or name. By default there are two stops a page and ten in all; `--max-stops` sets the total, up to 16. Each inner page opens under its name. The closing card also takes contact details found on those pages.

Five formats from one set of photographs, all five unless `--formats` says otherwise:
| `--formats` | Size | For |
|---|---|---|
| `9x16` | 1080 x 1920 | Reels, TikTok, Shorts, Stories |
| `status` | 720 x 1280 | WhatsApp Status (up to 90 s) |
| `4x5` | 1080 x 1350 | Instagram and Facebook feed |
| `1x1` | 1080 x 1080 | A square feed |
| `16x9` | 1920 x 1080 | YouTube, a website |

**Words stay where the apps leave them clear.** In 9:16, our words stay 288 px from the top, 672 from the bottom and 192 from each side, and 300 from each side below y 840: the area that TikTok, Reels and Shorts all leave clear, by their ad guides and templates (read on 21 Dec 2026). TikTok's buttons are on the right, and on the left in its right-to-left templates, so both sides are kept clear whatever the language. WhatsApp Status uses the same area, scaled. The other formats' margins are this tool's own choice. While rendering, every frame is measured, and a word of ours outside the area stops the render. In the Studio's player it is only reported, in the browser's console.

**Sample copy.** A site that still has the composer's sample copy is refused, and the tool names its parts. With `--sample` the videos are made, and every frame says "Sample content" (in the site's language): those are for looking, not for publishing.

**Silent.** The apps start videos muted, and no music has been chosen (the owner, 21 Dec 2026). Licensed music of the owner's own could be added later.

## A portfolio reel of several sites (D-078)
```
node make.mjs --reel one.zip two.zip three.zip --brand "My studio" --cta "Let's build yours" --contact "studio.com, 050-1234567"
node make.mjs --reel one.zip two.zip --studio
```
One video of 2 to 10 sites, in the order given: an opening line over the sites fanned out, a few seconds of each site in its own colours with its name, and a closing card with all of them.
- `--title`: the opening line. Default "Selected work" ("עבודות נבחרות").
- `--brand`, `--cta`, `--contact`: your name, a line under it, and up to three of an address, a phone number, an email or a wa.me link. Nothing of a client's contact details is used.
- `--accent "#ff8800"`: your colour. `--lang he` or `en`: the reel's language; by default the one most of the sites are in.
- `--style`: `combined` (default, also in the Studio), `phone`, `camera`, `device`, `laptop` or `all`.
- `--max-stops`: stops in each site, 1 to 4 (default 2). `--seconds`: the rest at each (default 1.6).
- `--formats`, `--output`, `--preview`, `--sample`, `--studio` and the other options work as for one site. `--stops`, `--pages`, `--hooks` and `--with-product` do not apply.

The files go to `out/<brand>-reel-<mark>/`. `post.txt` lists the sites.

## Install (once)
Node.js; CI uses Node 26. In this folder:
```
npm ci
npx playwright-core install chromium-headless-shell
```
`npm ci` installs Remotion, React and Playwright's library at the exact versions in `package-lock.json` (about 240 packages, 220 MB). The second line downloads the browser that photographs the site and renders the videos (Chrome Headless Shell). The tool uses it from Playwright's folder, or the one given with `--browser <path>` or the `FORM_VIDEO_BROWSER` variable. It never downloads a browser by itself.

On a network that inspects secure connections, Node may need the computer's own certificates: `set NODE_OPTIONS=--use-system-ca` (PowerShell: `$env:NODE_OPTIONS='--use-system-ca'`).

## Use: in Remotion's Studio
Double-click **`studio.cmd`** in this folder (Windows). It takes the newest `studio-site*.zip` in your Downloads folder; or drop a site's ZIP, or its folder, on `studio.cmd`. The same from a terminal: `node make.mjs path\to\studio-site.zip --studio` (or `npm run studio -- path\to\studio-site.zip`).
1. The tool photographs the site on a phone and on a computer screen. For `device` it then photographs the 3D phone with the phone tour on its screen, and for `laptop` the 3D laptop with the computer tour. The first time for an export takes a while; after that it uses the photographs again when they hold what the styles need.
2. The Studio opens in the browser (it is in English): on the left, the videos in a folder per style, one for each format, and with `--hooks` one for each opening line.
3. To watch: click a video, then play (or the space bar).
4. To make its MP4: the R key, or **Render** on the right above the timeline; then the blue **Render video**. The dialog starts with this tool's settings (H.264, yuv420p, BT.709, CRF 18, JPEG frames at 92, no sound) and with the file's name, and the video is made on this computer into `out/<site>/`, named as the command names it. Several can wait in its queue (Jobs, on the right).
5. To finish: close the window that `studio.cmd` opened (or press Ctrl+C in it).

The Studio also writes `post.txt` into `out/<site>/` when it opens. The covers and `video.json` come from the command only.

Its props panel (on the right) warns that "the data that was passed using --props takes priority" and that it "can't save default props". Both are expected: each video's props come from the site, through this tool, and there is nothing to change there.

**In the Studio, do not:**
- choose **Client-side render** (in Render's menu): it renders in the browser and always reports to Remotion;
- enter a **licence key**, though the Studio warns that none is set. The Free License needs none, and none is set anywhere;
- let it **update Remotion**: the tool stops when another version is installed (below), as another version's licence has to be read first;
- accept anything a website **offers to install** into it.

**What the tool does to keep the Studio to this computer** (`lib/guard.mjs`, loaded into the Studio's process before it starts):
- Remotion's Studio listens on every network interface, so another device on the same network could open it, and render or install things through it. Here it listens on 127.0.0.1 only. It still prints a "Network" address; nothing answers there.
- Like this tool's own server, it answers only to this computer's own names (`localhost`, `127.0.0.1`), so a web page that points another name at this computer gets nothing.
- Its "Studio protocol", through which any https website can send it a licence key or something to install, is closed to web pages: only the Studio's own page may use it.
- No Remotion config file: the Studio saves its settings, a licence key among them, into one, and with none it cannot. A test checks that there is none.
- When it opens, the Studio asks npm for Remotion's newest version (from this computer) and bugs.remotion.dev about known bugs in this version (from the browser). Neither request carries anything of the site.

## Use: with the command
```
node make.mjs path\to\studio-site.zip
node make.mjs path\to\studio-site.zip --style all
node make.mjs path\to\studio-site.zip --preview --style all
node make.mjs --help
```
- The ZIP from "Export site", or the folder it unpacks to. With none, the newest `studio-site*.zip` in your Downloads folder.
- By default the combined style, in all five formats; `--formats 9x16,status` makes fewer.
- `--preview` renders only a few frames of each video, as pictures, with `preview.html` to see them all: a few times quicker than the videos (timings in `docs/verification.md`). Run it again without `--preview` to make the videos.
- `--stops hero3d,features,cta` chooses the parts the tour stops at (by type or id), `--seconds 3` how long it rests at each, `--hooks 3` makes three versions with different opening lines.
- `--scale 0.5` renders at half the size, for a quick look at the motion.

The photographs are kept: another run of the same export, in any format, uses them again when they hold what its styles need. The `camera` and `laptop` styles need the computer's tour; `device` also needs the 3D phone's frames, made from the phone tour already photographed. The Studio and the command use the same ones. `--fresh` makes them again. Timings from the runs are in `docs/verification.md`.

What it writes, in `out/<site>/` (or `--out`). `<site>` is the ZIP's or the folder's name; every export is called `studio-site.zip`, so for that name it is the site's title instead, and one client's videos do not replace another's:
- `<site>-<style>-<format>.mp4`: H.264, yuv420p, BT.709, 30 fps, no sound track (apps start videos muted);
- `<site>-<style>-<format>.gif` or `.webp`, with `--output`;
- `<site>-<style>-<format>.png`: its cover;
- `post.txt`: the site's title, description and address, to paste with the post;
- `video.json`: what was made, sizes and lengths, the stops, and anything the site logged as an error while it was photographed.

**The site belongs to its owner:** get the client's OK before you publish a video of their site.

## Licences and privacy
- **Remotion** is used under its [Free License](https://www.remotion.dev/docs/license): free for individuals and companies of up to 3 people, commercial use included (the owner confirmed the studio is up to 3 people, D-058). From Remotion 5.0 contractors also count, so its licence is read again before any upgrade. The versions are pinned, and the tool stops if another Remotion is installed (`lib/remotion.mjs`), as Remotion's Studio offers to update it.
- **No licence key is set**, anywhere. With none, Remotion's renderer sends nothing ([its telemetry page](https://www.remotion.dev/docs/telemetry), read on 21 Dec 2026), and its code was read for this (D-067): the Studio's own Render sends a usage event only when a key is set. Remotion's in-browser rendering, which always reports, is not used; in the Studio it is "Client-side render", not to be chosen.
- Remotion ships FFmpeg (GPLv2 or later) for encoding. No Remotion licence covers codec patents.
- The photographs are made with Playwright's library (Apache-2.0) in Chrome Headless Shell.

## How it works
`make.mjs` runs these steps; each file says more.
1. `lib/site.mjs`: reads the ZIP with the composer's own `src/composer/zip.js`, refusing any path that could land outside the site.
2. `lib/serve.mjs`: serves the site, the photographs, the studio's modules and `device.html` on 127.0.0.1 only.
3. `lib/capture.mjs`: opens it on a phone (390 x 844) and a computer screen (1440 x 900), as a visitor with motion on. The page's clock is the tool's (Playwright's clock, and CSS animations held and moved with it), so every frame is 1/30 s of the site's own time however long its photograph takes. Requests to any other host are stopped and reported.
4. `lib/plan.mjs`: chooses the stops, plans the scroll of every frame, and the words over them.
5. For `device`, `lib/device.mjs` plans where the phone points and what its screen shows. `shootDevice()` opens the root's `device.html`, waits for each screen photograph, sets the angle and photographs the phone over a transparent ground. `lib/cache.mjs` decides which kept photographs can be used again; when only the 3D phone's or laptop's are missing, only those are made. For `product`, `lib/product.mjs` finds the film and plans its rests. `lib/pages.mjs` plans a tour of several pages; `lib/reel.mjs` plans a reel, which `src/Reel.jsx` draws.
6. `lib/props.mjs`: each video's props, its composition's name (`combined-9x16`, `kinetic-16x9-hook2`…) and its file's.
7. `src/`: the Remotion compositions (`Promo.jsx`: `Hook`, `Tour` or `Device`, then `EndCard`, as the style asks), laid out per format by `geometry.js` within `formats.js`'s safe areas. `src/Device.jsx` puts the phone's PNGs over the backdrop with the tour's words. `index.jsx` makes each video a composition of its own, so the Studio and the command render the same one.
8. `lib/render.mjs`: renders with Remotion's Node renderer, in one browser for the whole run; `lib/anim.mjs` joins WebP frames. Or `lib/studio.mjs`: starts the Studio with every video as its props, the guard, and the render settings above, and keeps the photographs served until it is closed.

## Tests
```
npm test                              # the parts that need no browser: about a second
$env:FORM_VIDEO_E2E='1'; npm test     # PowerShell; also end to end (minutes). Elsewhere: FORM_VIDEO_E2E=1 npm test
```
The end-to-end test exports the demo template in Hebrew from the composer, checks that its sample copy is refused, then makes four styles (`combined`, `camera`, `kinetic`, `device`) in two formats at a quarter of the size and checks each file with Remotion's own ffprobe and FFmpeg: codec, pixel format, colour, frame rate, length, no sound, and the "Sample content" label on the first, middle and last frame. FFmpeg also decodes a raw photograph of the 3D phone: its corner is transparent, the phone fills most of its height without touching an edge, and the screen's mean colour is close to that of the site's photograph. Then a quick look (`--preview`) must reuse the photographs. Last, it starts the Studio as a person would (`make.mjs --studio`) and checks that it cannot be reached from this computer's network address or by another name, that it lists the videos by style, and that its Render dialog starts with this tool's settings and file name; it renders one video there and checks the file as above, CRF 18 included. A smaller second export with a product film is then made in the `product` and `laptop` styles as GIF and WebP, and the browser decodes each file. A third, light export is toured through two pages and joined with the second in a reel. The `video` job in GitHub Actions runs both, on Linux.

## Not done, and not tested
- How each platform recompresses the videos, and the apps' real buttons over them: the safe area comes from the platforms' published guides.
- Real phones; Safari's and Firefox's rendering of the sites (the photographs are Chromium's).
- How messaging apps treat the GIF and WebP files; some limit animated WebP.
- Music, a voice-over, captions of speech: the videos are silent.
- Photographs of a site with many or very large photos.
- Reels of ten sites at full size. A reel shows each site's home page.
- `studio.cmd` dropped on by a file, or double-clicked from Explorer: it was run from a terminal only. The Studio in a browser other than Chromium; closing it with Ctrl+C on Windows (the tests end it there by stopping its processes).

## בעברית: סרטוני קידום ב-Remotion Studio
הכלי הזה יוצר סרטוני קידום קצרים מאתר שנבנה בקומפוזר. הכול קורה במחשב הזה: שום דבר לא עולה לאינטרנט, ואין צורך בחשבון.

**פעם אחת, התקנה:** בתיקייה הזו (`tools/video`) מריצים בטרמינל `npm ci`, ואחר כך `npx playwright-core install chromium-headless-shell`.

**בכל פעם:**
1. בקומפוזר לוחצים "Export site". הקובץ `studio-site.zip` יורד לתיקיית ההורדות.
2. לוחצים לחיצה כפולה על `studio.cmd` שבתיקייה הזו. הוא לוקח את הייצוא החדש ביותר מתיקיית ההורדות. אפשר גם לגרור אל `studio.cmd` קובץ ZIP של אתר אחר, או את התיקייה שלו.
3. בפעם הראשונה של כל ייצוא, הכלי מצלם את האתר בטלפון ובמחשב, ואז מצלם את הטלפון ואת המחשב הנייד בתלת-ממד כשהסיור מוצג על המסך שלהם. החלון מראה את ההתקדמות. בפעם הבאה הכלי משתמש בצילומים שכבר יש, אם הם מספיקים לסגנונות שנבחרו.
4. Remotion Studio נפתח בדפדפן (באנגלית). בצד שמאל יש תיקייה לכל סגנון: combined (פתיחה, סיור בטלפון שטוח וסיום), phone, camera, kinetic, device (פתיחה, סיור בטלפון בתלת-ממד וסיום), laptop (מחשב נייד בתלת-ממד שנפתח) ו-product (סרט המוצר, אם באתר יש סיפור גלילה עם סרט). בכל תיקייה יש סרטון לכל אחד מחמשת הפורמטים.
5. כדי לצפות: לוחצים על סרטון ואז על כפתור ההפעלה (או על מקש הרווח).
6. כדי ליצור קובץ MP4: מקש R (או "Render" בצד ימין, מעל ציר הזמן), ואז הכפתור הכחול "Render video". הקובץ נוצר במחשב הזה, בתיקייה `out` שכאן, בתיקייה עם שם האתר, באותן הגדרות ובאותו שם שהפקודה נותנת. אפשר לשלוח כמה סרטונים לתור.
7. בסוף: סוגרים את החלון השחור שנפתח עם `studio.cmd`.

**לא לעשות ב-Studio:**
- לא לבחור "Client-side render" בתפריט של Render: הוא מדווח ל-Remotion.
- לא להזין מפתח רישיון (License), גם כשה-Studio מזהיר שאין מפתח. הרישיון החינמי לא צריך מפתח.
- לא לעדכן את Remotion כשה-Studio מציע. הכלי בודק שהגרסה היא זו שבדקנו, ועוצר אם לא.
- לא לאשר התקנה של משהו שאתר מציע.

**טוב לדעת:**
- רק המחשב הזה יכול לפתוח את ה-Studio, ולא מכשירים אחרים ברשת. ה-Studio מציג גם כתובת "Network", אבל אף אחד לא עונה בה.
- כשה-Studio נפתח, הוא בודק אם יש גרסה חדשה של Remotion, ושואל את Remotion על באגים ידועים בגרסה הזו. שום דבר מהאתר לא נשלח.
- בלוח ה-Props שבצד ימין יש אזהרות באנגלית: שהנתונים שהגיעו עם `--props` גוברים, ושאי אפשר לשמור ברירות מחדל. זה תקין. הנתונים של כל סרטון מגיעים מהאתר דרך הכלי, ואין מה לשנות שם.
- אתר שעדיין יש בו טקסט לדוגמה נדחה, והכלי אומר באילו חלקים. כדי לראות בכל זאת איך הסרטונים ייראו, מריצים בטרמינל `node make.mjs --studio --sample`. אז בכל פריים כתוב "תוכן לדוגמה", ואת הסרטונים האלה לא מפרסמים.
- תמונת שער לכל סרטון ו-`video.json` יוצרת רק הפקודה `node make.mjs` (בלי `--studio`), והיא יוצרת את כל הסרטונים בבת אחת: כברירת מחדל הסגנון combined בכל חמשת הפורמטים. את `post.txt` (הכותרת, התיאור והכתובת של האתר, להדבקה בפוסט) ה-Studio כותב כשהוא נפתח.
- כדי להוסיף את סרט המוצר לפני הסיור בשאר הסגנונות: `node make.mjs --studio --with-product`.
- GIF או WebP מונפש לשליחה בהודעות: `node make.mjs --style product --formats 1x1 --output gif,webp`. הקבצים נוצרים בתיקייה `out`. WebP קל וחד יותר, ו-GIF עובד ביותר אפליקציות.
- סיור שעובר גם בעמודים הפנימיים: `node make.mjs --studio --pages all`, או עמודים נבחרים לפי הכתובת שלהם: `--pages home,services,about`.
- ריל תיק עבודות מכמה אתרים (2 עד 10): `node make.mjs --studio --reel a.zip b.zip c.zip --brand "הסטודיו שלי" --cta "בואו נבנה את האתר שלכם" --contact "studio.co.il, 050-1234567"`. את כותרת הפתיחה משנים עם `--title`, את הצבע עם `--accent`, ואת השפה עם `--lang he`. ברירת המחדל היא הסגנון combined; אפשר לבחור גם phone, camera, device או laptop. מפרסמים רק באישור של כל הלקוחות שמופיעים בריל.
- הסרטונים שקטים, בלי מוזיקה.
- האתר שייך ללקוח: מפרסמים סרטון רק באישור שלו.
