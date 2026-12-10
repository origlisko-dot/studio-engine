# Verification

Only results actually observed are listed. Re-run with `python3 tests/smoke.py` (see README).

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
