# Creative Intelligence V3 — research and decision record (2026-11-26)
Source-backed candidate evaluation; this is not exhaustive, not a benchmark, and not a security or legal audit.
- Three.js https://github.com/mrdoob/three.js : MIT; preserve exact V2 version 0.180.0. Use native mesh geometry, MeshPhysicalMaterial, RoomEnvironment/PMREM and original ShaderMaterial backdrop. No new framework.
- https://github.com/mrdoob/three.js/blob/dev/docs/pages/GLTFExporter.html.md : use exporter addon to emit GLB; custom backdrop is not exported. Export only original geometry/materials, no HDR assets. Validate GLB header and JSON mesh/material presence; not full Khronos validator.
- https://github.com/google/model-viewer : Apache-2.0, useful for simple embeds but less flexible for custom camera/shader composition; deferred.
- https://github.com/motiondivision/motion : MIT open core; good gesture/spring layer, deferred because explicit editable timeline needs native interpolation and no extra dependency.
- https://github.com/theatre-js/theatre : Apache core, AGPL-3.0 editor. Avoid copying editor or introducing reciprocal license requirements without legal review; implement original normalized keyframes.
- https://github.com/blender/blender : GPL tool, suitable for offline modeling, not embedded. No installation or model assets imported.
- https://github.com/dequelabs/axe-core : MPL-2.0, pinned 4.10.3 dev-only accessibility tests. Automated WCAG tagged checks are not compliance certification.
- https://github.com/mapbox/pixelmatch : pixel comparison candidate; deferred until approved, deterministic baseline screenshots. Current CI captures an actual screenshot but does not perform pixel regression or aesthetic scoring.
- https://github.com/agentskills/agentskills : original portable skills, no third-party scripts.
- https://github.com/motiondivision/ai-kit : useful motion skill and tool reference. Do not install remote scripts or assume premium features are free.
- https://ollama.com/blog/structured-outputs : optional localhost vision adapter using JSON schema and independent validation; requires user-installed, properly licensed vision model. No model selected, downloaded, or called in CI. Screenshot findings are hypotheses, not autonomous verification.
- Design pattern examples: https://www.apple.com/ and https://tympanus.net/codrops/2026/01/09/the-spark-engineering-an-immersive-story-first-web-experience/ ; four original pattern records with keyword search. No scraping, embeddings, learned model or claims of current trend coverage.
## Next
Real-device visual review, pixel baselines, performance budgets, GLB validator and optimized textures, timeline editor polish, reproducible dependency lock, actual local model evaluation, client asset provenance. No client deployment, paid API or purchases. CI consumes existing GitHub quota.
