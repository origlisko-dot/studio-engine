# Component registry v0.28

Source of truth: `src/registry.js` (list) and `meta` in each `src/components/<key>.js` (params, fallback, cleanup, limitation). The catalog page (`catalog.html`) renders this registry, so docs and demos cannot drift; `tests/smoke.py` checks that every JSDoc typedef matches `meta.params`.

| ID | Module | Technology | Interaction (v0.3) | Fallback | Current limitation |
|---|---|---|---|---|---|
| form/device3d (v0.24, D-068) | `src/components/device3d.js` + `src/render/stage.js` + `src/render/phone.js` + `src/render/laptop.js` | Three.js r187 (vendored): WebGL 2, the studio's procedural lighting and contact shadow, an image on the phone's screen | Damped orbit (drag, arrows), zoom (pinch, Ctrl + wheel, `+`/`−`, `0` resets), a slow sway with a pause button. Params: `device`, `open`, `screen`, `material`, `color`, `lighting`, `camera`, `zoom`, `fill`, `enableZoom`, `autoRotate`, `rotateSpeed`, `sway`, `mirror`, `quality`, `maxPixelRatio`, `transparent`, `ao`, `bloom`, `dof`, `vignette`, `contactShadow`, `label`, `ui`, `engine` | Flat CSS phone or laptop with the screen's image when Three.js or WebGL 2 is unavailable or the context is lost (`engine:'auto'`); `engine:'flat'` starts there, `engine:'three'` shows a message | Still images on the screen, not a live page |
| form/studio3d (new, v0.4) | `src/components/studio3d.js` + `src/render/stage.js` | Three.js r187 (vendored): WebGL 2, MeshPhysicalMaterial, PMREM procedural IBL, VSM soft shadows + contact shadow, GTAO, UnrealBloom, Bokeh DOF, SMAA/FXAA, vignette, ACES/AgX | Damped orbit (drag, arrows), zoom (wheel, pinch, `+`/`-`, `0` reset; `enableZoom`, initial `zoom`), selects for material / lighting / camera, turntable, progressive Final render, Export PNG (2×), Export video (one 360° turn as WebM, v0.6), Load .glb / drag-and-drop / `modelSrc`. Params: `shape`, `material` (14, incl. v0.6 frosted, pearl, obsidian), `color`, `lighting` (7, incl. v0.6 gallery, noir), `camera` (5), `enableZoom`, `zoom`, `toneMapping`, `exposure`, `quality` (auto/low/medium/high/ultra), `maxPixelRatio`, `ao`, `bloom`, `dof`, `vignette`, `contactShadow`, `turntable`, `turntableSpeed`, `finalRender`, `samples`, `videoSeconds`, `videoFps`, `modelSrc`, `allowDrop`, `applyMaterialToModel`, `modelUse`, `modelPart`, `still` (v0.28), `controls`, `engine`, `ui` (object), `onModelLoad`, `onRenderComplete`. Handle: `snapshot()`, `recordVideo({seconds, fps})`, `loadModel()`, `modelReady()`, `info()`, `setQuality()` | form/webgl `engine:'basic'` when Three fails to load, WebGL 2 is missing or the context is lost (`data-fallback-reason`) → Canvas 2D → text. Video: WebCodecs VP9/VP8 → MediaRecorder → button hidden | Final render is supersampling, not path tracing; procedural environments, not HDRIs; GLB without Draco/KTX2; heavy on low-end GPUs (auto tier steps down after slow frames); video is WebM only (no MP4 from the WebCodecs path) |
| form/webgl | `src/components/webgl.js` | WebGL 1 (`engine:'auto'` delegates to studio3d) | Orbit + tilt by drag or arrow keys; zoom by pinch, ctrl+wheel (or wheel while focused), `+`/`-`, reset with double-click or `0`. Params: `shape` (bottle/vase/capsule/torus), `material` (satin/metal/glass/clay), `color`, `lightAngle`, `lightIntensity`, `zoom`, `enableZoom`, `autoQuality`. `engine:'auto'` forwards zoom, enableZoom, rotationSpeed, autoRotate and autoQuality; a custom light angle or intensity stays here | Canvas 2D software mesh with per-face lighting → text message; context loss degrades to the software mesh | Procedural shapes only, no GLB loading; `autoQuality` lowering has not been observed to trigger in tests |
| form/magnet | `magnet.js` | CSS transform + pointer | Bounded pull (`pullX`, `pullY`, `radius`, `maxOffset`), arrow parallax, optional `spring` easing and `vibrate` | Plain button on touch / coarse pointer / reduced motion | Demo action only; `vibrate` untested on devices |
| form/morph | `morph.js` | CSS transitions + `aria-pressed` | Cycles through `states` (rect, pill, circle, blob, ticket, square) on click; optional `cycleMs` auto-advance (only while visible, never under reduced motion); `onChange` | Instant change under reduced motion | Demo state only |
| form/material | `material.js` | CSS perspective + custom properties | Pointer light and tilt; `preset` (graphite/glass/metal/paper/holo), `glare`, `depth`, `maxTilt` | Static styled button on touch / reduced motion | Approximate lighting, not physically based |
| form/type | `type.js` | CSS keyframes + timers | `effect` rise/wave/scramble/split/blur, `runMs`, `autoplay` when first visible, `headingLevel` (v0.7: 0 = announced as an image with a label, 1–6 = a heading of that level), `play()` handle method | Final text shown at once under reduced motion; `aria-label` keeps it readable | Single line; per-letter split not suitable for Arabic (use `splitBy: 'word'`) |
| form/scroll | `scroll.js` | Native scroll + IntersectionObserver | Up to 8 chapters, vertical or horizontal, progress bar (`role=progressbar`), nav dots (`aria-current`), optional snap | All chapters visible without IntersectionObserver | Region-local story, not page-wide scroll |
| form/field | `field.js` | Canvas 2D | `mode` repel/attract/vortex/flow, `strength`, `dotSize`, `adaptive` density from measured draw cost | Static gradient without Canvas 2D; one static frame under reduced motion | Decorative only |
| form/spotlight (new) | `spotlight.js` | CSS gradients + render loop | Eased light and optional ring cursor follow the pointer and reveal a grid; returns to centre on leave | Static centred light on touch / reduced motion | Decorative |
| form/compare (new) | `compare.js` | Native `<input type=range>` + `clip-path` | Before/after slider by drag, click or keyboard; correct in RTL | Procedural panels if an image fails (`data-image-error`) | Default panels are procedural, not real photos |
| form/marquee (new) | `marquee.js` | CSS keyframes | Endless ticker, `speed`, `direction`, `pauseOnHover`, pause/play button (WCAG 2.2.2) | Static wrapped list under reduced motion; pauses offscreen | Text items only |
| form/counter (new) | `counter.js` | RAF count-up + `Intl.NumberFormat` | Counts up when first visible (or on load), replay button, `locale`, `easing`, prefix/suffix/decimals; since v0.17 every figure shares one size that fits the longest in its column (`--fe-counter-chars`, container units, 20 px at least, then wrapping) | Final values at once under reduced motion, including when it is turned on mid-count; screen readers get the final values | Default figures are labelled samples, not real metrics |

