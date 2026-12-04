# Verification

Only results actually observed are listed. Re-run with `python3 tests/smoke.py` (see README).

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
