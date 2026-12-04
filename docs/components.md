# Component registry v0.2

Source of truth: `src/registry.js` (list) and `meta` in each `src/components/<key>.js` (params, fallback, cleanup, limitation). The catalog page (`catalog.html`) renders this registry, so docs and demos cannot drift; `tests/smoke.py` checks that every JSDoc typedef matches `meta.params`.

| ID | Module | Technology | Interaction | Fallback | Current limitation |
|---|---|---|---|---|---|
| form/webgl | `src/components/webgl.js` | WebGL 1 | Orbit by drag or ArrowLeft/Right, pause/resume | Canvas 2D software mesh → text message; WebGL context loss degrades to the software mesh | Generic procedural bottle, no GLB loading, no real product dimensions |
| form/magnet | `magnet.js` | CSS transform + pointer | Bounded pull toward the pointer; native button | Plain button on touch / reduced motion | Demo action only |
| form/morph | `morph.js` | CSS transitions + `aria-pressed` | Shape change on hover and click/tap | Instant change under reduced motion | Demo state only |
| form/material | `material.js` | CSS perspective + custom properties | Pointer light and tilt | Static styled button on touch / reduced motion | Approximate lighting, not physically based |
| form/type | `type.js` | CSS stagger | Replay button | Text stays readable (`aria-label`), no animation under reduced motion | Single-line demo effect; per-letter split is not suitable for Arabic (use `splitBy: 'word'`) |
| form/scroll | `scroll.js` | Native scroll + IntersectionObserver | Scroll inside the region | Chapters fully visible without IntersectionObserver | Region-local story, not page-wide cinematic scroll |
| form/field | `field.js` | Canvas 2D | Particles repelled by the pointer | Static gradient without Canvas 2D; one static frame under reduced motion | Decorative only |

## Contract every component follows

```js
import { mount } from './src/components/magnet.js';
const handle = mount(document.querySelector('#slot'), { label: 'Explore' }); // params are all optional
handle.destroy(); // idempotent
```

- `mount(el, params)` builds its DOM inside `el`, adds the classes `fe` and `fe-<key>`, sets `data-fe="<key>"`, and returns `{ el, destroy }`.
- Params: declared once in `meta.params` (name, kind, type, default, description, and min/max or allowed values). Unknown params and params of the wrong type are ignored with a `console.warn` and the default is used; numbers are clamped. Nothing throws because of a bad param.
- `mount` throws (`TypeError`) if `el` is not an element, and `Error` if `el` already has a mounted component.
- `destroy()` removes every listener, `requestAnimationFrame`, `IntersectionObserver`, `ResizeObserver`, timer and motion subscription the component created, releases WebGL resources, empties `el` and removes the classes/data attributes it added. `tests/smoke.py` checks this for all seven components by counting listeners/RAF/observers/timers before mount and after destroy.
- Heavy canvases (`form/webgl`, `form/field`) render only while the element is on screen **and** the tab is visible (IntersectionObserver + `visibilitychange`). They expose their state for debugging and tests as `data-fe-state` (`running`, `static`, `paused-offscreen`, `paused-hidden`) and `data-fe-frames`.
- Callbacks (`onActivate`, `onToggle`, `onReplay`) are params; components never touch the page's status line themselves.

## Global controls
- `--accent` and `--speed` CSS custom properties on the page (palette and speed controls). Components read them with defaults, so they also work on a page that defines neither.
- Reduced motion: `src/core.js` exports `motion` (starts from the OS preference; the lab toolbar toggles it and mirrors it as `html.reduced`). JS-driven motion (rotation, field animation, magnetic pull, tilt) follows it; CSS motion is disabled by `html.reduced` and by `@media (prefers-reduced-motion)`. **Speed affects CSS transitions only**, not rotation or the particle field.
- Direction: `dir="rtl"` on `<html>` (or any ancestor of a component). Layout uses logical properties (`inset-inline-*`, `padding-inline`, `text-align: start`); arrow glyphs are mirrored with `--fe-flip`; negative letter-spacing is dropped in RTL.

## RTL / Hebrew
- The LTR/RTL toggle in the toolbar (or `?dir=rtl` in the URL) switches `dir`/`lang`, translates the page chrome and remounts every component with Hebrew demo strings (`src/i18n.js`). The Hebrew is demo copy, not client content, and has not had a native-speaker proofread.
- Automated checks cover: no horizontal overflow, nothing outside its tile, mirrored positions of the orbit button, HUD, arrow glyph and chapter caption, computed `direction: rtl`, Hebrew strings reaching the components. Visual taste (kerning, line height, font choice) is not automated.

## Copy ID
Copies the registry ID (e.g. `form/webgl`), not component source. The clipboard needs HTTPS or localhost; otherwise the ID is shown in the status line.

## Not done yet
No packaging (npm), no TypeScript build (types are JSDoc only), no Storybook, no integration into a real client site, no GLB loading. These are optional later steps, not implied by this build.
