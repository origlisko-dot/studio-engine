# Advanced Creative Production V6 — research (2026-11-26)
V5.1 base 60452cc, CI 45795501286 passed, 15 JS and 2 Python tests; authored retrieval benchmark 25/25 rank 1, not independent. No known failing test to fix.
- Three.js GLTFLoader https://github.com/mrdoob/three.js/blob/dev/docs/pages/GLTFLoader.html.md : use parseAsync with local ArrayBuffer and manager blocking URLs; retain pinned 0.180.0.
- Khronos glTF https://github.com/KhronosGroup/glTF and https://github.com/KhronosGroup/glTF-Validator : binary delivery and format validation; preflight is intentionally restricted, not full validation. Existing CLI validator retained.
- Three.js MeshPhysicalMaterial https://github.com/mrdoob/three.js/blob/dev/docs/pages/MeshPhysicalMaterial.html.md : clearcoat, transmission, anisotropy, iridescence; transmission costs more GPU work. Optical liquid look is a material, not fluid simulation.
- RoomEnvironment/PMREM https://github.com/mrdoob/three.js/blob/dev/docs/pages/RoomEnvironment.html : procedural reflection lighting without external HDRI.
- glTF Transform https://github.com/donmccurdy/glTF-Transform : MIT, compression/optimization candidate; deferred until texture/decoder support and measured budgets.
- React Three Fiber and Drei https://github.com/pmndrs/react-three-fiber and https://github.com/pmndrs/drei : MIT scene abstractions; no React migration in this increment.
- postprocessing https://github.com/pmndrs/postprocessing : Zlib package, future effects; deferred pending GPU budget.
- Theatre.js https://github.com/theatre-js/theatre : editor AGPL, independent keyframe editor maintained.
- Tweakpane https://github.com/cocopon/tweakpane and Leva https://github.com/pmndrs/leva : parameter editing patterns; native accessible controls chosen.
All source research is a scoped technical review, not exhaustive benchmarking or legal audit; no external code/assets copied. No new npm dependencies, paid services, model downloads, deployment or main changes.
