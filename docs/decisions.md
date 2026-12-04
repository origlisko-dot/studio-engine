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
