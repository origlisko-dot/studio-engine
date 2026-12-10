# Component registry v0.5

Source of truth: `src/registry.js` (list) and `meta` in each `src/components/<key>.js` (params, fallback, cleanup, limitation). The catalog page (`catalog.html`) renders this registry, so docs and demos cannot drift; `tests/smoke.py` checks that every JSDoc typedef matches `meta.params`.

| ID | Module | Technology | Interaction (v0.3) | Fallback | Current limitation |
|---|---|---|---|---|---|
| form/studio3d (new, v0.4) | `src/components/studio3d.js` + `src/render/stage.js` | Three.js r187 (vendored): WebGL 2, MeshPhysicalMaterial, PMREM procedural IBL, VSM soft shadows + contact shadow, GTAO, UnrealBloom, Bokeh DOF, SMAA/FXAA, vignette, ACES/AgX | Damped orbit (drag, arrows), zoom (wheel, pinch, `+`/`-`, `0` reset; `enableZoom`, initial `zoom`), selects for material / lighting / camera, turntable, progressive Final render, Export PNG (2×), Load .glb / drag-and-drop / `modelSrc`. Params: `shape`, `material` (11), `color`, `lighting` (5), `camera` (5), `enableZoom`, `zoom`, `toneMapping`, `exposure`, `quality` (auto/low/medium/high/ultra), `maxPixelRatio`, `ao`, `bloom`, `dof`, `vignette`, `contactShadow`, `turntable`, `turntableSpeed`, `finalRender`, `samples`, `modelSrc`, `allowDrop`, `applyMaterialToModel`, `controls`, `engine`, `ui` (object), `onModelLoad`, `onRenderComplete`. Handle: `snapshot()`, `loadModel()`, `info()`, `setQuality()` | form/webgl `engine:'basic'` when Three fails to load, WebGL 2 is missing or the context is lost (`data-fallback-reason`) → Canvas 2D → text | Final render is supersampling, not path tracing; procedural environments, not HDRIs; GLB without Draco/KTX2; heavy on low-end GPUs (auto tier steps down after slow frames) |
| form/webgl | `src/components/webgl.js` | WebGL 1 (`engine:'auto'` delegates to studio3d) | Orbit + tilt by drag or arrow keys; zoom by pinch, ctrl+wheel (or wheel while focused), `+`/`-`, reset with double-click or `0`. Params: `shape` (bottle/vase/capsule/torus), `material` (satin/metal/glass/clay), `color`, `lightAngle`, `lightIntensity`, `zoom`, `enableZoom`, `autoQuality`. `engine:'auto'` forwards zoom, enableZoom, rotationSpeed, autoRotate and autoQuality; a custom light angle or intensity stays here | Canvas 2D software mesh with per-face lighting → text message; context loss degrades to the software mesh | Procedural shapes only, no GLB loading; `autoQuality` lowering has not been observed to trigger in tests |
| form/magnet | `magnet.js` | CSS transform + pointer | Bounded pull (`pullX`, `pullY`, `radius`, `maxOffset`), arrow parallax, optional `spring` easing and `vibrate` | Plain button on touch / coarse pointer / reduced motion | Demo action only; `vibrate` untested on devices |
| form/morph | `morph.js` | CSS transitions + `aria-pressed` | Cycles through `states` (rect, pill, circle, blob, ticket, square) on click; optional `cycleMs` auto-advance (only while visible, never under reduced motion); `onChange` | Instant change under reduced motion | Demo state only |
| form/material | `material.js` | CSS perspective + custom properties | Pointer light and tilt; `preset` (graphite/glass/metal/paper/holo), `glare`, `depth`, `maxTilt` | Static styled button on touch / reduced motion | Approximate lighting, not physically based |
| form/type | `type.js` | CSS keyframes + timers | `effect` rise/wave/scramble/split/blur, `runMs`, `autoplay` when first visible, `play()` handle method | Final text shown at once under reduced motion; `aria-label` keeps it readable | Single line; per-letter split not suitable for Arabic (use `splitBy: 'word'`) |
| form/scroll | `scroll.js` | Native scroll + IntersectionObserver | Up to 8 chapters, vertical or horizontal, progress bar (`role=progressbar`), nav dots (`aria-current`), optional snap | All chapters visible without IntersectionObserver | Region-local story, not page-wide scroll |
| form/field | `field.js` | Canvas 2D | `mode` repel/attract/vortex/flow, `strength`, `dotSize`, `adaptive` density from measured draw cost | Static gradient without Canvas 2D; one static frame under reduced motion | Decorative only |
| form/spotlight (new) | `spotlight.js` | CSS gradients + render loop | Eased light and optional ring cursor follow the pointer and reveal a grid; returns to centre on leave | Static centred light on touch / reduced motion | Decorative |
| form/compare (new) | `compare.js` | Native `<input type=range>` + `clip-path` | Before/after slider by drag, click or keyboard; correct in RTL | Procedural panels if an image fails (`data-image-error`) | Default panels are procedural, not real photos |
| form/marquee (new) | `marquee.js` | CSS keyframes | Endless ticker, `speed`, `direction`, `pauseOnHover`, pause/play button (WCAG 2.2.2) | Static wrapped list under reduced motion; pauses offscreen | Text items only |
| form/counter (new) | `counter.js` | RAF count-up + `Intl.NumberFormat` | Counts up when first visible (or on load), replay button, `locale`, `easing`, prefix/suffix/decimals | Final values at once under reduced motion, including when it is turned on mid-count; screen readers get the final values | Default figures are labelled samples, not real metrics |

