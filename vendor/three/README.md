# Vendored Three.js

- Version: r187 (`three@0.187.0`), from the official npm package's `build/` and `examples/jsm/` folders.
- License: MIT, see `LICENSE` (copyright three.js authors).
- Contents: `three.module.js`, `three.core.js`, and only the addons Studio Engine uses: `addons/controls/OrbitControls.js`, `addons/environments/RoomEnvironment.js`, `addons/geometries/RoundedBoxGeometry.js`, `addons/loaders/GLTFLoader.js`, `addons/math/SimplexNoise.js`, `addons/postprocessing/*`, `addons/shaders/*`, `addons/utils/{BufferGeometryUtils,SkeletonUtils}.js`.
- Local change: every bare `'three'` import inside the addons was rewritten to a relative path (`../../three.module.js`), so the code works without an import map, CDN or bundler. No other edits.
- Why it is vendored and not installed: see `docs/decisions.md` D-018.
