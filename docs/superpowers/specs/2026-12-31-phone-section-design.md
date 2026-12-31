# The 3D phone as a composer section (v0.25, D-069)

Approved by the owner on 31 Dec 2026: the full proposal, with the screens also changing by themselves as the page scrolls. The decision log entry is D-069.

## What the builder gets
- A section type `phone`, "3D phone" / "טלפון בתלת-ממד": words on one side and the phone on the other; one above the other on narrow screens.
- Words: eyebrow, heading, text, and an optional button with a link (the same link rule as the other buttons).
- One to five screenshots, each with a description for screen readers (required) and an optional caption.
- Choices shared by both languages: an ordinary section or the page's opening (its heading is then the h1); the phone after or before the words; screens change with the scroll or by buttons only.
- Of the component's settings only four are offered: frame colour, lighting, camera angle, and whether the phone sways.

## What the visitor gets
- The phone floats over the page's own background, in either theme.
- With several screens, a numbered button for each. Arrow keys, Home and End move between them, mirrored in right-to-left. The screen cross-fades and the phone turns a little.
- With "change with the scroll", the phone stays in view while the page scrolls through the section, and each stretch of scroll shows the next screen. A button scrolls to its screen.
- Under reduced motion, or with the site's motion off, nothing is pinned, nothing changes by itself, the phone stands still and screens change at once.
- The screenshots are first shown in a flat phone. The 3D phone takes its place once drawn. Without WebGL 2, or when the 3D code fails, the flat phone stays. On an exported page under reduced motion or Save-Data the flat phone stays until the visitor asks for 3D.
- Without JavaScript every screenshot is listed with its caption. The client page shows stand-ins.

## Checks
- The quality check warns about a missing screenshot, fails a screenshot without a description, counts the section as a 3D view and checks that its motion can be paused.
- Browser tests cover adding the section, uploading, switching by pointer, keyboard and scroll, the opening role, reduced motion, the fallback, export and the Hebrew mobile layout.

## Files
`src/composer/sections.js` (type and choices), `src/composer/phone.js` (new: the section's behaviour), `src/composer/render.js`, `look.js`, `audit.js`, `export.js`, `template.js`, `src/composer.js`, `src/components/device3d.js` and `src/render/` (animated cross-fade, mirrored camera), `src/styles/site.css`, `tools/video/lib/plan.mjs`, `tests/smoke.py`, docs.
