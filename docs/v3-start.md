# V3 setup
Download branch dev/creative-intelligence-v3 or clone it. In repository folder with Node 22+ and Python 3:
1. npm install --ignore-scripts --no-audit --no-fund
2. npm run serve
3. Open http://127.0.0.1:8000/v3/index.html
Choose a model, material and backdrop. Scrub time, change camera sliders and save a keyframe, play six-second sequence, export timeline or GLB. Reduce-motion prevents autoplay; scrubbing is user-controlled. Design search uses literal words and four curated pattern records, not AI.
Use ?fallback to verify no-WebGL mode; export remains available if Three.js loads. WebGL initialization depends on device support.
Tests: npm test; python -m unittest discover -s tests -p test_local_critic.py; pip install playwright; playwright install chromium; python tests/v3_browser.py.
Optional AI screenshot critic: install Ollama yourself, choose an appropriately licensed vision model suitable for your hardware and run python v3/local_critic.py screenshot.png --model MODEL. No cloud calls; only local loopback, no automatic model pulling. The schema is tested; real inference not tested. Review suggestions manually. Do not submit private client screenshots without permission.
V1 and V2 preserved. No deployment, production permissions, model execution or full website generator. Exact direct dependency versions are pinned; a lockfile and supply-chain audit still needed.
