# Research and architectural decisions — 2026-11-26

Primary sources and disposition:
- Three.js MIT, https://github.com/mrdoob/three.js and https://github.com/mrdoob/three.js/blob/r180/package.json : integrated as exact 0.180.0, native ES module with procedural lathe geometry, PBR materials, camera keyframes, explicit rendering and a semantic SVG fallback. Pin is an intentionally known release, not a claim of latest. Upgrade and audit before production.
- glTF/GLB https://github.com/KhronosGroup/glTF and https://threejs.org/docs/pages/GLTFLoader.html : future asset interchange; no loader shipped yet. Asset rights and provenance separate.
- Motion MIT https://github.com/motiondivision/motion : candidate for gesture and spring orchestration; not installed. Native Web Animations/CSS and requestAnimationFrame are sufficient for the current scope.
- Lenis MIT https://github.com/darkroomengineering/lenis : candidate for sophisticated smooth scrolling; defer to preserve native scroll and keyboard behavior.
- GSAP https://gsap.com/community/standard-license/ : no-charge license allows website use but restricts some competing no-code animation builders; exclude from shared platform core unless reviewed.
- Playwright Apache-2.0 https://github.com/microsoft/playwright : integrated browser tests; axe-core MPL-2.0 https://github.com/dequelabs/axe-core : recommended accessibility testing, not installed yet.
- Agent Skills https://agentskills.io/specification : integrated original portable skill files, no external scripts copied. LangGraph MIT https://github.com/langchain-ai/langgraph : future durable agent runtime; not installed. Current workflow is a deterministic local DAG and evidence gates, not inference or independent agents.
- Ollama MIT https://github.com/ollama/ollama : possible local model runtime, model licenses and hardware separate; not connected. No model downloads or API fees.
- MDN https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API : animation lifecycle and reduced motion. Current engine uses CSS and rAF, not the Web Animations API itself.
- Design case studies: https://tympanus.net/codrops/2026/01/09/the-spark-engineering-an-immersive-story-first-web-experience/ and https://tympanus.net/codrops/2026/04/28/more-than-a-portfolio-building-a-scroll-driven-3d-world-with-something-to-say/ . Translate story into camera keyframes and visible chapters; keep UI action and copy legible. Do not reuse their designs or code.

## Next gates
Validate Three.js in real browsers, accessibility and performance on mobile hardware, dependency lock and audit, GLB assets and memory budgets, independent human art review, local model integration with validated structured output, durable state and permissions. No commercial launch or actual client product claim. No paid dependencies chosen. GitHub Actions usage is subject to account quota; no billing settings changed.
