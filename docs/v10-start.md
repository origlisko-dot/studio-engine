# V10 launch
Use branch dev/v10-unified-studio-os. Install Node 22+ and Python 3. From repo folder:
npm install --ignore-scripts --no-audit --no-fund
npm run build:studio
npm run serve
Open http://127.0.0.1:8000/v10/index.html.
Create project, edit pages, add GLB and select it, optionally import V6 scene JSON (matching asset), generate a component or import V9 proposal, run quality checks and save. Load saved projects from same browser/origin. Refresh and inspect all pages before approving ZIP export; extract ZIP and open index.html.
Local models: optional V9 CLI, not live inside V10; no model downloaded. Legacy labs accessible via sidebar. No paid services or deployment. Run npm test and python tests/v10_browser.py with Playwright/Chromium installed.
