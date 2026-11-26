# V7 Creative Website Factory
Base V6.1 38ebbc7: CI 45800787411 completed success. Work only dev/v7-creative-website-factory. No deployment, purchases, cloud model or paid API.
## Plan and gates
1. Retain V6.1 regression suite; verify completed CI.
2. Extend restricted binary GLB intake to embedded static PNG only (8 images, 16 textures, max 2048 each, 8 Mi pixels aggregate; retain 5 MiB and geometry budgets). Reject URIs and unsupported compression, JPEG, animated PNG, animation/skins. Allow only loader-created blob URLs. Close owned ImageBitmap on cleanup. Not a full security validator; use official Khronos CLI separately, approved assets only.
3. Assemble allowlisted site with exactly one 3D section, reusable V6 scene spec and camera timeline. Native scroll plus manual range and reduced-motion fallback. Import V6 scene JSON; preserve exact GLB fingerprint. No multi-page routing, free-form code, or functional order backend.
4. Build section editor, composition selector, Design Brain retrieval and source display. Explicit preview refresh to avoid expensive rerenders. No live model; rules and curated sources.
5. Persist project and ArrayBuffer in IndexedDB transaction, two explicit slots (current/backup). Validate on save/load. Storage is browser-local, not cloud backup; no autosave or multi-user. Export is standalone website, not a project backup format.
6. Bundle runtime with pinned esbuild, preserve Three.js MIT notice. Render standalone HTML with embedded runtime and model, sandboxed preview, CSP no remote requests. Require approval after refreshed preview; not a production authorization boundary.
7. Test binary texture, rejected invalid data, site schema and escaping, fingerprint, actual browser rendering, save/reload, offline exported HTML, mobile controls and prior regressions. Acceptance requires successful CI and independent human visual/device review; no production release.
## Research
- https://github.com/mrdoob/three.js/blob/dev/docs/pages/GLTFLoader.html.md and https://github.com/mrdoob/three.js/blob/dev/manual/pages/how-to-dispose-of-objects.html — loader and ImageBitmap resource lifecycle.
- https://github.com/KhronosGroup/glTF/blob/main/specification/2.0/schema/image.schema.json — embedded bufferView image MIME.
- https://github.com/KhronosGroup/glTF-Sample-Assets — future reference fixtures; current test fixture is generated internally.
- https://github.com/donmccurdy/glTF-Transform — future texture compression/resize after measuring visual fidelity.
- https://github.com/GrapesJS/grapesjs/blob/dev/docs/getting-started.md — serializable component model and local storage patterns.
- https://github.com/jakearchibald/idb — IndexedDB transaction patterns; use native API instead of new dependency.
- https://github.com/evanw/esbuild — local MIT bundler; dev-only, pinned version 0.25.12. No paid libraries.
