# Verification

## v0.28 (branch `cursor/v0.28-four-features-1607`): D-075 to D-078

Run on 1 Jan 2027 on Linux, Chrome 157 via `CHROMIUM_PATH` with SwiftShader, Node 22.

| Run | Result |
|---|---|
| `python3 tests/smoke.py`, the whole suite | **956/956**, in 1148 s. New: `filmclip` (9 checks: sizes and paths, the GIF writer, GIF, transparent WebP and video decoded in the browser, Stop, 390 px, a browser without a video encoder), `livemodel` (12: refused and accepted models, materials, recolouring one part, export, project files, the client page, a missing model, deleting, the exported page with and without 3D) and `mysites` (13: keeping, switching, duplicating, renaming by keyboard, reloading, replies, project files, a second tab, full storage, deleting, share links, Hebrew at 390 px) |
| `node --test "test/*.test.mjs"` in `tools/video` | **103/103** |
| The v0.28 test of `test/e2e.test.mjs`, with `FORM_VIDEO_E2E=1` | Passed in 114 s, with the earlier tests' renders left out of its setup. A tour of two pages and a reel of two sites were rendered and checked with ffprobe; the same site twice and sample copy were refused; four more formats were previewed from kept photographs. CI runs the whole file |
| Clips of 6 s, square, from the 240-frame sample film | MP4 (H.264) 720 × 720 at 30 fps, 1.6 MB in 10 s. GIF 360 × 360, 1.5 MB in 7 s. WebP 480 × 480, 0.3 MB in 8 s |
| `--reel` of four sites | 150 photographs a site, 24 to 52 s each. The 9x16 reel is 25.6 s; at half size it rendered in 25 s, 3.2 MB |
| `--pages all` on the five-page template | Four pages visited, the accessibility page left out. Six stops: 291 phone frames and 282 computer frames |
| Looked at | The reel in all five formats, in Hebrew and with long English words; `camera` and `device` reels in three formats; the wipe and the page slide mid-way; a reel open in Remotion's Studio; the clip panel, the configurator with a recoloured model, and My sites in Hebrew |

### Found and fixed
- Sites in the friendly style named a spare font their export does not ship, which stopped every render of them.
- A reel without `--lang` lost its language.
- In 1x1 and 4x5 a site's name in a reel was cut short; those formats now give the words more room.
- On the computer a second stop on a short inner page repeated the first view; it is now skipped there.

### Not verified (v0.28)
- The WebM fallback for clips; clips in messaging apps; reels in the `laptop` style and of ten sites; real graphics cards and phones; Safari and Firefox; screen readers.


## v0.27 (branch `cursor/v0.27-four-features-1607`): D-071 to D-074

Run on 1 Jan 2027 on Linux, Chrome 157 via `CHROMIUM_PATH` with SwiftShader, Node 22.

| Run | Result |
|---|---|
| `python3 tests/smoke.py`, the whole suite | **922/922**, in 1177 s, while other renders shared the machine. New: `filmedit` (light per chapter and its blend in rendered frames, editing, replacing and saving a copy, continuing after a reload from the kept frames, discarding, films without settings, an open composer refreshing) and `laptop` (framing, screen colours, the lid, reduced motion, the flat fallback, the composer section, export, Hebrew at 390 px) |
| `node --test "test/*.test.mjs"` in `tools/video` | **93/93** |
| `FORM_VIDEO_E2E=1 node --test --test-name-pattern=v0.27 test/e2e.test.mjs` | Passed. A site without a film is refused; `product` and `laptop` were made as GIF and WebP and decoded in the browser for length, looping, size and content; a second run with `--with-product` photographed nothing. The earlier end-to-end tests ran in that command's setup only; CI runs them |
| `--style product --output gif,webp`, 17.8 s | 1x1: GIF 400 × 400, 1.7 MB; WebP 600 × 600, 0.8 MB. 9x16: GIF 400 × 711, 2.3 MB; WebP 600 × 1067, 1.1 MB |
| `--style laptop`, three stops, software GL | 357 photographs of the laptop in 3 min 45 s. 16x9, 16.9 s: GIF 711 × 400, 5.2 MB; WebP at 960 × 540, 2.2 MB |
| Looked at | `product` in 9x16, 16x9 and 1x1; `laptop` in four formats and its opening; the studio in Hebrew on desktop and at 390 px; the laptop section below and beside its text, on a phone and flat |

### Found and fixed
- Framing the product on all chapters at once left it small; each chapter now has its own framing.
- The drifting backdrop made GIFs heavy; moving pictures hold it still.
- Continuing a render with fewer chapters than the page showed threw an error.

### Not verified (v0.27)
- The files in real messaging apps; real graphics cards and phones; Safari and Firefox; a full disk; English videos of the new styles were checked by unit tests of their layout only.


## v0.26 (branch `cursor/film-studio-v0.26-1607`): the film studio (D-070)

Run on 31 Dec 2026 on Linux, Chrome 157 via `CHROMIUM_PATH` with SwiftShader.

| Run | Result |
|---|---|
| `python3 tests/smoke.py`, the whole suite | **889/890**, in 877 s. The one failure was in the new test's own setup: the demo story has no English chapters to cut down. The test now writes four |
| `ONLY=filmstudio python3 tests/smoke.py` | **32/32** (8 static checks and 24 of the studio): opening from a 3D story; camera moves and ranges; both languages; refused and accepted models; changing a model's material and back; sliders by keyboard and dragging; play and pause; Stop keeping nothing; a whole render of both shapes with transparency; watching and downloading; putting the film in the story, and Undo; the quality check; export; project files there and back, a clashing id, broken and missing films; Hebrew at 390 px; deleting; no 3D; the exported page |
| Render cost with the sample GLB (45,424 triangles), software GL | Draft about 0.4 s a frame, so under a minute for its 96 frames. Standard about 6.6 s a frame, which would be some 20 minutes for 180. A run of 80 frames at draft size with 2 samples took 34 s and 0.74 MB |
| By hand, in Hebrew: from a story in the composer to the studio, a GLB loaded, a film rendered and put back in the story | Looked at in screenshots. The film played beside the chapter's words |

### Not verified (v0.26)
- Render times on a real graphics card; Fine quality was not rendered at full size.
- Client models with textures, Safari, Firefox, real phones, a full disk.


## v0.25 (branch `cursor/device-section-v0.25-1607`): the 3D phone in the composer (D-069)

Run on 31 Dec 2026 on Linux, Chrome 157 via `CHROMIUM_PATH` with SwiftShader, and Node 22.

| Run | Result |
|---|---|
| `python3 tests/smoke.py`, the whole suite, before the button fix below | **865/865**, in 875 s |
| `ONLY=phone,hero,quality,configurator,styles python3 tests/smoke.py`, after it | **92/92**. The `phone` step's 21 checks: adding the section as an opening; the editor's choices; the quality check on missing screenshots and descriptions; edits that keep the 3D phone running; screens changed by scrolling, buttons and keys, with the phone held in view and the right colour on its screen; reduced motion; side and role; the phone preview; contrast in both themes; unsafe params; client stand-ins; the export and its HTML without scripts; the exported page at 390 × 844 in Hebrew, under reduced motion, and with Three.js blocked |
| `node --test "test/*.test.mjs"` in `tools/video` | **79/79**; the 7 end-to-end tests skipped here and left to CI |
| By hand in headless Chromium: three screenshots uploaded in the composer, exported, and the page scrolled | Looked at in screenshots and a recording at 1280 × 760 and 390 × 844 in Hebrew, in the light theme, under reduced motion and without JavaScript. The video tool's capture read the section as the opening and planned to play through its three screens; no video of it was rendered |

### Found while testing, and fixed
- **The phone scrolled away instead of staying in view.** The extra length was padding, which a sticky element cannot travel through. It is now an empty block after the phone.
- **The pause button covered a corner of the phone** on narrow screens. It has a row of its own.
- **Typing the first caption restarted the 3D phone.** The composer now keeps the captions' place ready.
- **Accent link buttons had the page's text colour** (1.02:1 in the dark theme), in the older sections too. See D-069.
- **An opening's screen buttons began below the fold.** The pinned opening starts right under the header.

### Not verified (v0.25)
- Real phones and tablets, Safari, Firefox, a screen reader, a real GPU.
- The editorial and friendly styles with this section, and its section backgrounds, were not looked at one by one.
- The client page itself: its stand-ins were checked by rendering the section as that page does.


## v0.24 (branch `cursor/device3d-v0.24-1607`): the 3D phone (D-068)

Run on 30 and 31 Dec 2026 on Linux. The browser suite used Chrome 157 via `CHROMIUM_PATH`, with SwiftShader. The video tests used Node 22, Chrome Headless Shell build 1234 and the composer's Hebrew demo with its sample copy.

### After the phone was rebuilt (31 Dec, 6904fd0)

| Run | Result |
|---|---|
| `ONLY=lab,catalog,lifecycle,device3d,editor,studio3d,fallback python3 tests/smoke.py` | **308/308**. New: the lab's tile is tall enough; the screen keeps its image's colours (within 6 of 255); the phone fills most of its view; a cross-fade mixes two images; the body hides the screen from behind; `renderStill()` advances nothing; the button pauses and resumes, from the keyboard too, and reduced motion stops the sway; a plain wheel scrolls the page and Ctrl + wheel zooms; the flat phone's shape; the sample layout. The rest of the suite runs in CI |
| `node --test "test/*.test.mjs"` in `tools/video` | **78/78**; the 7 end-to-end tests skipped. New: the exact path between stops, the turn and cross-fade at a jump, mirroring, the placement in every format, two opening lines |
| `FORM_VIDEO_E2E=1 node --test test/e2e.test.mjs` | **7/7**, in 549 s, with the browser tests above running beside it for most of that time. Photographing the 3D phone took about 120 s for 302 frames (60 MB of PNGs); alone, a short run took 0.33 s a frame. The phone fills more than 80% of its photograph's height, touches no edge, and its screen's mean colour is within 15 of 255 of the site's |
| Measured on one frame, before and after | The phone filled **44%** of the photograph's height before and **88%** after. The mean colour of the middle of the site's photograph is 75, 61, 61; on the phone's screen it was 137, 132, 132 before and is 74, 62, 61 after |
| `node make.mjs … --style device --sample --preview` in all five formats, and a 9:16 video at half size | **Made**: 25 pictures, and a 16.3 s video rendered in 19 s. Looked at by eye: the opening, the handoff to the tour (the same picture on both sides), each stop, a swing between stops and a cross-fade |
| The lab at 1440 × 1000 and, in Hebrew, at 390 × 844; the catalog; the flat phone; the high tier; other cameras, lights and materials | Looked at by eye in screenshots. No console errors |

### Found by looking at the frames, and fixed
Every test had passed on 247ae01, and nobody had looked at what it drew.
- **The phone was small.** The camera fitted a sphere around a tall, flat object. It now fits the outline.
- **The screen was washed grey.** A white glass layer at 16% and the ACES tone curve lay over it. The picture now goes over the finished frame, with a low sheen.
- **The phone was seen from the side.** The three-quarter camera stood 37° off the front, and the lean added to that. The video's camera now faces the phone.
- **The model's corners did not match.** The body's corner radius was capped by its thickness, so the screen's corners were rounder than the body's. The model is rebuilt from one outline.
- **The opening put the phone where the tour starts at once,** which with a full-size phone covers the opening line. It now arrives below the line.
- **A jump showed two outlines.** The whole photograph cross-faded between two poses. Now only the screen cross-fades and the phone turns across the jump.
- **In the lab the phone was 200 px tall with an empty screen,** turned its back half the time, could not be paused, and held the page's scroll. The flat fallback had no phone frame.

### Before (30 Dec)

