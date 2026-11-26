# V4 setup
Download branch dev/autonomous-creative-studio-v4. With Node 22+ and Python 3, from repo root:
1. npm install --ignore-scripts --no-audit --no-fund
2. npm run serve
3. Open http://127.0.0.1:8000/v4/index.html
Generate concept, edit/reorder sections, select theme and mobile preview, approve local HTML export. Import a JSON spec or CLI report; review sources and content independently. Exported HTML is a standalone concept, not a deployed site.
Deterministic CLI: node v4/run.mjs --brand "FORM" --brief "industrial product 3d" --lang en
Optional local model: install Ollama and approved local chat and embedding models yourself, then node v4/run.mjs --brand "FORM" --brief "industrial product 3d" --lang en --model LOCAL_CHAT_TAG --embed LOCAL_EMBED_TAG > proposal.json
Import proposal.json using the local file control. No automatic model download or paid API. Only mock protocol tested in CI; actual inference requires your installed runtime. Do not use private client data without permission; configure runtime offline.
Visual check: node v4/visual-check.mjs approved.png current.png diff.png 0.01
GLB validation: node v4/asset-check.mjs asset.glb
Tests: npm test; python tests/v4_browser.py (requires Playwright/Chromium).
V1–V3 preserved. Direct dependency versions pinned; lockfile and supply-chain audit pending.
