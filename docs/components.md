# Component registry v0.1

| ID | Technology | User interaction | Current limitation |
|---|---|---|---|
| form/webgl | WebGL 1 / Canvas 2D software mesh fallback | Orbit drag and pause | Generic bottle, no GLB loading, no actual product dimensions |
| form/magnet | CSS + pointer | Bounded translation, keyboard click | Demo action only |
| form/morph | CSS transitions | Shape change on hover/tap | Demo state only |
| form/material | CSS perspective | Pointer lighting and tilt | Approximate lighting, not physically based material |
| form/type | CSS stagger | Replay | Fixed demo copy |
| form/scroll | Native scroll + IntersectionObserver | Three scroll chapters | Not page-wide cinematic story |
| form/field | Canvas 2D | Repulsive pointer field | Decorative; continuous render while tab visible |

Global controls: accent palette, CSS transition speed, reduced motion. Speed affects CSS transitions, not all animations. Copy ID copies an identifier, not component source. All components currently live in the standalone HTML. Next milestone: extract modules into separate packages, define typed properties and lifecycle cleanup, introduce visibility-based rendering, Storybook or an equivalent component catalog, and validate integration into a real site. No packages are installed yet; a future React/Three.js/GSAP migration is optional, not implied by this build.
