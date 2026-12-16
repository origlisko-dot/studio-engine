# Performance (synthetic)

**These numbers are synthetic.** They come from `tools/perf/measure.py` in headless Chromium with SwiftShader (WebGL on the CPU) on one Linux development machine (8 CPUs). They are useful for comparing versions on that machine and for catching regressions. They are not real-device, real-GPU or field (RUM) data and must not be quoted as such (D-027). The production targets in `docs/production.md` (LCP, INP, CLS at the 75th percentile) can only be checked with real users' data, which does not exist yet.

Raw data: `docs/perf-v0.5.json` (10 Dec 2026, 17:00) and `docs/perf-v0.6.json` (10 Dec 2026, 20:47), three runs per page, Chromium headless shell 159.0.8154.6. The v0.6 file was measured on the final v0.5 code, after story3d's auto quality began to start at the low tier on software GL. The v0.5 file was measured before that change. The medians below were computed from those files.

| Page, viewport | Data | Ready (ms) | First 3D frame (ms) | Transferred (KB) | Long tasks: count / total / longest (ms) | Scroll frame interval: median / p95 (ms) | story3d tier |
|---|---|---|---|---|---|---|---|
| `index.html` 1440×900 | v0.5 | 87 | 748 | 2752 | 2 / 5928 / 4703 | 16.7 / 1466.6 | high |
| `index.html` 1440×900 | v0.6 | 115 | 1202 | 2754 | 6 / 2819 / 695 | 16.7 / 566.7 | low |
| `index.html` 390×844 | v0.5 | 88 | 681 | 2752 | 4 / 1655 / 664 | 16.7 / 450 | medium |
| `index.html` 390×844 | v0.6 | 119 | 608 | 2754 | 6 / 1834 / 996 | 16.7 / 166.7 | low |
| `catalog.html` 1440×900 | v0.5 | 132 | – | 2754 | 4 / 710 / 472 | – | – |
| `catalog.html` 1440×900 | v0.6 | 182 | – | 2757 | 5 / 780 / 208 | – | – |
| `composer.html` 1440×900 | v0.5 | 90 | 3415 | 2804 | 4 / 984 / 448 | – | – |
| `composer.html` 1440×900 | v0.6 | 128 | 634 | 2810 | 4 / 647 / 210 | – | – |

How to read it:
- "Ready" is the time until the page sets `data-ready`. "First 3D frame" is the time until the 3D components report their engine and draw.
- Long tasks are main-thread tasks over 50 ms. The tool does not say what caused them. On software GL, WebGL work (shader compilation, building the lighting environments, drawing) runs on the CPU and is the likely main source.
- About 2.7 MB is transferred because the unminified Three.js build (about 2.6 MB) loads on the lab, catalog and composer pages. An exported site without 3D sections does not include it (D-026).
- The worst story3d stalls dropped after the tier change (longest task 4703 → 695 ms on the 1440 px lab), but the first 3D frame on that page got slower. Both numbers are from software rendering, so neither says anything about a real GPU.

Not measured: real GPUs, phones, Safari and Firefox, network throttling, and the v0.6 video export. The export's encoding speed was measured separately on one laptop, see D-033.

Re-run (needs Playwright, see README):
```sh
python3 tools/perf/measure.py --out docs/perf-vX.json --runs 3
```
