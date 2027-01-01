# A film studio in the browser (v0.26, D-070)

Approved by the owner on 31 Dec 2026. The roadmap's next step after the promo videos: a 3D studio inside FORM that makes a scroll film of each client's product in the browser. Decision log entry: D-070.

## The studio page (`films.html`), English and Hebrew
- **Product:** a GLB file chosen or dropped, or one of the ready shapes. Material (or the model's own), colour, lighting.
- **Camera:** ready-made moves (a full turn, down from above and in, a sweep, a rise). 2 to 8 chapters; for each, angle, height, distance and aim, set with sliders or by dragging the view.
- **Preview:** a scrubber and a play button, in the wide or the tall shape.
- **Render:** both shapes, frame by frame, with progress, an estimate of the time left, and Stop. A stopped or failed render keeps nothing.
- **Library:** the films kept in this browser, with their size; watch one, delete one, or download one as a ZIP.
- Opened from a 3D story in the composer, the studio starts with as many chapters as the story has, and offers to put the finished film in that story.

## Films in the composer
- A stored film has an id `film-…`. It is listed under "What the scroll moves" in every 3D story and plays in the preview.
- Project files carry the films the site uses, and opening one (or an exported site) brings them back, checked.
- The export ships `film.json` and the frames only: no model and no 3D code for that story.
- A film that is not in this browser (a share link) is reported by the quality check; the export leaves it out and the story keeps its live view.

## Out of scope
Building a model from photos; editing a film after it is rendered; resuming a stopped render; path tracing.

## Files
`films.html`, `src/filmstudio.js`, `src/filmstudio/` (plan, renderer, strings), `src/composer/films.js` (storage), `src/styles/filmstudio.css`; changes in `src/render/film.js`, `src/render/stage.js`, `src/composer/{sections,export,project,audit}.js`, `src/composer.js`.
