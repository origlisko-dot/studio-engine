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
"Export video" records one 360° turn of the current view (`videoSeconds`, default 6) with `canvas.captureStream(0)` + `MediaRecorder` (VP9 WebM, then VP8, then MP4, whichever the browser supports) at up to 30 fps and 8 Mbit/s. Each frame is pushed with `requestFrame()` after it is rendered, and the rotation follows elapsed wall-clock time, so the clip always lasts the requested length and makes exactly one turn; a slow GPU produces fewer frames (choppier), never a slow-motion clip. During recording the component's own render loop is paused, the final-render accumulation is off, and the buttons are disabled; the previous rotation and settings are restored afterwards. The button is hidden where `MediaRecorder` does not exist. Not done: frame-exact offline encoding (WebCodecs + a WebM muxer) — it would give smooth clips on slow machines but needs a muxer we would have to write or vendor.

## D-032 — Specs and quote sections, a "Dark launch" template and a template picker (v0.6)
Two text-only section types: `specs` (a definition list from a JSON `rows` field, stacked to one column on phones) and `quote` (blockquote + caption). They mount no component, so they cost nothing to load and export only CSS. A second template, "Dark launch", uses them together with the v0.6 materials and lighting (obsidian under noir in the hero; pearl, frosted and gallery light in the story chapters). Like the demo template, every string is sample copy: spec values say "(example)", the table note says they are not measurements, and the quote is labelled a placeholder to be replaced by a real approved quote or removed (AGENTS.md: no placeholders presented as real). "Apply template" replaces the page with the picked template; because of D-028 that step can be undone. Adding a section type takes its sample copy from whichever template has it.
