import {corpus as legacy} from '../../v4/core/knowledge.mjs';
export const additions=[
  {
    "id": "camera-path",
    "title": "Camera path",
    "tags": "camera spline path curve מסלול מצלמה",
    "body": "Storyboard a spatial route and normalize progression; avoid coupling content to raw device scroll distance.",
    "url": "https://tympanus.net/codrops/2026/07/07/building-a-scroll-driven-3d-gallery-using-a-blender-camera-path-with-three-js-and-gsap/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "camera-look",
    "title": "Camera look direction",
    "tags": "lookat framing target composition מסגור מבט",
    "body": "Keep the focal product within frame while the camera moves; inspect framing at intermediate points.",
    "url": "https://tympanus.net/codrops/2026/07/07/building-a-scroll-driven-3d-gallery-using-a-blender-camera-path-with-three-js-and-gsap/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "camera-endpoint",
    "title": "Camera endpoint",
    "tags": "keyframe endpoints interpolation קיפריים קצוות",
    "body": "Validate endpoints and intermediate transitions before linking the sequence to scroll.",
    "url": "https://tympanus.net/codrops/2026/07/07/building-a-scroll-driven-3d-gallery-using-a-blender-camera-path-with-three-js-and-gsap/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "camera-authoring",
    "title": "Camera authoring",
    "tags": "blender camera authoring export בלנדר",
    "body": "Separate authoring the path from its runtime playback; use a reusable path representation.",
    "url": "https://tympanus.net/codrops/2026/07/07/building-a-scroll-driven-3d-gallery-using-a-blender-camera-path-with-three-js-and-gsap/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "depth-layer",
    "title": "Depth layering",
    "tags": "depth planes parallax עומק שכבות",
    "body": "Layer objects along depth to distinguish focal and secondary elements; preserve readable copy.",
    "url": "https://tympanus.net/codrops/2026/03/09/building-a-scroll-reactive-3d-gallery-with-three-js-velocity-and-mood-based-backgrounds/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "palette-mood",
    "title": "Palette and mood",
    "tags": "palette mood background צבע אווירה",
    "body": "Choose a background mood appropriate to the product, not a universal neon palette.",
    "url": "https://tympanus.net/codrops/2026/03/09/building-a-scroll-reactive-3d-gallery-with-three-js-velocity-and-mood-based-backgrounds/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "scroll-velocity",
    "title": "Scroll velocity",
    "tags": "velocity momentum easing מהירות גלילה",
    "body": "Treat velocity as an input to restrained motion; avoid making content comprehension depend on fast movement.",
    "url": "https://tympanus.net/codrops/2026/03/09/building-a-scroll-reactive-3d-gallery-with-three-js-velocity-and-mood-based-backgrounds/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "separate-engine",
    "title": "Engine separation",
    "tags": "architecture scene gallery ownership ארכיטקטורה",
    "body": "Separate scene rendering, scroll input and visual state so each can be tested independently.",
    "url": "https://tympanus.net/codrops/2026/03/09/building-a-scroll-reactive-3d-gallery-with-three-js-velocity-and-mood-based-backgrounds/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "image-sequence",
    "title": "Image sequence fallback",
    "tags": "image sequence frames pre-rendered רצף תמונות",
    "body": "Consider pre-rendered product sequences when a live model exceeds device budgets.",
    "url": "https://tympanus.net/codrops/2024/10/17/case-study-dutens-2024-website/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "product-detail",
    "title": "Product detail reveal",
    "tags": "detail inspection feature product פרטי מוצר",
    "body": "Reveal one meaningful product detail per interaction rather than stacking decorative effects.",
    "url": "https://tympanus.net/codrops/2024/10/17/case-study-dutens-2024-website/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "art-dev",
    "title": "Art and engineering handoff",
    "tags": "handoff designer developer collaboration מסירה",
    "body": "Define an agreed composition and performance constraints before implementing motion.",
    "url": "https://tympanus.net/codrops/2024/10/17/case-study-dutens-2024-website/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "device-equivalence",
    "title": "Device equivalence",
    "tags": "fallback mobile lowend equivalent מכשיר חלש",
    "body": "A cheaper rendering strategy should retain core information and actions.",
    "url": "https://tympanus.net/codrops/2024/10/17/case-study-dutens-2024-website/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "storyboard",
    "title": "Story-first storyboard",
    "tags": "storyboard narrative film sequencing סטוריבורד",
    "body": "Start with story beats and assign a reason to each visual transition.",
    "url": "https://tympanus.net/codrops/2026/01/09/the-spark-engineering-an-immersive-story-first-web-experience/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "pacing",
    "title": "Narrative pacing",
    "tags": "pacing rhythm beats קצב",
    "body": "Alternate dense moments with quieter passages; do not animate everything simultaneously.",
    "url": "https://tympanus.net/codrops/2026/01/09/the-spark-engineering-an-immersive-story-first-web-experience/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "scene-chapters",
    "title": "Scene chapters",
    "tags": "chapter scene transition פרקים סצנות",
    "body": "Divide the experience into legible chapters with identifiable progress.",
    "url": "https://tympanus.net/codrops/2026/01/09/the-spark-engineering-an-immersive-story-first-web-experience/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "sound-option",
    "title": "Optional sound",
    "tags": "sound audio mute קול שמע",
    "body": "If sound is part of the concept, keep it optional and independent of critical information.",
    "url": "https://tympanus.net/codrops/2026/01/09/the-spark-engineering-an-immersive-story-first-web-experience/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "focus-visible",
    "title": "Keyboard focus",
    "tags": "keyboard focus outline מקלדת פוקוס",
    "body": "Provide visible focus and verify keyboard navigation to all essential controls.",
    "url": "https://www.w3.org/TR/WCAG22/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "target-size",
    "title": "Touch target size",
    "tags": "touch target hit area מגע לחיצה",
    "body": "Use spacious touch controls and inspect spacing rather than relying only on visual appearance.",
    "url": "https://www.w3.org/TR/WCAG22/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "contrast-text",
    "title": "Text contrast",
    "tags": "contrast readable text ratio ניגודיות קריאות",
    "body": "Evaluate actual text/background pairs and sizes; do not assume premium gray text is readable.",
    "url": "https://www.w3.org/TR/WCAG22/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "pause-motion",
    "title": "Pause nonessential motion",
    "tags": "pause stop hide animation עצירה אנימציה",
    "body": "Provide appropriate control for moving content and avoid perpetual nonessential animation.",
    "url": "https://www.w3.org/TR/WCAG22/",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "system-motion",
    "title": "System motion preference",
    "tags": "prefers reduced motion system preference הפחתת תנועה",
    "body": "Read the operating system motion preference at startup and respond to changes.",
    "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-motion",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "static-equivalent",
    "title": "Static equivalent",
    "tags": "static equivalent motion alternative חלופה סטטית",
    "body": "Replace automatic movement with an equivalent static presentation where possible.",
    "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-motion",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "manual-control",
    "title": "Manual interaction",
    "tags": "manual step controls scrubber ידני",
    "body": "Manual chapter controls can preserve access when automated scroll effects are disabled.",
    "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-motion",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "motion-testing",
    "title": "Reduced-motion test",
    "tags": "test media preference motion testing בדיקת תנועה",
    "body": "Verify both default and reduced motion paths in browser automation.",
    "url": "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-motion",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "reserve-space",
    "title": "Reserve media space",
    "tags": "cls dimensions width height aspect ratio יציבות פריסה",
    "body": "Reserve the aspect ratio of visual media before it loads.",
    "url": "https://web.dev/articles/optimize-cls",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "composite-motion",
    "title": "Composited movement",
    "tags": "transform translate compositor layout shift טרנספורם",
    "body": "Prefer visual transforms to changes that reflow surrounding content.",
    "url": "https://web.dev/articles/optimize-cls",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "late-content",
    "title": "Late content placement",
    "tags": "late content injection layout dynamic תוכן מאוחר",
    "body": "Avoid inserting content above current reading position without reserved space.",
    "url": "https://web.dev/articles/optimize-cls",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "cls-evidence",
    "title": "Layout stability evidence",
    "tags": "cls measurement synthetic field מדידה יציבות",
    "body": "Measure layout shifts with tools and separate lab findings from field results.",
    "url": "https://web.dev/articles/optimize-cls",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "hero-priority",
    "title": "Hero priority",
    "tags": "lcp hero priority eager preload תמונת פתיחה",
    "body": "Ensure the primary visual is discoverable early; avoid lazy loading the hero.",
    "url": "https://github.com/GoogleChrome/modern-web-guidance-src/blob/main/guides/performance/performance/guide.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "responsive-media",
    "title": "Responsive media",
    "tags": "srcset responsive image sizes תמונות רספונסיביות",
    "body": "Supply appropriately sized media for each viewport instead of a single oversized source.",
    "url": "https://github.com/GoogleChrome/modern-web-guidance-src/blob/main/guides/performance/performance/guide.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "image-dimensions",
    "title": "Media dimensions",
    "tags": "intrinsic dimensions image width height ממדי תמונה",
    "body": "Declare intrinsic dimensions so the browser can reserve layout space.",
    "url": "https://github.com/GoogleChrome/modern-web-guidance-src/blob/main/guides/performance/performance/guide.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "main-thread",
    "title": "Main-thread budget",
    "tags": "main thread long tasks inp responsiveness תגובתיות",
    "body": "Keep interactive work bounded and avoid unnecessary work on every scroll event.",
    "url": "https://github.com/GoogleChrome/modern-web-guidance-src/blob/main/guides/performance/performance/guide.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "gltf-intake",
    "title": "GLB intake",
    "tags": "gltfloader import asset glb ייבוא מודל",
    "body": "Separate loading, validation, errors and fallback from the UI that consumes the model.",
    "url": "https://threejs.org/docs/pages/GLTFLoader.html",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "asset-animation",
    "title": "Asset animation",
    "tags": "gltf animation clips mixer אנימציית מודל",
    "body": "Inspect authored animation clips before adding a second independent motion system.",
    "url": "https://threejs.org/docs/pages/GLTFLoader.html",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "asset-extensions",
    "title": "Extension compatibility",
    "tags": "gltf extensions draco meshopt compatibility הרחבות",
    "body": "Verify required extensions and decoders in the actual deployment environment.",
    "url": "https://threejs.org/docs/pages/GLTFLoader.html",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "asset-errors",
    "title": "Loading failure",
    "tags": "load error fallback missing model שגיאת טעינה",
    "body": "Preserve meaningful placeholder content if an asset cannot load.",
    "url": "https://threejs.org/docs/pages/GLTFLoader.html",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "mesh-compression",
    "title": "Mesh compression",
    "tags": "meshopt draco compression geometry דחיסת גיאומטריה",
    "body": "Compare compressed size, decoder cost and compatibility before choosing mesh compression.",
    "url": "https://github.com/donmccurdy/glTF-Transform/blob/main/README.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "texture-budget",
    "title": "Texture budget",
    "tags": "texture compress resolution ktx2 טקסטורות",
    "body": "Optimize textures against visible quality and network budgets.",
    "url": "https://github.com/donmccurdy/glTF-Transform/blob/main/README.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "reproducible-assets",
    "title": "Reproducible asset transforms",
    "tags": "transform pipeline reproducible optimization אופטימיזציה",
    "body": "Keep original source and record transformation options so outputs can be reproduced.",
    "url": "https://github.com/donmccurdy/glTF-Transform/blob/main/README.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "asset-validation",
    "title": "Asset quality gate",
    "tags": "asset validator warnings triangles validation אימות נכסים",
    "body": "Validate transformed assets and compare visual output before acceptance.",
    "url": "https://github.com/donmccurdy/glTF-Transform/blob/main/README.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "environment-light",
    "title": "Environment lighting",
    "tags": "room environment pmrem pbr reflection תאורת סביבה",
    "body": "Use a controlled environment for material reflections and inspect different finishes.",
    "url": "https://github.com/mrdoob/three.js/blob/dev/docs/pages/RoomEnvironment.html",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "material-response",
    "title": "Material response",
    "tags": "roughness metalness ceramic titanium חומר מתכת",
    "body": "Evaluate roughness and metalness under the same lighting to distinguish finishes.",
    "url": "https://github.com/mrdoob/three.js/blob/dev/docs/pages/RoomEnvironment.html",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "environment-budget",
    "title": "Environment budget",
    "tags": "pmrem texture gpu dispose זיכרון גרפי",
    "body": "Reuse prefiltered environment maps and dispose owned resources on teardown.",
    "url": "https://github.com/mrdoob/three.js/blob/dev/docs/pages/RoomEnvironment.html",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "scene-lighting",
    "title": "Scene lighting composition",
    "tags": "light rim key fill תאורה קולנועית",
    "body": "Use lighting to define form, not to obscure the silhouette; inspect against each background.",
    "url": "https://github.com/mrdoob/three.js/blob/dev/docs/pages/RoomEnvironment.html",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "native-scroll",
    "title": "Native scroll first",
    "tags": "native scroll keyboard navigation גלילה טבעית",
    "body": "Keep native scroll when sufficient; add smoothing only if it improves a specific experience.",
    "url": "https://github.com/darkroomengineering/lenis/blob/main/README.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "scroll-smoothing",
    "title": "Scroll smoothing",
    "tags": "lenis lerp smooth scroll החלקת גלילה",
    "body": "Treat smoothing as optional and honor reduced motion.",
    "url": "https://github.com/darkroomengineering/lenis/blob/main/README.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "scroll-anchor",
    "title": "Anchor navigation",
    "tags": "anchor scrollto links direct navigation עוגנים ניווט",
    "body": "Verify direct anchor navigation remains reliable in a scroll-driven experience.",
    "url": "https://github.com/darkroomengineering/lenis/blob/main/README.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  },
  {
    "id": "scroll-cleanup",
    "title": "Scroll lifecycle",
    "tags": "raf lifecycle destroy scroll cleanup ניקוי",
    "body": "Own scroll listeners and animation callbacks; remove them when the view is destroyed.",
    "url": "https://github.com/darkroomengineering/lenis/blob/main/README.md",
    "reviewed": "2026-11-26",
    "kind": "original design recommendation"
  }
];
export const corpus=[...legacy,...additions];
