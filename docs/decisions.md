# Decision log

Newest last. Each entry: what was decided, why, what it costs, and when to revisit.

## D-001 — Keep zero dependencies and no build step (v0.1, kept in v0.2)
Ori has no development background and the project must run on a laptop without installs. Cost: no TypeScript compiler, no tree-shaking. Revisit when a client site needs bundling.

## D-002 — Native ES modules instead of a bundler (v0.2)
Components are split into `src/components/*.js` and loaded with `<script type="module">`. Browsers block modules on `file://`, so the lab now needs `python3 -m http.server`. A bundled single-file fallback was considered and **not** built: it would need a build script that must itself be maintained and tested, and "double-click index.html" can't be verified to work the same way. Instead, opening the page from `file://` shows an inline (non-module) bilingual banner explaining the one command to run, and a test checks it. Revisit if the owner needs offline double-click use; the cheapest option would be a small Python script that concatenates the modules.

## D-003 — Single source of truth for params: `meta.params` (v0.2)
Each component declares its params once (name, kind, type, default, description). Defaults, validation, the catalog table and docs all read it; a JSDoc `@typedef` is kept for editor hints and a test fails if the two disagree. Cost: a little duplication between JSDoc and `meta`. Alternative (TypeScript) rejected under D-001.

## D-004 — Bad params warn, they do not throw (v0.2)
A wrong type or unknown param is ignored with `console.warn` and the default is used. A designer's typo should not blank a client page. Mount-time programming errors (null element, double mount) do throw.

## D-005 — Components own their DOM; pages own the chrome (v0.2)
`mount(el, params)` renders the component inside `el`. Tiles, titles, "Copy ID" and the status line belong to the lab/catalog pages. Components talk to the page only via callback params. This is what lets the same component be dropped into a real site.

## D-006 — One cleanup scope + one render loop helper (v0.2)
`createScope()` collects teardown functions; `createRenderLoop()` owns RAF, the IntersectionObserver and the `visibilitychange` listener and draws a single static frame when nothing animates. Both are in `src/core.js` so no component hand-rolls cleanup. Offscreen/hidden pause applies to the two heavy canvases; the other components have no loop.

## D-007 — Global reduced motion is a small shared store, not a param (v0.2)
`motion` in `core.js` starts from the OS setting and can be toggled by the lab. Components subscribe in `mount` and unsubscribe in `destroy`. A per-component override was left out to keep the contract small. **Superseded in part by D-012**: in v0.2 "Resume rotation" turned global reduced motion off; v0.3 no longer does that.

## D-008 — The lab remounts components when the direction changes (v0.2)
Changing LTR/RTL destroys and re-mounts every component with Hebrew or English strings. Simple and it exercises `destroy()` on every toggle; the cost is that transient state (rotation angle, pressed state) resets. Fine for a lab; a product site would set `dir` once.

## D-009 — RTL via logical CSS properties and a mirrored-glyph variable (v0.2)
`inset-inline-*`, `padding-inline`, `text-align: start`, and `--fe-flip: -1` for directional glyphs (↗ becomes ↖). Letter-spacing is dropped in RTL because negative tracking collides Hebrew letters. Character-by-character splitting is fine for Hebrew but would break Arabic joining; `form/type` offers `splitBy: 'word'` for that.

## D-010 — Tests run against a real local HTTP server (v0.2)
v0.1 used `set_content` because `file://` was blocked in that environment; that cannot load ES modules. `tests/smoke.py` now starts `http.server` on a free port and drives Chromium via Playwright. Leak tracking is done by wrapping `addEventListener`, `requestAnimationFrame`, timers and the observers before the page loads. WebGL is tested through SwiftShader (software GL) and is skipped honestly (reported, not faked) if unavailable; `REQUIRE_WEBGL=1` makes it mandatory.

## D-011 — Gate 2 (Dabach Gas) is not started (v0.2)
It needs real client assets, brand guidelines and an owner decision between art directions (docs/production.md). No client content was invented.

## D-012 — "Resume rotation" is a local override, never a global switch (v0.3, fixes D-007)
Pressing the orbit button while reduced motion is on now rotates only that 3D view (`data-override="true"`); the global `motion` store and `html.reduced` stay on. Turning reduced motion on again clears the override. Tested in the lab and the lifecycle suite.

## D-013 — Visibility helpers live in core (v0.3)
`watchVisibility()` (IntersectionObserver + `visibilitychange`) and `onceVisible()` are shared, and `createRenderLoop()` is built on them, so new components (marquee, counter, morph auto-cycle, type autoplay) pause offscreen without hand-rolled observers.

## D-014 — Four new components, chosen for low risk (v0.3)
Spotlight, before/after compare, marquee and counter were added because each has a clear accessible fallback and no dependency. Compare uses a native range input so keyboard, screen-reader and RTL behaviour come from the browser. Marquee has a pause button and stops under reduced motion. Counter defaults are visibly labelled as sample figures so they cannot be mistaken for real results.

## D-015 — The catalog editor is generated from `meta.params` (v0.3)
No hand-written forms: every param's kind/type/min/max/step/values drives its control, so a new param appears in the editor automatically. `step` was added to the param spec for this.

## D-016 — Dark/light theme by CSS variables plus remount (v0.3)
Same approach as direction (D-008): the toolbar sets `data-theme` and remounts. Canvas components read colours from CSS variables at mount, which is why a remount is needed.

## D-017 — `destroy()` restores the host by snapshot (v0.3)
Instead of each component remembering what it added, `createComponent` snapshots the host's data attributes, classes and `style` at mount and restores them on destroy. This removed leftover-attribute bugs found while extending the tests.

## D-018 — Three.js is vendored for the 3D path only (v0.4)
The "no dependencies" rule is dropped for the flagship 3D renderer only. Three.js r187 (MIT, LICENSE included) and the addons it needs (OrbitControls, GLTFLoader, RoomEnvironment, RoundedBoxGeometry, EffectComposer passes and shaders) live in `vendor/three/`. Their `'three'` imports were rewritten to relative paths, so there is still no CDN, no import map, no package manager and no build step. `src/render/stage.js` is loaded with a dynamic `import()`, so pages that never mount `form/studio3d` never download it (~2.6 MB unminified). All other components stay dependency-free. Tests assert that every vendored import is relative and that nothing imports from the network.

## D-019 — Fallback chain: studio3d → webgl (basic) → Canvas 2D → text (v0.4)
If the vendor module fails to load, WebGL 2 is missing, or the context is lost, `form/studio3d` disposes what it built and mounts `form/webgl` with `engine: 'basic'` (the v0.3 renderer, which itself falls back to a software canvas and then text). `data-fallback-reason` says why. `form/webgl` with `engine: 'auto'` delegates to studio3d. The old webgl component stays in the registry as the lightweight option.

## D-020 — "Final render" is progressive supersampling, not path tracing (v0.4)
The Final render button accumulates N frames (default 64). Each frame jitters the camera by a sub-pixel Halton offset and moves the key light across a disc, so edges get anti-aliased and shadows get an area-light penumbra. That is honest supersampling over the same real-time shading; it does not compute global illumination. For true path tracing the repo ships a headless Blender/Cycles script (D-022).

## D-021 — Procedural studio lighting instead of HDRI files (v0.4)
The environment is a gradient shell plus emissive rectangles (softbox strips, rims, top panels) rendered into a PMREM cube. Four presets (softbox, three-point, rim, sunset) plus Three's RoomEnvironment. This avoids shipping or licensing photographic HDRIs. The strips extend below the product's centre because a vertical wall reflects downward-facing light sources; that is what produces the long clean highlights on cylinders.

## D-022 — Blender/Cycles is an offline tool, not a runtime dependency (v0.4)
`tools/blender/build_product.py` builds the same generic gas cylinder (or a glass bottle) from lathe profiles, applies Principled BSDF materials (clearcoat car paint with flake bump, anisotropic steel, brass, rubber, glass, liquid with volume absorption), lights it with area lights on an infinity cove, renders Cycles stills and an optional turntable, and exports the GLB at `assets/models/gas-cylinder.glb` that the web viewer loads via `modelSrc`. Strip lights use light linking so their one-sided emission plane does not draw an edge on the cove. Glass needs high transmission/glossy bounce limits (32/16) or it renders black. CI does not run Blender.

## D-023 — v0.4.1 keeps the merged renderer and repairs the review findings in place (v0.4.1)
The Codex comments on PRs #1–#3 were checked against `main` after those PRs merged. Fixes stay inside the existing components (no new renderer, no build step). Cost: `form/studio3d` grows two params (`enableZoom`, `zoom`) so `form/webgl` `engine:'auto'` can keep the zoom and turntable behaviour it documents. The studio3d → webgl fallback forwards those two params as well, so `engine:'basic'`, a missing WebGL 2 context, and context loss do not reset zoom. A non-default `lightAngle` or `lightIntensity` does not map onto a studio lighting preset, so that call stays on the lightweight renderer (`data-fallback-reason="light-params"`) instead of dropping the request. `destroy()` of compare restores a host `role` / `aria-label` it did not own. Reduced motion during a count-up jumps to the final values. The static marquee group is width-constrained so its items wrap. PMREM lighting keeps the `WebGLCubeRenderTarget` from `fromScene()` and disposes that target, not only its texture. Final-render accumulation restarts when the scene changes. `+` / `-` follow OrbitControls' distance math (dolly out moves closer). Resize scales the camera distance with the new fit and keeps the orbit direction. `snapshot()` asks the render loop to draw again after `setSize` clears the canvas. The field fallback class was already removed by the D-017 host snapshot; v0.4.1 only locks that with a test. Revisit if studio lighting grows a real key-light angle control.

## D-024 — A small timeline engine in core, not a library (v0.5)
`src/core/timeline.js` holds keyframe tracks (`{t, v, ease}`; the ease shapes the segment that *ends* at that key), numbers and number arrays interpolate and anything else holds. Easings: CSS-style `cubicBezier`, a `spring(stiffness, damping, mass)` that is simulated once and then sampled from a table (so evaluation is cheap and deterministic), and a named map (`easeInOutCubic`, `backOut`, `elasticOut`, `spring`, …). Two drivers share the same timeline: `playTime` (speed, loop, yoyo) and `linkScroll` (critically damped smoothing towards the scroll position, capped `dt` so a slow frame does not jump). Both register with a component scope so `destroy()` stops them. GSAP/ScrollTrigger were not added: they would be the second runtime dependency and their licence terms would need review; the needs here are small.

## D-025 — story3d: chapters on one stage, stills under reduced motion (v0.5)
`form/story3d` mounts one `stage.js` renderer in a sticky frame inside a tall host. Camera orbit, distance, target height and the explode amount interpolate continuously along the chapter timeline. Lighting preset and material are discrete; they switch at the chapter midpoint (`round(t)`), and each lighting environment is cached once (`cacheEnv`) so scrubbing back and forth does not rebuild PMREM targets. Under reduced motion the component renders each chapter once on an offscreen stage (`snapshot()`), disposes that stage, and shows a static list of stills with their text, so there is no scroll-linked motion at all. A scroll container can mark itself with `data-fe-scroller`; the story then sizes itself to that container instead of the window (the lab and the composer preview are scrolling boxes). Text cards cross-fade; the product moves aside on wide frames (mirrored in RTL) and up on narrow ones so the text never covers it.

## D-026 — Composer: sections in the browser, export as a store-only zip (v0.5)
`composer.html` keeps the page as JSON (sections, per-language copy, params) in `localStorage` only; nothing is uploaded. "Export site" builds a standalone static folder: `index.html` with the site JSON embedded, the CSS, `src/composer/render.js`, and only the component modules reachable from it (static imports of the renderer, static and dynamic imports of components, so Three.js is included only when a 3D section exists) plus the Three.js licence and any referenced GLB. The zip writer (`src/composer/zip.js`) is ~60 lines: stored entries (no compression), CRC-32, UTF-8 names; checked against Python's `zipfile`. Compression was not worth a dependency for a 2–3 MB folder. The bundled template uses neutral sample copy that is labelled as sample on the page; it names no client and states no facts.

## D-027 — Performance numbers are synthetic and labelled so (v0.5)
`tools/perf/measure.py` measures load, long tasks and frame intervals in headless Chromium with SwiftShader (CPU WebGL) on the development box. These numbers are only for comparing versions on the same machine; they are not real-device or field data and must not be quoted as such. Quality auto-tuning is in story3d (auto tier: low on software GL, medium on touch/narrow screens, high otherwise, stepping down after sustained slow frames; slow frames include the gap between scrub frames, so GPU-bound devices count too) and was already in studio3d.

## D-028 — Composer undo/redo by whole-page snapshots (v0.6)
The composer's page is a small JSON document (a few KB), so history stores full snapshots instead of inverse operations: simpler and impossible to get out of sync with the editor. Changes within 400 ms collapse into one step (a burst of typing is one undo), at most 100 steps are kept, and the history lives in memory only (not saved). Undo/Redo buttons plus Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z or Ctrl+Y; inside a text field the browser's own text undo is left alone. Selecting a section is not an edit and is not recorded.

## D-029 — Share links carry the page in the URL fragment (v0.6)
"Copy share link" deflates the page JSON (`CompressionStream('deflate-raw')`), base64url-encodes it and puts it after `#s=`. The fragment is never sent to a server, so there is still no backend and nothing is uploaded; the demo template is about 3 KB of link. Opening a link loads that page for this visit, clears the fragment (so a reload keeps later edits), and keeps the visitor's previous saved page one Undo away. Decoding is defensive: unknown section types are dropped, colours must be `#rrggbb`, and string params that point at another host (`http(s):`, `//`, `data:`, `blob:`, `javascript:`) are removed, so a link cannot make the viewer's browser fetch a model from a third-party server. Copy is rendered as text, never HTML. Limits: very long pages give long links (a warning is shown above 8000 characters), and GLB files are not embedded.

## D-030 — Three more materials and two more lighting rigs (v0.6)
Added to `stage.js` (so studio3d, story3d and the composer all get them): `frosted` (rough transmission glass), `pearl` (white clearcoat over a faint iridescent film and sheen, like pearlescent paint) and `obsidian` (black gloss with a thin clearcoat); lighting `gallery` (bright round overhead softbox, wide front fill and two side strips: an even catalogue look) and `noir` (one hard strip, a cold blue back rim and a low warm kicker on a near-black shell). They are procedural like the v0.4 rigs (D-021): no HDRI files, no new dependency. A test checks that gallery renders clearly brighter than noir, so the presets differ in the image and are not just names. Considered and not done: screen-space reflections (no SSR pass in the vendored addons; adding one costs a second full scene pass, which software GL and phones cannot afford) and a reflective floor (same cost).

## D-031 — Turntable video export with MediaRecorder (v0.6)
"Export video" records one 360° turn of the current view (`videoSeconds`, default 6) with `canvas.captureStream(0)` + `MediaRecorder` (VP9 WebM, then VP8, then MP4, whichever the browser supports) at up to 30 fps and 8 Mbit/s. Each frame is pushed with `requestFrame()` after it is rendered, and the rotation follows elapsed wall-clock time, so the clip always lasts the requested length and makes exactly one turn; a slow GPU produces fewer frames (choppier), never a slow-motion clip. During recording the component's own render loop is paused, the final-render accumulation is off, and the buttons are disabled; the previous rotation and settings are restored afterwards. The button is hidden where `MediaRecorder` does not exist. Not done: frame-exact offline encoding (WebCodecs + a WebM muxer) — it would give smooth clips on slow machines but needs a muxer we would have to write or vendor. **Superseded in part by D-033**: MediaRecorder returned empty files, so WebCodecs with a small WebM writer is now the main path and MediaRecorder the fallback.

## D-032 — Specs and quote sections, a "Dark launch" template and a template picker (v0.6)
Two text-only section types: `specs` (a definition list from a JSON `rows` field, stacked to one column on phones) and `quote` (blockquote + caption). They mount no component, so they cost nothing to load and export only CSS. A second template, "Dark launch", uses them together with the v0.6 materials and lighting (obsidian under noir in the hero; pearl, frosted and gallery light in the story chapters). Like the demo template, every string is sample copy: spec values say "(example)", the table note says they are not measurements, and the quote is labelled a placeholder to be replaced by a real approved quote or removed (AGENTS.md: no placeholders presented as real). "Apply template" replaces the page with the picked template; because of D-028 that step can be undone. Adding a section type takes its sample copy from whichever template has it.

