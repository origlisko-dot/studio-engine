# V7 local setup
Download dev/v7-creative-website-factory. Node 22+ and Python 3.
npm install --ignore-scripts --no-audit --no-fund
npm run build:v7
npm run serve
Open http://127.0.0.1:8000/v7/index.html.
Generate brief, edit sections, apply a scene preset or import V6 timeline JSON. Choose procedural shape or import a matching GLB with embedded static PNG; no JPEG/KTX2/Draco/animated assets. Refresh preview explicitly. Save current or backup slot locally; use load after reload. Check preview and approve export. The downloaded HTML embeds the runtime and model; no remote hosting or purchases. It contains draft content, no actual customer transactions.
Run npm test and python tests/v7_browser.py (Playwright + Chromium required). GitHub Actions runs regressions and captures preview/export. Dependency lockfile still pending; install and CI use account quotas. Actual aesthetic review and device performance are separate gates.
