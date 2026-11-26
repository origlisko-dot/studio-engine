# Creative directions and Design Brain
Branch dev/v5-creative-directions. V5 base 9368715 passed CI run 45794083886. No main changes. No paid dependencies.
Install Node 22+ and Python 3. In repo root run npm install --ignore-scripts --no-audit --no-fund; npm run serve.
Open http://127.0.0.1:8000/v5/directions/index.html?mode=cinema (or editorial or lab). Append &fallback to force SVG mode. Chapter controls, finish and rotation are available in all; native scroll story in cinema, editorial catalog manual chapters, lab range input separates generic mesh parts. No engineering instructions or actual product specs. PBR is procedural, not photographic.
Knowledge UI http://127.0.0.1:8000/v5/brain/index.html. npm run eval:design prints a 25-query authored evaluation with ranks. Test gate target Recall@5 >=0.8. No independent held-out claim or real model embeddings.
npm test; python tests/v5_creative_browser.py with Playwright installed. CI includes all prior regressions, screenshot artifacts. Visual art direction and physical device testing still require human review. Master plan remains in docs/master-plan.md.
