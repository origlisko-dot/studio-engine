# The 3D phone: a `device` style for the promo videos, on the studio's own renderer (v0.24, D-068)

Design approved by the owner on 30 Dec 2026. The decision log entry (D-068) is written when the version lands, as the project does; this document is the design that precedes it.

## Goal and scope

A real 3D phone — body, screen, metal frame, studio light and reflections — rendered by the studio's own 3D engine (`src/render/stage.js`), shown in the promo videos as a new style, `device`. The core is built from the start as a registered component (`form/device3d`) under the project's full component contract, so the next version (mounting it in the composer as a section type) receives it ready-made. The flat `phone` style stays as it is, so the two can be compared.

Out of scope here: a laptop (a second shape on the same core, later); the composer section integration; anything that needs Blender (the model is procedural, on the vendored Three.js, like the v0.4 rigs).

The owner chose, in order: the device appears both in the videos and in the sites; the phone comes first; the video style is built first; the phone is photographed frame by frame (approach A), not rendered live inside Remotion and not pre-rendered in Blender.

## The core in the renderer (`src/render/stage.js`)

- **The model.** A procedural phone as part of the stage's existing parts system: a rounded body, a steel frame, a glass screen with rounded corners, a small camera detail on the back. The screen's aspect matches the phone-device tour photographs (390 × 844), so a photograph shows on it 1:1, uncropped.
- **A screen that shows an image.** A new stage capability: a part with the role `screen`, its material a texture of an image with moderate emissive, so it reads well under studio light. The image can be swapped per frame.
- **Transparent rendering.** `createStage(container, { alpha: true })`: the WebGL renderer is created with alpha, the scene background and the visible cove are dropped, and the environment light stays (the procedural IBL), so reflections still work and the phone's photographs composite over anything — the video Backdrop is graded, not flat, so matching a background colour would not blend. The contact shadow is checked on a transparent ground; if it does not read well, the tool's frames drop it and the Remotion part draws a soft shadow ellipse under the phone instead (deterministic and cheap).

## The component `form/device3d` (`src/components/device3d.js`)

Under the full component contract:

- `meta` with documented params: the screen image (URL), frame colour, lighting, camera, rotation speed, quality tier.
- `mount(el, params) -> { destroy() }`, listeners and observers cleaned up as every component does.
- Fallback where WebGL is unavailable: the screen image shown flat in a CSS phone frame.
- Reduced motion respected: no auto-rotation.
- RTL-safe.
- Registered in `src/registry.js`, shown in the lab and the catalog, with the lifecycle, params and RTL checks in `tests/smoke.py` that every component gets.

## The video style `device` (`tools/video`)

- **The plan** (`lib/device.mjs`, new): pure functions mapping the existing tour plan to the phone — at each stop the phone rests showing that stop's photograph; between stops the screen scrolls (the intermediate tour photographs) while the phone drifts a few degrees; a slow continuous rotation keeps the reflections moving. The photographs are the phone tour's (390 × 844), which fit the screen 1:1; the desktop tour is not used. Timing constants beside `TIMING`.
- **Photographing.** `make.mjs --style device` (and `all` includes it) opens a small page in the repo (`device.html`) that mounts `form/device3d` with params from the query; per frame it sets the screen to tour photograph *k* and the angle from the plan, advances Playwright's clock, waits for the rendered frame, and photographs a transparent PNG. It reuses the tour photographs already made — the site is not photographed twice. A frame equal to the one before is stored once, as the tour does.
- **The composition** (`src/Device.jsx`, new): the phone frames over the Backdrop, with the existing captions, Hook and EndCard, including SafeCheck and the "Sample content" label. `STYLES` gains `device`; the props carry the frame list as `props.device`, the way `props.tour` does. The Studio works as it does.

## Tests and documentation

- Unit tests: the device plan (rests, angles, drift), the style's props, the command line.
- `tests/smoke.py`: the new component under its full contract.
- End to end: one `device` video at quarter scale, with the usual file checks, plus a check that the phone frames are transparent PNGs.
- CI as usual; SwiftShader already renders studio3d in the checks and the phone scene is smaller than it. If CI time grows too much, the end-to-end test uses fewer stops and frames.
- `docs/decisions.md` (D-068), `docs/verification.md`, `README.md` (the component list, the tool's styles), `docs/components.md`.

## Risks

- Per-frame render time under SwiftShader in CI — medium quality tier, measured, and the end-to-end test shrinks if needed.
- The contact shadow on a transparent ground — the fallback above.
- PNG file sizes — a repeated frame is stored once, as the tour does.