## D-033 — Video export renders frame by frame with WebCodecs and writes its own WebM (v0.6, replaces the recording path of D-031)
CI failed on v0.6 because `recordVideo()` returned a 0-byte file while the status said "Video saved". Measured in headless Chromium 151 on Windows: MediaRecorder drops frames that arrive while its encoder starts up and the data still in flight when `stop()` is called. In a fresh page, 1.5 s recordings of a plain WebGL canvas came back empty at about 50 fps and at about 3 fps (12 fps happened to work), while waiting 0.6 s before `stop()` recovered some data; the first short recordings of a 2D canvas were empty too. On software GL (2–5 fps) the studio3d recording kept nothing. The export now uses WebCodecs where it exists. Each frame is rendered at *i/n* of a turn, wrapped in a `VideoFrame` straight after drawing, and encoded as VP9 (else VP8). The encoder is flushed before the file is written, so the clip has exactly `seconds × fps` frames and a slow GPU only makes the export take longer. Frame *n* would repeat frame 0, so it is left out and the clip loops cleanly. `latencyMode: 'realtime'` selects the encoder's fast settings: on the development laptop (i7-1185G7), VP9 at 720×562 took 25 ms per frame against 103 ms in `'quality'` mode, at about the same file size, and dropped no frames even at 0.3 Mbit/s. `src/render/webm.js` (about 70 lines, no dependency) writes the file: EBML header, then a Segment with Info (duration), Tracks, Cues (one per cluster) and Clusters that start at key frames (every 2 s). Every size is known up front, so there are no unknown-size elements and no SeekHead. A Python reader in the tests checks the structure independently. Codecs need even sizes, so an odd canvas loses its last row or column; canvases over 2560 px are recorded at a lower pixel ratio. Resizes are deferred and orbit input is ignored while recording. Browsers without WebCodecs VP9/VP8 still use MediaRecorder in real time, now with a 0.5 s tail before `stop()`; an empty result is reported as "Video export failed", never as "Video saved". Not done: MP4/H.264 from the WebCodecs path (needs an MP4 muxer) and final-render (supersampled) frames in the video.

## D-034 — Share links and site export: the URL parser decides what is "this site" (v0.6 review)
A review of D-029 found that the pattern check on share-link params missed strings that browsers resolve to another host: `/\evil.example/x.glb` (backslash), a leading control character, and a tab inside `https:` (all verified in Chromium). A param string is now kept only if `new URL(value, location.href)` is http(s) on the page's own origin. Strings that are not URLs (colours, locales, enum values) resolve to same-site paths and stay. A link may expand to at most 1 MB of JSON: decompression streams and stops past that, so a link of a few KB cannot inflate to gigabytes and exhaust the tab's memory. The site export resolves a `modelSrc` against the site folder and ships it only if it lies inside that folder on the same origin, with the resolved path as its ZIP name. So `../` cannot write outside `studio-site/` ("zip slip") and `/\host` cannot make the export fetch from another server. Tests cover each case.

## D-035 — The product answer: accessible and fast by construction, with a quality check that produces evidence (v0.7)
Research (docs/research-v0.7.md) found a gap. Israeli businesses that serve the public must meet SI 5568 at level AA (WCAG 2.0 with national changes) and publish an accessibility statement. Class actions have been filed over a missing statement alone. Overlay widgets do not make a site compliant: the FTC fined accessiBe for claiming they do. The best-known builder check (Wix) uses WCAG 2.2, scans one language and does not check for a statement. So the composer gets a quality check (`src/composer/audit.js`) instead of an overlay. It runs on the rendered preview and the site JSON, and every result belongs to one of three kinds:
- **automated:** 3.1.1 language, 2.4.2 title, one h1 and heading order (1.3.1), 2.4.10 section headings as a requirement (the Israeli change), 1.1.1 text alternatives (a canvas inside a labelled `role="img"` counts), 4.1.2 names, 2.1.1 no positive tabindex, 2.4.4 generic link text, 1.4.3 contrast, 2.2.2 pause controls, 1.2.x media;
- **built into the engine:** skip link, visible focus, no flashing, reduced motion, readable accent colours, poster-first 3D, statement links;
- **manual:** ten checks no tool can make, with references.
Content checks sit alongside: sample copy left in, missing Hebrew text (both languages, unlike the one-language wizard), a CTA without a link. Contrast composites alpha over the effective background and measures an animating element by its still ancestor. The kinetic line is measured as one word; text over pictures or 3D views is counted and left to a person. The export adds `accessibility-report.html` in the page language. It holds the date, the version, the results and the manual list, plus an empty request log with the 60-day rule of regulation 35A(d) quoted as general information. The report, the panel and the docs all say it is not a certificate. Two bugs the check found on day one are fixed: the kinetic statement line was dark text on the dark theme (1.18:1) since v0.5, and the site accent never reached the components.

## D-036 — An accessibility-statement section (v0.7)
A text section, `access`, with the fields regulation 35E names: the adjustments made (a JSON list), known limitations, arrangements at the premises, a contact name, phone and email, a coordinator (required from 25 employees), how requests are handled, and the review date. It renders semantic HTML (h2, h3, lists). Phone and email become `tel:`/`mailto:` links kept left-to-right in Hebrew. A malformed email stays text, never a link. Both templates include it with placeholder contact details on purpose (example.com is reserved, RFC 2606). The check fails the statement until a real name, a working phone or email, a dated review and the owner's own text are in. Exported pages link to it from the header and footer ("a prominent place") and start with a skip link. The sample text says "we work to make this site accessible", not "this site complies": a statement of intent, because the engine cannot know the result of a manual review. "Fill the adjustments from the quality check" replaces the list with sentences that each stand for checks that passed. With the demo page fully passing that is six sentences, and a failing check drops its sentence. The statement then claims what was verified and nothing more.

## D-037 — Poster-first 3D heroes, deferred stories, and accent colours that stay readable (v0.7)
A canvas is not an LCP candidate, and loading Three.js, compiling shaders and building lighting up front delays what is measured. At export, the composer takes a still of each 3D hero from the live preview: WebP, else JPEG, at most 1600 px wide, as `assets/poster-<uid>`. The exported page shows it as an `<img fetchpriority="high">`, sized, with the hero heading as alt text, in a box of the 3D view's size (no layout shift). The 3D view starts only after the poster has loaded and been painted (two frames), the hero is near the viewport and the browser is idle. It then fades over the poster after its first frame. Starting as soon as the hero was visible was measured first. In one synthetic run (software GL, loaded machine) Three.js parsing held the poster's paint back to 5.5 s. Waiting for the paint brought it to 1.2 s, and 0.6 s in a later test run. Under reduced motion or Save-Data the poster stays, with a "View in 3D" button. If the 3D cannot start, the poster remains. A 3D story mounts when it comes within 1.5 screens and the browser is idle. Accent colours: the site sets `--accent` (components derive their accent from it, which is why the picked accent never reached them). It also sets `--cx-accent-text`, the accent moved towards black or white until it reaches 4.5:1 on the page, and `--fe-accent-ink`, near-black or white for text on accent surfaces (CTA button, pressed 3D tools). The type component gains `headingLevel` (0 = image, the default, so nothing else changes); the statement section uses level 2 for 2.4.10.