## form/story3d (v0.5)
Scroll-driven 3D story built on the studio3d renderer. Params: `chapters` (array of `{kicker, title, body, lighting, material, explode, camera:{az, el, dist, ty}}`; defaults are 5 labelled sample chapters), `shape` (`cylinder`|`bottle`), `color`, `chapterLength` (viewport heights per chapter), `smoothing`, `quality` (`auto`|`low`|`medium`|`high`), `maxPixelRatio`, `showRail`, `sampleLabel`, `ui` (strings), `engine` (`auto`|`text`), `onChapter(i)`.
Handle extras: `chapter()`, `progress()`, `goTo(i)`, `info()`. Data attributes: `data-chapter`, `data-chapters`, `data-mode` (`scroll`|`stills`|`text`), `data-engine` (`three`|`none`|`text`), `data-tier`, `data-progress`, `data-fallback-reason`.
Fallbacks: reduced motion renders one still per chapter and shows them as a list (no scroll-linked motion); no WebGL 2, Three.js not loadable, context lost, or `engine:'text'` give the text list. Paused offscreen by the shared render loop; `destroy()` disposes the stage, environments and listeners. A scroll container may set `data-fe-scroller` so the story measures that box rather than the window.

## Timeline (`src/core/timeline.js`, v0.5)
`createTimeline()` → `.track(name, keys)`, `.sample(t)`, `.value(name, t)`, `.duration()`. Keys are `{t, v, ease}`. `easings` has the CSS curves, back/elastic/bounce and `spring`; `cubicBezier(x1,y1,x2,y2)` and `spring({stiffness, damping, mass})` make custom ones. Drivers: `playTime(tl, {speed, loop, yoyo, onUpdate}, scope)` and `linkScroll(tl, el, {onUpdate, smoothing, scroller}, scope)`; both stop when the scope is cleaned up. Usable by any component.

## Composer (`composer.html`, v0.5)
Section types: header, hero 3D (studio3d), story (story3d), statement (type), features, compare, counter, marquee, CTA (magnet), footer. Reorder by buttons or drag, edit copy in English and Hebrew (RTL preview), edit params, preview desktop/mobile, export a static site zip (D-026). The bundled template is sample copy.

## Contract every component follows

```js
import { mount } from './src/components/magnet.js';
const handle = mount(document.querySelector('#slot'), { label: 'Explore' }); // params are all optional
handle.destroy(); // idempotent
```

- `mount(el, params)` builds its DOM inside `el`, adds the classes `fe` and `fe-<key>`, sets `data-fe="<key>"`, and returns `{ el, destroy }`.
- Params: declared once in `meta.params` (name, kind, type, default, description, and min/max or allowed values). Unknown params and params of the wrong type are ignored with a `console.warn` and the default is used; numbers are clamped. Nothing throws because of a bad param.
- `mount` throws (`TypeError`) if `el` is not an element, and `Error` if `el` already has a mounted component.
- `destroy()` removes every listener, `requestAnimationFrame`, `IntersectionObserver`, `ResizeObserver`, timer and motion subscription the component created, releases WebGL resources, empties `el` and removes the classes/data attributes it added. `tests/smoke.py` checks this for all eleven components by counting listeners/RAF/observers/timers before mount and after destroy.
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
No packaging (npm), no TypeScript build (types are JSDoc only), no Storybook, no integration into a real client site, no GLB loading. These are optional later steps, not implied by this build.