## form/story3d (v0.5)
Scroll-driven 3D story built on the studio3d renderer. Params: `chapters` (array of `{kicker, title, body, lighting, material, explode, camera:{az, el, dist, ty}}`; defaults are 5 labelled sample chapters), `shape` (`cylinder`|`bottle`), `color`, `chapterLength` (viewport heights per chapter), `smoothing`, `quality` (`auto`|`low`|`medium`|`high`), `maxPixelRatio`, `showRail`, `sampleLabel`, `ui` (strings), `engine` (`auto`|`text`), `film` (v0.19: a film's folder, '' = the live 3D view), `onChapter(i)`.
Handle extras: `chapter()`, `progress()`, `goTo(i)`, `info()` (with a film, `info().film`). Data attributes: `data-chapter`, `data-chapters`, `data-mode` (`scroll`|`stills`|`text`), `data-engine` (`three`|`film`|`none`|`text`), `data-tier`, `data-progress`, `data-fallback-reason` (`film-unavailable` for a film that does not load), and with a film `data-film-set` (`wide`|`tall`), `data-film-frame`, `data-still-reason` (`save-data`).
Fallbacks: reduced motion renders one still per chapter and shows them as a list (no scroll-linked motion); no WebGL 2, Three.js not loadable, context lost, or `engine:'text'` give the text list. Paused offscreen by the shared render loop; `destroy()` disposes the stage, environments and listeners. A scroll container may set `data-fe-scroller` so the story measures that box rather than the window.

## form/device3d (v0.24, D-068)
The screen takes a same-origin image URL and shows it in its own colours. A 390 × 844 image fits exactly; other shapes fill the screen, held at the top. With none, it shows a sample page layout drawn in code. `color` tints the metal frame and the back, `material` is the back's finish, and `fill` is the share of the view the phone takes. `transparent:true` removes the background and cove; the environment still lights the phone.

The phone sways `sway` degrees each way (22 by default), so its screen stays in view. A button pauses and resumes the sway; under reduced motion it stays still unless that button is pressed. A plain wheel and a vertical swipe scroll the page past it. The render loop pauses offscreen. The view is at least 520 px tall (480 px on narrow screens).

```html
<link rel="stylesheet" href="src/styles/components.css">
<div id="phone"></div>
<script type="module">
  import { mount } from './src/components/device3d.js';
  const handle = mount(document.querySelector('#phone'), {
    screen: './screen.jpg', label: 'The site on a phone', material: 'rubber',
    lighting: 'gallery', camera: 'threequarter', quality: 'medium', autoRotate: false,
  });
  // handle.destroy() releases the stage, the render loop, observers and listeners.
</script>
```

Handle extras: `info()`, `setScreen(url, { from, fade })` (waits for the image and reports whether it was shown; on the 3D phone, `fade` of the earlier image `from` stays mixed in), `fadeTo(url, ms)` (an animated cross-fade, at once under reduced motion), `setLabel(text)`, `setPose({ yaw, lid })` (radians; the laptop's lid 0..1), and `renderStill()` (draws once on the stage without advancing motion). Data attributes: `data-device`, `data-lid` (`open` or 0..1), `data-engine` (`three`|`flat`|`error`), `data-tier`, `data-screen`, `data-turntable` (the sway's speed, 0 when still), `data-fallback-reason`. The `device3d` and `lifecycle` browser steps check the screen's colours, the framing, still rendering, the pause button, the flat phone and cleanup.

**Laptop (v0.27, D-074):** `device: 'laptop'` shows a laptop whose screen fits 1440 × 900. `color` tints its metal shell; `material` has no effect. With `open` (default) the lid opens once over 1.4 s when half the view is on screen, never under reduced motion. Fallback: a flat CSS laptop. Tests: the `laptop` and `lifecycle` steps.

## 3D phone section (v0.25, D-069)
- **Type `phone`** in `src/composer/sections.js`; behaviour in `src/composer/phone.js`; built by `render.js`; editor in `composer.js` (`phoneEditor`).
- **Copy:** `eyebrow`, `heading`, `body`, `screens` (up to 5 of `{image, alt, caption}`), `button`, `href`.
- **Params** (`PHONE_CHOICES`, `phoneChoices()`): `role` `section`|`hero`, `side` `end`|`start`, `advance` `scroll`|`buttons`, `lighting`, `camera` `threequarter`|`front`|`hero`|`high`, `color`, `autoRotate`. `isHero(sec)` says whether any section is an opening.
- **State:** `.cx-phone[data-mode=scroll|buttons|single][data-screen]`, `.cx-phone__view[data-view=flat|loading|3d|failed]`, `.cx-sec[data-hero]`.
- **Tests:** the `phone` step.
- **Type `laptop` (v0.27, D-074):** the same section with the laptop. `isDeviceType(type)`, `LAPTOP_CHOICES`, `phoneChoices(p, 'laptop')`; `side` also `below` (the default), and `open`. State: `.cx-phone[data-device=laptop]`. Tests: the `laptop` step.

## Timeline (`src/core/timeline.js`, v0.5)
`createTimeline()` → `.track(name, keys)`, `.sample(t)`, `.value(name, t)`, `.duration()`. Keys are `{t, v, ease}`. `easings` has the CSS curves, back/elastic/bounce and `spring`; `cubicBezier(x1,y1,x2,y2)` and `spring({stiffness, damping, mass})` make custom ones. Drivers: `playTime(tl, {speed, loop, yoyo, onUpdate}, scope)` and `linkScroll(tl, el, {onUpdate, smoothing, scroller}, scope)`; both stop when the scope is cleaned up. Usable by any component.

## Turntable video (`recordVideo`, v0.6)
`handle.recordVideo({ seconds, fps })` (defaults: `videoSeconds` 6, `videoFps` 30) renders one 360° turn and resolves `{ blob, mime, method, frames, seconds, fps, width, height }`, or `null` with the reason in the status line. With WebCodecs (`method: 'webcodecs'`) every frame is rendered at its exact angle and encoded (VP9, else VP8), then written by `src/render/webm.js` into a WebM with a duration and seek cues: the clip has exactly `seconds × fps` frames however slow the GPU is, a slow GPU only takes longer. Frame *i* shows *i/n* of a turn, so the clip loops cleanly. Without WebCodecs, MediaRecorder records in real time (`method: 'mediarecorder'`); a recording with no data is reported as failed. Odd canvas sizes lose one row or column (codecs need even sizes); canvases over 2560 px are recorded at a lower pixel ratio. Orbit input, the turntable and final render pause while it runs (D-031, D-033).

## Quality check (`src/composer/audit.js`, v0.7)
"Run the check" in the composer, and automatically on every export. `auditSite(site, root, {lang})` returns `{date, lang, items, summary}`. Each item has `{id, group, sc, status, title, detail, found}`: group is a11y/law/content/perf/engine/manual, status is pass/fail/warn/manual, and every `found` entry names its section uid. The panel shows the counts and the groups, and each finding has a "Go to section" button. `reportHtml(result, {site, lang, version})` writes the standalone `accessibility-report.html` that goes into the ZIP. `adjustmentsFrom(result, lang)` turns passed checks into the statement's "adjustments made" sentences; the statement editor's fill button uses it. Checks are listed in D-035; colour maths is in `src/composer/color.js` (WCAG 2.0 luminance and contrast, computed-colour parsing, accent variants). It is evidence for a review, not a certificate, and says so wherever it appears.

## Exported pages (v0.7)
- A "Skip to content" link is the first Tab stop.
- When the site has a statement, the header and footer link to it.
- A 3D hero with a poster shows the poster first and loads the 3D view after the poster has painted, when the hero is near and the browser is idle. Under reduced motion or Save-Data it loads on a "View in 3D" button.
- A 3D story mounts when it comes within 1.5 screens.
- `applyLook()` sets the theme, the direction and the accent variables: `--accent`, `--fe-accent`, `--cx-accent-text` and `--fe-accent-ink`. See D-036 and D-037.

## Photos (v0.14, D-049)
- **Sections:** `image` (heading, text, the photo, its description, caption, layout `wide` / `start` / `end`) and `gallery` (up to 12 photos as a list).
- **`src/composer/imageref.js`** (shipped with exports): `imageRef()` checks a reference, `imageFiles()` gives its file names and `srcset`, and `refsIn()` finds references in copy. Since v0.20, `focusOf()` and `withFocus()` (D-061, below).
- **`src/composer/images.js`** (composer only): `addImage()` resizes to WebP (at most 1600 × 2400 px, plus an 800 px wide copy when wider) and stores in IndexedDB. Its errors carry a `code` (`big`, `decode`, `store`) for the composer's message. `getImage()` and `imageUrls()` read it back. Since v0.20, `listImages()` and `deleteImages()` (D-062, below).
- **`imageInput()`** in `composer.js`: the visually hidden file input behind a button-like label, a thumbnail, Remove, and a description with the file name and size.
- **Rendering:** `picture()` in `renderSection()` writes `width` and `height`, `srcset` and `sizes`, and lazy loading. The preview uses object URLs; the static copy uses `data-static-*`.
- **Fallback:**
  - a missing photo shows a placeholder in the composer, and the export leaves it out;
  - an empty image section shows nothing on the published page.
- **Cleanup:** stored images are kept for Undo. Object URLs live as long as the composer tab. Since v0.20 the photos nothing uses can be removed, which releases their object URLs (D-062).
- **Tests:** the `images` step.

## Photo opening (v0.15, D-051)
- **Section `heroimage`:** eyebrow, heading (the page's h1), text, photo, its description, layout (`split` / `cover`), an optional button and link. `HERO_TYPES` in `sections.js` lists the openings: each gives its page the h1 and hides the page heading.
- **Rendering:** `picture(…, { first: true })` makes the photo `fetchpriority="high"` and not lazy.
  - **`cover`:** the words sit on a panel of 62% black with white text, which keeps above 6:1 over any photo.
- **Composer:** `switchHero()` and `heroSwitch()` turn a 3D opening into a photo opening and back, keeping the words and the other kind's settings. The new-site dialog asks which one goes on the home page.
- **Export:** `previewImage()` gives each page's preview image: the 3D poster, else the photo.
- **Fallback:** an opening without a photo shows a marked place in the composer and only the words on the published page.
- **Tests:** the `hero` step.

## Focal point (v0.20, D-061)
- **`src/composer/imageref.js`** (shipped with exports): `focusOf(ref)` gives the point, `{x, y}` in whole per cent from 0 to 100, or null for the centre; anything but numbers in that range is null. `withFocus(ref, from)` copies the point onto a reference made again from the stored photo (export, project files).
- **`src/composer/sections.js`:** an image field's `crop` names the frame that crops it: `cover` (the photo opening, only in its `cover` layout) or `gallery` (4:3).
- **`src/composer/render.js`:** `picture()` writes `style="--cx-focus:X% Y%"` on the photo; `wordsAway(point)` gives `{x: 'left' | 'right' | '', y: 'top' | ''}`; `coverWords(el, point)` writes `data-words-x` and `data-words-y` on a cover opening.
- **`site.css`:** `.cx-img` has `object-position: var(--cx-focus, 50% 50%)`; `.cx-hero--cover[data-words-y=top]`, and `[data-words-x]` on wide screens only.
- **Composer:**
  - `focusPicker(id, value, {frames, onPoint, note}, thumb, shared)` returns `{el, load(src)}`: the panel `[data-focus]` (closed at first, shown once the photo is found on this device) with the photo `[data-focus-pad]`, the fields `[data-focus-axis=x|y]`, the button `[data-focus-centre]` and the frames;
  - `CROPS` lists each crop's frames, and `wordsBox()` places the words' dark box in them (`WORDS`, measured on the demo);
  - `setFocus(sec, holder, key, point)` keeps the point on the reference (null takes it off) and updates the preview in place;
  - `focusOpen` remembers which panels are open while the composer is open.
- **Fallback:** a reference without a point, or with anything but numbers, shows the centre. The exported HTML carries the style and the attributes, so it holds without JavaScript. In `split` the point is kept, not used.
- **Cleanup:** none needed: the panel is built with the editor. A drag ends on `pointerup`, `pointercancel` or `lostpointercapture`.
- **Tests:** the `focus` step.

## Photos in this browser (v0.20, D-062)
- **`src/composer/images.js`:** `listImages()` lists the stored photos without reading the files: `{id, w, h, ext, name, added, bytes}`, `bytes` counting both copies. `deleteImages(ids)` deletes them, releases the preview's object URLs for them, and returns how many it deleted. `imageUrls()` now also returns `small`, the phone copy's object URL, so it can be released.
- **Composer:**
  - the panel `#cx-stored` (a `details`, hidden while no photo is stored) with its line `#cx-stored-sum` and its body `#cx-stored-body`, drawn by `renderStored()`; the list `.cx-stored__list` has `[data-stored-id]` items, and the button `[data-stored-remove]`;
  - `photosInUse()`: every reference anywhere in the site, in every Undo and Redo step and the current one, and in the site saved in `localStorage`;
  - each tab holds a Web Lock named `studio-composer:tab:<random>` while it is open; `tabsOpen()` lists the other tabs' locks (null without Web Locks);
  - `photosInOtherTabs({wait = 250, max = 3000})` asks the composer's other tabs on `BroadcastChannel('studio-composer:photos')`; each tab answers with its lock name, its own `photosInUse()`, and `busy` while it is opening a project file. It waits until every open tab has answered, up to `max` ms (`wait` ms without Web Locks), and counts the tabs that did not as `silent`. `photosInUseAnywhere()` joins both: `{ids, busy, silent}`;
  - `removeStored(list)` asks with `confirm()`, works out what is in use before and after the question, removes nothing while a file is opening (`cx.storedBusy`) or an open tab is silent (`cx.storedSilent`), deletes, reports, draws the panel again and puts focus on its line;
  - `studioComposer.refreshStored()` draws the panel again (for tests).
- **Fallback:** where IndexedDB cannot be read, the panel stays hidden. Without `BroadcastChannel`, only this tab counts; without Web Locks, the answers that come within 250 ms.
- **Cleanup:** removed photos' object URLs are revoked. The channel and the tab's lock live as long as the tab; the answers' listener and timer end with each question.
- **Tests:** the `stored` step.

## Review: marks and notes (v0.15, D-052)
- **`src/composer/review.js`** (composer only):
  - **Marks:** `MARKS`, `MARK_INFO` (a sign and words in each language).
  - **Cleaning:** `cleanReview()`, with types, lengths and counts.
  - **Reading:** `reviewOf()`, `openNotes()`.
  - **Editing:** `setMark()`, `addNote()`, `addReply()`, `setDone()`, `deleteNote()`, `deleteReply()`.
  - **Exports and duplicates:** `withoutReview()`.
  - **The open-notes list and the check:** `reviewSummary()`.
- **Composer:**
  - `reviewPanel()` and `noteItem()` build the "Notes and status" disclosure in the editor;
  - `renderInbox()` builds the open-notes list in the panel;
  - `reviewTag()` gives the words of the list badges and the preview tag (drawn by CSS with empty alternative text).
- **Data:** `sec.review = {mark?, notes: [{id, by, at, text, done?, replies?}]}`. The author's name is in `localStorage` (`studio-composer:me`), not in the site.
- **Fallback:**
  - **Share links:** `cleanReview()` cleans what they carry.
  - **Export:** strips review data from the pages, `site.json` and the report.
- **Cleanup:** none needed: the UI is rebuilt from the data on each change.
- **Tests:** the `review` step.

## Client page and client replies (v0.22, D-065)
- **`src/composer/share.js`:** `encodeData(name, data)` writes `name=z…` (deflated JSON, base64url) or `name=j…` (plain JSON, without CompressionStream); `decodeData(name, hash)` reads it back, or gives null.
- **`src/composer/review.js`:**
  - `forClient(site, {notes})`: the copy of the site for the client link, with the open notes only, or none;
  - `cleanReply(o)`: a reply from outside, cleaned, `{site, by, on, notes, replies}`, or null; `cleanParts(list)` cleans the part ids in `on`;
  - `replyFits(sections, reply, siteId)`: whether a reply is for this site: by the site id it names, or, without one, by the parts it saw;
  - `mergeReply(sections, reply, fallback, words, before)`: adds the notes and replies, by id, skipping the ids in `before`; returns the counts and the ids `added` and `handled`;
  - `newId()`: a note's id (also used by the client page);
  - the site's id: `SITE_ID_RE`, `newSiteId()` (random) and `siteIdFor(json)` (for a site from before site ids, made from its JSON). `validateSite()` in `share.js` keeps a well-formed `id`.
- **`src/composer/render.js`:** `renderSite(root, site, {client: true, onSection, onBuild})`. In client mode photos are stand-ins (`.cx-img-standin`, `role="img"`, in the photo's ratio) in a plain `.cx-pic` frame, never the photo viewer's button (D-063), and forms say where they would send (`reviewOpen`, `reviewPost` in `PAGE_UI`). `onSection(part, sec, lang)` runs for each section as it is built, and `onBuild(lang)` after each build.
- **The client page:** `client.html`, `src/client.js`, `src/styles/client.css`.
  - **Input:** the fragment `#c=…`: `{v, site, back, from}`.
  - **Parts:** the intro `#cl-intro` (`[data-cl-first]`, `[data-cl-clean]`), each part's button `.cl-pill[data-cl-pill=uid]` (`.is-ask` when a question waits, `.cl-pill--first` on the page's first), the bar `#cl-bar` (`[data-cl-count]`, `[data-cl-all]`, `[data-cl-send]`, and the status line `#cl-status`, shown above the bar for 8 seconds), and one `dialog.cl-dlg` (`[data-cl-reply]`, `[data-cl-new]`, `[data-cl-add]`, `[data-cl-ok]`, `[data-cl-del]`, `[data-cl-go]`, `[data-cl-me]`, `[data-cl-link]`, `[data-cl-wa]`, `[data-cl-copy]`, `[data-cl-share]`, and the status `[data-cl-say]`).
  - **Kept:** drafts in `localStorage` under `studio-client:<signature of back>`, `{me, drafts: [{on, notes, replies}]}`, up to 20.
  - **For tests:** `window.studioClient` (`draft`, `page`, `lang`, `show()`, `openNotes()`, `openList()`, `goTo()`, `replyText()`).
- **Composer:**
  - the client block in the notes area: `#cx-client` (make and copy the link), `#cx-clientbox` with `#cx-client-url`, `#cx-client-copy`, `#cx-client-wa`, the warning `#cx-client-local`, the address `#cx-client-page`; the checkbox `#cx-client-notes`; `makeClientLink()`, `copyClient()`, `wireClient()`; `studioComposer.lastClient`;
  - the reply: `#cx-reply-text` and `#cx-reply-add` (paste), `#reply=…` on opening and on `hashchange`; `applyReply()`, `replyReport()`, `replyFromText()`;
  - the ids replies brought in: `localStorage` `studio-composer:replies-seen` (`seenIds()`, `rememberIds()`, written by `writeSeen()` after the site is saved, `forgetIds()` on Undo);
  - the site's id: `giveId()` on opening, in `restore()` and in `loadSite()`; a template applied and the new-site dialog get a new one; `makeClientLink()` saves the site first (`writeSite()`);
  - other tabs: `BroadcastChannel('studio-composer:site')`, which carries only the entries a tab added. A tab that receives them adds them as an Undo step and does not save: the tab the reply was opened in saves it, and the receiving tab's copy of the site may be older.
- **Fallback:**
  - **Without CompressionStream:** the links are plain JSON (`j`), longer.
  - **Without `navigator.share`:** no "Share…" button; WhatsApp and Copy remain. When copying fails, the text is selected for the client to copy.
  - **Without `localStorage`** (private browsing): the client page says the notes are not kept and should be sent before closing.
  - **Without BroadcastChannel:** other tabs do not add the notes; their next save could drop them.
  - **A link that cannot be read:** the client page says so; the composer says the reply could not be read and changes nothing.
- **Cleanup:** the client page builds the site with `renderSite()` and destroys it before building another page. The composer's channel lives as long as the tab.
- **Tests:** the `client` step, which also opens v0.21's single photo and questions & answers on the client page; a static check holds `client.css` to its own elements.

## Workflow (v0.15, D-053)
- **Composer:**
  - **Sections:** `duplicate()`; `move(…, fromPick)` keeps the focus on the moved section.
  - **The list's keyboard handler:** ↑ ↓, Home, End, Alt+↑ ↓, Shift+Alt+↓ and Delete.
  - **The save line:** `#cx-saved`, written by `writeSite()` 200 ms after the last `save()`. Since v0.22 a waiting save is written at once on `pagehide` and when the page goes to the background (`saveNow()`, D-065).
  - **Quick links:** `#cx-jump`.
  - **The shortcuts dialog:** `#cx-keys`, opened by its button or by "?".
- **Fallback:** the buttons (↑ ↓ ⧉ ✕) do everything the keys do.
- **Tests:** the `workflow` step.

## Project files (v0.16, D-054) and shortcuts on any keyboard layout (D-055)
- **`src/composer/project.js`** (composer only):
  - `buildProject(site, {version, date})`: the ZIP bytes, how many photos went in, and how many the site uses that are not on this device;
  - `readProject(file)`: a project file, an exported site or a `site.json`, checked; its photos are listed, not read yet;
  - `importProject(read, onProgress)`: reads and stores the photos through `importImage()` and returns the site, its references pointing at the stored photos;
  - `siteName()` and `projectFileName()`.
- **`src/composer/zip.js`:** `readZip(blob)` beside `zipFiles()`. It lists the entries from the central directory; each entry's `read(max)` checks the size, the method and the CRC-32, and stops a deflated entry at its stated size.
- **`src/composer/images.js`:** `importImage()` keeps a valid photo byte for byte, makes a missing phone copy, resizes one that is too large, and never replaces a different photo stored under the same id.
- **`src/composer/share.js`:** `validateSite(o, {maxSections})`, the share link's checks, now exported for files too.
- **Composer:**
  - **The file bar:** `#cx-new`, `#cx-open` and `#cx-save-file`, with the hidden `#cx-open-file`;
  - **The project-file line:** `#cx-filestate`, from `renderFileState()` and `markFile()`, with the last save or open in `localStorage` (`studio-composer:file`);
  - **Opening:** `openFile()` and the dialog `#cx-opendlg` (`confirmOpen()`), with "Save it first" over unsaved work;
  - **Saving:** `saveProjectFile()`, from the button, Ctrl+S, or "Save it first";
  - **Dropping a file:** the overlay `#cx-drop`;
  - **Letter shortcuts:** `keyIs()` reads the physical key when the layout's key is not a Latin letter (D-055).
- **Fallback:**
  - a photo that cannot be read is left out and counted. Its reference stays, so the composer shows it as missing and the quality check fails it until it is chosen again;
  - without `DecompressionStream`, only stored ZIPs open, and the composer's own files are stored.
- **Cleanup:** a download's object URL is revoked after a minute, and the dialog's close listener runs once.
- **Tests:** the `project` step.

## My sites (v0.28, D-077)
- **`src/composer/sites.js`:** `openSlot()`, `setOpenSlot()`, `newSlot()`, `cleanSiteName()`, `parkedSite()`, `parkedSites()`, `park()`, `unpark()`, `swap(prev, next, {behind})`, `canKeep()`, `copyOfSite(site, id)`. Keys: `studio-composer:v1` (the open site), `studio-composer:slot`, `studio-composer:site:<slot>`.
- **UI:** `#cx-sites` and the dialog `#cx-sitesdlg`; rows `[data-slot]`, buttons `[data-site-act]`. In `src/composer.js`: `switchTo()`, `bringIn()`, `duplicateSite()`, `renderSites()`. Test hook `studioComposer.sites`.
- **Fallback:** a refused write is rolled back; with storage blocked, opening replaces the current site. **Cleanup:** a switch clears pending timers, Undo history, the check's results and made links.
- **Tests:** the `mysites` step.

## Motion (v0.17, D-056) and each section's look (D-057)
- **`src/composer/look.js`** (shared by the composer, the checks and the renderer, so exported pages ship it):
  - `MOTIONS` and `motionOf(site)`: off, subtle (also for a site without a level), lively;
  - `LOOK`: the choices for `enter`, `bg`, `space` and `align`; `lookFields(type)`: the ones a kind of section offers;
  - `autoEnter(type, level)` and `enterOf(sec, level)`: what "Automatic" plays, and what a section plays;
  - `cleanLook(look)`: known choices only, for share links and project files (`validateSite()`); `lookValue(sec, key)`: a choice the section's kind offers, for the renderer.
- **`src/composer/render.js`:**
  - **Inputs:** `renderSection(sec, lang, {motion, theme, …})`; `sectionLook(el, sec, {motion, theme})` writes `data-bg`, `data-space`, `data-align`, `data-enter`, and `data-theme` on an inverted band, and is used by the composer to change them in place;
  - **Entrances:** `markPieces(el)` marks the pieces (`data-piece`, `--cx-i` up to 6) and `enterNow(el, {instant})` plays one (`.is-in`, then `.is-entered` after 2.2 s, which drops the entrance's transitions);
  - **`renderSite()`** observes the sections below the first screen on exported pages, and a `focusin` listener shows a waiting section at once. While the page settles (`SETTLE_MS`, 4 s, and only before the visitor scrolls), a section that a loading component or font pushed below the first screen starts waiting too;
  - **`siteVars(site, bg)`:** the root's colour variables, with the accent band's (`bandVars()` in `color.js`) and the accent as text on an inverted band.
- **`src/styles/site.css`:** the motion tokens per style (`--cx-dur`, `--cx-ease`, `--cx-rise`, `--cx-step`, `--cx-from`, `--cx-clip`), the entrances, the drift (`@keyframes cx-drift`, under `@supports (animation-timeline: view())`), the hover lifts, the bands (`--cx-a-band`, `--cx-a-ink`, `--cx-inv-bg`, `--cx-inv-ink`), the spacing factor `--cx-space` and the alignment. Photos sit in a `.cx-pic` frame.
- **Composer:**
  - `#cx-motion` in the Site block, described by `#cx-motion-note`;
  - `#cx-play` ("▶ Motion") above the preview, described by `#cx-playnote`, which says for eight seconds why nothing played;
  - `lookEditor(sec)`: the "Look and motion" group (`[data-look]`, one select per choice with `data-look-key`, `[data-look-play]`, and the note `[data-look-note]` that describes it);
  - `play()`, `playInView()`, `playEntrance()` and `endPlay()`: an entrance in the preview, on request only; `whyStill()` gives the reason nothing can play.
- **Quality check (`audit.js`):** the engine notes `engine-reveal` (by level) and `engine-drift` (lively); `centred` warns about a centred block over 200 characters. `mergeAudits()` keeps every check that any page ran.
- **Fallback:**
  - without JavaScript, in print or with reduced motion, nothing waits;
  - without scroll-driven animations, photos stay still;
  - an unknown level or choice from outside is dropped.
- **Cleanup:**
  - the observer, the `focusin` listener and the settling timers are removed on rebuild and destroy;
  - a preview entrance removes its marks after 2.6 s, and a new play on the same section cancels the old timer.
- **Tests:** the `motion` step; the `styles` step checks the pieces on an exported page.

## Motion graphics (v0.18, D-059)
- **`src/composer/look.js`:**
  - `LOOK` gains `title` (none, words, letters, mask), `scroll` (none, depth, zoom, glide, grow) and `edge` (wave, curve, slant, line); `lookOptions(type, key)`: the values a kind of section offers (the scroll effects depend on what it shows);
  - `autoTitle(type, level)`, `autoScroll(type, level)`, `titleOf(sec, level)` and `scrollOf(sec, level)`: what "Automatic" does and what a section does (word by word and photos in depth when lively; nothing when the motion is off);
  - `progressOf(site)`: the reading progress line (`site.progress === true`).
- **`src/composer/render.js`:**
  - **Inputs:** `sectionLook()` also writes `data-title`, `data-scroll` and `data-edge`, and puts the edge's SVG in or out (`.cx-edge`, the section's first child, `aria-hidden`);
  - **Headings:** `splitTitle(el)` copies the heading's words (`.cx-w`), letters (`.cx-l`, graphemes from `Intl.Segmenter`) or masked words (`.cx-wi`) into an `aria-hidden` `.cx-words`, next to the whole text in `.cx-heading-sr`, with `--cx-k` (place) and `--cx-ks` (step) for the stagger; `unsplitTitle(el)` puts the plain heading back. A heading is split only while its section waits or plays: `enterNow()` restores it when the entrance ends, or at once when focus reaches it;
  - `markPieces()`: when the heading enters on its own, the heading block's children are pieces of their own;
  - `syncProgress(root, site)` adds or removes the progress line (`.cx-progress`, `aria-hidden`), also in the page without JavaScript.
- **`src/composer/export.js`:** `<html data-motion>` and, unless the motion is off, `@view-transition { navigation: auto }` inside `@media (prefers-reduced-motion: no-preference)`.
- **`src/styles/site.css`:**
  - split headings: the waiting state and the stagger;
  - scroll effects (`cx-drift`, `cx-zoom`, `cx-grow`, `cx-glide`, under `@supports (animation-timeline: view())`); photo frames name their timeline (`--cx-frame`), since a frame that clips is a scroll container;
  - edges: `--cx-edge-h`, the fill from the section above through sibling selectors, one pixel over it, and the line's `clip-path` wipe;
  - wipes (the line, and v0.17's uncover) open to `inset(0)` while the section enters, and lose their clip when it has entered (`.is-entered`): a clip is animated only between two shapes of one kind, never to `none`;
  - the progress line (`animation-timeline: scroll()`) and the page transitions (`view-transition-name: cx-header`, timings by `:root[data-motion]`).
- **Composer:**
  - the `#cx-progress` checkbox in the Site block;
  - in the "Look and motion" group, one choice per row (so no choice is cut short), the Heading, On scroll and Top edge selects;
  - under On scroll, a line `[data-look-hint]` that says what the effect does (the choices keep short names, `cx.scrollHint*`), and under Top edge the note `[data-look-edge-note]` (`edgeHint()`, measured in the preview); each describes its select (`aria-describedby`);
  - `playEntrance()` splits a heading and `endPlay()` restores it.
- **Quality check (`audit.js`):** `engine-drift` covers every scroll effect; `engine-pages` (two or more pages, motion on) and `engine-progress` are new.
- **Fallback:**
  - without scroll-driven animations nothing moves with the scroll; without view transitions pages load as before;
  - without JavaScript, in print or with reduced motion, headings are whole and lines drawn;
  - the progress line stays empty under reduced motion, and is absent with the motion off and in print.
- **Cleanup:** a split heading is restored when its entrance ends (`enterNow()`) or its preview play ends (`endPlay()`); one entrance timer per section (`enterTimers`, a WeakMap), so a replay never ends an entrance early; the edge's SVG is replaced or removed in place.
- **Tests:** the `graphics` step; the `motion` step checks v0.17's rules with the new choices.

## A film rendered in Blender (v0.19, D-060)
- **`tools/blender/build_film.py`** (run in Blender): renders a film of the product shot frame by frame in Cycles, into a folder with `film.json` and `wide/0000.webp …` and `tall/0000.webp …`, transparent around the product. Options: `--product`, `--color`, `--frames`, `--samples`, `--wide`, `--tall`, `--sets`, `--quality`, `--threads`. It keeps frames already rendered (a stopped run goes on) and checks every frame at the end. `build_product.py` runs its own `main()` only when it is run, not when imported.
- **`src/render/film.js`:**
  - **Inputs:** `checkFilm(manifest, base)` checks a `film.json` (format `studio-film`, version 1, frames, ext, digits, the `wide`/`tall` shapes with their size and folder, the chapters' frames) and throws on anything a player could not use; `loadFilm(dir, {fetchFn, signal})` reads it from a folder; `frameName()`, `frameUrl()`, `filmFiles()` (every frame of every shape, for the export), `pickSet(film, w, h)` (tall when the box is taller than wide), `frameAt(film, t, n)` (the story's chapters on the film's).
  - **`createFilmPlayer(box, film, {maxDpr, parallel, place, onDraw, onSet})`:** a 2D canvas (`.fe-film`, `aria-hidden`) in the box. `seek(frame)` shows that frame or the nearest loaded one; `resize()` fits the canvas, picks the shape and reads `place()` (an offset in CSS pixels); `ready` settles with the number of chapter frames that loaded; `info()` (with `rect`, where the frame is drawn in CSS pixels, and `fade`, the edges that fade out). Four frames load at a time, in the order of D-060; one decode at a time, always toward the frame asked for last. The frame's edges that lie inside the box fade out (`FADE`: 6% of its height at the bottom, 2.5% elsewhere, measured on the cylinder film).
  - **Cleanup:** `dispose()` drops every frame (pending requests are cancelled), empties the canvas and removes it.
- **`form/story3d`:** `film` param; the film replaces the Three.js stage (no Three.js is loaded). The copy column's place moves the frame (`besideCopy`). Reduced motion and Save-Data: the chapter frames as stills (`loading=lazy`, described), in cards of the frame's shape and fading out at the bottom as the film does; a film that does not load: the text list.
- **Composer:** `FILMS` in `src/composer/sections.js` (id → folder, the choice's name, the stage's description, in English and Hebrew); the story's `params.film` is an id, read only through `filmOf(id)` (FILMS' own entries, or null). "What the scroll moves" (`filmPicker()`, `[data-film]`, the line `[data-film-hint]` that describes it) in the story's editor; a section type may hide params that do not apply (`hideParams`). The export ships a chosen film whole; the quality check's `engine-film` line.
- **Fallback:** reduced motion or Save-Data → the chapter frames as pictures; a film that does not load, or no 2D canvas (`createFilmPlayer` throws) → the chapters as text.
- **Tests:** the `film` step, and the static check that every frame each `film.json` lists is there with its shape's size and transparency.

## Film studio (v0.26, D-070)
- **Page:** `films.html` (`?for=<section>&chapters=<n>` from a 3D story), `src/filmstudio.js`, `src/styles/filmstudio.css`.
- **`src/filmstudio/plan.js`:** choices, ready moves (`MOVES`), `QUALITIES`, `shotAt()`, `chapterFrames()`, `timeAt()`. **`bake.js`:** `checkGlb()`, `openStage()` → `{setLook, size, show, bake, dispose}`. **`strings.js`:** English and Hebrew.
- **`src/composer/films.js`:** IndexedDB `studio-films`; `saveFilm`, `getFilm`, `listFilms`, `deleteFilm`, `importFilm`, `filmEntries`, `serveFilms`, `onFilmsChange`.
- **Ids:** `film-[a-z0-9]{8,16}` in a story's `params.film`; `filmOf()` maps it to `assets/films/<id>/`. `provideFilms()` in `src/render/film.js` lets the composer play kept films.
- **Stage:** `capture({samples, type, quality})` and `dressModel(on)`.
- **Fallback:** without WebGL 2 the studio says so and still lists kept films.
- **Tests:** the `filmstudio` step.
- **v0.27 (D-073):** `?edit=<film id>`. A shot also has `light` and `gain`; `lightAt()`, `keepLight()`, `cleanRecipe()`, `recipeKey()` in `plan.js`. `show(shots, t)` and `bake(shots, q, {have})` in `bake.js`. `mixLighting(a, b, x, gain)` on the stage. Records keep `recipe` and `model`; `filmEntries(rec, {withSource})` adds `studio.json` and `model.glb` for project files. `src/filmstudio/draft.js` keeps an unfinished render in IndexedDB `studio-film-draft`. Tests: the `filmedit` step.
- **Clips (v0.28, D-075):** `src/filmstudio/clip.js`: `KINDS`, `SHAPES`, `SPEC`, `LENGTHS`, `LOOPS`, `GROUNDS`, `clipSize()`, `loopsItself()`, `clipPath()`, `clipFrame()`, `composer()`, `videoConfig()`, `makeClip(rec, {kind, shape, seconds, loop, ground}, {signal, onFrame})`. `src/filmstudio/encode.js`: `paletteBuilder()`, `gifWriter()`, `webpFrame()`, `animatedWebp()`, `mp4File()`. UI: `[data-act=clip]` and `#fs-clip-*` (`clipPanel()`). Fallback: file types the browser cannot encode are not offered. Cleanup: closing the panel aborts the work and revokes its URL. Tests: the `filmclip` step.
- **v0.28 (D-077):** `&site=<site id>` sends the film back to the site it was made for. Films used by any site in My sites count as in use.

## A site's own 3D model (v0.28, D-076)
- **`src/render/glb.js`:** `checkGlb(buf, max)` (also exported by `bake.js`), `modelFiles(id)`, `provideModels()`, `heldModel()`.
- **`src/composer/models.js`:** IndexedDB `studio-models`; `MODEL_LIMITS`, `addModel()`, `getModel()`, `listModels()`, `deleteModel()`, `importModel()`, `modelEntries()`, `modelUrls()`, `serveModels()`.
- **Section params** of `hero3d` and `configurator`: `model` (`model-[a-z0-9]{8,16}`), `modelDress`, `modelPart`, `modelOriginal`. Read through `modelOf()`, `modelsIn()`, `finishOptions()` in `sections.js`.
- **`form/studio3d`:** `modelUse` (`own`, `dress`, `finish`), `modelPart`, `still`; handle `modelReady()`. With `finish`, `setLook({color})` recolours and `setLook({})` restores. Stage: `finishModel({part, material, color})`; `loadModel()` also returns `parts`.
- **UI:** `modelPicker()` in `src/composer.js` (`[data-model-pick]`, `[data-model-input]`, `[data-model-key]`, `[data-model-delete]`). Quality check: `model-files`, `model-weight`.
- **Fallback:** `data-engine="still"` with the model's picture. **Cleanup:** the fetch is aborted and recoloured materials are disposed.
- **Tests:** the `livemodel` step.

## Promo videos (`tools/video/`, D-066; the Studio, D-067; the 3D phone, D-068)
A Node tool beside the site; nothing in the composer or the exported pages uses it. `tools/video/README.md` has the commands, and a how-to in Hebrew.
- **`make.mjs`:** `makeVideos(options, say)` runs every step and returns the summary it writes to `video.json`; `openStudio(options, say)` opens the same videos in Remotion's Studio and resolves when it is closed. Both start with `prepare()`: the site, its photographs (made or kept) and the local server. Options (`lib/args.mjs`, `parseCli()`): the export (ZIP or folder; with none, the newest `studio-site*.zip` in Downloads), `studio`, `open`, `styles` (combined, phone, camera, kinetic, device, laptop, product; the Studio's default is all), `withProduct`, `outputs` (mp4, gif, webp), `formats` (9x16, status, 4x5, 1x1, 16x9; all by default), `stops`, `maxStops` (1-8), `seconds` (1.2-6), `hooks` (1-3), `sample`, `preview`, `out`, `browser`, `scale` (0.25-1), `concurrency`, `fresh`. A wrong value is refused with what is allowed, and so are options the Studio does not use (`--preview`, `--out`, `--scale`, `--concurrency`).
- **`studio.cmd`:** starts `make.mjs --studio` with a double-click, or with a ZIP or folder dropped on it; says how to install the tool when it is not.
- **`lib/studio.mjs`:** `studioArgs()` (the Studio's command line: the props file, our browser, the render settings, `--force-new`, `--disable-ask-ai`, the guard preloaded; never a licence key), `runStudio()` (`{child, done}`; this process waits for the Studio on Ctrl+C), `studioNote()`.
- **`lib/guard.mjs` and `lib/guard-preload.mjs`:** `localListen()` (a server meant for every interface listens on 127.0.0.1), `allowedRequest()` (only this computer's names; the Studio protocol only from a page on this computer). The preload applies both inside the Studio's process.
- **`lib/remotion.mjs`:** `REMOTION` (4.0.550, the version whose licence and telemetry were read) and `checkRemotion(root)`, which stops the tool when another is installed.
- **`lib/site.mjs`:** `openSite(input, workRoot)` unpacks the ZIP with `src/composer/zip.js` (every path checked by `entryPath()` before anything is written: nothing outside the site, and no name Windows would write as another) and fingerprints the export, or every file of a folder, so photographs of an older export are not used again. `nameOf()` names the files after the ZIP or the folder, or after the site's title when the ZIP has the name every export gets (`studio-site`). `newestExport(dir)` finds the newest export in a downloads folder.
- **`lib/capture.mjs`:** `openPage(browser, url, device)` opens the site on the phone (390 x 844 at 2x) or the computer (1440 x 900 at 1.25x), with motion on, scrolls it once so photos load and 3D parts start, and reads what the videos use (`readPage()`: the parts, their places and headings as a screen reader has them, the colours, the fonts, the end card's details). `shootTour(session, plan, dir)` photographs one JPEG per frame at 1/30 s of the page's own time (Playwright's clock; CSS and Web Animations held and moved with it) and reads the 3D story's chapter on screen.
- **`lib/plan.mjs`:** `chooseStops()`, `tourPlan()` (the scroll of every frame, the holds and the cross-fades), `tourWords()`, `hookLines()`, `shownUrl()`. Plain functions, tested without a browser.
- **The `device` style (v0.24):** `lib/device.mjs` gives the phone's angle for each frame (`deviceYaw()`: 12° to alternating sides at the stops, up to 9° further out between them, a ±3° sway over 240 frames, and a 24-frame turn across a jump) and what its screen shows (`deviceScreens()`: the tour's photograph, cross-fading after a jump). The root's `device.html` mounts `form/device3d`; `shootDevice()` in `lib/capture.mjs` sets each angle and screen and takes a transparent 700 × 1300 PNG. `deviceRect()` in `src/geometry.js` places it where the flat phone stands. `src/Device.jsx` puts those frames over the backdrop with a soft shadow and the phone tour's captions, between `Hook` and `EndCard`. In the opening the phone itself arrives in place of the card. `lib/cache.mjs` decides which kept photographs can be used.
- **The `product` style (v0.27, D-071):** `lib/product.mjs`: `findProduct()`, `productMarks()`, `productPlan()`, `framing()`, `productProps()`, `measureBounds()`. `productArea()` and `productRect()` in `src/geometry.js`; `src/Product.jsx` draws the scene between `Hook` and the tour.
- **GIF and WebP (v0.27, D-072):** `lib/anim.mjs`: `OUTPUTS`, `ANIM`, `animScale()`, `animatedWebp()`. `renderGif()` and `renderWebp()` in `lib/render.mjs`. The prop `calm` holds the backdrop still.
- **The `laptop` style (v0.27, D-074):** `LAPTOP` and `laptopOpening()` in `lib/device.mjs`; `LAPTOP_SHOT`, `laptopBody()`, `laptopRect()`; `device.html?device=laptop`.
- **Several pages (v0.28, D-078):** `--pages`. `lib/pages.mjs`: `sitePages()`, `pickPages()`, `shareStops()`, `pageStops()`, `stopsOn()`, `pagePlan()`, `joinPlans()`, `joinEnd()`. `shootTour(…, {start, keep})`. Tour props gain `turns` and `pages`; a caption gains `tag`.
- **Reels (v0.28, D-078):** `--reel` with `--title`, `--brand`, `--cta`, `--contact`, `--accent`, `--lang`. `lib/reel.mjs`: `REEL`, `REEL_TIMING`, `reelLang()`, `reelName()`, `reelStops()`, `reelPlan()`, `contacts()`, `reelFolder()`, `reelProps()`, `reelList()`, `reelPost()`. `REEL_STYLES`, `WIPE`, `REEL_END` in `timeline.js`; `reelAreas()`, `reelStage()` and `wallTiles()` in `geometry.js`; `src/Reel.jsx`, drawn by `Promo` when `props.reel` is set. `openSite(input, workRoot, taken)`. Tests: `test/reel.test.mjs`.
- **`src/` (Remotion):** `index.jsx` registers each video as a composition of `Promo` named by its props (`props.id`), whose size and length come from them (`calculateMetadata`, which also gives the Studio's Render dialog its codec, pixel format, frame format and file name). Given every video (`{videos}`, the Studio's props) it registers them all, in a folder per style; given none, one called `Promo` that says where its props come from. `formats.js` (sizes, safe areas, `insideSafe()`), `geometry.js` (every box per format, and the band kept for the sample label), `timeline.js` (scenes and their lengths, shared with the Node side), `Hook.jsx`, `Tour.jsx`, `Caption.jsx`, `EndCard.jsx`, `parts.jsx` (the site's fonts, the backdrop, the phone, the window, `fitText()`, the sample label, `SafeCheck`).
- **`lib/props.mjs`:** `promoProps()` (what one video is given: the site's look and fonts, the tour on its device, the opening line, the closing card, the sample label's words), `videoList()` (every video of a run, with its composition's name and its file's, shared by the command and the Studio), `coverFrame()` and `previewFrames()` (the cover, each stop and the closing card, half a second apart at least). `lib/preview.mjs` writes `preview.html`.
- **`lib/render.mjs`:** `bundleVideos()`, `openRenderer()` (one browser for every render of a run), `composition()`, `renderVideo()` (H.264, yuv420p, BT.709, CRF 18, no sound track) and `renderCover()`; never a licence key, never `renderMediaOnWeb()`.
- **Cleanup:** the local server, both browsers and their pages are closed on success and on failure; with the Studio, the server is closed once the Studio has ended. Photographs stay in `.work/<site>/capture` for the next run, the Studio's props in `.work/<site>/studio.json`, and the videos in `out/<site>/` (all ignored by git).
- **Refusals and fallbacks:** sample copy (unless `--sample`, which labels every frame); a ZIP path that could leave the site; no Chrome Headless Shell (it says how to install one, and never downloads one); another Remotion than 4.0.550 (it says how to go back); no site given and no export in Downloads; a part asked for that is not on the page; a word of ours outside the safe area (the render stops, naming the word, the frame and the box; the Studio's player only reports it, in the browser's console). A font of the site that does not load stops the render rather than show another face. Requests to other hosts are stopped and listed in `video.json`.
- **Tests:** `node --test "test/*.test.mjs"` in `tools/video`: formats and safe areas, the layout of every format in both directions, the stops, the scroll and device plans, the words, the opening lines, each style's props, the list of videos and their names, the cover and the quick look's frames, the command line (the Studio's too), the newest export, the ZIP checks, the local server, that `lib/sample.mjs`'s rule is still `audit.js`'s, the Studio's command line (no licence key), no Remotion config file, the pinned version and its check, and the guard, also applied to a real server. With `FORM_VIDEO_E2E=1`, end to end: the composer exports the Hebrew demo; sample copy is refused; eight videos are made and checked with ffprobe (codec, pixel format, colour, frame rate, length, no sound) and with FFmpeg for the sample label on their first, middle and last frames and for a transparent pixel in a raw device frame; `--preview` reuses the photographs; the Studio is opened as a person would, checked from the network and by another name, and renders one video, checked as the others and for CRF 18. The `video` job in GitHub Actions runs both.

## Phone preview (v0.14, D-050)
- **`data-narrow`** on the composer's preview frame (set with the Mobile button): wide-screen rules in `site.css` and `components.css` end in `:where(:not([data-narrow] *))`, and phone-only rules are repeated for `[data-narrow]`.
- **`--fe-vw`:** type that grows with the window uses `calc(N * var(--fe-vw,1vw))`; `[data-narrow]` sets 3.9 px (a 390 px phone).
- **Rule for new CSS:** a new `@media (min-width…)` rule for sections or components needs the same `:where(:not([data-narrow] *))`, and a new `vw` type size needs `--fe-vw`, or the phone preview will drift from a phone.
- **Fallback:** exported pages never carry either, so they behave as before.
- **Tests:** the phone-preview check in the `images` step.

## Business details (v0.13, D-046), list editors (D-047) and the new-site dialog (D-048)
- **Business details:** `site.business` holds name, address and hours per language, and phone, WhatsApp and email once. `BUSINESS_FIELDS`, `businessValue()` and `copyOf(sec, lang, business)` in `render.js` fill a section field that is empty. Every call site passes the business details: render, quality check, export, page titles and the composer.
- **List editors:** in `composer.js`, `listEditor()` builds one form per item, with add, move and remove, and keeps JSON under "Advanced". The item fields are described in `LISTS` in `sections.js`, and the Hebrew labels in `FIELD_HE`.
- **New-site dialog:** `#cx-wizard` in `composer.html`, with `wireWizard()` and `createSite()` in `composer.js`.
- **Tests:** the `interface` step, plus the updated JSON checks in the `composer` and `templates` steps.

## Visual styles (v0.12, D-044) and scroll reveal (D-045)
`src/composer/styles.js`:
- `STYLES`: studio, editorial, friendly;
- `styleOf()`;
- `STYLE_FONTS`: the fonts each style uses;
- `STYLE_BG`: the page background per style and theme.

The tokens are on `.cx-site` in `site.css`, and `[data-style]` blocks change them. Fonts are in `vendor/fonts/` (built by `tools/fonts.py`, SIL OFL; sources in `SOURCES.md`), and the export ships only the current style's fonts.

The reveal is in `renderSite()`. It runs only on exported pages, and only for sections that start below the first screen (not the header, the 3D hero, the page heading or the 3D story). It never runs under reduced motion, and print shows everything. Since v0.17 it follows the site's motion level and each section's entrance, piece by piece (see "Motion" above).
- **Cleanup:** the observer is disconnected on rebuild and destroy.
- **Fallback:** without JavaScript, the static copy has no reveal.
- **Tests:** the `styles` step.

## 3D configurator (v0.11, D-042)
The `configurator` section type mounts studio3d with `controls: false`.
- **Inputs (copy):** heading, text, product name, question, options (JSON, up to 8: `label` with `color` and/or `material`), WhatsApp number, button text and message.
- **Handle:** studio3d's handle gains `setLook({material, color})`. Three.js changes the material; the lightweight renderer is remounted.
- **Behaviour:** options form a radio group (fieldset and legend, swatch plus name). A choice changes the view and its `aria-label`, is announced through a polite live line, and goes into the WhatsApp link.
- **Fallback:** the exported page mounts the 3D view when the section comes near the screen. Without JavaScript, the options, the first choice and the link are in the HTML.
- **Cleanup:** the same as any 3D section (destroy disposes the view).
- **Tests:** the `configurator` step, which also checks that the materials list matches the component's own.

## Contact form (v0.10, D-041)
The `form` section type, rendered in `src/composer/render.js`.
- **Inputs (copy):** heading, text, WhatsApp number, email, form service address (https), privacy notice, privacy policy link and button text.
- **Where messages go:** `formTarget()` decides: the service if set, else WhatsApp, else email. A bad service address is refused.
- **Fields:** name, phone and message are required; email is optional and shown only for a service. A hidden field catches bots.
- **Behaviour:**
  - On a failed send, an error summary takes focus and links to each field. Each field gets `aria-invalid` and its own message.
  - WhatsApp opens `wa.me` with the whole message, and email a `mailto:` link.
  - A service gets a POST, and the form reports success or failure.
  - In the composer (`opts.preview`), the form says where it would send instead of sending.
- **Fallback:** without JavaScript, the static copy is a working form (GET to wa.me, POST to the service, or mailto). An exported page shows no form that cannot send.
- **Cleanup:** its listeners go with its element; a request still running when the section is removed only updates detached nodes.
- **Tests:** the `form` step.

## Pages (v0.9, D-040)
`src/composer/pages.js`: the site's pages and their addresses.
- **Inputs:** the site. The home page is `site.sections`; other pages are `site.pages[]` with `uid`, `slug`, `name` and `description` per language, and `sections`.
- **Functions:**
  - `pagesOf` and `pageView` (one page as a renderable site, with `nav`, `pageName` and `statementHref`);
  - `slugProblem`, `freeSlug` and `slugify` for page addresses;
  - `cleanPages`, used for stored sites and share links;
  - `allSections` and `pageOfSection`.
- **Rendering:**
  - the header lists the pages (`.cx-nav`, `aria-current="page"`);
  - `renderPageHead()` gives a page without a 3D hero its h1;
  - the Text section (`text`) holds plain paragraphs.
- **Cleanup:** the composer destroys every part of the page on screen before it shows another page.
- **Fallback:** a site without `pages` is a one-page site, as before.
- **Tests:** the `pages` step in `tests/smoke.py`.

## Publishing (v0.8, D-038)
- **`index.html` holds the page as real HTML** (`renderStatic()`), so it reads without JavaScript; the script replaces it with the interactive page.
- **The head carries:**
  - the description and the canonical address;
  - Open Graph and Twitter tags, with the hero poster as the preview image once the site address is set;
  - a schema.org `LocalBusiness` built from the contact section;
  - `favicon.svg` (accent colour and brand initial) and `theme-color`.
- **Extra files:** `robots.txt`, and `sitemap.xml` when the address is known.
- **Site settings:** page title, description (both per page language) and site address.

## Contact section (v0.8, D-039)
Fields: heading, text, WhatsApp number (an Israeli `05X…` is converted to `972…` for wa.me; `00972…` and `+972 (0)…` work too), first WhatsApp message, phone, email, address (with Google Maps and Waze links) and opening hours (one per line). Values that are not usable (the zero-filled samples) show as text without a link. The quality check fails the section until one channel works.

## Composer (`composer.html`, v0.5–v0.11)
Templates: demo, launch, and local business (v0.11: five pages, Hebrew first).

Section types: header, hero 3D (studio3d), story (story3d), 3D configurator (studio3d, v0.11), statement (type, a level-2 heading since v0.7), text (v0.9), features, specs and quote (text only, v0.6), compare, counter, marquee, CTA (magnet), contact (text only, v0.8), contact form (v0.10), accessibility statement (text only, v0.7), footer. Pages other than the home page cannot add a header or footer (v0.9). Reorder by buttons or drag, edit copy in English and Hebrew (RTL preview), edit params, preview desktop/mobile, export a static site zip (D-026). v0.6: Undo/Redo (buttons, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y; D-028), "Copy share link" with the whole page in the URL fragment (nothing uploaded; params that would load from another host are dropped; D-029, D-034), and a template picker with "Product page (demo)" and "Dark launch" (D-032). Both templates are sample copy.

## Contract every component follows

```js
import { mount } from './src/components/magnet.js';
const handle = mount(document.querySelector('#slot'), { label: 'Explore' }); // params are all optional
handle.destroy(); // idempotent
```

- `mount(el, params)` builds its DOM inside `el`, adds the classes `fe` and `fe-<key>`, sets `data-fe="<key>"`, and returns `{ el, destroy }`.
- Params: declared once in `meta.params` (name, kind, type, default, description, and min/max or allowed values). Unknown params and params of the wrong type are ignored with a `console.warn` and the default is used; numbers are clamped. Nothing throws because of a bad param.
- `mount` throws (`TypeError`) if `el` is not an element, and `Error` if `el` already has a mounted component.
- `destroy()` removes every listener, `requestAnimationFrame`, `IntersectionObserver`, `ResizeObserver`, timer and motion subscription the component created, releases WebGL resources, empties `el` and removes the classes/data attributes it added. `tests/smoke.py` checks this for every registered component by counting listeners/RAF/observers/timers before mount and after destroy.
- Heavy canvases (`form/webgl`, `form/field`) render only while the element is on screen **and** the tab is visible (IntersectionObserver + `visibilitychange`). They expose their state for debugging and tests as `data-fe-state` (`running`, `static`, `paused-offscreen`, `paused-hidden`) and `data-fe-frames`.
- `destroy()` also restores the host's original `style` attribute and removes any data attributes and classes added after mount (snapshot taken at mount).
- Callbacks (`onActivate`, `onToggle`, `onChange`, `onReplay`) are params; components never touch the page's status line themselves.

## Global controls
- `--accent` and `--speed` CSS custom properties on the page (palette and speed controls). Components read them with defaults, so they also work on a page that defines neither.
- Reduced motion: `src/core.js` exports `motion` (starts from the OS preference; the lab toolbar toggles it and mirrors it as `html.reduced`). JS-driven motion (rotation, field animation, magnetic pull, tilt) follows it; CSS motion is disabled by `html.reduced` and by `@media (prefers-reduced-motion)`. **Speed affects CSS transitions only**, not rotation or the particle field.
- Direction: `dir="rtl"` on `<html>` (or any ancestor of a component). Layout uses logical properties (`inset-inline-*`, `padding-inline`, `text-align: start`); arrow glyphs are mirrored with `--fe-flip`; negative letter-spacing is dropped in RTL.

## Catalog live editor (v0.3)
`catalog.html` builds an editor for every component from `meta.params`: text inputs (`dir=auto`), checkboxes, selects, sliders (range + value) and JSON text areas for arrays/objects (invalid JSON is flagged with `aria-invalid` and not applied). Changes remount the demo after a 120 ms debounce, and the usage snippet updates to show only the params that differ from the defaults. Callbacks are listed but not editable. "Reset" restores the defaults. Jump links at the top go to each component.

## Theme
The toolbar theme button (or `?theme=light`) switches `html[data-theme]` between dark and light and remounts the demos; components read their colours from CSS variables so both themes are covered.

## RTL / Hebrew
- The LTR/RTL toggle in the toolbar (or `?dir=rtl` in the URL) switches `dir`/`lang`, translates the page chrome and remounts every component with Hebrew demo strings (`src/i18n.js`). The Hebrew is demo copy, not client content, and has not had a native-speaker proofread.
- Automated checks cover: no horizontal overflow, nothing outside its tile, mirrored positions of the orbit button, HUD, arrow glyph and chapter caption, computed `direction: rtl`, Hebrew strings reaching the components. Visual taste (kerning, line height, font choice) is not automated.

## Copy ID
Copies the registry ID (e.g. `form/webgl`), not component source. The clipboard needs HTTPS or localhost; otherwise the ID is shown in the status line.

## Not done yet
No packaging (npm), no TypeScript build (types are JSDoc only), no Storybook, no integration into a real client site. GLB loading exists in `form/studio3d` only (since v0.4), without Draco/KTX2 compression. These are optional later steps, not implied by this build.

## Photo lightbox (v0.21, D-063)
- **`src/composer/lightbox.js`** (shipped with exports): `openLightbox(items, index, opts)` and `destroyLightbox()`. Zero dependencies; uses native `<dialog>` for uncropped full-screen viewing of `gallery` and `image` photos with caption, counter, RTL-aware keyboard navigation, focus restoration, and reduced-motion support.
- **Input:** `items` as `{src, alt, caption, trigger}` (items without `src` are left out; with none, nothing opens), `index`, and `opts` `{lang, dir, trigger, reduced}`. `render.js` makes each photo of a gallery or image section a `.cx-pic__btn` that calls it.
- **Cleanup:** `renderSite().destroy()` calls `destroyLightbox()`, which closes the dialog and removes it.
- **Fallback:** the static copy and the client page (D-065) have a plain `.cx-pic` frame and no button. Browsers without `<dialog>` were not tried.
- **Tests:** the `lightbox` step; the `client` step checks that the client page has no photo buttons.

## Questions & answers section (v0.21, D-064)
- **`faq`** in `src/composer/sections.js`, `render.js`, `template.js`, `look.js`, and `export.js`: native `<details>`/`<summary>` accordion (up to 20 items), works without JavaScript, emits `schema.org/FAQPage` JSON-LD on export.
- **Input:** the copy's `heading`, an optional `body`, and `items` as `{q, a}` (up to 20; a blank line in an answer starts a paragraph), with the section look's `title`, `enter`, `bg`, `edge` and `space`.
- **Cleanup:** none needed: plain markup, no listeners.
- **Fallback:** works without JavaScript; the client page (D-065) shows it as the site does, with its own Notes button.
- **Tests:** the `faq` step; the `client` step opens it on the client page and sends a note on it back.
