# V5 — flagship integration fixture
Branch dev/v5-flagship-production, based on V4 commit d011c4f. Main unchanged.
Run Node 22+ / Python 3: npm install --ignore-scripts --no-audit --no-fund; npm run serve; open http://127.0.0.1:8000/v5/index.html.
This is an unbranded fictional industrial concept, not the client's approved design. Reuses V2 procedural WebGL product and motion camera; three native scroll chapters, finish switching and orbit buttons; static SVG if WebGL unavailable. Reduced-motion disables scroll-linked camera; manual controls remain available. No ordering, real product specs, price or customer data. Design is a technical integration fixture, not final art direction.
Tests: python tests/v5_browser.py (Playwright/Chromium, install dependencies first). Existing V1–V4 CI is preserved. Actual device/visual approval and V4 full CI still required before acceptance. No paid dependencies or deployments.
