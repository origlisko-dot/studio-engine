# V5 creative directions — research, decisions, evidence
2026-11-26. 12 existing notes plus 48 new original design recommendations derived from the following 12 source groups. This is a curated expansion, not 60 independently researched websites or an AI-trained model. Source links are references for the design recommendation, not verbatim quotations or proof of quality. See v5/brain/corpus.mjs for every record.
- https://tympanus.net/codrops/2026/07/07/building-a-scroll-driven-3d-gallery-using-a-blender-camera-path-with-three-js-and-gsap/ — Camera path, Camera look direction, Camera endpoint, Camera authoring
- https://tympanus.net/codrops/2026/03/09/building-a-scroll-reactive-3d-gallery-with-three-js-velocity-and-mood-based-backgrounds/ — Depth layering, Palette and mood, Scroll velocity, Engine separation
- https://tympanus.net/codrops/2024/10/17/case-study-dutens-2024-website/ — Image sequence fallback, Product detail reveal, Art and engineering handoff, Device equivalence
- https://tympanus.net/codrops/2026/01/09/the-spark-engineering-an-immersive-story-first-web-experience/ — Story-first storyboard, Narrative pacing, Scene chapters, Optional sound
- https://www.w3.org/TR/WCAG22/ — Keyboard focus, Touch target size, Text contrast, Pause nonessential motion
- https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-motion — System motion preference, Static equivalent, Manual interaction, Reduced-motion test
- https://web.dev/articles/optimize-cls — Reserve media space, Composited movement, Late content placement, Layout stability evidence
- https://github.com/GoogleChrome/modern-web-guidance-src/blob/main/guides/performance/performance/guide.md — Hero priority, Responsive media, Media dimensions, Main-thread budget
- https://threejs.org/docs/pages/GLTFLoader.html — GLB intake, Asset animation, Extension compatibility, Loading failure
- https://github.com/donmccurdy/glTF-Transform/blob/main/README.md — Mesh compression, Texture budget, Reproducible asset transforms, Asset quality gate
- https://github.com/mrdoob/three.js/blob/dev/docs/pages/RoomEnvironment.html — Environment lighting, Material response, Environment budget, Scene lighting composition
- https://github.com/darkroomengineering/lenis/blob/main/README.md — Native scroll first, Scroll smoothing, Anchor navigation, Scroll lifecycle
## Decisions
Native scroll and bounded exponential damping rather than adding Lenis or GSAP. Reuse Three.js 0.180.0 and V3 geometry; RoomEnvironment/PMREM for PBR reflections, original camera paths, lab-only separation of the generic geometry. No physical product claim. No asset compression library installed yet; glTF-Transform is a candidate after approved assets and measured baseline.
Three directions: cinematic scroll (dark full visual story), architectural editorial (light split catalog with chapter buttons), product lab (grid, technical panel and exploded-view scrubber). Different layout and interaction, one shared rendering engine. All are prototypes, unbranded and not client-approved. No external media assets. The fallback is an original SVG illustration, not the same 3D render.
Evaluation: 25 authored bilingual/English queries, one expected record per query, Recall@5 and MRR plus two no-match queries. This set was created alongside the expansion; it is not an independent held-out benchmark, and scores may overestimate generalization. Independent customer briefs and relevance judgments still required. No vector search benchmark in this increment.
