# Studio Engine V2 — preview

The original index.html remains V1. V2 is in v2/lab.html and v2/workflow.html.
1. Download the development branch ZIP or clone it.
2. Install free Node.js 22+ and Python 3.
3. From the folder run npm install --ignore-scripts --no-audit --no-fund (installs exact Three.js version; no lockfile yet), then npm run serve.
4. Open http://127.0.0.1:8000/v2/lab.html. If installing packages is unavailable, skip npm install, run python -m http.server 8000 --bind 127.0.0.1, and use /v2/lab.html?fallback. This runs the SVG fallback, not actual Three.js.
5. Use /v2/workflow.html to enter evidence and manually approve design/release gates. LocalStorage and JSON export are for convenience, not secure production authorization.
6. Run npm test; browser tests require pip install playwright and playwright install chromium, then python tests/v2_browser.py. REQUIRE_WEBGL=1 makes missing WebGL a failing test. V1 smoke.py still runs in CI.

Current implementation: procedural product concept (unbranded), three camera chapters, selectable material, manual orbit, reduced motion, on-demand rendering, fallback, workflow DAG and original skills. No backend, no actual AI agent execution, no client ordering/payment, no model files, no deployment. Art direction is experimental. Browser tests are not a substitute for real device and professional accessibility review.