| Run | Result |
|---|---|
| `python3 tests/smoke.py` | **834/834**, in 808.9 s; again with the v0.24 labels, **834/834** in 809.9 s |
| `node --test "test/*.test.mjs"` in `tools/video` | **72/72**, then **76/76** after the last review fixes |
| `FORM_VIDEO_E2E=1 node --test test/e2e.test.mjs` | **7/7** three times, in 519 to 538 s. Photographing the 3D phone took about 203 s for 302 frames |
| CI on 247ae01 ([pull request #33](https://github.com/origlisko-dot/studio-engine/pull/33)), push and pull request | Both jobs passed both times: `browser` in 21.8 and 24.4 min, `video` in 13.6 and 14.9 min |

### Found earlier, in review, and fixed
- **The first screen squeezed the photograph a little.** Its width follows the tour photograph's 390 × 844 ratio.
- **A still could advance the scene.** `renderStill()` now draws without moving the turntable or updating the controls, camera tween or frame timing.
- **The flat phone could replace its screen before the new image was ready.** `setScreen()` now waits for the image to decode. A bad or superseded image does not replace the one already on screen.
- **The opening card did not meet the phone's first frame.** Both now use the same image and placement at the handoff. The match was checked in all five formats, in both reading directions and with two opening lengths.
- **The local server exposed the whole repository.** It now serves `/site/`, `/capture/`, `/src/`, `/vendor/` and the one file `/device.html`. A file mount in `serve.mjs` lets the page be served without its neighbours.
- **A change under `src/` or `vendor/three/` could leave old photographs in use.** The photograph cache key now hashes both trees, beside `device.html` and the tool's own capture files.
- **An RGBA header did not prove transparency.** The end-to-end check now decodes alpha through Remotion's FFmpeg. It rejected the opaque copy, whose header still passed the old check.

### Not verified (v0.24)
- How the phone looks and how long it takes to photograph on a real GPU, or how it reads on real phones after publishing.
- A site with a light theme: only the backdrop was made light, behind the dark demo's photographs.
- Touch on a real phone; the tool on Windows since v0.23.1.
- `npm ci` reported five moderate audit findings in the unchanged dependency tree. The versions stay pinned; no dependency upgrade was tried.

## v0.23.1 (branch `v0.23.1`): the videos in Remotion's Studio (D-067)

Run on 21 and 22 Dec 2026 on this computer (Windows, Node 26.14.0, Remotion 4.0.550, Chrome Headless Shell build 1234), its CPU busy with other programs as before. Every site is the composer's Hebrew demo with its sample copy, so every frame says "Sample content".

| Run | Result |
|---|---|
| v0.23 on `main`: #30 merged (6b9f978) | CI after the merge (run 50905488435): **816/816** in the browser job (17.2 min), and the `video` job passed (9.3 min). GitHub Pages built 6b9f978 in 30 s. Checked from this computer: the files served with their types; the composer there says "Page composer · v0.23", shows the questions and answers, and makes a client link (5,356 characters) to the client page there; a note written on the client page came back ("New notes: 1"); no errors, and no other site asked |
| `node --test "test/*.test.mjs"` in `tools/video` (no browser) | **63/63**, and the 6 end-to-end tests skipped. New: the list of videos and their names; the Studio's command line (no licence key, the guard, the render settings); no Remotion config file; the pinned version and the stop on another; the guard, as plain functions (every way a server can be asked to listen on every interface; the path read as the Studio reads it, however it is written) and loaded into a real server (it listened on 127.0.0.1 when asked for `::` or for no address, and answered 403 to another name and to a web page's Studio protocol call); the newest export; the site's title in its own language; the command line's new defaults |
| Studio, run 1: the demo's folder, `--studio --no-open --sample --style kinetic,camera --formats 9x16,16x9` | The computer's tour photographed in 6 min 52 s; the Studio built in 10 s. **Listening on 127.0.0.1:3000 only** (Windows' list of listening ports); the computer's network address (10.221.199.224:3000) refused the connection, though the Studio printed it as its "Network" address; asked by another name: **403**. In the page: folders `camera` and `kinetic`, a video per format; the Render dialog's defaults H.264, CRF 18, yuv420p, BT.709, no sound, JPEG at 92, **no licence key**; its file name `out/he-demo/he-demo-kinetic-9x16.mp4`. The camera video at 3 s and 9 s showed the computer's photographs 90 and 270, loaded. The page asked one other host, bugs.remotion.dev, and logged no error |
| Studio, run 1: Render (R, then Ctrl+Enter) of `kinetic-9x16` | **Made** in 74 s, bundling included: 186 frames, 908 KB, H.264 yuv420p in TV range, BT.709, 1080 x 1920, 30 fps, 6.2 s, no sound track, and x264's own record of its settings says `crf=18.0` |
| Studio, run 2: `studio.cmd --sample --style kinetic --formats 9x16 --no-open` from a terminal, no site given, with a Downloads folder holding an export packed as the composer packs it (`studio-site (2).zip`) | It took that ZIP, but named the site **"object-Object"** (below). Stopped |
| Studio, run 3: the same after the fix | Named after the title in Hebrew: `עמוד-מוצר-לדוגמה-הדגמת-Studio-Engine`. Rendered from the Studio into `out/עמוד-מוצר-לדוגמה-הדגמת-Studio-Engine/עמוד-מוצר-לדוגמה-הדגמת-Studio-Engine-kinetic-9x16.mp4` in 39 s: 906 KB, the same properties as run 1 |
| No site given and no export in Downloads | It says so and how to give one; `studio.cmd` then waits for a key, so the message stays on screen |
| Studio, run 4: the demo's folder with the defaults, `--studio --no-open --sample` (every style, every format), after the guard read paths as the Studio does | The photographs kept had no phone tour, so both tours were photographed again: the phone in 3 min 42 s, the computer in 6 min 57 s. **20 videos**, their props 131 KB. **Listening on 127.0.0.1:3000 only.** Asked from this computer as a web page or a device would: another name **403**; the Studio protocol with a web page's origin **403**, also with the path written with `..`, with backslashes and as a full address; with the Studio's own origin 200; `[::1]` and the computer's four IPv4 addresses refused. In the page (ready in 7.5 s): folders `combined`, `phone`, `camera`, `kinetic`, five videos in each; `combined-16x9` at 2, 8 and 14 s showed the phone's photographs 0, 150 and 330, loaded; no error in the console; one other host asked, bugs.remotion.dev |
| Studio, run 5: `studio.cmd "...\studio-site (2).zip" --sample --style kinetic --formats 9x16 --no-open`, the path quoted as Explorer passes a file dropped on it (a space and brackets in its name) | Read that ZIP, used run 3's photographs, and the Studio built in 1.8 s |
| The end-to-end test (`FORM_VIDEO_E2E=1`), again, on the code of 727f786 | **6/6**, in 22½ min; the Studio's test took 2 min |
| CI on 727f786 (pull request #31), push and pull request | **816/816** in the browser job both times (19.3 and 19.8 min). The `video` job passed both times (9.1 and 10.3 min): on Linux, 63/63 unit tests and **6/6** end to end, the Studio's test in 23.5 s, closed with the signal Ctrl+C sends, and "The Studio is closed" printed |
| The end-to-end test (`FORM_VIDEO_E2E=1`), before the title's fix and the guard's reading of paths (runs 3 to 5 cover those) | **6/6**, in 23½ min. The first five as in v0.23. The Studio's test took 2 min: started by `make.mjs --studio` with the photographs made before, no answer on the computer's IPv4 addresses, 403 by another name, both folders listed, the Render dialog's settings and file name, the video rendered there and checked: as `make.mjs` makes them, as long as `make.mjs`'s own kinetic 9:16, CRF 18, the sample label on its first and middle frames; `post.txt` written |

### Found while testing, and fixed
- **Every export was named "object-Object"** (in v0.23, on `main`): `site.json` keeps the title per language (`{en, he}`), and the name was made from the whole object. So the videos of every site exported as `studio-site.zip` went to `out/object-Object/`, each replacing the last. Now the title in the site's own language names them. Found by running the Studio on an export packed as the composer packs it; v0.23's tests had used a title in one string, and now one per language too.
- **A render started from the Studio would not have found its video.** The Studio gives a render that one video's props, not the list, so compositions made from the list alone would have been missing there. Each video's props now name its composition. Found by reading Remotion's code, before the first run.
- **The Studio listens on every network interface**, and **a second launch would have shown the Studio already open for another site.** Hence the guard and `--force-new`. Both found by reading Remotion's code.
- **The note on screen** sent the person to "the blue Render button at the top right"; it is on the right, above the timeline (run 1's screenshots).
- **The end-to-end test held CI open for a minute** after its last test (CI on 727f786): the wait for the Studio to end kept its one-minute timer running after the Studio had ended. The timer no longer holds the run; the next CI run checks it.
- **CI on the merge of #31 (run 51090340971) failed in the `video` job:** one photograph of the tour took more than Playwright's default 30 s for a screenshot (its call log shows the fonts loaded; the frame was just not taken in time), and the three tests after it fell with it. The same code had passed 6/6 in both of the PR's own runs, so it was that runner's load, not the code. A photograph now gets the same 120 s the page's other waits get, and a unit test holds it there; the next CI run checks it.

### Not verified (v0.23.1)
- `studio.cmd` double-clicked in Explorer, or with a file dropped on it: it was run from a terminal (`cmd /c`), with no site and with a quoted path, as a drop gives one. A path with `&` or `^` in it and no space, which Explorer does not quote, was not tried.
- Ctrl+C in the Studio's window on Windows, and the Studio opening the default browser by itself (the runs used `--no-open`).
- What the Studio's update check found: these runs did not show it.
- The Studio in a browser other than Chromium.
- Nobody but the author reviewed the code: the review agents were not available.

## v0.23 (branch `v0.23`): promo videos (D-066)

Run on 21 Dec 2026 on this computer (Windows, Node 26.14.0, Playwright's Chrome Headless Shell, build 1234, software WebGL), with its CPU mostly busy with other programs, so the times below are slow ones. The site in every run but the end-to-end test is the composer's Hebrew demo, exported with its sample copy, so every video says "Sample content".

| Run | Result |
|---|---|
| `node --test "test/*.test.mjs"` in `tools/video` (no browser) | **52/52**, and the 5 end-to-end tests skipped. The unit tests cover the formats and safe areas, the layout of every format in both directions, the stops and the scroll plan, the words, the opening lines, each style's props, the cover and quick-look frames, the command line, the ZIP and folder checks, the names, and the local server |
| Run 1: the combined style, 9:16 at half size | Stopped at frame 0: the check of where our words are had measured the frame before Remotion attached it to the page. The check now waits for the frame's layout (below) |
| Run 2: the same | **Made**: 24.7 s (741 frames), 540 x 960, 2.2 MB. Its frames were looked at one by one |
| Run 3: a quick look (`--preview`) at all 4 styles in all 5 formats, half size | **Made**, 105 pictures. Photographing took about 6 min on the phone (556 frames) and 7–8 min on the computer screen (551 frames) |
| Run 4: the same, after the fixes below, with the photographs kept from run 3 | **Made**, 105 pictures in about 6½ min |
| Run 5: the combined style in 9:16 and WhatsApp Status, full size | **Made.** The phone tour was photographed again (below): 3 min 15 s. Rendering: 9:16 (1080 x 1920, 24.7 s) 1 min 36 s, 6.0 MB; Status (720 x 1280) 54 s, 3.1 MB. The whole run: 6 min 20 s |
| Run 5's videos, frames 66–96 (the opening handing its line to the first stop) | Looked at by eye: the line shrinks and fades into the first stop's words while the phone arrives |
| Run 5's videos, the sample label's place on the first, middle and last frame, by the end-to-end test's own measure | **78–80%** of the place is the label's yellow (the test asks for more than 30%) |
| The end-to-end test (`FORM_VIDEO_E2E=1`): the composer exports its demo in Hebrew; sample copy is refused; 3 styles in 2 formats at a quarter of the size; each file checked with Remotion's ffprobe and FFmpeg; then a quick look | **5/5**, in 16 min. The sample copy was refused, naming its parts. Six videos, each with its cover; the stops chosen were the opening, the 3D story and the call to action; the site logged no error and asked nothing of another host. Each file: H.264, yuv420p in TV range, BT.709, 30 fps, as long as its frames, no sound track. The sample label was on the first, middle and last frame of each. The quick look used the photographs already made |

### Found while testing, and fixed
- **Where our words are was measured too early.** Remotion attaches a frame to the page only after its first render, so run 1 measured nothing there and stopped. The check now waits until the frame is laid out (holding the frame), and measures each word's text lines, cut by whatever clips them, and every box inside it that paints.
- **A button's arrow in the closing card.** The site's button has an arrow hidden from screen readers; the closing card showed it as text. The page's words are now read as a screen reader has them.
- **The opening line twice, then no words.** The first stop's heading is the site's main line, the same as the opening's, and showed again right after it. Leaving it out left the screen without words for about 2.6 s (run 3, frames 90–168). Now the opening's line shrinks into the first stop's place as the phone arrives.
- **The camera style in the tall formats** showed a small window with empty space under it (run 3). The window is now a little wider than the frame, between the words and the apps' lower band.
- **The closing card in 16:9** sat on the reading side of a wide frame, far from the middle (run 3). It is centred there now.
- **The sample label** was outside the safe area in run 2. It is at the top of the safe area now, on the reading side, and the other words leave it room.
- **Photographs made for every style were not used for one style** (run 5): they were kept for the exact same styles only. Now they are used whenever they hold what the styles need.
- **Every export has the same file name, `studio-site.zip`,** so the videos of one client's site would have replaced another's in `out/studio-site/`. Files made from a ZIP of that name are named after the site's title now. Found by reading the code.
- **A folder given instead of the ZIP** was fingerprinted by its `site.json` and `index.html` only, so a changed photo would have reused old photographs. Every file counts now. Found by reading the code.
- **Hardening, found by reading the code:** ZIP entries with names Windows would write as another (`CON`, `nul.txt`, a name ending in a dot or a space) refuse the ZIP; the local server answers only by its own address (127.0.0.1 or localhost and its port), not to a web page that points another name at 127.0.0.1.
- **The end-to-end test's own checks:** Remotion's FFmpeg has no raw video muxer, so the frames go out through `image2pipe`; it crops yuv420p video at even pixels only, so the label's place is measured in even pixels; the headlines-in-motion style has two pictures in a quick look (its opening and its closing card), not three.

### Not verified (v0.23)
- How Instagram, TikTok, YouTube and WhatsApp recompress the videos, and their buttons over a real post: the safe area is taken from their published guides (as quoted by others), not measured on the apps.
- Real phones; the videos were played only on this computer. The Hebrew in them is not proofread.
- A real client's site (every run used the demo with its sample copy), sites with several pages (the tour shows the home page), and sites with many or very large photos.
- macOS, and Node older than 26.
- Remotion's Studio (`npm run studio`) was not used for these videos.
- How long it takes on a computer that is not busy.
- Nobody but the author reviewed the code: the review agents were not available.

## A reply with two composer tabs open (branch `fix-reply-tabs`)

Run on 21 Dec 2026, locally (Windows, Playwright's Chromium). Every local run counts the 8 static checks.

| Run | Result |
|---|---|
| The fault shown before the fix, by a script not in the repository: two composer tabs open; one adds a part and saves, then a reply is opened in it | A few seconds after the reply, the part was no longer kept in the browser, and reloading that tab lost it |
| Local, the new `tabs` step: the other tab's saves are counted, and what either tab still has to save is written | **10/10** |
| The same, with the fix taken out of `composer.js` | **9/10**: the other tab saved once, and the part added in the first tab was gone, also after a reload. As it should |
| GitHub Actions (5f4c664), runs 50820687076 (push) and 50820809001 (pull request) | **816/816**, both |
| `main` after the owner merged #28 and then this branch as #29 (cd81376); GitHub Actions on `main`, run 50824008520 | **816/816**. GitHub Pages rebuilt from cd81376 |

### Not verified
- With three or more tabs, and in Safari and Firefox.
- What the composer does not do, before or after the fix: two tabs that both change the site still each save their own copy, and the last one kept wins (D-065, "Not done").

## v0.21 joins `main` (branch `merge-v0.21`), and GitHub Pages

Run on 21 Dec 2026, in the same environments as v0.22 (local: Windows, Playwright's Chromium, software WebGL). Every local run counts the 8 static checks.

| Run | Result |
|---|---|
| The merge of `v0.20` (#24's merge, 203e13d) into `main` (9e684f5) | Conflicts only in the version, the test list and the docs, each hunk checked to differ only there. The code merged without conflicts |
| Local, `client`, `lightbox` and `faq`, with three new checks in `client`: v0.21's single photo and questions & answers on the client page | **61/62**: one `lightbox` check, a failed request on its exported page (below) |
| The new check of the client page's photos, with the fix taken out of `render.js` on purpose | Fails as it should, on 3 "View full photo" buttons (one photo alone, two in the gallery). `render.js` was put back afterwards |
| Local, `lightbox`, twice more, with the reason a request failed now in its message | **17/17**, then **16/17**: `net::ERR_ABORTED` on a photo of the exported page, a download the page itself stopped. Fixed in the test (below) |
| Local, `lightbox`, twice after that fix (dd2b4df) | **17/17**, **17/17** |
| Local, the whole suite (dd2b4df), 31 min | Stopped at the new `client` check of questions & answers: the composer, opened again by the reply link, no longer had the part the check had added. A race in the test (below) |
| GitHub Actions (dd2b4df) | Pull-request run **814/814**. The push run stopped at the same place as the local one |
| Local, `client`, with that race taken out of the test | **45/45**. A second run stopped earlier, at a check that passed in the first: the composer took over 30 s to open while another browser job ran on this machine |
| GitHub Actions (855c885), runs 50816754986 (push) and 50816762303 (pull request) | **814/814**, both |
| Local, the whole suite (855c885), 44 min | **813/814**. The one failure: the `spotlight` demo's light had come back only to 46.26% (not 50%) 10 s after the pointer left, and its loop still ran, while a heavy video job ran on this machine. It passed in both CI runs, and the merge does not touch it |
| `main` after the owner merged it as #28 (4d2b768); GitHub Actions on `main`, run 50823989096 | **814/814** |
| GitHub Pages, switched on for `main` at 9e684f5 | Built in 28 s, with no errors |
| A probe of the published site from this computer, in Chromium (not in the repository): the files' types; a client link from the composer at the published address; the client page at phone size; a note sent back; the reply link opened in the composer | Pages and scripts came with status 200 and the types browsers need (`text/html`, `application/javascript`, `text/css`). The client link pointed to the published client page (4,776 characters), with no "this computer only" warning. The client page had 10 Notes buttons, and the reply link was 327 characters. The composer said "Notes from Pages check added. New notes: 1 · replies: 0". Neither page logged an error, and the client page asked no other site for anything |

### What the merge needed
- **The client page's photos, a fault between the two versions.** The client page has no photos, only stand-ins, but v0.21 made every photo of a gallery or image section a "View full photo" button. So on the client page each stand-in was a button that did nothing (the viewer opens only photos that have an address), with a name that promised a photo. It is a plain frame there now, as in the static copy. It was found by reading where v0.21's code meets the client page, not by a test; the `client` step checks it now.
- **A race in the `lightbox` test.** Its exported page counted a photo download that the page itself stopped as a failed request (`net::ERR_ABORTED`: the viewer moved on to the next photo, or the language switch rebuilt the page, before the photo arrived). On this busy machine it failed 2 runs of 3. Those downloads are not counted now; any other failed request, and any HTTP error, still fails the check. In every step, a failed request's message now says why it failed.
- **A race in the new `client` checks.** The step keeps a second composer tab open, to check that a reply reaches it. When a reply came in later, that tab saved its own older copy of the site, without the parts the new checks had just added, so they could be gone when the reply link opened the composer again. The second tab is closed once its own checks are done.

### Found while checking the merge, not fixed in it
- **A reply can make another open composer tab save an older copy of the site (v0.22).** When a reply is added in one tab, the other open composer tabs add the same notes and save. A tab that was opened before newer changes made elsewhere saves its older copy over them. Shown on this computer: one tab adds a part and saves; a reply is opened in it; a few seconds later the part is no longer kept in the browser, and reloading that tab loses it. The tab that made the change still shows it, and writes it again only at its next change. It needs two composer tabs open at once. The fix belongs to v0.22's code, so it is not part of this merge: it is in the branch `fix-reply-tabs` (above).

### Not verified
- The published site on real phones, in Safari and Firefox, and opened from WhatsApp.
- Everything listed under "Not verified (v0.21)" and under v0.22 still holds.

## v0.21 (branch `v0.21`, PR #24)

Run on 21 Dec 2026 (Asia/Jerusalem, UTC+2). Local: Linux, Playwright Chromium 159.0.8154.6 with SwiftShader software WebGL. CI: GitHub Actions `Studio smoke tests` (ubuntu-latest, headless Chromium, SwiftShader).

| Run | Result |
|---|---|
| Local, `ONLY=images,focus,composer,motion,graphics` | **122/122** |
| Local, `ONLY=lightbox,faq` (17 new browser checks + 7 static checks) | **24/24** |
| Local screenshots (`/workspace/studio-engine-shots/v0.21/`: desktop 1440×900 LTR and mobile 390×844 Hebrew RTL for both lightbox and FAQ) | Visually inspected; caught and fixed a Unicode Bidi double-flip on `‹`/`›` arrows in RTL mobile lightbox, then re-captured and verified |
| CI (pull_request), commit `a296089`, run [50689503069](https://github.com/origlisko-dot/studio-engine/actions/runs/50689503069) | **775/775** |
| CI (push), commit `a296089`, run [50689477647](https://github.com/origlisko-dot/studio-engine/actions/runs/50689477647) | **775/775** |

### Not verified (v0.21)
- **Touchscreens:** pinch-to-zoom and swipe gestures inside the lightbox are not implemented; tapping a photo was only simulated with a mouse click in headless Chromium.
- **Browsers:** headless Chromium only; Safari, Firefox, iOS Safari, and Android Chrome were not tested.
- **Screen readers:** only DOM semantics (`<dialog aria-modal="true">`, `<details>`/`<summary>`, `aria-label`, `aria-live="polite"`, focus restoration, and keyboard navigation) were checked; no real screen reader was used.
- **Hebrew:** the new Hebrew labels, lightbox announcements, and FAQ sample copy have not been proofread by a native speaker.
- **Real GPU / real client photos:** tested with SwiftShader software GL and existing studio renders / synthetic PNGs.


Only results actually observed are listed. Re-run with `python3 tests/smoke.py` (see README).

## v0.22 (branch `v0.22`)

Run on 21 Dec 2026, in the same environments as v0.20 (local: Windows, Playwright's Chromium 151, software WebGL). Every local run counts the 8 static checks that every run makes; one of them is new: the client page's styles never restyle the site.

| Run | Result |
|---|---|
| A probe of the whole flow (not in the repository), on the local business template: the composer makes the client link; the client page on a phone (390 x 844) and a computer (1440 x 900), in Hebrew; a reply and a note; the reply link opened in the composer | Worked, with no console errors. The client link was 5,477 characters and the reply link about 450. In the composer: "Notes from דנה added. New notes: 1 · replies: 1"; the reply was under its note, and the mark and the resolved note were kept |
| Screenshots of the client page at both sizes, and of the composer's block (not in the repository) | One fault: the Notes buttons, in the top corner of each part, could sit on text where a part has little space at its top. Fixed (below) |
| A probe of where the focus goes when the dialog closes, on a computer and on a phone | Back on the part's button on both. On the computer the first probe had read the focus before the dialog's close event ran. The button is now updated in place, so the browser returns the focus to it at once |
| Local, `client` (the new step, 29 checks), its first run | 5 checks failed, then the step stopped. One failure came from two faults in the composer, and four from three faults in the test (below) |
| Local, `client`, after those fixes | **37/37** |
| A review of the whole change, read line by line here: the independent reviewers could not be reached ("Model unavailable", three times) | One serious fault, sites made from one template taking each other's replies, and four smaller ones. All fixed (below) |
| Local, `client`, `review` and `workflow`, with those fixes | **61/62**: a site from before site ids said "changed since" its project file. Fixed (below) |
| Local, `client`, after that fix | **41/41**. A run just before it stopped once: the composer did not finish starting within 15 s, on a reload the next run passed. The machine was busy |
| Screenshots of the client page with photo stand-ins in an opening across the top (`cover`) and in an image section, the line above the bar and the demo's 3D parts, on a phone and a computer, in English and Hebrew (not in the repository) | One fault: on a computer the opening's words lay over the stand-in's own words. Fixed (below). The same probe found no Notes button over text, no stand-in words under other words, and no console errors |
| Local, `client`, with a check for that | **42/42** |
| Local, `workflow` | **16/16** |
| Local, the whole suite: 794 checks (the 758 of v0.20, the new static check, 34 in the new `client` step and 1 in `workflow`) | **794/794**, in 40.5 minutes |
| CI on PR #25, commit ad1a708: the pull-request run (50714416315) | **794/794** |
| CI on PR #25, commit ad1a708: the push run of the same commit (50714398495) | **Failed:** two races in the tests, one of them from before this version (below) |
| Local, `stored` and `client`, with both fixed | **49/49** |
| The same, with the composer slowed on purpose: its save written 1.5 s after a change instead of 0.2 s, and Undo recording a step after 20 s instead of 0.4 s (the file put back afterwards) | The tests before the fix fail exactly as on CI, with the same values; the tests after it pass **49/49** |
| Mutation runs: each breaks a behaviour on purpose, runs the step, and puts the files back | See the list below the table |

Mutation runs. In each, the checks named failed, as they should:
- **The client link carries resolved notes too:** "only the open notes travel".
- **The client page asks the server for the photos:** "photos are not in the link". Run alone, it also failed the keyboard check, and the step then stopped at an error on the page.
- **What just happened is said outside the dialog:** the keyboard check (36/37).
- **Undo does not forget what a reply added:** "a reply added and then undone is added again" and "nothing is added twice".
- **No saving as the page goes** (`workflow`): "a change made just before the page closes is kept" (15/16).
- **The ids of earlier replies are ignored:** "a note the builder deleted does not come back".
- **The Notes buttons back in the top corner of each part:** "no Notes button covers the site's text". On the phone the footer's button covered the footer's line.
- **Replies for another site taken, no reply links opened in an open composer, and no word to other tabs,** together: 34/37, each failing its own check ("a reply for another site", "opened in a tab where the composer is already open", "another open composer tab adds them too").
- **Drafts not kept on the device:** "kept on the device" failed. The step then stopped, as nothing written meant no link to send.
- **Escape in a reply box closes the whole dialog:** at first the step stopped, as the next box was in the closed dialog. The keyboard check is now two checks, and the first of them fails (37/38).
- **The focus not on the part's button before the dialog opens:** "the focus is at once on the part's button" (37/38).
- **The site's id not compared:** "a reply for another site made from the same template" (40/41).
- **A site from before site ids gets a random id, an applied template gets no new one, or opening a site counts as a change since its project file:** each fails "every site has an id" (40/41).
- **Links and files drop the site's id:** "every site has an id" and the check of what the reply holds (39/41).
- **Replies for another site taken** (again, with the id): both checks of a reply for another site (39/41).
- **A path on the site not handled on the client page:** "a button to a path on the site's own server" (40/41).
- **The line above the bar never shows:** the same check (40/41). Its first run stopped at an error on the page; the second failed that check only.
- **A cover stand-in's words back in the middle of the frame:** "the stand-in for the photo across the opening says what it shows where the opening's words are not" (41/42), on the wide screen only, as the screenshots showed.

A probe of the project-file line (not in the repository): a new browser's demo, saved as a project file, then the page reloaded twice. On the code before this version both reloads said "changed since"; on this version neither does.

What was found and fixed:
- **Notes buttons over text (found in screenshots):** in a part's top corner, a button could cover text where the part has little space at its top, as in the footer. The buttons now sit on each part's top edge, half over the gap between two parts, at the end of the content column. The page's first button stays inside its part, below the sticky header. A check now measures every line of text against every button, on a phone and on a wide screen.
- **A reply undone could not come back (found by the new step):** the composer remembered the reply's notes as added. So after Undo, the same link added nothing, and once another change had cleared Redo the client's notes were lost. Undo now forgets what it takes away, and Redo remembers it again.
- **A change lost as the page closed (found by the new step):** saving waits 200 ms for typing to settle. The test opened the reply link again straight after Undo, and the composer loaded the site as it was before. A builder who closed the tab straight after a change lost it the same way. The composer now saves at once on `pagehide` and when the page goes to the background. A new check in `workflow` types and leaves the page at once.
- **Ids remembered before the notes were kept (found in the code while fixing the above):** a reply's ids were written at once and the site 200 ms later. Had that save failed, or never run, the same link could not have added the notes again. The ids are now written only after the site is saved.
- **Sites made from one template took each other's replies (found in the review):** a reply was checked against the site by the parts it saw, and every site made from one template starts with the same section ids. So client A's reply, opened while client B's site was open, went onto B's site. If the builder then deleted those notes there, A's site could never take them, as their ids were remembered as seen. Every site now has an id of its own, and a reply names it (D-065). Sites from before this version get an id made from themselves, so the same saved site or file always gets the same one.
- **Opening counted as a change since the project file (found while adding the id):** an id given to a site as it opens, or the empty page list given to a site that started as the demo, made the project-file line say "changed since". The second case was there before this version (the probe above). Neither counts now.
- **A path on the site's own server left the client page (found in the review):** a link or a button to `/prices` took the client away from the page, to an address that is not the site. The page now stays and says, in a line above the bar, that the link opens on the site itself.
- **The stand-in's words under the opening's words (found in screenshots):** in an opening with the photo across it, the stand-in said what the photo shows in the middle of the frame, and on a computer the opening's words lay over it. They now go to the end of the frame that the opening's words are not at. A check measures it on a phone and a wide screen; with a low focal point (the words at the top) it was looked at in the probe only.
- **Smaller ones (found in the review):**
  - the warning that a client link opens only on this computer missed addresses that are not http(s), link-local addresses and `.localhost`;
  - typing a name in "Send my notes" makes the link again on each key; an older one could finish last and be the one sent. Only the newest is kept now;
  - when the dialog closed, the focus first went back to the button that had it as the dialog opened, up at the top of the page, and only then to the part's button; a screen reader could announce both. The part's button now has the focus before the dialog opens, and a check reads the focus in the moment the dialog closes. A part opened from "All parts" is still in the dialog that list opened, so there the focus goes to "All parts" first.
- **Three faults in the test, not in the pages:**
  - Playwright's `wait_for_function` evaluates code on the page, and the client page's policy blocks that; Chromium logged it as a console error. On the client page, the test now reads the page in a loop instead (`poll_js()`).
  - On the client page, `evaluate()` called the `window.open` stand-in itself once (it was the value of the expression), so the stand-in recorded an opening with "null". The stand-in is now set inside a function that returns nothing (`STUB_OPEN`).
  - This computer's browser is set to Hebrew, so the page for a broken link spoke Hebrew. The check now expects the browser's language.
- **Two races in the tests, found by CI's push run (the pull-request run of the same commit passed):**
  - In `client`, the test cleared the browser's storage half a second after applying a template, and expected the demo after the reload. On CI the composer's save of the template came after the clearing (its timer late on a busy machine), so the template came back and the demo's parts were not there. The composer now has `flushSave()`, beside `flushHistory()`, and the test calls it in the same step as the clearing.
  - In `stored` (from v0.20): Undo records a step 0.4 s after the last change. On CI the second photo arrived within 0.4 s of the first, so both were one step, Undo could not bring the first photo back, and the panel rightly offered it for removal; the check expected it kept. The test now makes the first photo a step of its own (`flushHistory()`), as when the second comes later. The pages were right in both cases.

What the new step covers (34 checks):
- **`client`, the site's id:** a new one for a new browser's demo and for each template applied; a site from before site ids gets one made from itself, the same after a reload, and its project file still counts as unchanged; `validateSite()` keeps a well-formed id and drops another.
- **`client`, the link:** it points to `client.html` next to the composer and carries the open notes only, or none with the box unticked, and the site's id, which is saved in this browser at once. Another address for the client page is remembered and drops the warning, and one that is not http(s) is refused. WhatsApp gets a message in the site's language.
- **`client`, the client page on a phone:**
  - the site, with a button on each part but the header; the question said in words; the intro; the photos as stand-ins, in a gallery and across the opening, with nothing requested; no button over text, and no stand-in's words under the opening's words, on a phone or a wide screen;
  - the keyboard: "Go to the first question", Ctrl+Enter, Escape in a reply box and in the dialog, the focus back on the part's button at once;
  - approving and deleting; "All parts", with the header; a form that does not send; a button to a path on the site's own server, which keeps the page and says so above the bar; the bar at the end of the page; Hebrew from the site's own switch; the draft after a reload;
  - sending: only what was written, with the site's id and the parts seen, under 1,500 characters, and WhatsApp; a broken link.
- **`client`, back in the composer:** the reply link (the note and the reply in place, the mark and the resolved note kept, the link gone from the address bar); one Undo step, and Redo; a reply undone and added again; the same reply twice; everything sent again after a deletion; a reply for another site, by its parts and by its id (a site made from the same template); a pasted message with a note on a part removed since; another open tab; pasted text without a reply; a reply link opened where the composer is already open. No console errors on either page.
- **`workflow`:** a change made just before the page closes is kept.

## Not verified (v0.22)
- **The client page on a real web address:** it was served only from this computer. GitHub Pages is planned, with the owner's approval.
- **Real phones and touch:** the phone was emulated in headless Chromium (390 x 844, with touch); no real phone was used.
- **Browsers:** Chromium 151 only. Not Safari or Firefox, and not browsers without CompressionStream, BroadcastChannel or `navigator.share`.
- **WhatsApp:** no link was sent through it, so whether it cuts long links is not known.
- **Screen readers:** only the attributes, the focus and the dialog's status line were checked; no screen reader was used.
- **Hebrew:** the new texts have not been proofread.
- **No independent review:** the reviewers this project uses could not be reached, so the change was reviewed only by the one who made it.
- **The id of a copy:** a site reworked from another site's project file keeps that site's id (D-065, "Not done"); it was not tested.

## v0.20 (branch `v0.20`)

Run on 20 Dec 2026, in the same environments as v0.19 (local: Windows, Playwright's Chromium 151, software WebGL). Every local run counts the 7 static checks that every run makes.

| Run | Result |
|---|---|
| Local, `focus` (the focal point, 14 checks) | **21/21** |
| Screenshots of the focal point in English and Hebrew: the panel, the composer on a computer and in the phone preview, and the exported site on a computer (1440 x 900) and a phone (390 x 844), with and without the point (`review/v020/`, not in the repository) | As intended; no console errors |
| Local, `stored` and `focus`, with the first form of the photos panel | **26/26** |
| Screenshots of the photos panel in English and Hebrew | One fault: in Hebrew, sizes read backwards ("960 × 1600", "KB 34"). Fixed (below) |
| Local, `images`, `hero`, `focus` and `stored`, with that fix | **46/46** |
| Local, `stored`, with the check of another open tab | **13/13** |
| The same, with the other tabs' answers turned off in the code | 12/13: the check of another open tab fails, as it should |
| Local, `focus`, `stored`, `images`, `hero`, `project`, `composer`, `history`, `quality`, `interface`, `styles`, `review` and `workflow` | **195/195**, in 13.6 minutes. The cleanup's last changes (below: a file being opened, and tabs counted by their locks) were made while it ran, so its `stored` step ran the earlier checks |
| Local, `stored`, with the checks of a file being opened in another tab and of an open tab that does not answer | **14/14** |
| The same, with the "opening a file" answer turned off, and then with the count of silent tabs turned off | Each time the new check fails, as it should: the status line never says why nothing was removed |
| A probe of the back-forward cache: the composer, another page, then Back, on the working tree and on `main` | Not restored from the cache in either, nor was a plain two-line page: the test browser does not keep pages in that cache, so the lock's effect on it could not be tested (D-062) |
| Screenshots of the photos panel, after the text changes, in English and Hebrew | As intended |
| Local, the whole suite: 758 checks (the 737 of v0.19, 14 in `focus` and 7 in `stored`) | 757/758, in 38 minutes. The one failure, in the `fallback` step: `net::ERR_NETWORK_CHANGED` on a request for a 3D file. This computer's network changed during the run, as it did twice in v0.19; the page did not cause it |
| Local, `fallback` and `stored` again. `stored` now waits until the lock of its stand-in for a silent tab is released before the last removal, so a late release cannot fail the check for the wrong reason | **21/21** |
| CI, commit 71ec511 (pull-request run 50670853030 and push run 50670839959, PR #23) | Pull request: **758/758**. Push: `stored` stopped after 2 checks, a race in the test. Opening the panel makes its list again; that list was still being made when the test changed the site, so it came out without the button the test was about to click, and the click waited 30 s. The test now waits for the panel's last list after opening it |
| Local, `stored`, with the panel's list made 1.5 s slower on purpose | The previous test fails (it timed out waiting); the new one passes **14/14** |
| Local, `stored`, as it is | **14/14** |
| CI, commit 2cc8565 (push run 50673266263 and pull-request run 50673271609, PR #23) | **758/758** each |
| CI on `main` after #23 was merged (81fa724, run 50689645618) | **758/758** |

What was found and fixed:
- **Sizes read backwards in Hebrew, found in a screenshot:** inside Hebrew text, "1600 × 960" showed as "960 × 1600" and "34 KB" as "KB 34". Sizes, file names and times are now isolated left to right (Unicode LRI … PDI): in the panel, in the photo field's description and in the "Image added" message.
- **Another tab could still need a photo (found in a review of the diff):** the cleanup knew only its own tab. A second composer tab whose Undo could bring back a replaced photo would have lost it. Other tabs are now asked, and the check above fails when their answers are turned off.
- **A project file being opened (found in a review of the diff):** opening stores the file's photos before its site replaces the one being edited. A removal in between, here or in another tab, would have taken them as unused. Nothing is removed while a file is opening.
- **A fixed wait for answers (found in a review of the diff):** waiting a fixed 250 ms for other tabs could miss a tab that answers late on a busy computer, and its photos would have looked unused. Each tab now holds a lock while it is open, so the cleanup knows which tabs must answer, waits for each (up to 3 seconds), and removes nothing if one stays silent.
- **Where photos are looked for:** the first form searched the sections of each copy of the site. It now searches the whole of each, so a photo kept anywhere in a site counts.
- **Two clicks on Remove** could have asked twice; a second click while the first is working is ignored.
- **Who reviewed the diff:** the independent review agent was not available ("Model unavailable"), so the diff was reviewed only by the agent that wrote it. That review found the three risks above.

What the new steps cover:
- **`focus`:** the picker is offered only where the photo is cropped (the cover layout and gallery photos), closed at first, with the phone and computer frames and the words' box; a click places the point and the preview follows at once (the crop, the words' side and height, the fields, the mark, the thumbnail and the frames); the number fields, and values outside 0–100; "Back to the centre" and focus; Undo; the Hebrew page sharing the English photo's point; the point kept but unused in `split`; a gallery photo's own point and the JSON view; project files and share links; only numbers reach the page; the export's HTML and `site.json`; the exported site on a computer (the crop and the words on the right) and on a phone (the point's part of the photo in view, measured in screenshots). No console errors.
- **`stored`:** the panel hidden while no photo is stored; a replaced photo in use while Undo can bring it back; after a reload it is listed with its name, size and date; a photo that came into use after the list was made is not removed and nobody is asked; the question, and no change when the answer is no; with yes only the unused photo goes, the site still shows its own, the status says so and focus returns to the panel's line; another tab's Undo counts until that tab closes; nothing is removed while another tab opens a project file or while an open tab does not answer, and the list says so. No console errors.

## Not verified (v0.20)
- **Touch:** a tap with a finger on the focal-point photo was not tried on a touch screen, only a mouse click in headless Chromium.
- **Browsers:** Chromium 151 only; Safari and Firefox were not tested, nor were browsers without Web Locks or `BroadcastChannel`.
- **A tab the browser froze:** simulated by a lock held by a page that does not answer. No real frozen or discarded tab was tried.
- **The back-forward cache:** see the probe above.
- **Many photos:** tried with up to three stored photos; a browser with hundreds was not tried.
- **Real photos:** made-up test images and one composed photo; no client photos.
- **Screen readers:** only the attributes and the accessibility tree were checked; no screen reader was used.
- **Hebrew:** the new labels and lines have not been proofread.

## v0.19 (branch `v0.19`)

Run on 19 and 20 Dec 2026, in the same environments as v0.18 (local: Windows, Playwright's Chromium 151, software WebGL). Blender 5.3.0 on this computer's processor (Intel i7-1185G7, 4 cores); CI does not run Blender.

| Run | Result |
|---|---|
| Blender, a quick film: 5 frames at 8 samples | The pipeline ran end to end: the frames, `film.json`, and the closing check of every frame |
| Blender, the 5 chapter frames at the final settings (24 samples) | Clean frames, 30–44 KB each, about a minute per frame. Reviewed on a contact sheet over a dark and a light background |
| Blender, the cylinder film: 120 frames in each shape, 24 samples | `CHECK OK`: every frame is a transparent WebP of its shape's size. 6.6 hours at low priority, with other programs and this project's tests running: 136 s per wide frame and 63 s per tall frame on average. 4.1 MB wide, 4.8 MB tall |
| Local, `film`, against a draft film (48 frames, rendered small: 480 × 270 and 270 × 480) | 39/40. The one failure was a warning from Chrome caused by the test itself: it read the film's canvas back repeatedly. The test now reads a copy. Then **40/40** |
| Local, `catalog`, `lifecycle`, `editor`, `story3d`, `composer` and `quality`, with the draft film | **226/226**, in 9.1 minutes |
| Local, `film`, `story3d`, `composer` and `quality`, with the cylinder film | **137/137**, in 7.9 minutes |
| Screenshots and screen recordings in Hebrew: the composer, and the exported site on a computer (1440 x 900) and a phone (390 x 844), each chapter, and with less motion (`review/v019/`, not in the repository) | Two faults: the close-up ended in a straight line in mid-air, and the composer's header still said 0.18. Both are fixed (below) |
| Local, `film`, with the soft edges, the stills' cards and their checks | **41/41**, then **41/41** again with the stills' fade |
| A probe: one jump of the scroll on an exported page, with every frame loaded (headless Chromium; the processor fully busy with other programs) | To half way, the film reached its frame 0.9 s after the jump on a computer and 0.7 s on a phone, easing as the story's 0.14 s smoothing does, with 9 to 11 frames drawn on the way. To the end it reached its frame in 1.1 s and 1.0 s. Chromium drew 55 to 60 frames a second meanwhile. This is not a measurement of a real phone |
| Local, the whole suite: 737 checks (the 701 of v0.18, the 35 of the new `film` step, and a static check of the films) | 735/737, in 31 minutes, both failures in `film`. **1.** The film opened on frame 60, not on the opening's frame 0. The chapter frames load four at a time, and the one that arrived first was drawn. Fixed below. **2.** `net::ERR_NETWORK_CHANGED`: this computer's network changed during the run, and Chromium cancelled requests to the local server (modules of the live 3D view), as it had once during the screenshots. The page did not cause it |
| Local, `film` with a check that holds the opening's frame back until other chapters' frames have arrived, without the fix | 41/42: the check fails, with frame 16 on screen |
| Local, `film`, `story3d`, `composer` and `quality`, with the fix | **139/139**, in 8 minutes |
| CI, commit 9c287b6 (push run 50656162196 and pull-request run 50656202229, PR #22) | **success, 737/737** each |
| Local, the whole suite again on 9c287b6 | Stopped after 315 checks, all passed (in the `studio3d` step), when the coding tool's server restarted. Not run again: since the whole run above, only the film's first frame and its check had changed, and CI had passed the whole suite twice on this commit |
| CI, commit c8dc5e3 (documents only; push run 50658854374 and pull-request run 50658857999) | Push: **737/737**. Pull request: 736/737. "Every frame of the wide shape loads, each asked for once" counted 120 requests instead of 121 (`film.json` and 120 frames), although all 120 frames loaded and none failed. The test held the opening's frame back and let it go by removing its route while other frames were on their way; Playwright can then lose the event of a request made at that moment. The test now keeps the route until every frame has loaded, and holds only the first request |
| Local, `film`, with that change | **42/42** |
| CI, commit 62ccde6 with that change (push run 50662346132 and pull-request run 50662352557) | **success, 737/737** each |
| CI on `main` after the owner's merge of #22 (b1052e1, run 50665413893) | **success, 737/737** |

What was found and fixed:
- **The film could open on another chapter's frame, found by the whole suite:** until the frame for the position arrived, the nearest loaded frame stood in, and at the very start that could be any chapter frame that happened to load first. On a slow connection a visitor at the top of the story would have seen, for a moment, the parts apart (frame 60) before the opening. The first frame shown is now the chapter frame nearest the position; after that, the nearest loaded frame stands in as before.
- **A cut in mid-air, found in the screenshots:** in the close-up the cylinder runs past the frame's bottom edge, and a frame fitted whole into a box of another shape left that edge in mid-air: a straight line 45 px above the bottom of a 1440 x 900 screen, and just above the heading on a phone. The still pictures had it inside their cards. All 240 frames were measured, and where the frame's edges lie inside the box they now fade out (6% at the bottom, 2.5% elsewhere). The stills' cards take the frame's shape and the pictures fade the same way (D-060). The new check fails without the fade: frame 89 drawn the same way without it is 255 at the point the check reads.
- **A film's name was looked up on a plain object (found in a review of the diff):** a site from a share link or a project file keeps any `film` value that resolves on this origin, and names such as `constructor` or `toString` matched what every object inherits. The page's render of the story would then throw, and the export would ask for `undefinedfilm.json`. `filmOf()` now accepts only the films in `FILMS`, in the composer, the render, the export and the quality check, and a check runs five such names through the link's check and the story.
- **Who reviewed the diff:** the independent review and design agents were not available ("Model unavailable"), so the diff was reviewed only by the agent that wrote it. That review found the lookup above.
- **The composer's header said 0.18, found in a screenshot:** the version is written in `composer.html` and in both languages in `src/i18n.js`, apart from `VERSION`; all three now say 0.19.
- **Blank pictures in the first capture of the list (the page was not at fault):** one capture of the whole list showed its last two pictures blank. When each picture was first shown in the window, all five appeared. Probably Chromium had not yet decoded them for a capture taken beyond the window. The screenshot script now shows each picture first. The test already checked that every picture loads.
- **A film player without a 2D canvas** would have left the loading note on screen. `createFilmPlayer` now stops when the browser gives no 2D canvas, and the story shows its chapters as text.
- **The test's own warning:** reading the film's canvas back many times made Chrome warn in the console, which the test counts as an error. The test reads a copy of the canvas now; the film never reads its canvas back.
- **Rounding in a check:** an exported story with three chapters spreads them over the film's five parts, so half way is the film's middle frame give or take one. The check allows that one frame.
- **An untested claim:** the Blender script said it needs Blender 4.2 or later. Only 5.3.0 was tried, and the script, README and D-060 now say so.
- **Files left beside the scripts:** importing `build_product.py` from the film script wrote a `__pycache__` folder into `tools/blender`; the film script now turns that off.

What the new step covers:
- **`film`:**
  - **Playing:** the film on a 2D canvas, the wide shape in a wide box and the tall shape in a tall one; the stage is a described image and the canvas is hidden from screen readers; it opens on the opening's frame even when that frame is held back until other chapters' frames have arrived; `film.json` first, then the chapter frames, then every frame once, none failing; the scroll picks the frame (half way, a quarter, the end), each with its chapter's text.
  - **Placement:** beside the copy column, right of the middle in English and left in Hebrew; centred on a phone held upright, with the text below.
  - **Soft edges:** in a box where the frame's top, bottom and left edges lie inside it, those three fade. In the close-up, the product's alpha at the frame's bottom row is under 25, while 12% above it the product is solid. On a phone the frame fills the width, so only the top and bottom fade.
  - **Cleanup:** `destroy()` restores the host and leaves listeners, frame callbacks, observers and timers as they were; destroyed while loading, it asks for nothing more.
  - **Fallbacks:** a missing film gives the chapters as text, with the reason. Reduced motion and Save-Data give the chapter frames as described pictures, loaded lazily, and nothing else of the film is downloaded. The pictures sit in cards of the frame's shape and fade at the bottom. Turning reduced motion off plays the film again.
  - **The composer:** "What the scroll moves", labelled and described; choosing the film plays it in the preview, keeps the focus, says so, and hides the live view's settings; the line under the choice gives the frames and weight from `film.json`, and says while typing when the chapters do not match; the quality check; the Hebrew labels.
  - **The export:** the film shipped whole with its module and a README line. The exported page plays the film with the page's scroll, names the stage by the film's description, and loads no 3D code, with and without reduced motion. No console errors or failed requests anywhere.
- **The static checks:** every frame each `film.json` lists is there, a WebP of its shape's size with transparency.

## Not verified (v0.19)
- **Browsers:** Chromium 151 only; Safari and Firefox were not tested.
- **Devices and smoothness:** no real phones. Neither the frame rate while scrolling nor the memory a phone uses was measured. On a slow connection the film should show coarser frames until the rest arrive; the loading order is tested, but no slow connection was tried.
- **Save-Data:** the test sets `navigator.connection.saveData` itself; no browser's own data-saving setting was used.
- **Large screens:** on a large high-density screen the 1600-pixel frames are enlarged; this was not looked at.
- **Screen readers:** only the attributes and the accessibility tree were checked; no screen reader was used.
- **Reduced motion:** tested with Chromium's emulation, not with the setting of a real operating system.
- **Blender:** only 5.3.0, on this computer's processor.
- **The soft edges:** sized and checked on the cylinder film only. A film whose product comes nearer the frame's edges outside a close-up would be dimmed there; the sizes are fixed in `film.js`.
- **Hebrew:** the new labels and lines have not been proofread.

## v0.18 (branch `v0.18`)

Run on 19 Dec 2026, in the same environments as v0.17 (local: Windows, Playwright's Chromium 151, software WebGL).

| Run | Result |
|---|---|
| Local, `motion` and `graphics`, first run | 55/58. After fixes to the app and the test, `graphics` alone passed **32/32** (its 26 checks and the 6 that every run makes) |
| Local, `motion` and `graphics`, with one choice per row and the line under "On scroll" | **58/58** |
| Local, `motion` and `graphics`, with the wipe fix and its check | **59/59** |
| Local, the whole suite: 701 checks (the 674 of v0.17 and 27 in the new `graphics` step) | 700/701, in 39 minutes. The one failure was the counter's "counts up" check, a v0.3 check of a component v0.18 does not change: it read one number 200 ms into an 800 ms count, and that reading came after the end. This computer's processor was busy with other programs (66% with none of this work running) |
| Local, `features`, with the counter's check recording every number in the page | First run: stopped at the 4 s wait for the count's end. The counter alone, mounted four times right after in the same way, ended in 0.84 to 1.1 s each time. Then **81/81**, and **81/81** again with that wait at 10 s |
| CI, commit 7658bd8 (push run 50510556752 and pull-request run 50510569483, PR #20) | 700/701 each, the same check: the zoom in the preview. The photo did settle (1.173 to 1), but the animation's name read at the end was empty. The test had just typed the photo's description; the composer renders a section again 260 ms after typing, and on CI's faster computer that came during the measurement, so the test held a photo that was no longer on the page. A probe reproduced it (the same empty name), and the measurement was stable when the test waited for the description to reach the preview |
| Local, `motion` and `graphics`, with that fix | The zoom, glide and grow checks passed. The run then stopped at a 10 s wait after the 3D story was added to the preview, with this computer's processor at 100% (other programs; the story's 3D view is drawn in software). The waits in that part are now 30 s |
| Local, `graphics` | **33/33** |
| CI on `main` after #20 was merged at 7658bd8 (d7d6048, run 50527347540) | 700/701: the same race, since the merge came before the fix |
| CI, commit 0451e8c (the fix; push run 50527493547) | **success, 701/701**. No pull-request run: #20 had been merged a minute before the push |

What was found and fixed:
- **Photos that did not move with the scroll (since v0.17):** a frame that clips its photo is a scroll container, so the photo's own scroll timeline followed the frame, which never scrolls. The frame now names the timeline, and the photo follows the frame's place on the page. v0.17's check read the animation's name; the new step measures the photo at four scroll positions.
- **Wipes that appeared at once (since v0.17), found in the screenshots:** the uncover entrance and the new line edge. A clip is animated only between two shapes of one kind, and both went to `none`, so the browser showed the end at once. They now open to `inset(0)` while the section enters, and the clip goes when it has entered. A new check stops each one halfway and finds it half drawn, from the side where reading starts.
- **Seams at shaped edges:** a shaped edge kept the section's top border line, and a thin line could show between the shape and the section above. A shaped edge now has no top border and lies one pixel over the section above.
- **A message that contradicted the page:** turning the reading progress line on said that it fills as the page scrolls, also when the site's motion was off or less motion was asked for, where it does not move. It now says why it stays still.
- **Glide:** a call to action's button moved with its heading; now only the heading glides. The distance could take a wide heading past the page's side padding; it is now at most 5% of the block's width and 32 px each way.
- **Choices cut short, found in the screenshots:** in the "Look and motion" group's two columns, "Automatic (…)" and the longer names were cut, in English and in Hebrew. The group now has one choice per row. The scroll effects have short names ("Depth", "Zoom"), and a line under the choice says what the effect does. The English "Inverted: light on a dark page, dark on a light one" did not fit even in one row and is now "Inverted: opposite to the page". The name of the Lively level is shorter too. The check measures every option's text against the width of its choice, and fails on the old layout.
- **A race in the test, found by CI:** typing renders a section again 260 ms later, and the test went straight on to measure the zoom; on a fast computer it held a photo that had just been replaced. It now waits for the typed description to reach the preview, and the measuring helper finds the element again at each scroll position.
- **A check that depended on the computer's speed (since v0.3):** the counter's check read one number 200 ms into an 800 ms count, so on a busy computer it could read the end. It now records every number the counter writes, in the page as it is written, and needs one between 0 and the final value; the wait for the end is 10 s.

What the new step covers:
- **`graphics`:**
  - **Rules:** which kinds of section offer a heading entrance, a scroll effect and a top edge; the scroll effects each kind offers; what "Automatic" does at each level; share links and project files keep the choices and drop unknown values.
  - **The editor:** the group's order; one choice per row, with every option's text fitting; "Automatic (…)"; the line under "On scroll" and the edge note, each describing its choice; the progress checkbox; Undo and Redo of a heading choice.
  - **Headings in the preview:** word by word, rising from behind a line, and letter by letter on a Hebrew heading with vowel points (7 letters, not 12 characters). Screen readers keep the whole heading, and the heading is whole again at the end.
  - **Edges:** drawn in place in the colour of the section above, one pixel over it; the note when both sections have the same background; the line in the accent; shapes mirrored in Hebrew; "Straight" removes the edge and its space; no shape after the 3D story, with its note.
  - **The progress line:** added in place, hidden from screen readers, filling with the preview's scroll; Undo and Redo; absent with the motion off and empty with less motion, each with a message that says why.
  - **On scroll in the preview:** zoom (118% to 100%), depth, glide (to the left in English and to the right in Hebrew, at most 32 px) and grow; with less motion nothing moves, and choosing an effect says why.
  - **The quality check:** the notes for scroll effects, the progress line, page transitions and split headings.
  - **The exported page, lively:** the HTML without JavaScript (edges, the progress line, the choices as attributes, nothing split) and the page-transition opt-in on both pages; headings waiting split while the accessibility tree reads one whole heading; the line waiting undrawn; an uncovering photo and the line half drawn halfway through their entrance; the edges' colours; the progress line; grow, zoom and glide following the page's scroll; headings whole and the line drawn after the entrance; a page transition to the second page.
  - **Reduced motion and motion off:** nothing split or moving, an empty progress line and no page transition; with the motion off, the edges stay and nothing else is exported.
- **`motion`:** v0.17's checks, updated for the new choices.

## Not verified (v0.18)
- **Browsers:** Chromium 151 only. Safari and Firefox were not tested. Where a browser lacks scroll-driven animations or cross-document view transitions, nothing should move with the scroll and pages should load without a transition; this was not seen in such a browser.
- **Screen readers:** only the accessibility tree was read (Playwright's `aria_snapshot`); no screen reader was used.
- **Devices and smoothness:** no real phones, and no frame rate was measured. The screen recording in the review folder was made with software rendering.
- **Reduced motion:** tested with Chromium's emulation and the composer's own button, not with the setting of a real operating system.
- **Edge colours:** the test measures them below the page and below a tinted band, in the default style. Below an accent or an inverted band they were only seen in the screenshots, and the friendly style's alternating bands were not checked.
- **Hebrew:** the new labels, the lines under the choices and the messages have not been proofread.

## v0.17 (branch `v0.17`)

Run on 17–18 Dec 2026, in the same environments as v0.16 (local: Windows, Playwright's Chromium 151, software WebGL).

| Run | Result |
|---|---|
| Local, the whole suite, before the fixes found by the screenshots | **670/670**: the 647 of v0.16, all still passing, and 23 in the new `motion` step |
| Local, `styles` and `motion`, first run | 40/41: "no console errors" in `styles` failed because two requests to the local test server failed with `ERR_NETWORK_CHANGED` when this computer's network changed during the run |
| Local, `motion`, `review`, `workflow` and `interface`, with the notes beside the play buttons | **61/61** |
| Local, `styles` and `motion`, with the settling fix and its check | **44/44** |
| Local, `features` and `motion`, with the figure sizing and the note above the sticky header, and their checks | **107/107** |
| Local, the whole suite, final: 674 checks (the 647 of v0.16, 26 in `motion`, 1 new in `features`), in two runs | First run: all 392 checks up to the 3D story's Hebrew phone case passed, then the run stopped there: the 3D story had not started its 3D view, so the test found no stage. This computer's processor was at 97%, busy with another program, and the 3D view is drawn in software. The 3D story alone passed 37/37 right after, and a run of the 3D story and every step after it passed **315/315** |
| CI, commit ea0fc58 (push run 50183084376 and pull-request run 50183163144, PR #18) | **success, 674/674** each |

What was found and fixed:
- **Sections that never entered (since v0.12), found in the screenshots:** the exported page decided which sections wait as soon as it was built, before the figures and the before/after had loaded. Those sections were still short, so a section after them counted as "first screen" and later appeared without its entrance. While the page settles (4 s, before the visitor scrolls), a section pushed below the first screen now waits too, out of sight. A check in the `motion` step grows a section above another, as a loading component does.
- **The site-wide quality check dropped checks (since v0.14):** it walked only the first page's checks, so an empty photo on another page than the one on screen was left out of the result. It now keeps every check that any page ran; the `motion` step checks it with a long centred text on another page.
- **Components in a band:** on a light page, the figures in a dark inverted band kept the light palette (a white card in a dark band), and in an accent band the page's dark one. They now take the band's colours. A form's error borders follow the band too.
- **The reason nothing moved was out of sight:** with "Reduce motion" on or the motion off, the message went only to the status line at the end of the panel, far from "▶ Motion" above the preview. It is now beside the buttons, and under "▶ Play the entrance" before it is pressed. A section whose entrance is "None" said "the first screen never waits"; it now says its entrance is None.
- **Hebrew, found in the screenshots:** the panel's group headings use an 11 px monospace font with wide letter-spacing, made for Latin capitals; "מראה ותנועה" was cramped. In Hebrew they are now 12.5 px Arial without the spacing.
- **Figures past their card, found in the screenshots (since the figures were added):** their size followed only the width of the window, so with three figures side by side "99.9%" ran out of its card. Now each column is measured: when the longest figure would not fit at the usual size, every figure shrinks to one size that fits, down to 20 px, and beyond that wraps inside its card. Short figures keep the usual size. A check in the `features` step uses a long shekel amount in a narrow column.
- **The note beside "▶ Motion" went under the site's header, found in the screenshots:** the site's header stays at the top of the preview and is drawn above the page, so it also covered the composer's note lying over the top of the preview. The preview is now a layer of its own, and nothing in the site can cover the composer's messages; the `motion` step checks that the note is on top.
- **A class name shared with the composer:** the entrance's end state was called `is-done`, which the review notes already use; the static check caught it. It is now `is-entered`.
- **Mistakes in the test:** Chrome reports mixed colours as `color(srgb …)`, which a quick parser in the test misread (the app's own parser is used now); and with the 3D sections removed to keep the step fast, the features were on the first screen of the exported page, so the step moves them lower first.

What the new step covers:
- **`motion`:**
  - **Rules:** what each kind of section offers, what "Automatic" plays at each level, and what share links and project files keep (unknown values dropped).
  - **The composer:** the Motion choice and its note; the "Look and motion" group, its labels and "Automatic (Rise)"; a background applied in place, announced, undone and redone; spacing (×0.6, ×1.45) and centring (the heading block, not the cards).
  - **Playing in the preview:** choosing an entrance plays it piece by piece (the last card waits, then slides from the left in English and from the right in Hebrew) and leaves the preview as it was; "▶ Play the entrance" and "▶ Motion"; with the motion off and with "Reduce motion", the notes beside the buttons and the status line, and nothing moves; a section whose entrance is None.
  - **Backgrounds:** text contrast on tinted, accent and inverted bands in the three styles, dark and light, and with a dark blue and an orange accent (10 runs of the quality check); the figures and the ticker in the band's colours.
  - **The quality check:** the notes for each level, the drift note at lively, short centred texts passing and a long one on another page warning.
  - **The exported page:** the looks and the level in the HTML without JavaScript, with nothing hidden in it; at lively, pieces waiting with at most six steps, the slide starting 48 px to the reading side, the photo drifting (`cx-drift`, where `animation-timeline: view()` is supported, as in this Chromium), keyboard focus showing a waiting section at once, the entrance when scrolled to and its end, a 6 px lift under the pointer, and the settling rule; with reduced motion nothing waits, drifts or lifts; with the motion off, no entrances, drift or lifts while the looks stay.
- **`styles`:** now checks the pieces of a section waiting on an exported page.
- **`features`:** now checks that the figures fit their columns at one size, and that short figures keep the usual size.

## Not verified (v0.17)
- **Correction, found in v0.18:** the photo drift was checked by its animation's name only. The photo did not move, because the frame that clips it is a scroll container (see v0.18, where the movement itself is measured).
- **Correction, found in v0.18:** the uncover entrance was checked before and after it played, never in between. It appeared at once, because a clip is animated only between two shapes of one kind, never to `none` (see v0.18, where the middle of the entrance is measured).
- **Assistive technology and devices:** no screen reader, no real phones, and no Safari or Firefox. Firefox does not run scroll-driven animations by default, so its photos should stay still; not tested there.
- **Reduced motion:** tested with Chromium's emulation and the composer's own button, not with the setting of a real operating system.
- **Smoothness on phones:** entrances animate opacity, transform and clip-path, which browsers can run without layout, but no frame rate was measured on a device.
- **Contrast with any accent:** bands were measured with three accents (the default lime, a dark blue and an orange), not with every colour.
- **Figure sizes in every font:** the fit is worked out from the number of characters (at most about two thirds of the text size each), which held for the figures in the tests and screenshots; a font with unusually wide figures could still need the wrap.
- **Hebrew:** the new labels and messages have not been proofread.

## v0.16 (branch `v0.16`)

Run on 17 Dec 2026, in the same environments as v0.15.

| Run | Result |
|---|---|
| CI, commit bae7fe8 (push run 50131491542) | **success, 647/647 checks passed**: the 626 of v0.15, all still passing, and 21 in the new `project` step |
| CI, commit 1d967a4 (push run 50135342833, the Hebrew wording) | 646/647: the check of Cancel in the open dialog read the status line before the dialog's close event had changed it, so it still showed the save made a moment before. The test now waits for the change |
| CI, commit b0ed416 (these notes) | push run 50137406901: **success, 647/647**; pull-request run 50137601874: 646/647, the same race |
| CI, commit 8cbd035 (the test waits for the close event) | push run 50141321472 and pull-request run 50141333987: **success, 647/647** each |
| Local, `workflow` and `project`, before the last fixes to the test | `workflow` 7/7; `project` 19/21: the two "no console errors" checks caught the failed save that the test forces on purpose, which the composer logs. The test now drops that one expected entry |
| Local, `project`, commit bae7fe8 | **27/27** (its 21 checks and the 6 that every run makes) |
| Local, `project`, commit 1d967a4 (the Hebrew wording) | 26/27: every check of the step passed, the Hebrew one included. "No console errors" failed because two requests to the local test server failed with `ERR_NETWORK_CHANGED` when this computer's network changed during the run |
| CI on main after merging #16 (a76a0c5, run 50086761685) | **success, 626/626** |

What was found and fixed:
- **A race in the test:** a dialog's close event comes a task after the click that closes it, and the check of Cancel read the status line in between. It failed in two of four CI runs and in none of the local ones; it now waits for the line to change.
- **A mistake in the test:** the open dialog shows the name of the file that was picked. The test saved the download as `project.zip`, then compared the dialog with the name the browser had suggested. It now keeps the file under the suggested name, as a Downloads folder would.
- **Messages out of sight:** the result of opening a file (a refused file, photos that could not be read or were not in it) and a failed save were said only in the status line, at the end of the panel, far from the buttons that were used. They now show in the line under the project buttons too, until the site changes or another file is picked. An earlier file's error goes as soon as a new file is picked.
- **Hebrew, found in the screenshots:** Undo and Cancel were the same word, "ביטול". The open dialog said that "ביטול" brings the old site back, right beside its own "ביטול" button, which cancels; the new-site dialog and the template question had the same problem. Undo is now "ביטול פעולה", the pair of Redo's "חזרה על פעולה", and every message that names Undo uses it. A check in the `project` step holds the two words apart.

What the new step covers:
- **`project`:**
  - **Saving:** the file's name, its entries and their CRC, the site with its notes, replies and marks, the photo names, the version and the time; the README in both languages; the project-file line before saving, after saving and after an edit; Ctrl+S inside a text field; Ctrl+S and Ctrl+Z with the key events of a Hebrew layout; a refused download, said beside the buttons until the next edit.
  - **Another computer** (a new browser profile): the dialog's summary and focus, with no warning in an empty browser; the site, its notes and its photos under the same ids; Undo and Redo; an export there ships both photos and the phone copy.
  - **Unsaved work:** the warning, "Save it first" (which keeps the dialog open and gives Open the focus), and Cancel.
  - **Ids:** the same file opened twice stores nothing twice; a different photo under the same id is not replaced.
  - **Files made elsewhere:** a project zipped again with compression, inside a folder and with `__MACOSX` (made with Python's `zipfile`); a `site.json` alone; an exported site.
  - **Hebrew:** the buttons, their group's name and the line; the open dialog names Undo by its own label, not by the word of its Cancel button.
  - **Screen readers' path:** the open and save buttons are described by the project-file line.
  - **Broken and hostile files:** not a ZIP, a ZIP without a site, a damaged one (CRC), one that inflates past its stated size, one over 300 MB, and an SVG with a script in place of a photo. Each is refused with its reason, also beside the buttons, and nothing changes.
  - **Drop:** the overlay, the same dialog, and another kind of file refused without the browser leaving the composer.
- **`workflow`:** now follows the new Ctrl+S row and the save warning that asks for a project file.

## Not verified (v0.16)
- **Assistive technology and devices:** no screen reader, no real phones, and no Safari or Firefox.
- **A real Hebrew keyboard:** D-055 was tested with key events that carry the Hebrew letters and the physical keys, not with a real keyboard.
- **Real files from elsewhere:** no ZIP made by Explorer or Finder themselves (Python's `zipfile` stood in), no project of hundreds of megabytes, and no camera photos.
- **Browsers without `DecompressionStream`:** only stored ZIPs should open there; not tested.
- **Hebrew:** the new labels and messages have not been proofread.

## v0.15 (branch `v0.15`)

Run on 17 Dec 2026, in the same environments as v0.14.

| Run | Result |
|---|---|
| CI, commit ec4b8ce (push run 50066527664) | **success, 624/624 checks passed**: the 599 of v0.14, all still passing, and 25 in the new `hero`, `review` and `workflow` steps |
| Local, `hero` and `review` after the fixes (717d666 and the test-server fix) | `hero` 6/6; `review` 19/19 (its 13 checks and the 6 that every run makes) |
| Local, `workflow` (before the fixes, which do not touch it) | 12/12 (its 7 checks and the 5 every run made then) |
| CI on main after merging #15 (db4e6fa, run 50040083030) | **success, 599/599** |

What was found and fixed:
- **Mistakes in the tests:**
  - restoring `Storage.prototype.setItem` returned a browser function that the test runner cannot carry back;
  - a Python string had a doubled backslash.
- **The test server on Windows:** a forged-link check timed out because the page never became ready. With a listen backlog of 5, Windows refused some of the composer's many parallel module requests. The test server now has a backlog of 128. On its own, the same link loads in 0.9 s with no errors.
- **Screenshots of the composer in Hebrew:**
  - the photo opening's button was an outline in the friendly style, unreadable on the dark panel; it is now the solid accent button, and the test runs that style on a light page;
  - the new review notes used the class `cx-note`, which is also the site header's note, so the preview's header got a frame;
  - the parameter slider has used `cx-num`, the features' number class, since v0.6;
  - the reply box always showed, because `display:grid` overrode `hidden`;
  - a section chosen from the list scrolled under the sticky header, hiding its tag (fixed with `scroll-margin-top`);
  - the quick links took a letter-spaced monospace font;
  - key names in the Hebrew hints were reordered by bidi. They are now isolated, and a measurement confirmed that each key combination reads left to right.
- **A new static check** fails whenever composer.css styles a site class outside the preview.

What the new steps cover:
- **`hero`:**
  - **The switch:** the words, the h1 and the 3D settings stay; focus stays on the switch; switching back and forth restores the 3D view and the same photo.
  - **The photo:** it is fetched first (`fetchpriority="high"`, not lazy). On `cover`, the panel is 62% black with white text, and the button is solid.
  - **The quality check:** in the friendly style on a light page, it passes contrast and text alternatives.
  - **The export:** it ships no 3D code, the photo is fetched first and becomes `og:image`, and the new-site dialog's photo choice works.
- **`review`:**
  - **Notes:** a note has author and time and is added with Ctrl+Enter; its text never reaches the page; text that looks like markup stays text; a deleted note comes back with Undo.
  - **Where it shows:** the mark and the open count are words in the section's button and in the preview tag; the open-notes list explains itself while empty; the quality check warns, with "Go to section", which focuses the section and opens its notes.
  - **Replies:** the reply box opens on "Reply" and closes on Escape; a reply goes under its note; a resolved note hides behind "Show resolved notes (1)".
  - **Export:** no note, reply or mark in the pages, `site.json` or the report.
  - **Shared link:** carries them all to another browser.
  - **Forged link:** cleaned to 50 notes, 2,000 characters and 60-character names, with unknown marks, bad times, ids, flags and replies dropped.
- **`workflow`:**
  - **Duplicate:** the copy comes right after the original, without its notes, selected and focused; the header and footer cannot be duplicated.
  - **The list keyboard:** ↑ ↓, Home, End, Alt+↑ (focus kept), Shift+Alt+↓ and Delete (with the Undo hint), and Ctrl+Z brings the section back.
  - **Shortcuts and quick links:** "?" opens the shortcuts and Escape returns focus; "?" in a text field is typed; the button opens the same list; quick links move the focus.
  - **The save line:** it shows the time, becomes an alert when saving is refused, and clears with "Saved again".

## Not verified (v0.15)
- **Assistive technology and devices:** no screen-reader pass, no real phones, and no Safari or Firefox. The shortcuts may be taken by a screen reader in browse mode; the buttons do everything the keys do.
- **Links sent back by a client:** they replace the site, without merging.
- **Hebrew:** the new labels and messages have not been proofread.

## v0.14 (branch `v0.14`)

Run on 17 Dec 2026, in the same environments as v0.13.

| Run | Result |
|---|---|
| CI, commit 7419743 (push run 49951248320) | **success, 596/596 checks passed**: the 585 of v0.13, all still passing, and the 11 checks the `images` step had then |
| Local, the `images` step at 83add0e | **19/19**: its 14 checks and the 5 that every run makes |
| CI on main after merging #14 (6594d36, run 49950321484) | **success, 585/585** |

What was found and fixed:
- **The first local run failed 2 of 13 checks, both mistakes in the test.**
  - It expected a photo's natural width to be 800 or 1600. A browser that picks an image from `srcset` reports a width scaled to the display size: 1100.
  - The gallery check read the preview before the second description reached it. The preview follows typing about a quarter of a second later.
- **Reviewing the code before the screenshots:**
  - a photo up to 800 px wide was listed twice in `srcset` with the same width;
  - a very tall photo produced a reference the site rejected, so the section stayed empty without a message;
  - a storage failure was reported as "not an image";
  - the browser's own "No file chosen" text sat next to the thumbnail of the chosen photo.
- **Screenshots of the composer in Hebrew:**
  - the phone preview kept the desktop layout and type sizes (D-050);
  - a click in the preview un-pressed both device buttons;
  - a new image section started without any text, unlike every other section.

What the `images` step covers:
- **The photo field:**
  - a 2400 × 1600 photo is stored as 1600 × 1067;
  - the page gives the photo width, height, lazy loading and a blob preview;
  - the field shows a thumbnail, the file name and size, and the button in the composer's language;
  - focus returns to the field.
- **Quality check:**
  - a photo without a description fails, and passes once described;
  - an empty image section is a warning;
  - the layout puts the photo beside the text.
- **Gallery:**
  - it starts with three marked places;
  - one place can be removed;
  - two photos are added with descriptions, and a 1200 × 900 photo keeps its size.
- **Reloading:** after the composer is reloaded, the photos come back from the browser's store.
- **The store and the references:**
  - a 640 px photo gets no second copy;
  - a 1000 × 5000 photo is capped at 2400 px tall;
  - a broken file is refused with its own code;
  - five forged references are rejected;
  - a JPEG saved sideways with EXIF orientation 6 is stored upright (1200 × 900 becomes 900 × 1200).
- **The phone preview:**
  - the photo goes under the text;
  - the gallery, features, call to action and figures change from 3, 3, 2 and 2 columns to 2, 1, 1 and 1;
  - headings drop from their desktop size to 30 px or less;
  - "Mobile" stays pressed after a click in the preview.
- **Export:** each photo ships at full size and as an 800 px copy, and the HTML has `srcset`, size and lazy loading. The exported site loads the photos from its own `assets/` folder, with no failed requests.
- **Shared link, another browser profile:** the composer marks the three photos as missing and the check fails. The export leaves them out, with no reference to them.

Screenshots (kept locally, not in the repository): the photo field before and after choosing, the About page with its photo place and with a photo, a new gallery, the gallery editor and page, and the phone preview.

## Not verified (v0.14)
- **Browsers:** real phones, Safari and Firefox were not tested. Fallbacks for browsers without `OffscreenCanvas` or WebP encoding are written but not run.
- **Photos:**
  - iPhone HEIC files were not tried;
  - large camera photos (12 to 48 MP) were not measured for time or memory. The tests use generated images.
- **Screen readers:** the file input behind its button was not tried with one.
- **Phone preview:** heights that follow the window (the 3D hero's 70vh) still use the window's height.
- **Hebrew:** the new labels and messages have not been proofread.

## v0.13 (branch `v0.13`)

Run on 17 Dec 2026, in the same environments as v0.12.

| Run | Result |
|---|---|
| Local, the new `interface` step | **15/15** on the first run |
| CI, commit 7ed48c4 (push run 49942028731) | **success, 585/585 checks passed**, including the updated JSON checks in the `composer` and `templates` steps |

Screenshots of the composer in Hebrew showed four problems, fixed in the next commit (CSS and wording only):
- in the new-site dialog, some business fields sat beside their labels instead of under them;
- phone, email and number fields had no composer styling;
- field labels were in a letter-spaced monospace font, which suits Latin, not Hebrew;
- the hours label read awkwardly in Hebrew.

What the new checks cover:
- **The new-site dialog:** it is modal with focus inside, offers three kinds of site, and gives the local business the friendly style. It creates a Hebrew, friendly, five-page site with the business details, the name in the header and in the business block. Undo brings back the previous site and Redo the new one.
- **Business details:**
  - the contact page shows the phone, WhatsApp, email, address and hours typed once, and the form sends to that WhatsApp;
  - a phone changed in one place changes on the page;
  - an empty section field shows the business value, and a phone typed in the section wins;
  - the statement takes the phone and email.
- **Lists:**
  - items are edited in fields;
  - "Add" puts focus on the new item, and moving keeps focus on the moved item;
  - remove works, and the JSON view agrees.
- **Hebrew:** with the composer in Hebrew, the field labels, list labels, the business block and the new-site button are in Hebrew.

## Not verified (v0.13)
- **Screen readers and mobile:** the dialog and the list editor were not tried with a screen reader. The composer itself was not tried on a phone.
- **Hebrew:** the labels have not been proofread.

## v0.12 (branch `v0.12`)

Run on 17 Dec 2026, in the same environments as v0.11.

| Run | Result |
|---|---|
| Local, the new `styles` step, first run | 15/17, with two failures. Contrast failed on the light studio page: the feature numbers on their cards measured 4.41:1, a v0.7 bug that only these new checks caught. The reveal check read sections while they were still fading out, because hiding used the same transition as the way in |
| Local, the `styles` step after both fixes | **17/17** |
| CI, commit 7c82112 (push run 49934368167) | 574/575: the registry check found the new studio3d `tools` parameter missing from the component's JSDoc typedef |
| Local, the `lifecycle` step after documenting it | **91/91** |

Screenshots of the three styles (the local business template, desktop and phone) showed four problems, all fixed:
- the 3D hero showed visitors the studio's render and export buttons;
- Hebrew small titles and the page list were letter-spaced;
- the composer's own `nav a` style reached the preview's page list;
- on a phone, the page list took two rows of the sticky header.

What the new checks cover:
- **Fonts:** every vendored font has its SIL Open Font License next to it, and `SOURCES.md` records where it came from.
- **The picker:** it offers three styles. A new site is studio, and the local business template is friendly.
- **Contrast:** the quality check's contrast measurement passes in every style, dark and light.
- **Magazine:** headlines are in Frank Ruhl Libre and text in Assistant, both loaded from the site itself.
- **Friendly:** Rubik, cards with rounded corners of at least 20 px, numbers in 40 px circles, and the warm light background.
- **Share links:** they keep the style, and an unknown style becomes studio.
- **Export (friendly):** only Rubik and its licence are shipped. The page carries `data-style`, preloads the font, and sets the style's background as the browser bar colour.
- **The exported site:**
  - sections below the first screen wait to rise in, nothing on the first screen is hidden, and Rubik loads from the site;
  - a section rises in when it is scrolled to;
  - there are no console errors;
  - under reduced motion nothing waits.

## Not verified (v0.12)
- **Real devices:** how the fonts render in Safari, Firefox and on real phones was not checked.
- **Taste:** whether the styles look right is the owner's judgement; the screenshots are in `review/style-gallery/` (local only, not in git).
- **Hebrew:** the copy has not been proofread.

## v0.11 (branch `v0.11`)

Run on 16 Dec 2026, in the same environments as v0.10.

| Run | Result |
|---|---|
| Local, the new `configurator` step, first run | 7 passed in the composer, then a 90 s timeout in the exported site. The empty 3D view box was hidden by CSS (`:empty`), so the browser never reported it in view and the 3D never mounted. Now only the static copy hides it |
| Local, the `configurator` step after the fix | **18/18** |
| CI, commit 4d372d2 (push run 49899076597) | **success, 563/563 checks passed** |
| CI, commit 753335a, the same code rebased on the v0.10 docs commit (push run 49899949171) | **success, 563/563 checks passed**; the exported poster was the LCP element at 52 ms (synthetic) |

One earlier check was updated, not weakened: the template picker now offers three templates instead of two.

What the new checks cover:
- **Materials:** the list the configurator accepts is the 3D component's own.
- **The options:** a named group of three. The first is chosen, shown in 3D and named in the view's description. With the sample number there is no WhatsApp link.
- **Choosing:** a click, or the arrow keys on the radio group, change the finish in 3D (colour and material on the view), the view's description and the announced choice.
- **WhatsApp:** with a real number, "Ask about this one" carries the product and the chosen finish.
- **The quality check:** every option is named, the 3D view is described, and the number of 3D views and the section headings pass.
- **Export:** without JavaScript, the options, the chosen one and the WhatsApp link are in the HTML.
- **The exported site:** the configurator mounts when it comes into view, a choice changes the 3D view and the message, and there are no console errors.
- **The local business template:**
  - five pages in Hebrew, right to left, with the page list in the header, and every home section labelled as sample;
  - in the composer, the home page button opens the contact page instead of leaving the composer;
  - a button that links to a page the site does not have is reported;
  - no console errors.

## Not verified (v0.11)
- **Real GPUs and devices:** how the finishes look on real screens was not checked.
- **Screen readers:** the radio group and the announcement were checked in the DOM only.
- **Inherited:** Safari and Firefox, and proofreading of the Hebrew copy, including the new template.

## v0.10 (branch `v0.10`)

Run on 16 Dec 2026, in the same environments as v0.9.

| Run | Result |
|---|---|
| Local, the new `form` step, first run | 7 passed, then a 30 s timeout. Running the quality check on a two-page site lost the selected section, so the form's fields were gone from the editor. This was a v0.9 bug, fixed in v0.9 (see there) |
| Local, the `form` step after the fix | **19/19** |
| CI, commit b4127f2 (push run 49895804097) | **success, 550/550 checks passed** |

What the new checks cover:
- **In the composer:**
  - With the sample details the form says it is not set up, and the check fails it.
  - Sent empty, it lists the three problems in a summary that takes focus (`role="alert"`). Each field is marked invalid with its own message, tied by `aria-describedby`.
  - A link in the summary moves focus to its field, and a corrected field loses its error while typing.
- **WhatsApp:** the details become one message for `wa.me`, with the Israeli number made international. The composer only says what would open.
- **Email:** a `mailto:` link with a subject and the details on separate lines.
- **The quality check:** with a channel and a real privacy notice it passes and says where messages go. A form service address without https is refused.
- **Service form:** an optional email field and a field for bots that people do not see. The preview names the host, and the check lists both destinations.
- **Export without JavaScript:** a GET to wa.me with `text`, a normal POST to the service, and the browser's own check of required fields.
- **The exported site:**
  - The service form POSTs name, phone and message (not the bot field), clears, and says it was sent.
  - When the service fails, the form says so, keeps the text and can be sent again.
  - The WhatsApp form opens `wa.me` with the whole message.
  - No console errors before the failure test, which expects one failed request.

## Not verified (v0.10)
- **Not legal advice.** The privacy notice requirements come from secondary sources (law-firm articles and the Privacy Protection Authority's 2022 position).
- **No real service or app was used.** WhatsApp and email were checked as URLs, and the service as a simulated endpoint.
- **Inherited:** screen readers, real devices, Safari and Firefox, and proofreading of the Hebrew copy.

## v0.9 (branch `v0.9`)

Run on 16 Dec 2026, in the same environments as v0.8. The local machine was loaded by other programs.

| Run | Result |
|---|---|
| Local, the new `pages` step | **28/28** on the first run |
| CI, commit d1b0311 (push run 49886550283) | **success, 536/536 checks passed**; every earlier step still passes |
| Local, the `pages` step with the fix below | **28/28** |
| CI, commit 93c1c2d, with the fix (push run 49895028518) | **success, 536/536 checks passed** |

Found later and fixed (while testing v0.10 on a two-page site): on a site with several pages, the quality check and the export show each page in turn, and on return the section that was selected had become another section of the page, so the editor showed different fields. Both now return to the selected section, and the `pages` step checks it.

What the new checks cover:
- **Pages:** a new site has one page and no page list. "Add page" adds an About page with its own sections and opens it. That page shows the shared header and footer, its name as its only h1, and the page list with the current page marked. Other pages cannot add a header or footer. A section added there goes into that page, before the shared footer.
- **Names and addresses:** renaming a page updates its heading, the header and the Pages panel. An address with a space, or one the export uses, is refused with a suggestion, and the page keeps its last good address. A valid address is saved and linked.
- **The statement:** the accessibility page takes over the statement from the home page. Undo brings it back to the home page, and Redo moves it again.
- **The composer:** a page link in the preview opens that page instead of leaving the composer.
- **Share links:** they carry the pages. A hostile link loses its bad, reserved and duplicate addresses and unknown sections, and uids stay unique.
- **Quality check:** every page is checked and the view returns to the page and section the user had. Findings name their page, and the statement is found on its own page. "Go to section" opens the right page.
- **Export:** one HTML file per page, each with its own title, description, canonical address and `og:url`, and the home poster as the preview image. Business data is on the home page only. Each page's HTML has its h1, the page list and the footer link to the statement page, and the sitemap lists every page.
- **The exported site:** a page has its title, one h1 and a skip link. The page list leads to the other pages, and a language chosen on one page stays on the next. No console errors.

## Not verified (v0.9)
- **Hosting:** real hosts were not tried, so it is unknown whether a host serves `about-us.html` at `/about-us`.
- **Search engines:** nothing was indexed.
- **Inherited from v0.8:** real devices, screen readers, Safari and Firefox, and proofreading of the Hebrew copy.

## v0.8 (branch `v0.8`)

Run on 16 Dec 2026, in the same environments as v0.7. Other programs again kept the local machine's CPU busy.

| Run | Result |
|---|---|
| Local, a one-off browser check of the export (a script outside the suite) | The head tags, files and contact links came out as designed. Without JavaScript, the page had one h1, five contact links, the poster, the statement and the skip link. It also found two failed requests in the composer (below) |
| Local, publish + quality + composer + templates steps | Stopped: the export had no poster, then a 30 s timeout waiting for it (below) |
| Local, the same steps after that fix | 99 passed, 1 failed: the contact-links check read the links before the new address had rendered (a test race, below) |
| Local, `publish` step after the test fix | **21/21** |
| Local, `publish` step with the `+972 (0)…` and `00972…` number formats | **22/22** |
| CI, commit 7bf69a9 (push run 49862915008) | **success, 511/511 checks passed**. The exported page's LCP element was the poster at 44 ms (synthetic) |
| Local, publish + quality steps, commit 2e36843 (phone number rules, star numbers, the statement's phone link) | **55/55** |
| CI, commit 2e36843 (push run 49867034229) | **success, 513/513 checks passed**. The poster was the LCP element at 52 ms (synthetic) |

Found and fixed:
- **Poster requests from the composer.** Building the static copy put the poster `<img>` into the composer page, and the browser started loading it from a path that only exists in the exported folder (two 404s). The static copy now keeps the address in `data-static-src` and turns it into `src` only in the HTML text.
- **An export without a poster.** The quality test switches the page language just before exporting, which rebuilds the preview. On the loaded machine, the 3D hero had not started yet when the export asked it for the poster, so the export had none. The poster code did not change in v0.8. The export now waits up to 20 s for the hero's 3D view to start (or fail) before taking the poster. In the test, a missing poster is now a failed check instead of a crash.
- **A test race in the contact check.** The wait was also satisfied by the sample contact details (two hours lines and a mailto link), so the links could be read before the new ones rendered. The test now waits for the new values themselves.
- **Phone numbers as people write them** (found in review, not by a test). `+972 (0)50…` made a WhatsApp link that kept the 0, against WhatsApp's instructions, and `00972…` made none. An extension after the number (`04-8123456 ext. 3`) was dialled as extra digits, a different number. A star number gave a message that called it not a real number. The accessibility statement (v0.7) linked any six or more digits, including its sample `000-0000000`; it now uses the same rules. See D-039.

What the new checks cover:
- **Site settings:** the page title, description and site address are edited and saved.
- **Contact section:** the sample numbers give no links and fail the check. The WhatsApp link turns 050… into 972… and carries the first message. Numbers written as `+972…`, `+972 (0)…`, `00972…` or `+1…` reach wa.me and tel:, without an extension or a name after them. Short numbers, star numbers and two numbers in one field get no link. A star number is shown as text, and the check says why and asks for a regular number. Phone, email, Google Maps and Waze links are built from the entered values. Numbers stay left-to-right inside the links, and hours are a list. With real values, the description, the site address and the contact details pass the check.
- **Head of the exported page:** the description, the canonical address, and Open Graph title, description and locale. The hero poster is the preview image, as an absolute URL, with a large Twitter card. schema.org LocalBusiness is built from the contact section.
- **Files:** `favicon.svg` in the accent colour with the brand initial, linked from the head; `robots.txt` pointing at the sitemap; `sitemap.xml` listing the site address.
- **The page as HTML:** `index.html` contains the h1, the contact links, the statement and the skip link. With JavaScript off, the heading, poster, contact links and statement are all shown. With JavaScript on, the script replaces the static copy (one h1, one skip link, one contact section) and adds the language switch.
- **Errors:** no console errors or failed requests, in the composer or on the exported site.

## Not verified (v0.8)
- **Link previews in the real apps.** WhatsApp, Facebook and LinkedIn previews were not tried, because that needs the site on a public address. The tags were checked in the HTML only.
- **Search engines.** The LocalBusiness data was not run through Google's Rich Results Test, and nothing was indexed.
- **The contact links on phones.** The wa.me, tel:, Waze and Google Maps links were checked as addresses. None was opened on a phone.
- Inherited from v0.7: real devices, screen readers, and proofreading of the Hebrew copy.

## v0.7 (branch `v0.7`)

Run on 16 Dec 2026. Same environments as v0.6 below (local Windows 11, Chromium headless shell 151; CI ubuntu-latest, Chromium headless shell 160.0.8195.19). Other programs kept the local machine's CPU busy, so local timing is not meaningful.

| Run | Result |
|---|---|
| Local, `quality` step | **37/37** |
| Local, composer + history + templates + quality steps | 81 passed, 0 failed (all of composer, history and templates, and the first quality checks), then the quality step stopped on a test bug: one Undo was expected to restore two edits made more than 400 ms apart. The test now undoes until the heading is back, and the quality step passes on its own (above) |
| CI, commit 96c7f91 (push run 49835726260) | **success, 494/494 checks passed** |
| CI, commit 8900d48 (adds the statement fill button and its check; push run 49840528850) | **success, 495/495 checks passed** |

What the 37 quality checks cover:
- **On the demo template:** every automated accessibility check passes. The statement fails while its contact details are samples. Sample copy and the unlinked CTA are warnings. The counts add up and the panel's "Go to section" works.
- **The check finds real problems:** an injected low-contrast line (named, with its ratio), an image without alt text, and a section without a heading (2.4.10).
- **Accents:** a pale accent on the light theme is darkened for text and contrast passes. The site accent reaches the CTA button, which it never did before. Text on a dark accent turns white.
- **Statement:** it passes once a real contact, a channel and a date are in. Its preview has h2/h3 and `tel:`/`mailto:` links kept left-to-right, and Hebrew headings on the Hebrew page. The fill button writes the six verified sentences.
- **Hebrew gaps:** a field without Hebrew text is reported.
- **Export:** `accessibility-report.html` (page language, disclaimer, counts, a request log with 6 columns), a WebP/JPEG poster, and the page data pointing at the poster.
- **Exported page:** the poster is painted first (high priority, sized, heading as alt text) and is the LCP element. The 3D view takes over after its first frame. "Skip to content" is the first Tab stop and moves focus. The header and footer link to the statement. No console errors. Under reduced motion the poster stays, with "View in 3D", and Three.js is not requested until it is pressed.

LCP of the exported page's poster (synthetic: headless Chromium with software GL, one run each): 64 ms and 44 ms on CI, 0.6–1.4 s locally on the loaded machine. In an earlier local run, before the 3D load was made to wait for the poster's paint, the same poster painted at 5.5 s (D-037). None of these are field data.

Found by the new check and fixed: the kinetic statement line was dark text on the dark theme (1.18:1) since v0.5, and the accent picked in the composer never reached the components.

## Not verified (v0.7)
- **Not a legal opinion.** The check has not been compared with a review by an accessibility professional, and nobody has confirmed that its SI 5568 mapping or the statement template meets the regulations. docs/research-v0.7.md lists the sources; they are secondary sources.
- **Screen readers.** The statement's links and headings were checked in the DOM, not with NVDA or VoiceOver.
- **Real devices.** Real GPUs, phones, Safari and Firefox are not covered, so the poster-first timing on real devices is unknown.
- **Hebrew copy** (statement template, UI strings) has not been proofread.

## v0.6 (branch `v0.6`)

Run on 15–16 Dec 2026.
- **Local:** Windows 11, Python 3.13.14, Playwright 1.62.0, Chromium headless shell 151.0.7922.34 with SwiftShader WebGL 2, on an Intel i7-1185G7 laptop (8 threads). During the later local runs, other programs kept the CPU at 100%, so timing-based checks were not reliable locally then.
- **CI:** GitHub Actions ubuntu-latest, Playwright 1.66.0, Chromium headless shell 160.0.8195.19.

| Run | Result |
|---|---|
| CI on `v0.6` as found (the last four pushes, 10 Dec) | failure: 437/439, then 450/452 twice (the fourth run printed no summary). The two failures: `recordVideo()` returned a 0-byte file, and loading that file logged an error |
| Local, `v0.6` unchanged (5de8e8d) | 313 passed, 1 failed (the same 0-byte video, with the status saying "Video saved"). The run then stopped because the Export video button never downloaded |
| Local, studio3d and fallback steps after the video fix | **63/63** |
| Local, full suite after the fixes (code as in 365c9f5) | 444 passed, 1 failed (spotlight timing), then a 15 s page-ready timeout in the history step. The run took 30 minutes on the loaded machine. A complete local run without failures was not achieved while the machine was loaded |
| CI, commit 365c9f5 | 440 passed, 0 failed, then a 30 s timeout on a second composer page (history step) |
| CI, commit a827cec | 420 passed, 0 failed, then a 30 s click timeout on the exported site (composer step) |
| Local, composer and history steps after the one-page-at-a-time change | **58/58** |
| CI, commit 7aed023 (push run 49806776801) | **success, 463/463 checks passed** in 13 minutes |

Found and fixed:
- **Video export (D-033).** MediaRecorder dropped the frames that arrive while its encoder starts up, and the data still in flight at `stop()`. On software GL nothing was left. The export now renders every frame and encodes it with WebCodecs, and `src/render/webm.js` writes the file. A recording with no data is now reported as "Video export failed" instead of "Video saved". The old check accepted "Video saved" for a 0-byte file; it now requires a non-empty clip.
- **Share links and export (D-034).** Three strings got past the share-link filter although Chromium resolves them to another host. A link could expand without limit. A `modelSrc` with `../` produced a ZIP entry outside the `studio-site/` folder.
- **Tests on Windows.** The static checks read source files with the locale encoding (cp1252) and crashed on the Hebrew text. Hebrew in a check's details could crash printing on a non-UTF-8 console. Connections the browser cancels printed server tracebacks.
- **Timing in the tests.** Several checks used fixed delays or let two heavy 3D pages run at once. On software GL, one 3D page stalled behind another for more than 30 s, and on the loaded machine animation frames stopped arriving for seconds. Changes: the type replay reads its state in the same task as the click. The compare and spotlight checks wait for their state rather than a fixed delay. The composer and share-link checks keep only one 3D page open at a time. CI now logs each check with its own timestamp (`python -u`). No check was removed and no assertion was changed. One check is slightly weaker: the type replay button is now clicked from inside the page, so that click skips Playwright's actionability checks (visible, stable, not covered).

What the new checks cover:
- **Video:** the clip has exactly 18 frames for 1.5 s at 12 fps. It decodes in a `<video>` at the canvas size rounded down to even, lasting 1.5 s. The frame a quarter turn in differs from the first, on an asymmetric shape. An independent Python reader parses the WebM: EBML sizes add up, Info/Tracks/Cues come before the Clusters, the track is VP9/VP8 at the encoded size, the first block is a key frame, timestamps rise, and every cue points at a cluster. The Export video button downloads a non-empty clip. Without WebCodecs, MediaRecorder either saves a non-empty clip or reports a failure: on Linux CI it saved a 2 fps clip, and in headless Chromium on Windows it recorded nothing and said so.
- **Share links:** `/\host`, a leading control character, a tab inside `https:`, `//`, `data:` and `javascript:` are dropped, and a same-site path is kept. An 8 MB page in a few-KB link is refused, while a 0.5 MB page still loads.
- **Export:** `../`, `/\host` and another host are neither fetched nor written outside the site folder.

Manual check: a 2 s clip of the default product (medium tier) was decoded and compared with a PNG snapshot of the live view. Orientation and framing are the same. Colours differ by at most 1.6/255 per channel, which is normal rounding in the conversion to video colour (YUV).

## Not verified (v0.6)
- Real GPUs and phones; Safari and Firefox (both have WebCodecs, neither was run); screen readers.
- The encode speed in D-033 is from one laptop. An export on a phone has not been timed.
- Hebrew copy, including the video strings, has not been proofread.
- `docs/perf-v0.6.json` was not re-measured for this work. Page loading did not change, and the video export is not part of `measure.py`.

## v0.5 (branch `v0.5-composer`, PR #5)

Run on 10 Dec 2026. Development box: Linux, Python 3.13, Playwright, Chromium headless shell 159.0.8154.6 with SwiftShader WebGL 2.

| Run | Result |
|---|---|
| Full suite on the development box, commit f72c5f0 (8 cores) | **418/418 checks passed** (about 10 min) |
| GitHub Actions, commit f72c5f0, pull_request run 48590321031 | **success**, 418/418 checks passed, 19 min |
| GitHub Actions, commit f72c5f0, push run 48590304999 | **success**, 418/418 checks passed, 33 min |

Earlier CI runs on this branch failed. Causes found from the logs and fixed in code (tests were only given longer waits where the wait was for a state, not removed):
- Orbit damping was per frame, so on software GL (2–5 fps) a keyboard orbit took far longer than 25 s to settle. The damping factor now follows real frame time.
- Typing in a composer heading field remounted the whole 3D section (a new WebGL context, seconds on software GL), so the live preview lagged past the test timeout. A heading-only edit now patches the text in place; any other change still remounts. A new check asserts the 3D view is not remounted.
- story3d started at the high tier on CI's software GL and blocked the page for 30 s or more per frame, which made unrelated clicks time out. Auto quality now starts at low on software GL, as studio3d already did, and also counts long gaps between scrub frames as slow frames.
- An idle lighting warm-up added in an earlier attempt blocked the main thread for 9 s and 3 s in a measurement, so it was removed.
- The story3d resume-after-offscreen check waits up to 20 s for the state instead of 8 s.

Screenshots were taken from a site exported by the composer and served by a plain static server (`/workspace/studio-engine-shots/v0.5/`): story3d chapters 1–3 at 1440×900, composer desktop LTR, composer 390×844 RTL Hebrew, and the exported site hero. Software GL, so look and speed are not what a real GPU shows.

## Not verified (v0.5)
- Real GPUs and real phones. Every 3D run was SwiftShader on the CPU; the "low tier on software GL" rule is untested on hardware, and so is the step-down for slow GPUs.
- Safari and Firefox, touch input and screen readers.
- Hebrew copy in the demo template and in the composer UI has not been proofread.
- The perf numbers in `docs/perf-v0.5.json` are synthetic (headless, one machine) and were measured before the low-tier change, so they do not describe the final code.
- Chapters 4–5 of story3d and the mobile export screenshot were not captured in the screenshot run.

## v0.4.1 (review fixes for PRs #1–#3)

Run on the development box (Linux, Python 3.12, Playwright 1.65.3, Chromium headless shell 159.0.8154.6 with SwiftShader WebGL 2) on 7 Dec 2026:

| Run | Result |
|---|---|
| Full suite (`python3 tests/smoke.py`) | **338/338 checks passed** |

The 16 checks added on top of the v0.4 suite:
- Counter: a count-up that is already running jumps to the final values when reduced motion is turned on, and stays there.
- Marquee: under reduced motion, a narrow viewport wraps every item inside the host (nothing clipped).
- Compare: `destroy()` restores a host `role` and `aria-label`, including when images were supplied and when the component itself set `role="group"`.
- Field: with Canvas 2D forced to return null, `fe-field--fallback` is gone after `destroy()`, and a second mount on that host draws a visible canvas. This was already true on `main` because D-017 snapshots classes; the check locks it.
- `form/webgl` `engine:'auto'` forwards `zoom`, `enableZoom`, `rotationSpeed` and `autoQuality`. A custom `lightAngle` stays on the lightweight renderer (`data-fallback-reason="light-params"`).
- studio3d `engine:'basic'` keeps `zoom: 1.6` on the lightweight view, and `+` does not change it when `enableZoom` is false. The same `toBasic()` path is what context loss and a missing WebGL 2 context use.
- studio3d: a converged final render resets its sample count when the lighting changes, and the canvas pixels change; loading a GLB also resets the count (that model reset was already on `main`). `+` moves the camera closer and `-` moves it farther. `snapshot()` causes another frame and the on-screen canvas is not a flat image. `zoom: 1.6` is closer than `zoom: 1`. Resizing from 800×420 to 200×600 keeps the sphere inside NDC x of −1..1 and keeps the orbit direction and distance/fit ratio. Four lighting changes do not grow the live framebuffer or texture count (`fbGrown` 0, `texGrown` 0); `dispose()` still leaves no GL textures.

## Not verified (v0.4.1)
- Same limits as v0.4: no real GPU, no Safari/Firefox, no physical devices. The resize and zoom checks are geometric (camera distance and projected bounds), not a visual review on hardware.
- GitHub Actions: the push run of `d0e037e` failed the Export PNG click at 90s. `snapshot()` restarts a converged final render, and the button then supersamples again on the main thread. The pull-request run of the same commit passed. The test now turns final render off and waits until the loop is static before that click. A later workflow result is the one that counts.

## v0.4 (branch `v0.4-render`)

Run on the development box (Linux, Python 3.13, Playwright, Chromium headless shell 159 with SwiftShader WebGL 2) on 4 Dec 2026:

| Run | Result |
|---|---|
| Full suite after the last fixes (commit 58d30a7) | **322/322 checks passed** |
| Earlier runs during v0.4 | 318/320, 320/321, 321/321, then 320/321 (mobile RTL check after the HUD was hidden on phones). The failures were real issues, fixed as listed below |
| GitHub Actions (ubuntu-latest) | The first run failed 2 timing checks (the final render reached 63/64 samples before the timeout, and the damped orbit had not settled to static yet). Timeouts were widened and the test now renders 24 samples; see the PR for the current CI result |

Bugs the new checks found and fixed:
- The iridescent preset used a property removed in r187, which caused a console warning on every material switch.
- A corrupt GLB's error message was immediately overwritten by "Final render n/64" progress text.
- Screenshot review found three rendering bugs:
  - Three's `VignetteShader` turned negative in wide-aspect corners, which drew a hard black disc. It was replaced by a multiplicative vignette.
  - An imported GLB blacked out the whole frame at high tier. Anisotropy on meshes without UVs produced NaN, and bloom spread it everywhere. A sanitize pass now runs before bloom, and anisotropy is turned off when a mesh has no tangent frame. A regression test checks the image statistics of the snapshot.
  - In the final render, the first accumulation sample mixed in a stale target (0 × NaN), and the imported model ghosted with the procedural one. The blend now ignores the previous target on sample 1, drops non-finite samples, and resets when a model loads.
- The GPU leak check was moved from `renderer.info.memory`, a counter that stays at 1 geometry and 4 to 5 textures for Three's shared full-screen quad and render-target bookkeeping, to a GL-level count. That count shows 0 textures and 0 buffers left after `dispose()`.

What the v0.4 checks cover: everything from v0.3 with `form/studio3d` as the lab hero, plus:
- the Three.js engine and revision;
- auto tier (low on software GL);
- the passes per tier and the DPR cap, and that tessellation grows with the tier;
- all 11 materials, 5 lighting rigs and 5 cameras;
- a progressive final render that completes and stops the loop;
- 2× `snapshot()` and the Export PNG download;
- GLB loading via the API and via drag-and-drop from a generated cube GLB, a corrupt GLB, and the Blender-exported GLB via `modelSrc`;
- the reduced-motion turntable override, and Hebrew `ui` strings in RTL;
- GL-level dispose, and 20 mount/destroy cycles without WebGL context warnings;
- `webgl engine:'auto'` delegating to studio3d, and the catalog editor's object param;
- fallback when `vendor/three/three.module.js` is blocked, and on WebGL context loss;
- static checks: vendored imports relative, no network imports.

## Not verified (v0.4)
- Real GPUs. Every studio3d run was SwiftShader software GL, so medium, high and ultra performance, the "slow frames" step-down, and how it looks on actual hardware are untested. Screenshots at high tier were rendered in software.
- Safari and Firefox (WebGL 2 differences), and mobile devices.
- The Blender script was tested with Blender 4.5 LTS on CPU only.

## v0.3 (branch `v0.3-upgrades`)

Run on the development box (Linux, Python 3.13.5, Playwright 1.65.3) on 4 Dec 2026, local `http.server` on a free port:

| Browser / condition | Result |
|---|---|
| Playwright Chromium headless shell 159.0.8154.6 | **272/272 checks passed** in 3 separate runs (component code identical in all three; the spotlight test was tightened after the first two, see the loaded row) |
| Google Chrome 156.0.8078.47 (`CHROMIUM_PATH=/usr/bin/google-chrome`) | **272/272 checks passed** (run before the spotlight test change) |
| Headless shell 159 with 6 busy CPU loops in the background | **272/272 passed** after one fix: the first loaded run failed the spotlight "returns to centre" check because the test moved the mouse to a point that was not reliably outside the element; the test now scrolls the element into view and leaves to a point just outside it |

While developing v0.3 the suite found real bugs that were fixed: `destroy()` left data attributes/classes on the host (fixed by D-017), and the marquee grew to a huge width inside the mobile catalog because its fill loop measured its own growing width (fixed with `contain: inline-size`). Three other first-run failures were test-baseline problems (lab components finishing their own animations during a lifecycle measurement; zoom already at its maximum before the pinch check) and were fixed in the test, not hidden: lifecycle checks now destroy the lab's components first and assert that this leaves zero RAF/observers/timers.

Mutation check: removing the marquee's `ro.disconnect()` made two checks fail (lifecycle baseline and the all-lab teardown), so leak detection still works for the new components.

What the 272 checks add over v0.2 (see `tests/smoke.py`):
- Lab and catalog at 1440×1000 and 390×844, LTR and RTL, with all 11 components: no overflow, nothing outside its tile, no console errors or failed requests.
- D-007 fix: "Resume rotation" under reduced motion rotates the view (`data-override`) while `html.reduced` stays on; reduced motion on again clears it.
- Dark/light theme toggle and `?theme=light`.
- Features: WebGL shapes/materials, keyboard and ctrl+wheel zoom, simulated two-pointer pinch, double-click reset; magnet pull params; morph states and cycling; material presets with glare; all five type effects (and reduced-motion final text); scroll orientation, progress bar and dots; field modes and adaptive bounds; spotlight easing and return; compare drag/keyboard/RTL mapping and image-error fallback; marquee pause button, hover pause, offscreen pause and reduced-motion static list; counter count-up, final values, locale formatting, replay.
- Catalog editor: controls generated for every param, live remount, usage snippet reflects overrides, invalid JSON flagged and not applied, Reset.
- Lifecycle for all 11 components (plus WebGL variants) returns listeners/RAF/IO/RO/timers to baseline; destroy restores the host's attributes.

## Not verified (v0.3)
- `autoQuality` actually lowering WebGL resolution (never triggered under SwiftShader in tests).
- Field adaptive *widening*: observed only sometimes (one run went 6 → 8, others stayed at 6); the test only asserts the bounds.
- Real touch and pinch on phones/tablets (pinch was simulated with synthetic pointer events), `vibrate` on devices.
- Real GPU performance, Safari/Firefox/mobile browsers, screen readers, native-speaker Hebrew proofreading — same as v0.2.
- GitHub Actions result for this branch: see the PR checks.

## v0.2 (branch `v0.2-components`)

Run on the development box (Linux 6.12, Python 3.13.5, Playwright 1.65.3), served by a local `http.server` on a free port:

| Browser | Result |
|---|---|
| Playwright Chromium headless shell 159.0.8154.6 | **147/147 checks passed** on the final code. One earlier run had a flaky failure (`webgl runs while on screen`: SwiftShader produced no frame within a fixed 300 ms); the test now waits up to 4 s for frames, and 4 consecutive runs passed afterwards |
| Google Chrome 156.0.8078.47 (`CHROMIUM_PATH=/usr/bin/google-chrome`) | **147/147 checks passed** |

GitHub Actions (`ubuntu-latest`, Playwright Chromium, PR #1): the first run failed one visibility check because fixed sleeps were too short on the slower runner; after the test was changed to wait for state changes, both workflow runs (push and pull_request) passed. The workflow does not set `REQUIRE_WEBGL`, and the log was not inspected for whether CI used real WebGL beyond the check passing.

What the 147 checks cover (see `tests/smoke.py`):
- Lab at 1440×1000 and 390×844: seven components mounted, no horizontal overflow, nothing outside its tile, palette/speed/reduced-motion controls (including reaching the components), morph/orbit/magnet/material/type/scroll interactions, keyboard orbit, Copy ID (status line and real clipboard), no console errors/warnings and no failed requests.
- RTL at both sizes: toggle and `?dir=rtl`, Hebrew page strings and Hebrew demo strings, `direction: rtl` on components, mirrored positions (orbit button, HUD, arrow glyph, chapter caption), mirrored arrow transform, no overflow, switching back to LTR.
- Catalog at both sizes: one card per component, params table row count equals `meta.params`, IDs, live demos, Copy ID, Destroy/Mount buttons, RTL.
- Lifecycle: for each of the 7 components (and WebGL forced to software and to none) the number of listeners, pending RAF, IntersectionObservers, ResizeObservers and timers returns exactly to its pre-mount value after `destroy()`; double destroy is safe; DOM and classes are removed. A deliberate mutation (removing one `io.disconnect()`) made this check fail, so it detects leaks.
- Params: wrong types fall back to defaults with a warning; numbers clamp; second mount on the same element and `mount(null)` are refused.
- Visibility: `form/webgl` and `form/field` run on screen, stop producing frames when scrolled off screen and when `document.hidden` is true, and resume afterwards.
- Rendering: WebGL **was** available (Chromium with SwiftShader software GL, `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))`): the shaders compile, the context renders visible pixels (screenshot diff with the canvas hidden), and a simulated `webglcontextlost` degrades to the software renderer. The software 3D renderer and the particle field also draw visible pixels; "no renderer" shows the text message and disables the orbit button.
- Opening `index.html` through `file://` shows the "start a local server" banner (and the demos do not load); over `http://` the banner stays hidden.
- No external imports, no obvious secrets in tracked file types.

## Not verified
- WebGL on a real GPU, performance/frame rate (SwiftShader timing says nothing about devices), memory over long sessions.
- Real iOS Safari / Android Chrome / Firefox / desktop Safari. Only Chromium-based browsers were run.
- Touch interaction (only mouse and keyboard were simulated).
- Screen-reader behaviour and a formal accessibility audit (contrast, focus order beyond the checked keyboard orbit).
- Hebrew copy has not been proofread by a native speaker; visual quality of Hebrew typography (kerning, fonts) is only visually spot-checked in screenshots, not asserted.
- No real client site integration; the lab uses procedural demo content only.

## v0.1 (historical, superseded)
v0.1 tests loaded the HTML with `set_content` and exercised only the software renderer; WebGL and `file://` navigation were unavailable in that environment.