## D-038 — Publish-ready export: real HTML, search and sharing tags, business data, favicon, robots and sitemap (v0.8)
Exported pages used to be an empty `<main>` that a script filled in, under a head with only a title, and readers without JavaScript saw "JavaScript is required". A shared link had nothing to show. Meta's crawler, which builds link previews for Facebook, Instagram and Messenger, reads the title, description and image from the Open Graph tags of the page it fetches; its requirements put those tags within the page's first 1 MB (Meta for Developers, "Webmasters - Sharing", https://developers.facebook.com/docs/sharing/webmasters/, and "Meta Web Crawlers", https://developers.facebook.com/documentation/sharing/webmasters/web-crawlers). A reply on Meta's developer forum adds that it does not run JavaScript, so tags added by a script are not seen. WhatsApp's and LinkedIn's preview fetchers were not researched. The export now writes:
- **The page as HTML** in `index.html`. `renderStatic()` renders every section with no component: the 3D hero gets its poster, the statement line an `h2`, figures, keywords and story chapters become lists, and a linked CTA becomes a link. The page script replaces that copy with the interactive page in one task, so there is one h1 and one skip link, and the poster can paint before any script runs.
- **The head:**
  - the description, a canonical address, Open Graph and Twitter tags, and `og:locale`;
  - the hero poster as `og:image` with its size, only when the site address is known, because previews need absolute URLs;
  - a schema.org `LocalBusiness` from the contact section (name from the header brand; phone and email only when usable, never example.com);
  - an SVG favicon (accent colour, brand initial, text colour from `inkOn`) and `theme-color`.
- **Files:** `robots.txt`, and `sitemap.xml` when the site address is known.

The composer gains Page title (which could not be edited before), Description and Site address in the Site settings. Title and description are per page language. Share links keep the new fields; the address is accepted only as http(s), and is only written into the page, never fetched. The quality check adds the description (50–160 characters shows best), the site address, sample text in the description, and an engine item listing what the export writes. Not done: multi-page sites (each page would need its own static copy and sitemap entry) and `hreflang` (the Hebrew and English versions share one URL).

## D-039 — A contact section built for how Israeli customers get in touch (v0.8)
WhatsApp, phone, email, address and opening hours, as text with links. No form, because a form needs a backend (email delivery, storage, spam handling), which is an owner decision under AGENTS.md. The links:
- **WhatsApp:** `https://wa.me/<digits>`, with an optional first message as `?text=`. An Israeli local number (`050-1234567`, `04-…`) becomes the international form (`972…`) that wa.me needs. A leading `00` is dropped, and so is the trunk 0 in `+972 (0)50…`, a common way of writing Israeli numbers. WhatsApp's instructions are a full number in international format, leaving out "any zeroes, brackets, or dashes" (WhatsApp Help Center, "How to use click to chat", https://faq.whatsapp.com/5913398998672934).
- **Phone and email:** `tel:` and `mailto:`. In the phone link, `00…` becomes `+…` and `+972 (0)…` loses the 0, because a phone would dial it. Star numbers (`*1234`) are shown as text: iPhones do not dial a `tel:` link that contains `*` or `#` (Apple URL Scheme Reference, "Phone Links", archived page updated 2017-09-19, https://developer.apple.com/library/archive/featuredarticles/iPhoneURLScheme_Reference/PhoneLinks/PhoneLinks.html; not tried on a device).
- **Only the first number counts**, in both links. An extension ("ext. 3", "שלוחה 3") or a name after the number is left out instead of being dialled as more digits. Two numbers in one field give no link. The accessibility statement's phone link (D-036) now follows the same rules; before, it linked any six or more digits, including its own sample `000-0000000`.
- **Directions:** Google Maps (`/maps/search/?api=1&query=`) and Waze (`waze.com/ul?q=…&navigate=yes`). Both are documented link formats; nothing is embedded and nothing tracks the visitor.

Buttons are at least 48 px tall, numbers sit in `dir="ltr"` spans so they read correctly in Hebrew, and hours are a list. A value that cannot be a number or address (the zero-filled samples) is shown as text without a link. The quality check fails the section until one channel works, and warns about any entered value that does not. Numbers are typed once: the Hebrew page falls back to the English value of an empty field. The section's sample copy lives in `SECTION_SAMPLES` and is used when the section is added, so the templates and their section counts did not change.

## D-040 — Multi-page sites (v0.9)
A small-business site is rarely one page: it has About, Services and Contact pages, and many sites keep the accessibility statement on a page of its own, linked from every page. Until now everything had to go on one long page.

**The model.** The home page stays in `site.sections`, so a site saved by v0.8 or earlier opens as a one-page site and nothing about it changes. Other pages are `site.pages[]` (`uid`, `slug`, `name` and `description` per language, `sections`), up to 12 pages in all (`src/composer/pages.js`).
- **Shared header and footer.** Every page shows the home page's header and footer, so they are edited once. With two or more pages the header lists them: a `nav` of links at least 44 px tall, with `aria-current="page"` on the current one. Other pages cannot add a header or footer of their own.
- **One h1 per page.** A page without a 3D hero gets its name as its main heading, which is also where "Skip to content" lands.
- **Addresses.** Lower-case Latin letters, digits and hyphens (`about-us`), unique, and not a name the export uses for its own files (`index`, `accessibility-report`, `assets`…). A refused address leaves the page on its last good one, and the message suggests a usable form.
- **Page types.** About, Services, Contact, Accessibility statement and Blank, all with labelled sample copy, plus a new Text section (paragraphs). The accessibility page moves a statement that is already on the site into itself, so a site never has two. When the statement has its own page in the header's list, the header drops its separate statement link; the footer keeps it.

**The export.** One HTML file per page (`index.html`, `<slug>.html`), each with:
- its own title ("About us | Brand"), description, canonical address and `og:url`;
- the home page's poster as the preview image when the page has no 3D hero of its own;
- its own static copy.

The LocalBusiness data is written on the home page only, and the sitemap lists every page. The site address is normalised to a folder, so `…/site` and `…/index.html` both resolve page files correctly. A visitor's language choice carries over to the next page (sessionStorage: this tab only, nothing stored on a server).

**The composer.**
- **Pages panel:** pick, move, delete, and add by type.
- **Page settings:** name and description per language, and the address with its full published form shown.
- **Undo** covers page changes, including a statement that moved.
- **Links in the preview** no longer leave the composer: a page link opens that page here, an `#anchor` scrolls, and any other link says it opens in the exported site.

**The quality check covers every page.** It renders each page in turn (the one on screen first, then back to it) and merges the results:
- **Per-page checks** take the status of the worst page, and each finding names its page.
- **Site-wide checks** look at every page: the statement, contact details, translations, CTAs and the site address.
- **Go to section** opens the page the section is on.
- **The report** lists the pages checked.

Share links carry the pages, cleaned the same way as sections. Bad, reserved or duplicate addresses are dropped, and section uids stay unique across pages.

Not done:
- separate addresses per language and `hreflang`;
- a page with its own header or footer;
- sub-folders, and redirects after an address changes;
- addresses without `.html`, which depend on the host.

## D-041 — A contact form with no server (v0.10)
Most business sites need a form. A form usually needs a server: storage, email delivery, spam handling and security, all of which cost money and are the owner's decision (AGENTS.md). The new Contact form section (`form`) composes the message and hands it on.

**Where messages go.** This follows from which field the owner fills in:
- **A form service address:** the fields are sent with a POST (`FormData`, `Accept: application/json`), and the form reports success or failure. It must be `https`; an `http` or broken address is refused, never silently replaced by another channel. The engine chooses no service and pays for nothing; the owner picks one and approves where the data goes. A hidden field drops bots that fill it in. Real spam filtering is the service's job.
- **Otherwise a WhatsApp number:** the visitor's own WhatsApp opens on `wa.me/<number>?text=` with the whole message. The site stores nothing.
- **Otherwise an email address:** a `mailto:` link with a subject and the details, one per line.

**Without JavaScript the form still works.** The static copy is a GET to wa.me with the message as `text`, a normal POST to the service, or a `text/plain` mailto. The browser's own required-field check applies there; `novalidate` is set only when the script takes over validation.

**Accessibility.**
- Every field has a visible label, with "(required)" or "(optional)" in words.
- Fields are 48 px tall and use `autocomplete` (name, tel, email); numbers and emails are left-to-right.
- On a failed send, a summary (`role="alert"`) takes focus and lists each problem as a link to its field. Each field gets `aria-invalid` and its own message through `aria-describedby`.
- Errors are shown with text and a symbol, not colour alone, and a corrected field loses its error while the visitor types.
- Status messages ("Sending…", "sent", "not sent") are in a polite live region.

**Privacy.** Section 11 of the Privacy Protection Law, 1981, as amended by Amendment 13 (in force since 14 August 2025), says a request for personal data must come with a notice stating:
1. whether giving the data is a legal duty or voluntary, and what happens if the person refuses;
2. the purpose;
3. the controller's name and contact details;
4. to whom the data is passed, and why;
5. the rights of access (section 13) and correction (section 14).

The notice belongs where the data is collected, next to the form. Sources, all secondary:
- Schwebel Law, "Privacy Policy for a Website or App after Amendment 13" (2026), which quotes the section: https://schwebel-law.com/en/writing/privacy-policy-cookies-israel
- Barnea, "Amendment 13 to the Israeli Privacy Protection Law is Here!" (13 August 2025): https://barlaw.co.il/practice_areas/regulation/privacy-law/client_updates/amendment-13-to-the-israeli-privacy-protection-law-is-here-are-you-ready/
- The Privacy Protection Authority's position on the duty to notify (18 July 2022, before the amendment): https://www.gov.il/BlobFolder/news/duty_to_notify/he/notify_privacy_DOC.pdf.pdf

Check the official text and ask a lawyer before relying on any of this.
- **The form:** it shows the notice next to the button, with an optional link to a full privacy policy.
- **The sample notice:** it names every item, uses `[placeholders]` and stays labelled as a sample.
- **The quality check:**
  - it fails a form whose notice is missing, still the sample, or still has placeholders;
  - it fails a form that cannot send;
  - it says where messages go ("Messages go to: WhatsApp 9725…, forms.example.com"), so a destination changed by a shared link is visible before export;
  - a manual item asks for a test message through each form.

**Not done:**
- storing submissions, and spam filtering beyond the hidden field;
- file uploads and custom fields;
- marketing consent: the form is for inquiries, and sending advertising needs separate consent under other rules, which were not researched.

## D-042 — A 3D product configurator (v0.11)
A shop that sells a product in several finishes wants customers to see them, and then to ask about the one they like. The new section (`configurator`) is the 3D view plus a choice of finishes.

**The choice.** A real radio group:
- a `fieldset` with a `legend`;
- each option is a `label` with a colour swatch and its name, so colour is never the only cue;
- the chosen option has a thicker border and bold text;
- arrow keys move through the options, as in any radio group.

**What a choice does:**
- **The 3D view:** it changes through the new `setLook({material, color})` on the studio3d handle. Three.js changes the material; the lightweight renderer is remounted with the new values.
- **The description:** the view's text description changes, and a polite live line announces "Selected: …".
- **WhatsApp:** with a number, an optional "Ask about this one" link carries the product and the chosen finish.

**Options.** Up to 8, each with a name and a colour (`#rgb` or `#rrggbb`) and/or a material preset; anything else is dropped (`configOptions()` in `sections.js`). The materials list is kept next to the section types so that pages without 3D do not load the component, and a test checks that it matches the component's own list.

**The exported page.**
- **Loading:** the 3D view mounts when the section comes near the screen, like the 3D story.
- **Without JavaScript:** the options, the first choice and the WhatsApp link are in the HTML.

**In the composer.** An edit to the options, the product, the question or the message renders the section again. An edit to the heading or text does not, so the 3D view is not restarted while someone types.

Not done: different shapes or models per option, prices, sizes, AR, and saving or sharing a configuration.

## D-043 — A local business template, and links to the site's own pages (v0.11)
**The template.** "Local business (5 pages, Hebrew first)" is for delivery, installation and repair businesses.
- **Language and look:** Hebrew is the page language, with a light theme.
- **Home:** a 3D hero, three reasons to call, and a button to the contact page.
- **Services:** the services, plus a text section for the service area and hours.
- **About** and **Accessibility** (the statement on a page of its own).
- **Contact:** contact details and the contact form.
- **Copy:** every string is labelled sample copy; the template describes no real business.

**Links to pages.** A call-to-action button can now link to a page of the site (`contact.html`, `contact.html#form`). Before, the link check accepted only full addresses, paths and `#anchors`, so a bare page file did nothing. The quality check warns about a button that links to a page the site does not have.

**Buttons in the composer.** A button in the preview no longer navigates the composer away. A link to a page of the site opens that page in the composer, an `#anchor` scrolls, and other links are reported.

**Dabach Gas.** `docs/clients/dabach-gas-intake.md` lists what to collect from the client.

## D-044 — Three visual styles, with self-hosted Hebrew and Latin fonts (v0.12)
Every site looked the same: one grotesk, monospace details, dark first. Hebrew text fell back to system fonts (Arial on Windows). AGENTS.md asks for materially different visual directions for the owner to choose from, so a site now has a **style** (`site.style`, `src/composer/styles.js`):
- **Studio** (the default and the original look): grotesk headlines, monospace details, dark first.
- **Magazine** (`editorial`): serif headlines in Frank Ruhl Libre and text in Assistant; paper tones and hairline rules instead of cards; a thin line before small titles; large quotation marks; more space between sections.
- **Friendly** (`friendly`): Rubik throughout, a warm light background, alternate sections on a soft surface, rounded cards with shadows, numbers in accent circles, a pill behind small titles, and buttons and fields 52 px tall.

**How it works.** The styles are design tokens on `.cx-site`: fonts, heading weight, line height and letter spacing, corner radii, section spacing and colours. `[data-style]` blocks in `site.css` change them; the studio look's values did not change. Theme (dark or light) and accent still apply. The accent's text colours are worked out against the style's own background, and the export uses the same background for its colours and the browser bar (`theme-color`). Components keep their own stylesheet; the few that name a font (the kinetic line, the 3D story text, figures, the marquee) are overridden per style in `site.css`.

**Fonts.**
- **Source:** the three fonts come from the google/fonts repository, each under the SIL Open Font License 1.1.
- **Built by `tools/fonts.py`:** it keeps Hebrew, Latin, punctuation and the shekel sign, writes variable WOFF2 files to `vendor/fonts/` with each licence next to its font, and records the source URL and git blob of every file in `SOURCES.md`. Sizes: Frank Ruhl Libre 63 KB, Assistant 25 KB, Rubik 43 KB.
- **Self-hosted:** no request goes to another server. A browser fetches a font only when the style uses it, and the export ships only that style's fonts and licences. The headline font is preloaded so the first heading does not change font after the first paint.
- **The quality check** says so, as an engine item.

**Contrast.** Secondary text is a little stronger in the two new styles (68% and 72% ink instead of 62%). By calculation, the friendly style's light background would otherwise give 4.4:1, under 4.5:1. The test runs the quality check's contrast measurement in every style, dark and light.

**Found while comparing the styles in screenshots, and fixed:**
- **Studio tools on visitors' screens.** The 3D hero and the configurator showed the studio's "Final render", "Export PNG" and "Export video" buttons to the site's visitors. studio3d gains `tools` (default on, as before). Site sections turn it off, keeping only the pause button that moving content needs.
- **Hebrew letter spacing.** Small titles, numbers, the brand and the note were letter-spaced. That suits Latin capitals, not Hebrew, so Hebrew pages now set almost no tracking.
- **The composer's styles reaching the preview.** The composer's own `nav a` rule (monospace, capitals, letter spacing) reached the site's page list in the preview, so the preview did not match the export. The page list now sets its own type.

Not done: a fourth style, per-section style choices, custom fonts uploaded by the owner, and a style editor.

## D-045 — Sections rise into view on exported pages (v0.12)
Static sections appeared all at once, which felt flat next to the 3D work. On an exported page, sections that start below the first screen now fade in and rise into place once as they come into view (a 16–24 px rise; the magazine style only fades).

They never hide anything that matters:
- **Not affected:** anything on the first screen, the header, the 3D hero, the page heading and the 3D story (which has its own scroll choreography).
- **Reduced motion:** nothing is hidden or moved when the device asks for reduced motion.
- **Without JavaScript or in print:** the static copy has no reveal, and print shows everything.
- **The composer preview** does not use it, so nothing is hidden while editing.

The quality check lists it as an engine item.

## D-046 — Business details typed once (v0.13)
Building a site for a local business meant typing the same phone number into the contact section, the form, the accessibility statement and the header, and a site with four copies of a number is a site where one of them is wrong. `site.business` now holds:
- the name, address and opening hours, per language;
- the phone, WhatsApp number and email, once for every language.

A section takes a detail when its own field is empty (`BUSINESS_FIELDS` and `copyOf(sec, lang, business)` in `render.js`):
- the header's brand;
- the contact section's WhatsApp, phone, email, address and hours;
- the form's WhatsApp and email;
- the statement's phone and email;
- the configurator's WhatsApp.

A value typed in the section always wins. The fallback also feeds the quality check and the export, including the LocalBusiness data, which the home page now gets from the business details even without a contact section.

**In the composer.**
- **A Business details block** sits under the site settings. A change re-renders only the sections that show business details, the shared header included.
- **Section fields** covered by the business details show the value they would take, and say "Empty = from the business details".
- **New sections and pages** leave those fields empty when the site has the detail, so the details flow in instead of sample values.

**Elsewhere.**
- **Share links** carry the details as short strings. They become links only through the same checks as before (`waNumber`, `telDigits`, `EMAIL_RE`).
- **The local business template** keeps its sample contact values in its business details, still labelled, and its sections leave those fields empty.

## D-047 — Lists edited in forms, and the editor in Hebrew (v0.13)
Feature items, specification rows, figures, marquee items, configurator options and the statement's adjustments were edited as JSON. That suits a developer, not a business owner. Each such field is now a list:
- **Each item** is a small form: title and text, label and value, number with its text before and after, name with a colour and a finish.
- **Changing the list:** add, move up and down, and remove. After each change, focus goes back to the matching control, and the change is announced.
- **Typing** changes the item in place, so the cursor never jumps.
- **On the Hebrew page,** an empty list says that the English items are shown, and offers to copy them for translation.
- **JSON** stays available under "Advanced: edit as JSON", and the forms show the result when it is closed. The 3D story's chapters (cameras, lights, easing) stay JSON.

Every editing field now has a Hebrew label (`FIELD_HE` in `sections.js`), shown when the composer is in Hebrew. The undo shortcut now leaves typing in phone, email, address and number fields to the browser's own undo; before, only plain text fields did.

## D-048 — A new-site dialog (v0.13)
"New site…" at the top of the composer opens a native modal `<dialog>`: focus stays inside, Esc closes it, and focus returns to the button. It asks for:
- the kind of site (local business, product page, launch);
- a style (the local business comes with the friendly style);
- the page language (Hebrew first);
- optionally, the business details.

"Create the site" loads the template with these. Any field the dialog filled is taken from the business details everywhere, so the business's own phone replaces the template's sample in every section. The business name also becomes the page title. Undo brings back the site that was being edited. The site will be built from this template once the material arrives. Until then nothing describes the business, because every detail has to come from the client and be checked.

## D-049 — Photos: resized in the browser, kept on the device, exported with the site (v0.14)
A real business site needs real photos: the team, the trucks, the work. Until now a page could only show 3D views and text. Two section types use photos:
- **Image:** heading and text, the photo, its description and a caption. The photo sits wide under the text or beside it, before or after.
- **Gallery:** a heading and up to 12 photos, each with its description and caption, edited as a list (D-047).

**How a photo is handled.**
- **Choosing it:** the browser's own file input (keyboard and screen readers know it). It is visually hidden behind a label styled as a button, in the composer's language ("Choose an image…", "Replace the image…"), because the input's own text ("No file chosen") would contradict the thumbnail. Its description gives the file name and size.
- **Resizing:** in the browser, to at most 1600 px wide and 2400 px tall, encoded as WebP (JPEG on a white background where the browser cannot encode WebP). A 2400 × 1600 photo becomes 1600 × 1067. A photo wider than 800 px also gets a copy exactly 800 px wide for phones, so its `srcset` width is true; a narrower one ships once.
- **Refusals, each with its own message:** a file over 40 MB, a file the browser cannot read as an image (a JPEG, PNG or WebP is suggested, which covers iPhone HEIC photos in browsers that cannot read them), and a store that fails (private browsing, no space).
- **Storage:** both files stay in IndexedDB on this device (`images.js`), so nothing is uploaded and localStorage's few megabytes are not used up. The site stores only a reference, `{id, w, h, ext}`.
- **Checking:** the id and extension become file names (`assets/<id>.<ext>`, `assets/<id>-800.<ext>`), so `imageref.js` checks them before use; a shared link cannot point a page at another path.
- **Undo:** stored images are not deleted when a section is removed, so Undo can bring them back.

**On the page.** Every photo has `width` and `height`, so nothing moves while it loads. It also has `srcset` with both sizes and a `sizes` hint, and `loading="lazy"`. In the composer the stored files are shown through object URLs. The static copy keeps the addresses in `data-static-*` until the export renames them, so building it requests no file that exists only in the export.

**Accessibility.**
- **A description is required:** the quality check's text-alternative item fails a photo without one.
- **An empty image section** is reported, because it shows nothing on the published page.
- **The Hebrew page** uses the English photo until it gets its own, but needs its own description: an image or a layout is not counted as missing Hebrew; text is.

**Shared links** carry the references, not the files. On another device the composer shows "This image is not on this device", and the check fails the site until the photos are chosen again. The export leaves out a missing photo together with its reference, so the page requests no missing file. It takes each photo's size and type from the stored file, not from the reference, so a link that states another size cannot make a page list a file that was not shipped.

**The store is the browser's.** Clearing the browser's data for the composer deletes the stored photos, so the owner keeps the originals.

Not done:
- **Cropping and focal points:** the gallery crops to 4:3 with `object-fit`. A focal point came in v0.20 (D-061).
- **A photo instead of the 3D hero.** Done in v0.15 (D-051).
- **Moving photos to another device:** the site JSON and share links carry no images; a future step could put them in the ZIP of a saved project. Done in v0.16: project files (D-054).
- **Removing stored images that no site uses any more.** Done in v0.20 (D-062).

## D-050 — The phone preview shows the phone layout (v0.14)
The composer's "Mobile" button narrows the preview to a 390 px frame, but the window stays wide. The site's wide-screen rules (`@media (min-width:860px)`) and its type sizes (`clamp(…, 6vw, …)`) follow the window, so the frame showed the desktop layout squeezed into a phone. Screenshots of the photo sections found it: a photo shrank to a thumbnail beside its heading, the gallery kept three columns, and headings were about twice their size on a phone. Features, the call to action, the configurator and the 3D story had the same problem.

**How the frame gets the phone layout.**
- **Wide-screen rules:** the frame carries `data-narrow`. Every wide-screen rule ends in `:where(:not([data-narrow] *))`, so it skips what is inside the frame, and `:where` adds no specificity.
- **Phone-only rules** (`max-width`) are repeated for `[data-narrow]`.
- **Type sizes:** sizes that grow with the window read the width through `--fe-vw`, which is `1vw` unless set. The frame sets it to 3.9 px, the width unit of a 390 px phone.
- **Exported pages** never carry `data-narrow` and never set `--fe-vw`, so they compute exactly what they did before.

Container queries were considered: the site would follow its own width everywhere. They were not used, because the Desktop preview is often narrower than 860 px (for example in a 1280 px window), and it would then show the phone layout.

**A fix found on the way.** The device buttons were found with `[data-device]`, which also matched the preview frame. A click anywhere in the preview set `aria-pressed` on the frame, and both buttons showed as not pressed. Now only the two buttons are wired.

**Still approximate.** Heights that follow the window (`70vh` for the 3D hero) use the window's height, not a phone's.

## D-051 — The opening with a photo, and a switch between 3D and photo (v0.15)
A local business often has no product to turn in 3D; its strongest picture is the work, the team or the vehicles. A new section type, `heroimage` ("Hero with photo" / "פתיח עם תמונה"), is the same opening with a photo instead of the 3D view:
- the heading is the page's h1;
- the photo is beside the text (`split`) or across the section (`cover`);
- an optional button links to a page, a phone (`tel:`) or an address, through the same link rule as the call to action (`LINK_RE`).

**The switch.**
- **In the editor:** a 3D opening offers "Use a photo instead", and a photo opening offers "Use the 3D view instead". The words (eyebrow, heading, text) stay. The other kind's settings stay in the section, so switching back restores them: the 3D parameters, or the chosen photo.
- **In the new-site dialog:** it asks what goes at the top of the home page, a 3D view (ready at once) or a photo (chosen next).

**Speed.**
- **The photo comes first:** it is the page's largest image, so it is fetched with `fetchpriority="high"` and never lazily; other photos stay lazy (D-049).
- **No 3D code without 3D:** a site whose opening is a photo and has no other 3D section ships no 3D code, because the export only collects the components its sections use.
- **Link previews:** the photo is the page's preview image (`og:image`) and the business's image for search engines, as a 3D opening's poster is.

**Readable over any photo.** On `cover`, the words sit on a panel of 62% black, and every text colour inside it is white.
- **The worst case still passes:** over a white photo, the panel behind the text is about #616161, and white on it is about 6.2:1, above the 4.5:1 that small text needs. So the automatic contrast result, which composites the panel over the section's colour, also holds over any photo.
- **The friendly style's eyebrow pill:** it is lighter, and over a white photo it would bring its small text to about 4.3:1. On the panel it becomes an outline instead.

Not done: choosing the photo's focal point for `cover` (it is centred; done in v0.20, D-061), and a video opening.

## D-052 — Notes, replies and status marks for review (v0.15)
Building a site for a client is a conversation: "replace this photo", "confirm the prices", "waiting for the owner". Until now that lived in WhatsApp and memory. Each section can now carry review data, `sec.review = {mark?, notes[]}`:
- **A status mark:** "In progress", "To review", "Waiting for the client" or "Ready". Each has a sign (✎ ⚑ ⌛ ✓), but the words carry the meaning, so it is never colour or sign alone.
- **Notes:** author, time and text. Each note can have replies, be marked resolved or reopened, and be deleted (Undo brings it back).

**Where it shows.**
- **"Notes and status" in the editor:** a disclosure at the top, open when the section has open notes. Ctrl+Enter adds a note or a reply, and Escape closes a reply. Resolved notes are behind "Show resolved notes (n)". The author's name is kept in this browser only (`localStorage`, not in the site).
- **The section list:** the mark and the open-note count are words inside the section's button, so they are in its accessible name.
- **The preview:** a small tag at the top of the section. It is drawn by CSS with empty alternative text (`content: attr(...) / ""`), because the list already says the same in words.
- **"Notes and status" in the panel:** every open note and every section not marked ready, page by page, with "Go to section", which opens the notes. Before anything is used, it explains how to start.
- **The quality check:**
  - open notes and sections not marked ready are warnings, with "Go to section";
  - the check adds these items only on a site that uses notes or marks.

**What it never does.**
- **It is never published:** review data is stripped from every exported page, from the exported `site.json`, and from the accessibility report in the ZIP.
- **It never changes the page:** editing notes saves, then updates the list, the tag and the open-notes list, without rendering the section again.

**Share links carry it**, so a client can open the link, reply and send a link back. `cleanReview()` checks it on the way in:
- **Marks:** only known values.
- **Notes:** at most 50 per section and 50 replies per note.
- **Text:** at most 2,000 characters per text and 60 per name; empty notes are dropped.
- **Other fields:** times are numbers, and ids are checked or replaced.

Notes are shown as text, never as markup.

**Not done:**
- **Merging:** a link sent back replaces the site; changes made in the meantime are not merged. *Done in v0.22 (D-065):* the client page sends back only what the client wrote, and the composer adds it to the site as it is now.
- **Notification:** there are no accounts and no server, so nobody is notified.
- **Pinning:** notes are not attached to a spot inside a section.

## D-053 — A workflow for the keyboard, and for not losing work (v0.15)
- **Saving says so.** A line under Undo says "Saved in this browser · hh:mm:ss".
  - **Before:** a refused save (private browsing, no space) failed silently, and a reload lost the work.
  - **Now:** a refused save becomes an alert that asks for a `site.json` download, and stays until a save succeeds ("Saved again").
- **Duplicate.** Each section has a duplicate button (⧉). The copy comes right after the original, with the same content but without its notes, and it is selected and focused. A site has one header and one footer (D-040), so those two cannot be duplicated.
- **The keyboard in the section list:**
  - **↑ ↓, Home and End** go between sections;
  - **Alt+↑ ↓** moves the section, and the focus stays on it;
  - **Shift+Alt+↓** duplicates it (as editors copy a line down);
  - **Delete** removes it and says that Undo brings it back.

  The keys are in `aria-keyshortcuts` and in a hint under the list.
- **Shortcuts list.** "Shortcuts" at the top of the panel, or "?" outside a text field, opens a dialog listing every shortcut. Escape closes it and focus returns. Inside a text field, "?" is just typed.
- **Quick links.** A row of links at the top of the panel goes to each area: site, business, pages, sections, editing, notes, check and export. The target takes the focus, so the keyboard carries on from there.

Considered and left out:
- **Ctrl+D for duplicate:** browsers use it for bookmarks.
- **Backspace for remove:** too easy to press by mistake on a Mac.
- **Collapsing panel blocks:** the quick links reach every area without hiding anything.

## D-054 — Project files: the whole site, with its photos, in one file (v0.16)
Until now the work lived only in the browser: the site in `localStorage`, the photos in IndexedDB (D-049). Clearing the browser's data, a new computer or a colleague meant starting again. A share link carries no photos, "Download site.json" could not be opened again, and D-049 left moving photos to another device undone.

**The file.** "Save project file" (or Ctrl+S) downloads one ZIP named after the site and the time, for example `North Star Gas - project 2026-12-17-1520.zip`:
- **`form-project.json`:** `{format: 'form-project', version: 1, app, saved, site, images[]}`. The site is the working copy, notes and status marks included.
- **`assets/`:** every photo the site uses, full size and the phone copy, under the names an export gives them.
- **`README.txt`:** what the file is and how to open it, in English and Hebrew.

The ZIP is stored, not compressed: photos are compressed already, and it opens in Explorer, Finder and unzip. Photos that are not on this device (they came in a share link) cannot go in; the message counts them.

**Opening.** "Open project…", or a file dropped on the composer, takes:
- **a project file,** also after Explorer or Finder zipped it again (compressed, inside one folder, with Mac extras);
- **an exported site** (`site.json` and `assets/`), so a site that exists only as its export can be edited again. It has no notes, since exports never do;
- **a `site.json` alone** (from "Download site.json"), without photos.

Before anything changes, a dialog says what the file holds: the site's name, pages, sections, the photos in the file, the photos the site uses that the file lacks, open notes, and when and by which version it was saved. Open replaces the site, and Undo brings the old one back until the page is reloaded. Focus starts on Open and returns to "Open project…" afterwards.

**Not losing work.**
- **A line under the project buttons:** "This site is only in this browser" until a project file is saved. Then it says "Project file saved · 15:20", and adds "changed since" after an edit. It compares a signature of the site's JSON, kept in `localStorage` (`studio-composer:file`).
- **The same line says what went wrong,** beside the buttons that were used: a file that could not be opened and why, a save that failed, or how many photos could not be read or were not in the file. It stays until the site changes or another file is picked. The status line at the end of the panel says it too, and is the one screen readers announce; the line itself is the description of the open and save buttons, so it is read on them.
- **Opening over unsaved work:** the dialog warns, with "Save it first" focused, which saves a project file without leaving the dialog. The untouched demo of a new browser is not work, so it gets no warning.
- **The save warning (D-053)** now asks for a project file (Ctrl+S). It used to ask for `site.json`, which had no photos and could not be opened again.

**Checks on the way in.** A file is untrusted, as a share link is.
- **Sizes:** the file at most 300 MB, its JSON at most 8 MB, each photo at most 40 MB.
- **The ZIP reader (`readZip()` in `zip.js`):**
  - it reads the central directory and stored or deflated entries, and checks the CRC-32 of every entry it reads;
  - encrypted, split and ZIP64 archives are refused;
  - a deflated entry inflates only to its stated size, so a small file cannot expand to gigabytes;
  - the file is read in slices, and a photo is read only after Open.
- **The site:** `validateSite()`, the share link's rules (types, lengths, known sections, no links to other hosts). The one difference is that a page may have 200 sections instead of 40, so a long page is not cut.
- **Photos (`importImage()`):**
  - only the photos the site uses, found by their export names, are read;
  - each must be WebP or JPEG by its first bytes, and must decode fully;
  - one larger than 1600 × 2400 is resized like a new photo;
  - a valid photo is kept byte for byte, so it loses nothing each time it travels, and a missing or wrong phone copy is made again;
  - the reference takes the decoded size, not what the file says.
- **Ids:** a photo keeps its id, so opening the same file twice stores nothing twice. A different photo already stored under that id is never replaced; the opened one gets a new id.
- **Nothing is run:** no entry is written anywhere by its name, and words are shown as text.

**Drag and drop.** A project file dropped anywhere opens the same dialog, with an overlay while it is dragged. Any other file goes to a part of the page that takes it (a 3D view that takes a model). If none does, the composer keeps the browser from leaving to show the file, and says what can be dropped.

Considered and left out:
- **Saving back to the same file** (the File System Access API): it is Chrome-only, and its permission prompts cannot be tested here. Each save is a new download.
- **Merging** a file into the open site: opening replaces it, as a share link does (D-052).
- **Removing stored photos that no site uses** (D-049) is still not done. Done in v0.20 (D-062).

## D-055 — Letter shortcuts follow the key, whatever the keyboard layout (v0.16)
With a Hebrew layout, Ctrl+Z reports the key "ז". The composer compared `e.key` with "z", so Undo did nothing for someone typing in Hebrew, and the new Ctrl+S would have fallen through to the browser's own "Save page". `keyIs()` accepts the letter, or, when the key is not a Latin letter, the physical key (`KeyZ`). A Latin layout such as Dvorak keeps its own letters. Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y and Ctrl+S use it. The list keys (arrows, Home, End, Delete) never depended on the layout.

Tested with key events that carry the Hebrew letters and the physical keys, not on a real Hebrew keyboard.

## D-056 — Motion: a level for the site, an entrance for each section (v0.17)
Until now the exported page had one motion: sections below the first screen rose into place (D-045). It could not be turned off or made livelier, every section moved the same way, and the composer never showed it, since its preview does not scroll like the page.

**The site's motion** (`site.motion`, in the Site block):
- **Off:** nothing moves as the page scrolls, and nothing lifts under the pointer; hover and press change colour only. The parts that move by themselves (the ticker, the figures, the kinetic line, the 3D turntable) keep their own settings and pause buttons.
- **Subtle** (the default, and the level of a site saved before v0.17): sections enter once as they come into view, piece by piece; cards lift 3 px and contact buttons 2 px under the pointer.
- **Lively:** longer distances, photos uncover from the reading side, pieces further apart in time, cards lift 6 px, gallery photos grow 5% under the pointer, and the photo section's and the opening's photos drift slowly while in view.

**Each section's entrance** (`sec.look.enter`, in the section's "Look and motion" group):
- **Automatic** (the default) follows the site's level and the kind of section: text, quotes and the statement fade (rise, when lively); features, figures, contact and forms rise; photos, galleries and before/after rise (uncover, when lively); the call to action grows into place. The choice names what it plays now, for example "Automatic (Rise)".
- Or one chosen entrance: **none, fade, rise, zoom** (grow into place), **slide** (from the side the reading starts: right in Hebrew, left in English) or **uncover** (a wipe from the same side).
- **Piece by piece:** the heading block first, then each card of a grid, each photo of a gallery, or the text and then the photo of a split.

**Timings** (per style, as tokens in `site.css`):

| | Studio | Magazine | Friendly |
|---|---|---|---|
| Duration | 0.7 s | 0.9 s | 0.65 s |
| Easing | `cubic-bezier(.2,.7,.2,1)`, fast out | `cubic-bezier(.25,.6,.3,1)`, gentle | `cubic-bezier(.34,1.4,.64,1)`, a slight overshoot |
| Rise, subtle / lively | 24 / 40 px | 0 / 16 px (the magazine fades) | 16 / 28 px |

Pieces start 60 ms after each other (90 ms when lively), at most six steps, so the last piece of a section starts within 0.36 s (0.54 s when lively) and an entrance ends within 1.8 s. After 2.2 s the entrance's transitions are removed, so hover effects respond without its delays.

**Triggers and rules** (D-045's, kept, and new ones):
- An entrance runs once, when the section reaches 8% of the window's height above its bottom edge.
- Nothing on the first screen waits; neither do the header, the openings, the page heading or the 3D story (which choreographs its own scroll).
- **The page settles:** components load and fonts arrive after the page is built, which can push a section that was on the first screen below it. In the first 4 seconds, while the visitor has not scrolled, such a section waits too. It is out of sight then, so nothing flickers, and nothing already seen is hidden. Found while making the v0.17 screenshots: since v0.12, a section after the figures or the before/after could appear without its entrance.
- **Never hidden:** with reduced motion, without JavaScript, or in print.
- **Keyboard first:** when focus reaches a section that has not entered yet (Tab to a link, button or field inside it, or the skip link), it is shown at once, without moving.
- **Drift** is CSS only (`animation-timeline: view()`), in browsers that support scroll-driven animations; elsewhere photos stay still. It moves a photo at most 3% of its height inside its frame, never with reduced motion.
- **Hover lifts** use the `translate` and `scale` properties, so they never fight an entrance's `transform`, and run only on devices that hover and never with reduced motion. Only links and buttons lift, never the contact line shown as plain text.

**In the composer:** the preview never moves while you edit.
- Choosing an entrance, or "▶ Play the entrance", plays it on that section; "▶ Motion" above the preview plays the sections in view. They use the exported page's own rules and CSS, and leave the preview as it was.
- When the device or the composer's "Reduce motion" asks for less motion, nothing plays, and the message says that visitors who ask for it see no motion either. With the site's motion off, it says that instead. The reason is written beside the buttons, not only in the status line at the end of the panel: under "▶ Play the entrance" before it is pressed (the button is described by it), and under the preview bar for a few seconds after "▶ Motion".
- Look changes apply in place: nothing is rebuilt, and no 3D view restarts.

**Considered and left out:**
- **Splitting headings into words or letters:** screen readers may read them one by one. A heading enters as a whole.
- **Scroll-linked motion in JavaScript:** a scroll listener on every page costs battery on phones; the drift is CSS, and only where the browser runs it.
- **Entrances in the composer while editing:** they would move under the pointer. The preview plays them only on request.

## D-057 — Look options for each section (v0.17)
A page of sections in one background and one spacing reads as a list. Each section now has, in the same "Look and motion" group, the choices that suit its kind:
- **Background:** automatic, page, tinted (a step from the page), accent or inverted (a light band on a dark page, a dark band on a light one). Not offered on the openings and the 3D sections, whose views take their colours from the page.
- **Spacing:** automatic, compact (0.6 of the section's own padding) or roomy (1.45). Not offered on the header or the 3D story.
- **Alignment:** automatic, start or centre, on text, quotes, the statement, features, figures, galleries, before/after, the call to action and the footer. Centring applies to the heading block and short texts, never to cards, lists, forms or the accessibility statement.

**Keeping the text readable:**
- A band redefines the page's colours inside it, so text, lines, cards and the accent as text follow it.
- **Accent band:** the accent is moved until text on it reaches 4.5:1 (`bandVars()`), and the accent inside it becomes the band's text colour, so a button on it is dark with the accent's colour as text.
- **Inverted band:** the other theme's colours of the same style, and the other theme for the components inside it; the accent as text is worked out against that background.
- **Components** in a band (the figures, the ticker) take the band's colours; a form's error borders turn dark red on a light band, light red on a dark one, and the band's text colour on an accent band. Each error is also written out next to its field.
- **The quality check** measures text contrast on every band as it does on the page. It also warns when a centred block runs longer than 200 characters (about three lines on a computer, five on a phone): centred lines each start in a different place, which makes a long text harder to read, especially with dyslexia or low vision.

They are attributes on the section (`data-bg`, `data-space`, `data-align`), so the page without JavaScript shows them too, and only choices that differ from automatic are stored.

**Found while testing:** the site-wide quality check walked only the first page's checks, so a check that runs only where it applies (an empty photo since v0.14, a long centred text now) was dropped when the page on screen did not have it. The merged result now keeps every check that any page ran.

**Considered and left out:** a free colour per section (the accent and the two derived surfaces keep pages coherent and readable), and background photos behind text (contrast cannot be guaranteed over a photo).

## D-058 - Motion without GSAP; Remotion later, as a separate tool (v0.18)
The owner asked for GSAP animations, and for Remotion to make promotional videos of a finished site.

**GSAP: not used.** GSAP is free since Webflow's support, plugins included, under the Standard "No Charge" GSAP License (effective 30 April 2025, last modified 30 May 2025, read on 19 Dec 2026 at https://gsap.com/standard-license/). The licence's "Prohibited Uses" are "any implementation and/or use of GSAP Products in tools that allow users to build visual animations without code that encourages, induces, or materially assists in creating a solution that competes with Webflow's visual animation building capabilities". The composer is such a tool: its users choose and preview animations without code. GSAP inside the pages it exports would be that use.
- On 19 Dec 2026 the owner chose to build the motion ourselves. The engine is CSS (transitions, scroll-driven animations, view transitions) with a few functions of our own JavaScript (D-059). No GSAP code is copied, and none of its plugins (SplitText, ScrollTrigger, DrawSVG) is reproduced from its source.
- The licence's FAQ invites asking Webflow when unsure. We did not ask, since nothing depends on the answer now.

**Remotion: later, as a separate tool.** Its Free License covers "individuals and companies of up to 3 people", with all features and unlimited commercial use (read on 19 Dec 2026 at https://www.remotion.dev/docs/license/pricing.md). From Remotion 5.0, contractors, freelancers and founders count toward that number, and 4 or more need a Company License (https://www.remotion.dev/docs/license/5-0-changes.md).
- The owner confirmed that the studio is up to 3 people.
- It will be a Node tool beside the site, not part of the no-build composer or the exported pages, added in a version of its own; its licence is checked again then.

## D-059 - Motion graphics without libraries (v0.18)
v0.17 gave each section an entrance. v0.18 adds headings that enter on their own, motion tied to the scroll, shaped section edges, a reading progress line and page transitions. Each is a choice in the section's "Look and motion" group or the Site block, stored only when it differs from automatic.

**Headings that enter** (`sec.look.title`, on sections that start with a heading: text, features, specs, photos, galleries, before/after, figures, the ticker, the call to action, contact, forms and the configurator):
- **With the section** (none): the heading enters with its section, as in v0.17.
- **Word by word:** each word rises and fades in after the one before. Automatic when the site's motion is lively.
- **Letter by letter:** the same, by letter. A letter is a grapheme (`Intl.Segmenter`), so a Hebrew letter keeps its vowel points.
- **Rising from behind a line:** each word waits under a line (its box clips it) and rises into place, without fading.
- **Timing:** the words start at the heading's place in its section, 70 ms apart (letters 28 ms, rising words 80 ms), shortened so that the last starts within 0.8 s of the first (0.7 s when rising from behind a line); each takes the style's duration.
- **Screen readers:** this revisits D-056, which left split headings out because screen readers may read the pieces one by one. A heading is split only while its section waits and enters. Its whole text stays in the heading, visually hidden, and the split copy is hidden from screen readers (`aria-hidden`); when the entrance ends the plain heading is back. Never split under reduced motion, without JavaScript or with the motion off; printed while waiting, every word shows. The test reads the page's accessibility tree: one heading, with its whole text.

**On scroll** (`sec.look.scroll`), CSS scroll-driven animations only, so nothing runs a script while scrolling:
- **Depth** (photos and the photo opening): the photo moves up to 3% of its height inside its frame, slower than the page. Automatic when lively, for the photo section and the photo opening (v0.17's drift).
- **Zoom** (photos and galleries): the photo settles from 118% to its place as it comes into view, between entering at the bottom of the window and reaching its middle.
- **Grow** (the photo opening, which is in view from the start, so it cannot settle into view): the photo grows to 115% as the page scrolls on.
- **Glide** (text, quotes, the statement and the call to action's heading): the block moves sideways toward where reading starts, 5% of its width and at most 32 px each way, inside the page's side padding. Buttons never move.
- **v0.17's drift did not move:** a frame that clips its photo (`overflow: hidden`) is a scroll container, so the photo's own `view()` timeline followed the frame, which never scrolls. The frame now names the timeline (`view-timeline: --cx-frame`), and the photo follows the frame's place on the page. v0.17's test checked the animation's name only; v0.18's measures the movement at four scroll positions.

**Top edges** (`sec.look.edge`, every section but the header, the openings and the 3D story): straight (the default), a wave, a curve, a slant, or a line that draws itself.
- A shape is drawn in the section's own top padding, in the colour of the section above: the page, a tinted, accent or inverted band, or the friendly style's alternating band. The section above seems to reach down into this one.
- It is an SVG hidden from screen readers, mirrored on Hebrew pages, and laid one pixel over the section above, so no hairline shows at fractional zoom levels.
- It shows only where the background changes. The editor says so under the choice, and says that no shape follows the 3D story (it has its own background).
- The line is drawn across in the accent. It draws itself from the side where reading starts as the section enters, and is drawn at once with reduced motion, in print and without JavaScript.
- **A wipe needs a shape at both ends:** a clip is animated only between two shapes of one kind (`inset()` to `inset()`), never to `none`. So the line, and v0.17's uncover entrance, appeared at once. While the section enters they now open to `inset(0)`, and the clip goes once it has entered. v0.17's test checked before and after the entrance; v0.18's measures its middle.

**The reading progress line** (`site.progress`, a checkbox under the site's motion): a 3 px line in the accent at the top of the window, filled by the page's scroll (CSS `scroll()`). It is decorative and hidden from screen readers. It stays empty under reduced motion, and is absent with the motion off and in print.

**Page transitions:** on a site with two or more pages, moving between pages fades, and rises 18 px when lively (cross-document view transitions). The header stays in place (`view-transition-name`). The exported page opts in only when the site's motion is on, and only inside `@media (prefers-reduced-motion: no-preference)`. Browsers without view transitions load the next page as before.

**In the composer:**
- The group's order: entrance, heading, on scroll, background, edge, spacing, alignment.
- One choice per row: in two columns, "Automatic (…)" and the longer names were cut short. The scroll effects have short names, and a line under the choice says what the effect does.
- Choosing a heading plays it on its section, like an entrance.
- Choosing a scroll effect says to scroll the preview to see it, or why nothing moves.
- Edges and the progress line apply in place.
- Undo and Redo, share links and project files keep every choice.

**Where it runs:** tested in Chromium 151. Safari and Firefox were not tested. Where a browser lacks scroll-driven animations or view transitions, nothing moves with the scroll and pages load without a transition; headings, edges and the progress line's place still work.

**Considered and left out:**
- **GSAP, ScrollTrigger and SplitText** (D-058).
- **Scroll listeners in JavaScript:** they cost battery on phones; CSS does it where the browser can.
- **Smooth scrolling that takes over the page's scroll:** it changes how the page answers the wheel, keys and assistive technology.
- **3D that moves with the scroll, made in Blender:** next, in v0.19.

## D-060 - 3D that moves with the scroll: a film rendered in Blender (v0.19)
The owner asked for 3D made in Blender that moves as the page scrolls and gives the site depth.

**The choice.** On 19 Dec 2026 two ways were built from one Blender scene. In it, the camera comes down from above, circles the product, steps back while the parts come apart, closes in on the valve, and ends on the assembled product.
- **A real-time model** (GLB, 0.4 MB) that the scroll plays in the browser: light, and sharp at any size and shape, but lit by the browser's renderer, so less like a photo.
- **A film:** every frame rendered in Cycles, and the scroll picks the frame. It is as realistic as the renders, but weighs megabytes, comes in fixed shapes, and takes hours to render.

I recommended the model; the owner chose the film.

**Making a film** (`tools/blender/build_film.py`, made and tested with Blender 5.3.0 only):
- **The scene:** the product, its materials and the studio lights come from `build_product.py`, made in code; nothing is downloaded.
- **The camera:** its path is computed for every frame from five chapters (opening, form, build, detail, ready), eased so it rests at each one. The parts' lift is keyed at the chapters, and timeline markers name them.
- **The render:** Cycles with 24 samples, adaptive sampling and denoising, AgX.
- **The background is transparent,** so the site's own background shows around the product. Its shadow falls on a round floor that only catches shadows: the product neither reflects the floor nor takes light from it.
- **Two shapes of the same film:**
  - wide: 1600 x 900, a 30° field of view;
  - tall, for phones held upright: 720 x 1280, 40°, with the picture moved up 12% by a lens shift. The text fits below it, with no change of perspective.
- **The files:** WebP at quality 80, with transparency. `film.json` lists the frames, each chapter's frame, each shape's size and bytes, the render settings and the generator.
- **Interruptions and checks:** a run that is stopped goes on where it stopped, keeping the frames already made. At the end it checks that every frame is a transparent WebP of its shape's size.
- **Measured on this computer** (Intel i7-1185G7, 4 cores, no graphics card that Cycles can use; other programs, and this project's tests, ran at the same time): a wide frame took 136 seconds on average and a tall one 63. A wide frame weighs 22–44 KB, a tall one 30–61 KB.
- **The cylinder film:** 120 frames in each shape, 4.1 MB wide and 4.8 MB tall. It rendered in 6.6 hours (19–20 Dec 2026) at low priority, so the computer's other work came first.

**Playing it** (`src/render/film.js`, no library, no WebGL):
- **The frame:** a 2D canvas shows the frame that matches the scroll. The story's chapters land on the film's when there are as many (five in the sample); otherwise the story is spread evenly over the film.
- **Loading order:**
  - `film.json`;
  - the chapter frames;
  - every 16th, 8th, 4th and 2nd frame, then the rest, those nearest the current position first.
- **The first frame shown** is the chapter frame nearest the visitor's position, even when another chapter's frame arrives sooner.
- **After that, until a frame has loaded,** the nearest loaded one is shown, so a fast scroll on a slow connection shows a coarser film, never a blank.
- **The shape follows the box:** tall when the box is taller than wide.
- **Placement:** a frame is fitted whole. Where the copy is a column at the start of the line (wide screens), the frame moves to the middle of the space beside it: to the right in English, to the left in Hebrew.
- **Soft edges:** where an edge of the frame lies inside the box, the frame fades out toward it: over 6% of its height at the bottom and 2.5% at the top and sides, with a smooth (smoothstep) curve. Edges at the box's edge are left as they are.
- **Memory:** frames stay compressed and are decoded off the main thread just before they are drawn. 120 decoded 1600 x 900 frames would hold 690 MB.
- **When it loads:** it mounts as the story did, within a screen and a half of the viewport on exported pages.

**Who gets what:**
- **Less motion asked for, or Save-Data on:** the chapters as a list, each with its chapter frame as a picture, described and loaded as it comes near. The megabytes of film are not downloaded. Each picture's card has the frame's shape, and the picture fades out at the bottom as the film does.
- **A film that does not load:** the chapters as text.
- **A page whose only 3D is a film** loads no Three.js.
- **Screen readers:** the stage is an image, named by the section's heading or by the film's description, and the canvas is hidden from screen readers. The chapters' text is real text, as before.

**Found in the screenshots: a cut in mid-air.** In the close-up the camera is so near that the cylinder runs past the frame's bottom edge (frames 71–110 of the wide shape, 78–103 of the tall one). A frame fitted whole leaves room above and below it when the box is shaped differently, so the product ended in a straight line in mid-air: 45 px above the bottom of a 1440 x 900 screen, and just above the chapter's heading on a phone. The still pictures had the same line inside their cards.
- **The measurements:** all 240 frames were measured.
  - **Outside the close-up,** the product stays 5.6% or more of the frame's height above the bottom edge at the chapters. It never comes within 3% of the top or the sides. In the tall close-up it comes within 3.1% of the sides.
  - **The shadow** reaches the bottom edge in frames 21–119 (up to 27% dark in frame 30), which on a light page would also be a straight line.
  - **Nothing else** reaches the top or the sides but one corner pixel.
- **The fix:** the soft edges above, sized to these measurements, and the cards of the stills. A test checks the close-up: the product's alpha at the frame's bottom row drops from 255 to under 25.

**In the composer:**
- **The choice:** the 3D story's editor starts with "What the scroll moves": the live 3D view or a film.
- **The line under it** gives the film's frames and weight, read from its `film.json`, and says when the story's chapters do not match the film's parts.
- **With a film,** the live view's settings (shape, colour, quality) are not offered.
- **The quality check** does not count a story with a film among the 3D views, and says how a film loads.
- **Adding a film:** films are listed in `FILMS` (`src/composer/sections.js`), so adding one is a Blender run and an entry there.
- **A site names a film by its id,** and only the films in `FILMS` count (`filmOf()`). So a site from a link or a file can neither point the page or the export at another folder, nor name something every object has, such as `constructor`.

**The export** ships the film whole: `film.json` and every frame of both shapes (8.9 MB for the cylinder film). The README says what it is. A visitor downloads one shape.

**Licences:**
- **The frames** are Blender's output: "What you create with Blender is your sole property" (https://www.blender.org/about/license/, read on 20 Dec 2026). Everything in the scene is made in code: no third-party models, textures or HDRIs.
- **Open: the scripts.** Blender's FAQ says that Python scripts that use Blender's Python API, if shared or published, "have to be made available licensed as GNU GPL as well" (https://www.blender.org/support/faq/). Its licence page asks for "a GPL compliant license", and says that a reported violation starts with a conversation (https://www.blender.org/about/license/; both read on 20 Dec 2026).
  - `tools/blender/build_product.py` (since 4 Dec 2026) and `build_film.py` use that API.
  - This repository is public and has no licence.
  - The owner decides: mark the two scripts GPL, or keep them out of the public repository. Asked on 20 Dec 2026, the owner chose to leave this open for now. Nothing about the scripts was changed.
  - The exported sites and the rest of the engine use no Blender code.

**Limitations:**
- **A film is fixed when rendered:** the product, its colour, the light and the camera. A change is a new render, which takes hours on this computer.
- **Sample content:** the film shows the sample product, not a client's.
- **Large screens:** on a large high-density screen the wide frames (1600 px) are enlarged.
- **Testing:** tested in Chromium only, with software rendering; not on phones, Safari or Firefox. How smoothly it scrolls on a phone was not measured.

**Considered and left out:**
- **A video scrubbed by the scroll:** seeking a video to any frame is smooth only when every frame is a keyframe, which makes the file large, and browsers seek differently. Separate images load in the order we choose.
- **One sprite sheet:** a single large image is decoded whole.
- **AVIF frames:** they can be smaller, but they take longer to decode, which matters when frames change as fast as the scroll.
- **The prototype's real-time model:** the live 3D view stays as it was, drawing its own product.
- **Filling the box with the frame, cropping what is outside it:** a cut would then fall on the screen's edge. But on a 1440 x 900 screen it puts the top of the lifted valve (frame 60) behind the site's header. On a screen wider in shape than the frame (21:9), it would crop the top and bottom of the product.
- **Aligning the frame to the bottom of the box:** the close-up's cut would fall on the screen's edge, but on a 4:3 screen every other chapter would sit low, with empty space above it.

## D-061 - A photo's focal point, where its section crops it (v0.20)
The owner asked to choose what a cover photo keeps in view. The cover opening and the gallery cropped every photo around its centre (D-049, D-051), so a photo of a truck could lose the truck on a phone.

**What is kept.** The point is kept on the photo's reference, as `focus: {x, y}`: whole per cent from the left and from the top, 0 to 100. No `focus`, or 50/50, is the centre. The point follows the photo: the Hebrew page that shows the English photo shows and edits the same point, and gets no photo of its own.

**Where it is offered.** Only where a section crops the photo; such image fields are marked `crop` in `sections.js`.
- **The opening with a photo, in the `cover` layout** (`crop: 'cover'`). Beside the text (`split`) the photo is shown whole, so the picker is not offered there. The point stays in the data and comes back with `cover`.
- **Each photo of a gallery,** which crops to 4:3 (`crop: 'gallery'`).
- **The image section** shows its photo whole, so it has no point.

**On the page.**
- **The crop:** the photo carries `style="--cx-focus:X% Y%"`, and `site.css` gives `.cx-img` `object-position: var(--cx-focus, 50% 50%)`.
- **Only numbers:** `focusOf()` takes only numbers from 0 to 100, rounded. So a share link or a file cannot put other CSS on the page.
- **The cover's words keep away from the point,** so they do not hide what the photo is for:
  - on wide screens they go to the other side when the point is in the left or right 40% of the photo (`data-words-x`: `right` or `left`). These are physical sides, as a photo is never mirrored;
  - on every screen they go to the top when the point is in the lower 40% (`data-words-y=top`);
  - these are attributes in the HTML, so the page holds without JavaScript.
- **Kept everywhere:** the export, project files and share links keep the point. `withFocus()` copies it onto a reference made again from the stored photo.

**The picker** (`focusPicker()`) is a panel under the photo field, closed at first. Its line says where the point is: "the centre", or "10% from the left, 80% from the top".
- **A click or a tap on the photo** puts the point there, and a mouse or a pen can drag it. A finger only taps, so dragging a finger still scrolls the panel, as everywhere else.
- **Two number fields** (0–100) set it exactly, by keyboard. A value outside the range is not taken, and leaving the field shows the point again.
- **"Back to the centre"** takes the point off the photo, and focus moves to the first field. The button is off while the point is the centre.
- **Previews:** frames of about what a phone (350 × 658) and a computer (1100 × 680) show of the cover, sizes measured on the demo at 390 × 844 and 1440 × 900. A dark box in each marks about where the words sit for this point. A gallery photo gets one 4:3 frame, without words. The thumbnail beside the field crops to the point too.
- **The site's preview** follows at once, without rendering the section again (`setFocus()`). Undo brings a point back.
- **Open stays open:** when the editor is drawn again (after Undo, a change of the composer's language, or a visit to another section), the panel is open if it was. This lasts until the composer is closed. Each language of the page has its own panel.

**Measured on the exported site** (headless Chromium), with test photos:
- at 1440 × 900 the photo is cropped at its point, and the words sit on the right;
- on a 390 × 844 phone, a point at the left keeps the red left part of a test photo in view, where the centred crop showed only blue (read from screenshots).

**Not done:**
- **Zoom or a crop box:** the point only moves the crop. How much of the photo shows is still set by the frame.
- **Touch:** a tap with a finger was not tested on a touch screen, only a mouse click in headless Chromium.

## D-062 - Photos kept in this browser, and removing the ones nothing uses (v0.20)
Photos stay in this browser (IndexedDB) after they leave the site, so Undo can bring them back (D-049). Nothing ever removed them, so every photo ever tried stayed and took room. D-049 and D-054 left this undone.

**The line.** Under the project-file line, a panel, "Photos in this browser", says how many photos are kept, how much room they take, and how many are not in use, for example "12 · 18.4 MB · not in use: 3". It is hidden while there are none.

**In use** is any photo used anywhere in:
- the site, on any of its pages;
- a step that Undo or Redo can bring back, and the current one;
- the site last saved in this browser (`localStorage`);
- another open tab of the composer. The composer asks the other tabs on a `BroadcastChannel`, before the list is made and before a removal. Each answers with the photos that its site and its Undo steps use.
  - **Which tabs are open:** each tab holds a lock named for it while it is open (Web Locks). A frozen tab keeps its lock, and a closed or discarded one loses it. So the composer knows which tabs must answer, and waits for each, up to 3 seconds.
  - **A tab that does not answer** (one the browser has frozen, for example) stops the removal. The status line says to switch to that tab or close it.
  - **Without Web Locks,** the answers that come within 250 ms are used, and a tab that does not answer in time is not counted.
  - **With no other tab open,** nothing is waited for.

**Opened,** the panel lists the photos not in use, oldest first: a thumbnail, the file name, the size in pixels and in bytes, and when it was added. It shows 30, then "…and N more". The list scrolls when it is long, and takes focus so a keyboard can scroll it.

**Removing.** "Remove the photos not in use (N)…" asks first. The question says that Undo cannot bring them back, that a share link made earlier that uses them will open here without them, and that a project file keeps its own copies.
- **Worked out again:** what is in use is worked out again before the question and after it. A photo that came into use meanwhile, here or in another tab, stays. When none is left, nobody is asked.
- **Not while a project file opens,** here or in another tab. Opening stores the file's photos before its site replaces the one being edited, so until then they look unused. The status line says why nothing was removed. From the last check to the removal no event can run, so an open cannot start storing photos in between.
- **Not while an open tab is silent:** see above.
- **Afterwards:** the status line says how many photos went and how much room they took, the list is made again, and focus returns to the panel's line. The composer releases their object URLs.
- **The answer no** changes nothing, and focus stays on the button.

**Hebrew.** Sizes, file names and times inside Hebrew text are isolated left to right (Unicode LRI … PDI), so "1600 × 960" and "34 KB" keep their order. The photo field's description and the "Image added" message use it too.

**The back-forward cache and the tab's lock** (from the Web Locks issue https://github.com/w3c/web-locks/issues/81, read on 20 Dec 2026; not tested here, because the test browser kept not even a plain page in that cache):
- **Chrome 146 and later:** a page that holds a lock can stay in the cache, and is dropped from it when another page asks about locks. So when another tab makes the list, a composer page kept there (after going to another page in the same tab) is dropped, and its old Undo steps cannot bring back a removed photo. Going back to it loads it again.
- **Older Chrome:** a page that holds a lock is not kept in that cache. Going back to the composer loads it again, with the saved site and a fresh Undo.

**Not done:**
- **Choosing which photos go:** the button removes every photo not in use. A project file saved first keeps the site's photos.
- **Share links:** a link carries references, not photos (D-049), so the composer cannot know which old links still need a photo. The question warns instead.
- **Asking the browser to keep the photos** (`navigator.storage.persist()`) and showing the space left (`navigator.storage.estimate()`).

## D-063 - Full-screen photo lightbox for galleries and single photos (v0.21)
Gallery photos are cropped to 4:3 on the page (D-049, D-061), and single photos beside text sit at half width. Visitors want to tap or click a photo to see it whole and uncropped.

**Where it is offered.** Every photo in a `gallery` section and every photo in an `image` section.
- **Progressive enhancement:** when JavaScript runs (`!opts.static`), the photo's `.cx-pic` container is a `<button type="button" class="cx-pic cx-pic__btn">` with a clear accessible name (`View full photo: {alt}` / `הצגת תמונה מלאה: {alt}`). Using the `.cx-pic` element itself as the button preserves the `.cx-pic > .cx-img` selector used by scroll-driven animations (D-059) and hover transitions.
- **Without JavaScript (`opts.static`):** `.cx-pic` stays a plain `<div>`, so static HTML never has inert buttons.
- **Not on the client page (`opts.client`, D-065):** it has a stand-in for each photo and no photo to show, so `.cx-pic` stays a plain `<div>` there too. Found when v0.21 joined `main`: each stand-in had become a "View full photo" button that did nothing.

**The viewer (`src/composer/lightbox.js`, zero dependencies):**
- **Native `<dialog class="cx-lightbox">`** opened with `showModal()`: top-layer stacking, inert background, dark frosted backdrop, full-resolution uncropped image (`object-fit: contain`), caption and `n / total` counter (isolated LTR via `dir="ltr"`).
- **Controls and keyboard:** Close button (`×`) focused on open; Previous / Next buttons shown only when a gallery has more than one photo. `Escape` or clicking the dark backdrop closes it. `ArrowLeft` / `ArrowRight` step through photos in the reading direction (in Hebrew RTL, `ArrowLeft` advances to Next and `ArrowRight` returns to Previous); `Home` and `End` jump to the first and last photo. Unicode `‹` / `›` rely on native Bidi mirroring in `dir="rtl"` so arrows point outward in both LTR and RTL.
- **Focus restoration:** closing (via Close button, `Escape`, or backdrop click) restores focus synchronously to the photo button of whichever photo was being viewed, if still in the DOM.
- **Announcements and reduced motion:** a visually hidden `aria-live="polite"` region (`.cx-lightbox__sr`) announces photo changes; entrance animation turns off under `prefers-reduced-motion: reduce` or `.reduced`.
- **Cleanup:** `renderSite().destroy()` calls `destroyLightbox()` so no dialog leaks across re-renders or page switches.

**Not done:** pinch-to-zoom inside the lightbox and swipe gestures on touch screens (not tested on a real touch device).

## D-064 - Expandable questions & answers section (v0.21)
Real service and product sites routinely need a compact Questions & Answers section.

**Markup and zero-JS behaviour:**
- Section type `faq` (`Questions & answers` / `שאלות ותשובות`), listed in `SECTION_ORDER` after `quote`, with `heading`, optional `body` intro, and up to 20 `{q, a}` items edited through the composer's list editor (with full Hebrew labels and Undo/Redo).
- Rendered with native `<details class="cx-faq__item">` and `<summary class="cx-faq__q">`, with blank lines in answers split into paragraphs. It works 100% without JavaScript, is natively keyboard-accessible (`Enter`/`Space`), and announces expanded/collapsed state to screen readers.
- Styled across all visual styles (hairline dividers by default, rounded cards in `friendly`, display serif questions in `editorial`), with a `+` / `−` indicator whose transition disables under reduced motion.
- Supports `sec.look.title` (heading reveal), `enter`, `bg`, `edge`, and `space`; left/start-aligned like `specs` and `form` (D-057).

**Structured data (`export.js`):**
- When an exported page includes a `faq` section with non-empty question/answer pairs, `headMeta()` emits a `schema.org/FAQPage` JSON-LD block alongside `LocalBusiness`, escaping `<` as `\u003c`.

**Sample copy:** `SECTION_SAMPLES.faq` provides clearly labelled English and Hebrew sample questions and answers so the quality check flags them until replaced.
## D-065 - The client's notes come back through a page of their own (v0.22)
(D-063 and D-064, above, are the v0.21 branch's. It joined `main` after this version.)

A share link (D-052) carries the site with its notes, so a client could answer in it. But a link sent back replaced the site, and whatever the builder changed in the meantime was lost. The owner asked (20 Dec 2026) for a simple page for the client:
- the client sees the site as a visitor would, with a notes button on each part;
- they write notes and answer the builder's questions, then send back a link, for example on WhatsApp;
- only the client's notes come in. Content the builder edited in the meantime is never touched.

**The client link.** "Link for the client" is in the composer's notes block. The link is `client.html#c=…`. It holds `{v, site, back, from}`, written by `encodeData()`: deflated JSON in base64url (`z`), or plain JSON (`j`) where the browser has no CompressionStream.
- **`site`** is `forClient(site)`: the open notes only. The status marks and the resolved notes stay with the builder. With "Include my open notes, for the client to answer" off, no notes go at all. It carries the site's id (below).
- **`back`** is the composer's address (origin and path), where the reply will open. The client page never requests it.
- **`from`** is the builder's name, as on their notes.
- **Photos are not in the link.** They are kept on the builder's device (D-049) and would make the link far too long.
- **Where the client page is:** by default `client.html` next to the composer. Another web address can be given; it is remembered in this browser (`studio-composer:client-page`). Only http(s) is taken, and a folder gets `client.html`. Since 21 Dec 2026 the client page is published at https://origlisko-dot.github.io/studio-engine/client.html (GitHub Pages, with the owner's approval; docs/production.md), and the composer published beside it links to it by default.
- **This computer only:** a client page on this computer (localhost, 127.x, private and link-local network addresses, `.local`, or an address that is not http(s)) makes links that no other device can open, and the composer says so.
- **Sending:** "Send on WhatsApp" opens WhatsApp with a message in the site's language, then the link. "Copy" copies the link.

**The client page** (`client.html`, `src/client.js`, `src/styles/client.css`) draws the site with `renderSite()` in client mode:
- **Photos:** each is a stand-in in the photo's own frame that says what it shows ("Photo: a delivery truck", from its description). Nothing is requested for it, and it is not a button: the full-screen viewer (D-063) would have no photo to show. In an opening with the photo across it, the stand-in's words go to the end of the frame that the opening's words are not at.
- **Forms** do not send. Each says where it would send on the site.
- **Links:** a page of the site opens on this page, and an #anchor scrolls. Other web addresses open in a new tab, so this page and the notes stay open. A path on the site's own server (`/prices`) would lead away from this page to an address that is not the site: the page stays and says, in a line above the bar, that the link opens on the site itself.
- **A Notes button on each part,** on the part's top edge, where it covers no text, 44 px high. A part with a question waiting says so in words ("A question for you"), not by colour alone. The header has no button: its notes are under "All parts".
- **One dialog for a part's notes:**
  - the builder's questions, each with Reply; what the client wrote there; a new note; and "This part is fine as it is";
  - Ctrl+Enter adds. Escape in a reply box closes only the box, and Escape closes the dialog;
  - focus goes back to the part's button, which is updated in place. That button has the focus before the dialog opens (also when "Go to the first question" opened it), so the browser gives the focus straight back to it. A part opened from "All parts" is in a dialog that is already open: the browser gives the focus back to "All parts" first, without scrolling, and the page then moves it to the part's button;
  - what just happened ("The note was added") is said inside the dialog, as the page behind it is out of reach.
- **The intro** says who asks for the notes and how many questions wait, with "Go to the first question". "Hide the notes buttons" shows the site clean.
- **The bar at the bottom** has the count, "All parts" and "Send my notes". It is sticky and comes after the site, so it never covers the footer.
- **Language:** the site's own language switch changes the page's words and direction too.
- **Kept on the device:** what the client writes stays in `localStorage` (`studio-client:<signature of back>`, up to 20 drafts). A newer link to the same site finds the draft that shares the most parts with it.
- **"Send my notes"** asks for a name, then offers "Send on WhatsApp", "Share…" (where the browser has it) and "Copy". The link is the composer's address with `#reply=…`: `{v, site, by, on, notes, replies}`. That is only what the client wrote, with the site's id and the ids of the parts they saw (`on`). A note and a reply made a link of about 450 characters. The local business template's client link (five pages) was 5,477 characters, measured before the site id was added; the id adds a few dozen.
- **A link that cannot be read** (cut on the way) says so, in the browser's language, and offers nothing to send.
- **Policy:** `default-src 'self'`, with inline styles allowed for the stand-ins' frames, and `form-action 'none'`. The page is `noindex` and sends no referrer.
- **Its own look:** a neutral palette and system type for its controls. `client.css` never styles the site; a static check in the tests holds it to that.

**The reply in the composer** (`applyReply()`, `mergeReply()`):
- **How it comes in:** opened as a link, also in a tab where the composer is already open, or pasted (the whole WhatsApp message will do) under "The client's reply".
- **What it adds:** only notes and replies, matched by id, as one Undo step. Nothing else on the site changes. A reply goes under its note and reopens it.
- **Parts that changed:**
  - a note on a section removed since goes on the home page's first section after the header, with a line saying what it was about;
  - a reply to a note deleted since becomes a note that quotes it.
- **A reply for another site** is refused, and the status line says to open that site's project file first. A reply names the id of the site its link was made from, and that must be the site open here. A reply without an id (made by hand) is taken when some part it saw is on the site.
- **Sent again:** the same reply adds nothing, and a reply sent again with one new note adds only that note.
  - The ids that replies brought in are remembered in this browser (`studio-composer:replies-seen`, the last 5,000). So a note the builder has deleted since does not come back.
  - They are written only after the site that holds those notes is saved, so a reply whose notes were not kept can be opened again.
  - Undo forgets the ids it takes away, so a reply added and then undone can be added again. Redo remembers them.
- **Other open composer tabs** add the same notes (BroadcastChannel `studio-composer:site`), so that their next save does not drop them. They do not save then: the tab the reply was opened in has saved it, and another tab's copy of the site may be older.
  - Fixed on 21 Dec 2026, after v0.22 was merged (branch `fix-reply-tabs`): those tabs saved at once. So a tab opened before changes made in another tab wrote its older copy over them, a few seconds after the reply. The tab that made the changes still showed them, but wrote them again only at its next change, and they were lost when it was closed or reloaded first. Checking the v0.21 merge found it: a test's second tab removed a part the test had just added.
- **The status line** says from whom, how many notes and replies were added, and what was placed elsewhere, added earlier or refused.

**Every site has an id.** The first check of "a reply for another site" compared the parts the reply saw with the site's parts. But every site made from one template starts with the same section ids (`b1`, `b2`, …), so client A's reply, opened while client B's site was open, went onto B's site. Worse, if the builder then deleted those notes from B, their ids stayed in the list of replies already seen, and A's site could never take them. So every site now has an id of its own (`site.id`, `w` and 12 to 14 letters and digits), and a reply must name the site that is open:
- a new site gets a new random id: a new browser's demo, each template applied, the new-site dialog;
- a site from before site ids (saved in this browser, or in a link or file) gets one made from its own JSON (`siteIdFor()`, two 32-bit hashes). So the same saved site, link or file gets the same id each time it is opened, and links made from it keep working;
- share links, project files and exported `site.json` keep the id (`validateSite()`), and Undo and Redo keep each step's own;
- making a client link saves the site at once, so its id is kept: a new browser's untouched demo is otherwise not saved, and would get a new id after a reload;
- what opening adds to a saved site (this id, or an empty page list on a site that started as the demo) no longer counts as a change since its project file. That also fixes an older case: a site that started as the demo said "changed since" after every reload until its file was saved again.

**Saving as the page goes.** Testing this showed that a change made within 200 ms before the tab closed or opened a link was lost: the save waits 200 ms for typing to settle. The composer now saves at once on `pagehide`, and when the page goes to the background.

**Considered and left out.**
- **A server or a shared database for notes:** no accounts and no hosting. The link carries the notes, as share links carry the site (D-029).
- **Letting the client edit the text:** the owner asked for notes only. Changes stay with the builder.

**Not done:**
- **A composer on this computer and the published client page:** its links still open only on this computer until the published address is given once, under "Where the client page is". It does not offer that address by itself.
- **Long links:** a site with many parts makes a long client link. Whether WhatsApp cuts long links was not tested. The composer says when a client link is over 8,000 characters, and the client page says when a reply is very long and suggests e-mail.
- **A site made from a copy of another:** a project file opened and reworked into another client's site keeps the first site's id, so each would take the other's replies. A way to make a copy into a new site would fix it.
- **Two tabs with a new browser's untouched demo** give it two different ids, and the one saved last is kept, as the last tab's save keeps its content (the composer does not merge two tabs' edits).
- **Not tested:** screen readers, real phones and touch, Safari and Firefox. The client page at its published address was tried end to end only in Chromium on this computer (21 Dec 2026).
- **Notifications:** nobody is notified; the client sends the link.

## D-066 - Promo videos of a finished site, made on this computer with Remotion (v0.23)
The owner asked (19 Dec 2026) for Remotion, to promote a site once it is finished, and D-058 made it a tool of its own beside the composer. On 21 Dec 2026 three concept videos were shown: the site in a phone, a camera over the page, and headlines in motion. The owner chose all three, and asked to look at competitors' tools and do better.

**What others do** (their own pages, read on 21 Dec 2026):
- **Link-to-ad tools** (AdsTurbo, Link2Video, AutoShort and others) read a product page and write a script, a voice-over and captions with AI, in a fixed story (a hook, the problem, the solution, a call to action), in several shapes. None of those seen offered Hebrew.
- **Website-video tools** (Mockvid, 240fps, Reelfolio, LeadReef) show a page scrolling in a device, with camera moves, an end card and music. A full-page screenshot freezes the page's animations; recording the live page keeps them.
- **Wix** makes a promo video from a few fields: a name, a price, a call to action, two colours and a font.

**What this tool does that they do not:**
- **Nothing is invented.** Every word on screen is the site's own: its main heading, its parts' headings, its 3D story's chapter titles, its call to action and contact details. The colours are the site's, and so are the fonts, from its own font files, so Hebrew keeps its face.
- **It knows the site's parts.** The tour stops at the most telling ones without anyone choosing them, and plays a 3D story through, chapter by chapter.
- **The site moves as on the page.** Each frame is photographed at the video's own time (below), so the 3D, the scroll film, counters and entrances play as a visitor sees them: not frozen, and not slowed by a slow computer.
- **Hebrew, right to left,** with our words on the reading side and the apps' buttons kept clear on both sides.
- **Made here:** nothing is uploaded, and there is no account, no watermark and no price per video.
- **Honest by default:** a site with sample copy is refused, or every frame says "Sample content".

**How it works** (`tools/video/`; its README has the commands):
- **Input:** the ZIP that "Export site" makes, or its folder. It is read with the composer's own `zip.js`; a ZIP with a path that could land outside the site, or a name Windows would write as another, is refused whole, before anything is unpacked. The files made are named after the ZIP or the folder; every export is called `studio-site.zip`, so for that name they are named after the site's title, and one client's videos do not replace another's.
- **Photographs kept:** per site, and used again only by the same tool, for the same export (every file of a folder counts) and the same tour settings, when they hold what the styles need; `--fresh` makes them again.
- **Photographs:** the site is served on 127.0.0.1 and opened in Chrome Headless Shell (Playwright's library) on a phone (390 x 844, at 2x) and, for the camera style, on a computer screen (1440 x 900), with motion on. Requests to any other host are stopped and reported.
- **The page's time is the tool's.** Playwright's clock drives the page's timers, `requestAnimationFrame` and `performance.now`; CSS and Web Animations are held (DevTools' `Animation.setPlaybackRate` at 0) and moved with that clock. Each frame moves the page on by 1/30 s, however long its photograph takes, so one export gives the same frames each time. Animations tied to the scroll follow the scroll by themselves.
- **The tour** (`lib/plan.mjs`): the opening first; a call to action, contact or form last; between them the parts worth most (a 3D story, a configurator, before and after, a gallery…), at most 5 in all (`--max-stops`), or the parts asked for (`--stops`). The page rests 2 s at each (`--seconds`), its top just under a header that stays on screen. A 3D story taller than 1.4 screens is played through at 1.2 s a chapter (3.6 to 8 s in all), easing in and out at its ends. A stop more than 2.2 screens away is reached by a cross-fade, not a fast scroll. A frame the same as the one before is stored once.
- **Words over the tour:** each stop's own heading, with its number ("02 / 05"); through a 3D story, the title of the chapter on screen, read from the page frame by frame (a chapter seen for less than 20 frames is folded into its neighbour). When the first stop's words are the opening line itself, the line shrinks into their place as the phone arrives, so it is not shown twice and the screen is not left without words between the two.
- **The videos** are Remotion compositions (`src/`): `Hook` (the site's line, each word rising inside its own line, the last in the accent colour; then the first screen on a card that grows into the phone), `Tour` (the photographs in a plain phone, or in a browser window with the site's address that a slow camera moves around; in the tall formats the window is a little wider than the frame) and `EndCard` (centred in 16:9). Words are fitted to their box with the site's loaded font. One browser renders every video of a run.
- **Output:** H.264, yuv420p in TV range, BT.709, 30 fps, no sound track; a PNG cover for each; `post.txt` (the site's title, description and address, to paste with a post); `video.json` (what was made). `--preview` renders only a few frames of each video (the cover, each stop, the closing card) as pictures, with a page to see them; how much quicker it is on this computer is in `verification.md`.
- **Safe areas** (`src/formats.js`): in 9:16, our words stay 288 px from the top, 672 from the bottom and 192 from each side, and 300 from each side below y 840. That is the area TikTok, Reels and Shorts all leave clear by their ad guides and templates, as quoted on 21 Dec 2026 (no platform publishes one for ordinary posts). TikTok's right-to-left templates move its buttons to the left, so both sides are kept. WhatsApp Status uses the same area, scaled; the other formats' margins are this tool's own. While rendering, every frame measures each of our words where it shows (its text as tall as its lines, cut by whatever clips it), and a word outside the area stops the render.

**Chosen here until the owner decides** (to be asked with this version's review), and since decided (D-067):
- A command (`node make.mjs`), not Remotion's Studio (in English, and it warns that no licence key is set), and not yet a Hebrew page of our own. The owner chose the Studio.
- By default the combined style, in 9:16 and WhatsApp Status; `--formats all` makes all five. The owner chose all five.
- Silent: the apps start videos muted, and no music has been chosen. The owner's own licensed music could be added later. The owner chose silent.

**Licences** (D-058): Remotion 4.0.550 under its Free License, for companies of up to 3 people (the owner confirmed). The versions are pinned; Remotion 5.0 counts contractors too, so its licence is read again before upgrading. No licence key is set anywhere: with none, Remotion's renderer sends nothing (its telemetry page, read on 21 Dec 2026). `renderMediaOnWeb()`, which always reports, is not used. Remotion's FFmpeg is GPLv2 or later, and no Remotion licence covers codec patents. React is MIT; Playwright's library is Apache-2.0.

**Considered and left out:**
- **AI scripts, voice-overs and claims:** words that are not the site's would need a check this tool cannot make. Hebrew voices, and their licences, were not looked into.
- **The concept videos' way, a full-page screenshot moved by a camera:** it freezes the 3D parts and entrances, and showed the 3D parts empty.
- **Rendering in the browser** (`renderMediaOnWeb()`): it always sends telemetry.
- **Later:** a real 3D device (a phone or laptop with light and reflections) and the product's Blender film as a scene of its own, both with the 3D studio; GIF or WebP for messages; a voice-over with captions; a reel of several sites.

**Not done, and not tested:**
- How each platform recompresses the videos, and their buttons over a real post: the safe area is taken from their guides. Real phones.
- Sites with several pages: the tour shows the home page. Sites with many or very large photos.
- The tool on macOS, and with a Node older than 26. It was run on Windows; the `video` job in GitHub Actions runs its tests on Linux.

## D-067 - The videos in Remotion's Studio, in all five formats, silent (v0.23.1)
On 21 Dec 2026 the owner answered the three questions D-066 left open: the tool is used through Remotion's Studio, it makes all five formats unless asked otherwise, and the videos stay silent.

**The Studio** (`node make.mjs --studio`, or `tools/video/studio.cmd`):
- It shows every video of the site, each a composition of its own, in a folder per style: one per format, and one per opening line with `--hooks`. Until now the Studio showed only "Nothing to show yet", as the videos' props came from `make.mjs` alone.
- `make.mjs` photographs the site as before, or takes the photographs kept, writes every video's props into one file and starts the Studio with it; it serves the photographs on 127.0.0.1 until the Studio is closed.
- Its Render dialog starts with what the command renders (H.264 in yuv420p, BT.709, CRF 18, JPEG frames at 92, no sound) and with the file's name the command gives, in `out/<site>/`. Each video's props name its composition, so a render the Studio starts, which gets that one video's props, finds the same composition; the command renders the same compositions.
- It renders with Chrome Headless Shell, as the command does (`--browser-executable`). A second launch starts a Studio of its own (`--force-new`) rather than showing the one already open for another site. Its "Ask AI" is off.
- `studio.cmd` starts it with a double-click: the newest `studio-site*.zip` in Downloads, or a ZIP or folder dropped on it. The command, given no site, takes the same.

**Kept to this computer.** Read in Remotion 4.0.550's code:
- **The network:** the Studio listens on every network interface (`0.0.0.0` or `::`), so a device on the same network could open it, and render, install packages or update Remotion through it. A module loaded into its process before it starts (`lib/guard.mjs`, with `node --import`) makes every server there that would listen on every interface listen on 127.0.0.1. Those servers answer only to `localhost`, `127.0.0.1` or `[::1]`, against a web page that points another name at this computer (the Studio's other calls compare the page's origin with that name, so this closes them too).
- **Web pages:** the guard refuses them the Studio protocol (`/api/studio-protocol`), through which any https site may send the Studio a licence key or an element to install. The Studio's own page may still use it.
- **No licence key:** the Studio saves its settings, a key among them, into a Remotion config file, and the tool has none (a test checks). With no key, the Studio's own Render sends no usage event: its code checks for a key first.
- **Client-side render:** the Studio's "Client-side render" (`renderMediaOnWeb()`) always sends one. It cannot be taken out of the Studio without changing Remotion's code, so the tool, the Hebrew how-to and the README say not to choose it.
- **What it asks when it opens:** npm, for Remotion's newest version (from Node), and bugs.remotion.dev, for known bugs in 4.0.550 (from the browser). Neither carries anything of the site.
- **Updates:** it offers to update Remotion with one click. The tool now stops when another Remotion is installed (`lib/remotion.mjs`), as another version's licence has to be read first, and says how to go back.

**Defaults:** the command makes all five formats; the Studio shows all four styles. The command's default style stays `combined`, the one with all three parts.

**Silent:** no music. The owner's own licensed music could be added later.

**A fault of v0.23, fixed here:** the composer keeps a site's title per language (`{en, he}`), and v0.23 named the files after the whole object, so every export called `studio-site.zip` became "object-Object" and each site's videos replaced the last site's. The files are now named after the title in the site's own language.

**Versions:** the tool is 0.23.1 (`tools/video/package.json`). The composer and the sites it exports do not change, so they still say 0.23.

**Considered and left out:**
- **A Hebrew page of our own instead of the Studio:** the owner chose the Studio. It is in English, so `tools/video/README.md` has a how-to in Hebrew.
- **Taking "Client-side render" out of the Studio, or blocking remotion.pro:** that means changing Remotion's code or the computer's network settings.

**Not done, and not tested:**
- Covers and `video.json` from the Studio: they come from the command; the Studio writes `post.txt` when it opens.
- `studio.cmd` from Explorer, double-clicked or with a file dropped on it: it was run from a terminal. Ctrl+C on Windows: the tests end the Studio there by stopping its processes.
- The Studio in a browser other than Chromium.

## D-068 - The 3D phone on the studio's stage, and in the promo videos (v0.24)
On 30 Dec 2026 the owner chose a device for both the videos and the sites, the phone first, and the video style first. The [design](superpowers/specs/2026-12-30-device3d-design.md) put the phone on the studio's own stage. No model file and no new dependency.

**The phone** (`src/render/phone.js`, about 4,500 triangles): a plain phone of no brand, made in code. A metal frame with rounded corners and soft edges, a black glass front, a back in the chosen material, three side buttons and two lenses at the back.
- **The screen keeps the site's colours.** Its picture is laid over the finished frame, after tone mapping. The design had an emissive picture under the studio light; seen in rendered frames, the tone curve and a lit glass layer turned a near-black page grey. The frame and the back are lit and tone-mapped (Khronos PBR Neutral) as before.
- **The glass.** A broad soft light, fixed in the room and tinted by the rig's key light, slides across the screen as the phone turns, stronger at a slant. It is computed for the screen and held low, so it reads the same under every rig and a dark page stays dark. The frame reflects the rig itself.
- **Framing.** The camera fits the phone's outline. Fitting a sphere around it, as for the other products, left it at less than half the height of a tall view. The camera presets stand nearer the front than the studio's.
- From the medium tier up the edges are multisampled; FXAA is left out because it blurs the screen's text.

**The component** (`form/device3d`): it has `meta` and `mount(el, params) -> { destroy() }`, and is in the registry, the lab and the catalog. Drag or use the arrow keys to orbit; pinch, Ctrl + wheel or `+`/`−` to zoom. A plain wheel and a vertical swipe scroll the page, since the view is as wide as the page. It sways about 22° each way where the design had a turntable, which would show the phone's back half the time. A button pauses it, as moving content must be pausable; under reduced motion it stays still unless that button is pressed (D-012). The render loop pauses offscreen. It works in either reading direction. With no image it shows a sample page layout drawn in code. If Three.js or WebGL 2 is unavailable or the context is lost, the default engine shows the screen's image in a flat CSS phone. `destroy()` releases the stage and its textures, the render loop, observers and listeners.

**The video** (`--style device`): the opening line, the tour in the 3D phone, and the closing card. In the opening the phone itself arrives below the line, where the other styles bring in a card, and moves to where the tour starts. The flat `phone` style stays, so the two can be compared. The Studio, which shows every style, now also photographs the 3D phone unless `--style` leaves it out.
- **One model, photographed frame by frame.** The tool opens `device.html` and photographs the same component the lab mounts. Remotion puts those PNGs over the graded backdrop with the tour's own words. That keeps one source for the phone, follows the tool's existing photograph-then-compose steps, and lets the browser and video jobs check it with software WebGL. No second Three.js scene inside Remotion and no Blender render.
- **The screen uses the phone tour's photographs.** The 390 × 844 photograph fits it 1:1, uncropped and without a squeeze. The site is not photographed a second time for this style.
- **The motion** (`tools/video/lib/device.mjs`): the camera faces the phone. At each stop the phone leans 12°, to alternating sides (mirrored on a right-to-left page); between stops it swings up to 9° further out; a ±3° sway keeps the reflections moving. The design had a continuous slow rotation, which on a long tour turned the screen away. Where the tour jumps, the phone turns across the jump over 24 frames and the screen cross-fades inside the 3D frame, so there is one outline throughout.
- **A frame at a time, without a running clock.** The tool uses the medium tier, the softbox light and the front camera, at 700 × 1300 px, about the size the phone has in a 1080 × 1920 video. It waits for the screen's photograph, sets the angle outright, and draws without advancing the scene; the design had advanced Playwright's clock, which a scene that only moves when told does not need. A frame the same as the one before is stored once.
- **Transparent ground, with light.** The stage drops the background and visible cove and keeps the environment that lights the phone. The phone floats in the video, so the capture leaves out the contact shadow on the floor and `Device.jsx` draws a soft shadow that follows the phone's outline.
- **Kept photographs.** Their key covers the tool's capture files, `device.html`, and the repository's `src/` and `vendor/three/`. Every file a kept tour lists must be there. When only the 3D phone's frames are missing, only they are made. The local server serves `device.html`, `src/` and `vendor/` beside the site and its photographs.

**Considered and left out:**
- **A laptop:** a second shape for the same stage, after the phone.
- **A live page on the screen:** an image from the existing tour is enough here; it keeps the page's own motion in the video without a second visit to the site.
- **A section in the composer:** the component is ready to mount on its own; choosing it as a section and exporting it with a site are for a later version.
- **The rig's own reflections on the screen:** a flat mirror facing a large light panel is veiled evenly, and how much depends on the rig.

**Not done, and not tested:**
- How the light, reflections and shadow look on a real GPU, or how long the photographs take on one. The local runs used SwiftShader.
- How the phone reads on real phones once the videos are published.
- Depth of field and ambient occlusion act on the phone's body only; the screen's picture is laid over them.

## D-069 - The 3D phone as a section in the composer (v0.25)
On 31 Dec 2026 the owner chose the second half of D-068: a section for the composer with up to five screenshots, usable as the page's opening or anywhere in it, whose screens also change by themselves as the page scrolls. [Design](superpowers/specs/2026-12-31-phone-section-design.md).

**The section** (`phone`, "3D phone" / "טלפון בתלת-ממד"): an eyebrow, a heading, text and an optional button beside the phone; on narrow screens one above the other. One to five screenshots, each with a description for screen readers and an optional caption. They are stored, carried in project files and exported like every other photo (D-049). The Hebrew page shares the English screenshots until it gets its own.

**Choices shared by both languages**, kept in the section's params: opening or ordinary section, the phone after or before the text, and screens that follow the scroll or change by buttons only. Of the component's settings the editor offers four, named in the editor's language: frame colour, lighting, camera angle and sway. Only these reach the component, so a shared link cannot give the screen an address of its own. A phone added to a home page that has no opening becomes its opening and goes to the top.

**Changing screens.**
- A numbered button for each screen; arrow keys, Home and End move between them, mirrored in Hebrew. A change made by hand is announced. The screen cross-fades in 0.45 s and the phone turns slightly out and back.
- Following the scroll, the default with two screens or more: the phone stays in view below the header while the page scrolls on, 0.6 of a window's height for each further screen. On wide screens the words stay beside it; on narrow ones only the phone stays. A button scrolls to its screen's place. Where the phone or the words would not fit in the window, the buttons alone change screens.
- Under reduced motion, and with the site's motion off, nothing is held in view, nothing follows the scroll, the phone stands still and screens change at once.

**The flat phone first.** The screenshots are real images in a flat phone from the start. On an exported page the 3D code loads when the section comes near and the browser is idle, and the 3D phone fades in over the flat one. If 3D is unavailable or fails, the flat phone stays and works the same. Under reduced motion or Save-Data the exported page keeps the flat phone and offers "View in 3D". Without JavaScript all the screenshots are listed side by side. The client page shows stand-ins.

**The look.** The phone floats over the section's own background with a soft glow in the accent colour, so it suits both themes and the section backgrounds. It faces the words, whichever side it stands on, and sways 12° each way. Its pause button has a row of its own under it. Zoom is off.

**Checks and the rest.** The quality check warns about a missing screenshot, fails any screenshot without a description (the hidden ones too), counts the section among the 3D views and checks that its motion can be paused. An opening's first screenshot is the page's link-preview image. The promo video tool stops at the section and plays through it when its screens follow the scroll.

**A fault found on the way, fixed here:** every accent-coloured link button (the photo opening's, WhatsApp in the contact section, the configurator's) took the page's text colour, because the rule for links outweighed the button's. In the dark theme that was near-white on a pale accent. They now take the text colour worked out for the accent.

**Considered and left out:**
- **Two section types**, one for the opening: one type with a choice keeps the screenshots when the role changes.
- **Screens that change on a timer:** moving content nobody asked for; the scroll and the buttons leave the visitor in charge.
- **A video or a live page on the screen.**
- **The new-site dialog** still offers the 3D view or a photo as the opening.

**Not done, and not tested:** real phones and tablets, Safari and Firefox, a screen reader, and how long a tall pinned section feels to visitors.

## D-070 - A film studio in the browser (v0.26)
On 20 Dec 2026 the owner named what comes after the promo videos: a 3D studio inside FORM that makes a scroll film of each client's product in the browser, since a Blender film takes hours (D-060). On 31 Dec 2026 the owner approved this first version. [Design](superpowers/specs/2026-12-31-film-studio-design.md).

**The studio** (`films.html`, in English and Hebrew, linked from every page's menu and from each 3D story in the composer):
- **The product:** a GLB of up to 60 MB, chosen or dropped, or one of the seven ready shapes. A model keeps its own materials or takes one of twelve, with a colour; then one of the seven light rigs. Glass is left out, because glass shows what is behind it and a film has nothing there.
- **A model is checked before it is read.** One that names a file or an address outside itself is refused, so opening it fetches nothing. Compressed models (Draco, Meshopt, KTX2) are refused with the reason.
- **The camera:** five ready moves (down from above and closer, a full turn, a sweep, rising from below, and taking apart for the two shapes that have parts), over 2 to 8 chapters. For each chapter, sliders set the angle, height, distance and aim; dragging the view turns the camera too. Angles are followed as written, so 0° to 360° is a whole turn. The camera eases into each chapter.
- **The preview** plays or scrubs the move, in the computer's shape or the phone's.
- **Rendering:** both shapes, one frame after another, on a transparent ground with a soft contact shadow, as WebP (PNG where the browser cannot write WebP). Draft is 48 frames at 960 × 540 and 432 × 768; Standard 90 frames at 1280 × 720 and 720 × 1280 with ambient occlusion and 4 samples; Fine 120 frames at 1600 × 900 with 12 samples. Progress and the time left are shown. Stop keeps nothing. Without a graphics card the studio starts on Draft and says why.
- **The library** lists the films in this browser with their size and whether the site uses them. Each can be watched, downloaded as a ZIP or deleted.

**In the composer.** "Make a film in the film studio" under a 3D story's choice opens the studio with that story's number of chapters. "Use it in the 3D story" comes back and puts the film there, as one Undo step. Every kept film is also listed under "What the scroll moves". The story plays it with the same player as the Blender film.

**Where films live.** In IndexedDB in this browser, under an id `film-…`. A site holds only that id, and the id alone makes the folder name, so a link still cannot point a page elsewhere.
- A project file carries the films its site uses. Opening it, or an exported site, brings them back after checking that every frame is there and of the right type, within limits (240 frames, 2048 px, 120 MB). A different film under the same id is never replaced.
- The export ships `film.json` and the frames. The model is never stored or shipped, and visitors load no 3D code for that story.
- A film that is not in this browser, as with a share link, is named in the editor and fails a quality check. An export then uses the live 3D view.

**Considered and left out:**
- **Making a model from photos.** That needs a reconstruction service.
- **Keeping the model and the settings to edit a film later,** and **resuming a stopped render.** A change is a new render.
- **Path tracing in the browser:** a new dependency, and far slower.
- **A light or material per chapter,** and **taking a client's model apart.**

**Not done, and not tested:** how long Standard and Fine take on a real graphics card; Safari and Firefox; real phones. The look is the browser renderer's, less like a photograph than Cycles. Whoever makes a film answers for the rights to the model.

## D-071 - The product's film as a scene in promo videos (v0.27)
On 1 Jan 2027 the owner was offered four next steps and chose all of them. They ship together as v0.27 (D-071 to D-074). [Design](superpowers/specs/2027-01-01-v0.27-design.md).

- **Found by itself.** `tools/video` looks through an exported site for the first 3D story that shows a film, on the home page and then on the other pages. Films from the film studio and from Blender are read alike. A film with a missing frame is passed over.
- **The `product` style:** the opening line, during which the product itself arrives, then the product large over the backdrop, then the closing card. The film rests 1.3 s on each chapter and moves 1.1 s to the next; beyond 16 s everything is shortened alike. Each chapter's title, in the site's language, stands above or beside the product. A story that has only the built-in sample chapters shows no titles.
- **`--with-product`** plays a shorter cut (about 8 s at most) before the tour in the other styles.
- **No new photographs of the product.** The video uses the film's own frames: the tall shape in tall formats, the wide one elsewhere. The extent of the product at each chapter is measured once in the browser and kept. The framing sits halfway between that chapter's extent and the extent of all chapters, so far shots come nearer and close-ups still feel close; what reaches past its room fades out before the words.
- **`--style all`** includes `product` only when the site has a film. Asked for by name without one, the tool says how to add one. Sample copy in the chapters is refused like any other, unless `--sample`.

**Considered and left out:** choosing among several films; showing the chapters' body text; rendering the product again for each format.

**Not done, and not tested:** films with an opaque background fill their whole frame and were not tried; more than one film in a site.

## D-072 - GIF and animated WebP for messages (v0.27)
`--output gif`, `--output webp`, a list, or `--output all` writes moving pictures beside or in place of the MP4.
- Both run at 15 frames a second and loop for ever. A GIF is 400 px on its shorter side, a WebP 600 px.
- In moving pictures the backdrop's drift and the product's slow push are held still, so what rests costs almost nothing. On one 18 s sample this, with a smaller size and a lighter palette, took a square GIF from 11.6 MB to 2.6 MB.
- **GIF** is encoded by Remotion's FFmpeg with 128 colours and ordered dithering.
- **WebP:** Remotion's FFmpeg has no WebP encoder. Remotion draws the frames, the same headless browser encodes each as WebP, and `lib/anim.mjs` joins them into one animated file. Equal frames in a row become one longer frame. No new dependency.
- `video.json` lists every file. A GIF over 15 MB or a WebP over 10 MB gets a note on how to lighten it.
- The option belongs to the command. In Remotion's Studio the kind of file is chosen in its Render dialog.

**Considered and left out:** a WebP encoder package or a system FFmpeg (another install); transparent backgrounds; an export button inside the film studio.

**Not done, and not tested:** how WhatsApp, Telegram and others treat these files. Some apps limit animated WebP or show it as a still; GIF is the safer choice there.

## D-073 - Editing films, light per chapter, continuing a stopped render (v0.27)
Three things D-070 left out.
- **Editing.** A film is now kept with what it was made from: its settings and its GLB. "Edit" in the library, or "Edit this film" in the composer, opens it again. Rendering replaces the original under the same id, so every story that uses it shows the new version, or saves a new film. The original stays until the render has finished. Undo cannot bring a replaced film back, and the studio says so. Films made before v0.27 have no settings and say they cannot be edited.
- **Where the model goes.** Project files carry each film's settings and model, so a film stays editable on another computer. Exported sites and the film's ZIP still carry frames only.
- **Light per chapter.** Each chapter can take its own light rig and brightness (40% to 180%). Between two rigs the frame is drawn under both and mixed in linear light, so the change is gradual. Changing the camera move or the number of chapters keeps the light.
- **Continuing.** Each frame is kept in IndexedDB as it is made. After Stop, a failure or a closed tab, the studio offers to continue or discard. With changed settings a new render starts over, after asking. One unfinished render is kept at a time. If the browser has no room for the kept frames, the render goes on without them.

**Considered and left out:** a material per chapter (it cannot blend); several unfinished renders; rendering only the frames an edit changed.

**Not done, and not tested:** a full disk; project files near their 300 MB limit because of several large models.

## D-074 - A 3D laptop for videos and sites (v0.27)
- **The model** (`src/render/laptop.js`) is made in code, a plain laptop of no brand: a metal base, keyboard, trackpad, ports, hinge and a lid that opens. Its screen is 16:10, the shape of the computer tour's photographs (1440 × 900), and is drawn after tone mapping as the phone's is. The base hides the screen where it stands in front.
- **`form/device3d`** gains `device: 'laptop'` and `open`. The lid opens once, over 1.4 s, when half the view is on screen; under reduced motion it is open from the start. Without WebGL a flat CSS laptop shows the image. The lab's device tile switches between the two.
- **The `laptop` video style:** the opening line while the laptop arrives and opens, the computer tour on its screen, the closing card. The whole laptop stays in frame in every format.
- **The `laptop` composer section** shares the phone section's behaviour (D-069): up to five screenshots, buttons, keys, the scroll, use as the page's opening. It stands large below its text by default, or beside it, and uses the full-size image.

**Considered and left out:** a separate component and section implementation (nearly all of it would repeat the phone's); a tablet; a phone and a laptop together in one shot.

**Not done, and not tested:** real graphics cards and phones; screen readers.

## D-075 - Downloading a film as video, GIF or animated WebP (v0.28)
On 1 Jan 2027 the owner was offered five next steps and chose four. They ship together as v0.28 (D-075 to D-078). A control screen for the video tool was the one left. [Design](superpowers/specs/2027-01-01-v0.28-design.md).

- **"Video or GIF"** beside each kept film in the film studio makes a clip from the film's own frames, in the browser. Nothing is rendered in 3D again, so films made before v0.27 work too.
- **Choices:** square, 16:9 or 9:16; 4, 6 or 10 seconds; forward and back, or forward only; a dark, light, chosen or transparent background. A preview shows the framing. The file is made with progress and Stop, shown, and then downloaded.
- **Sizes:** video 720 px on its shorter side at 30 fps, GIF 360 px at 12 fps, WebP 480 px at 15 fps.
- **Looping.** Forward and back is the default, so the clip loops without a jump. A film that ends where it began, such as a full turn, defaults to forward only.
- **Framing.** The product fills most of the clip. An edge the product runs off in the film stays at the clip's edge; other edges of the film's frame fade. Between two film frames the two are mixed.
- **Files, with no dependency.** Video uses WebCodecs: H.264 in an MP4 where the browser has it, else VP9 or VP8 in WebM, and the panel says which. GIF has one palette of up to 255 colours and stores only changed pixels. WebP frames come from the browser's encoder. A file type the browser cannot make is not offered.

**Considered and left out:** MediaRecorder (real time, and frames drop on a busy machine); an FFmpeg build in WebAssembly (large, and another licence); text over the clip; rendering the 3D scene again at the clip's size.

**Not done, and not tested:** Safari and Firefox; the files in messaging apps. A transparent GIF loses the soft shadow, and the panel says so.

## D-076 - A client's 3D model in the live opening and the configurator (v0.28)
- **Choosing.** The editors of the 3D opening and the configurator take a `.glb` file, chosen or dropped. It is checked as in the film studio (D-070) and kept in IndexedDB. A kept model can be chosen again in other sections; the same file is kept once.
- **Weight.** Visitors download the model, so the limit is 25 MB, and over 8 MB or 300,000 triangles the editor and the quality check warn. The editor also says that visitors can download the file.
- **The opening** shows the model's own materials, or the preset material and colour.
- **The configurator** changes one part of the model or all of it. Parts are the model's materials, the largest surface first, and the largest is chosen at first. A colour alone recolours the part; a finish replaces its material. "Original" can come first among the options.
- **Loading and fallback.** A still of the model is made when it is added. It shows while the model loads and where 3D is unavailable or the model fails; no stand-in shape appears. The configurator then notes that the picture is still.
- **Where it goes.** The export ships `assets/models/<id>.glb` and `.png` once. Project files add its name and parts. A model missing from this browser fails the quality check and is left out of the export. The client page shows a stand-in.

**Considered and left out:** Draco, Meshopt and KTX2 (their decoders are not vendored); simplifying heavy models in the browser; a finish per part; live models in 3D stories, which take films.

**Not done, and not tested:** animations inside a GLB are not played. Real phones and large textured client models.

## D-077 - Several sites in the composer (v0.28)
- **"My sites"** at the top of the panel lists the sites kept in this browser, with when each was left, its pages and open notes. A site can be opened, duplicated, renamed in the list, or deleted after asking.
- **Opening beside.** A new site, a project file of another site and a share link to another site open in a place of their own, and the current site stays in the list. The same site's file or link replaces it as before, with Undo; if that site waits in the list, it is opened first. An untouched demo is replaced. "Apply template" still replaces the current site.
- **Duplicating** gives the copy a new id, so clients' replies stay apart, and leaves notes and marks behind. Photos, films and models are shared.
- **Storage.** The open site stays under `studio-composer:v1`, so everything that reads it works unchanged. Each other site has a key of its own with its project-file state. A switch that storage refuses changes nothing and says why. Where storage is blocked, opening replaces as before.
- **Across sites.** Photos and films used by any site count as in use, and deleting a model names the other sites that use it. A client's reply, and a film coming back from the studio, open the site they are for. A tab left on a site that another tab put away saves into that site's place.
- Switching starts a fresh Undo history and waits for an export, a check or a save to finish.

**Considered and left out:** IndexedDB for sites (the composer reads its site synchronously at start); Undo across a switch; syncing between computers, which project files serve.

**Not done, and not tested:** how many sites fit depends on the browser's local storage, usually about 5 MB. Two tabs editing the same site still overwrite each other, as before.

## D-078 - Portfolio reels and tours through inner pages (v0.28)
- **`--pages all`**, or a list such as `--pages home,services,about`, takes the tour through several pages in that order. Without it the tour stays on the home page, so earlier commands give the same videos. `all` leaves out empty pages and the accessibility page.
- **Stops.** Two a page and ten in all by default, at least one on every page; `--max-stops` sets the total, up to 16. An inner page is entered at its top, captioned with its name; later stops there carry the page's name beside their number. In the flat phone and the window the next page slides in; on the 3D devices it cross-fades. The window's address follows the page.
- The look, the opening line and the closing card come from the home page. Contact details it lacks are taken from the pages visited. Sample copy is checked on every chosen page. One page is open at a time.
- **`--reel a.zip b.zip …`** makes one video of 2 to 10 sites, in the order given. It is asked for by name, so two files given by mistake are still refused.
- **Its scenes.** An opening line over a fan of the sites; a short stretch of each site (two stops of 1.6 s) in that site's colours and fonts, with its number, name, main heading and address; a closing card with every site's first screen. Each site wipes in over the one before. Four sites make about 26 s.
- **Whose words.** The closing card never takes a client's details. `--brand`, `--cta` and `--contact` give the studio's own, `--title` the opening line and `--accent` the colour. The only words of the tool's own are "Selected work" / "עבודות נבחרות". The reel's language is that of most of its sites, or `--lang`.
- **Styles:** `combined`, `phone`, `camera`, `device`, `laptop`. The default is `combined` in the Studio too, so the 3D devices are not photographed for every site unasked. Formats, `--output`, `--preview`, `--sample` and `--studio` work as for one site.
- Each site's reel photographs are kept apart from its single-site photographs. Two different sites of one name get separate work folders; the same site twice is refused.
- **Fixed on the way:** a site in the friendly style names a spare font its export does not ship, which stopped the render. Fonts the export does not hold are now passed over.

**Considered and left out:** visiting inner pages by default (longer videos and captures unasked); clicking through the menu on camera; a phone and a computer together in one reel shot; a saved profile of the studio's details; music.

**Not done, and not tested:** reels of ten sites were checked in layout tests only; reels on the 3D laptop.
