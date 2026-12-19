# Production roadmap

## Gate 1: studio lab (v0.1 → v0.3)
- v0.2 (branch `v0.2-components`): components extracted into modules with params, cleanup, fallback, visibility pausing, catalog page and RTL/Hebrew. See docs/decisions.md and docs/verification.md.
- v0.3 (branch `v0.3-upgrades`): four new components, upgraded params for the original seven, catalog live editor, dark/light theme, D-007 reduced-motion fix. Still Gate 1; Gate 2 not started.
- v0.4.1: review fixes for the merged PRs #1–#3 (reduced motion, marquee wrap, compare/field cleanup, studio3d final render, PMREM disposal, zoom direction, resize fit, webgl param handoff). Merged as PR #4. See D-023.
- v0.5: timeline engine, scroll-driven 3D story, page composer with static site export (D-024–D-027). Merged as PR #5.
- v0.6 (branch `v0.6`): composer undo/redo, share links, specs/quote sections and a second template, three materials and two lighting rigs, turntable video export (D-028–D-034). PR #6 merged into the v0.5 branch after #5 had landed, so v0.6 is not on `main` yet; it has its own pull request (#7), waiting for the owner's approval. Still Gate 1; Gate 2 not started.
- v0.7 (branch `v0.7`, stacked on v0.6): the product direction from docs/research-v0.7.md, accessible and fast by construction for the Israeli market. It adds a quality check against SI 5568 level AA in the composer, an accessibility-statement section (regulation 35E), a dated report and request log in every export, poster-first 3D heroes and readable accent colours (D-035–D-037). Pull request #8; it needs the owner's approval, after #7.
- v0.8 (branch `v0.8`, stacked on v0.7): a publish-ready export (D-038). The page is real HTML that reads without JavaScript, and the export adds search and sharing tags with the 3D poster as the preview image, schema.org LocalBusiness, a favicon, robots.txt and a sitemap. A contact section adds WhatsApp, phone, email, Waze and Google Maps directions, and opening hours (D-039). Pull request #9; it needs the owner's approval, after #7 and #8.
- v0.9 (branch `v0.9`, stacked on v0.8): sites with several pages (D-040). Pages share the home page's header and footer, the header lists the pages, and each page is exported to its own HTML file with its own head tags; the sitemap lists every page. The quality check runs on every page. It needs the owner's approval, after #7, #8 and #9.
- v0.10 (branch `v0.10`, stacked on v0.9): a contact form with no server (D-041). It sends to WhatsApp, to email, or to a form service the owner chooses (https only; choosing a paid service is the owner's decision). The section 11 privacy notice sits next to the button, and the quality check fails a form that cannot send or keeps the sample notice. It needs the owner's approval, after #7–#10.
- v0.11 (branch `v0.11`, stacked on v0.10): a 3D product configurator (D-042) and a "Local business" template with five pages, Hebrew first; buttons can link to the site's own pages (D-043). `docs/clients/dabach-gas-intake.md` lists what to collect from Dabach Gas. It needs the owner's approval, after #7–#11.
- Status on 17 Dec 2026: #7–#12 are merged into `main` (the owner merged #7–#10; #11 and #12 were merged with the owner's approval). CI on `main` d834e3f: success, 563/563. Nothing is deployed.
- v0.12 (branch `v0.12`, from `main`): three visual styles (studio, magazine, friendly) with self-hosted Hebrew and Latin fonts under the SIL Open Font License (D-044), and sections that rise into view on exported pages (D-045). It needs the owner's approval; the owner picks the style for the Dabach Gas site.
- v0.13 (branch `v0.13`, stacked on v0.12): the composer fitted for building business sites. It adds a new-site dialog (D-048), business details typed once (D-046), list editors instead of JSON, and Hebrew field labels (D-047). It needs the owner's approval, after v0.12.
- 17 Dec 2026: the owner approved merging #13 and #14. Both are merged; CI on main after the merge (6594d36, run 49950321484): 585/585.
- v0.14 (branch `v0.14`): photos (D-049) and a phone preview that matches a phone (D-050). It adds Image and Gallery sections; photos are resized in the browser and kept on the device, and the export ships them in `assets/`. #15 is merged, and CI on main after the merge (db4e6fa, run 50040083030) passed 599/599.
- v0.15 (branch `v0.15`): a photo opening with a switch to and from 3D (D-051), notes, replies and status marks for review (D-052), and the workflow: duplicate, keyboard, shortcuts, quick links and a save line (D-053). The owner merged #16; CI on main after the merge (a76a0c5, run 50086761685) passed 626/626.
- v0.16 (branch `v0.16`): project files (D-054), which carry the whole site with its photos, notes and marks to another computer and open exported sites too; letter shortcuts on any keyboard layout (D-055). Pull request #17; CI on 8cbd035 passed 647/647 (push and pull request). The owner merged #17 (8b3b87d).
- v0.17 (branch `v0.17`, stacked on v0.16): motion (D-056), meaning a level for the site (off, subtle, lively) and an entrance for each section, piece by piece, played in the composer only on request; and each section's look (D-057): background, spacing and alignment, with contrast kept on every background. Pull request #18 was merged into its base branch `v0.16` after #17 had landed, so v0.17 reached `main` through #19 (v0.17 → main), merged with the owner's approval on 19 Dec 2026 (d72c94d); CI on #19 (run 50498615184) passed 674/674.
- v0.18 (branch `v0.18`, from `main`): motion graphics without libraries (D-059): headings that enter word by word, letter by letter or from behind a line; photos and headings that move with the scroll (depth, zoom, grow, glide); shaped top edges; a reading progress line; page transitions. GSAP is not used because of its licence (D-058). It also fixes two v0.17 bugs: the photo drift did not move, and the uncover entrance appeared at once. The owner merged #20 on 19 Dec 2026 (d7d6048) at its first commit, 7658bd8, whose CI had failed one check, a race in the test. CI on `main` after the merge (run 50527347540) failed the same check, 700/701. The test's fix (0451e8c, push run 50527493547: 701/701) reaches `main` in a pull request of its own.
- Next, in the order the owner chose on 19 Dec 2026:
  - v0.19: a 3D scene made in Blender (scripted, exported as GLB with a poster image) that moves with the scroll, with fallbacks for reduced motion and for devices without WebGL.
  - Then: a focal point for cover photos, cleaning up stored photos no longer used, client replies to review notes, and promotional videos of a finished site with Remotion (a separate Node tool, D-058).
- Seven working demonstrations, local preview, fallback, basic browser tests, and role contracts.
- Keep cost at zero for local development; commercial hosting and client assets are separately approved.

## Gate 2: first flagship — DABACH GAS (proposed)
- Obtain client permission and actual brand guidelines, approved photos, dimensions, verified service routes and existing ordering flow. Do not invent a logo, emergency availability, prices, or claims.
- Build three distinct directions: industrial product cinema, architectural editorial, kinetic commerce. Match the user's four video references with motion storyboards rather than reproducing protected designs.
- Select one art direction; create a high-quality 3D product asset (GLB) with geometry and textures optimized for web.
- Build hero with draggable product, scroll-led product story, accessible normal CTA, service coverage and link to existing ordering flow. Hebrew RTL, mobile-first, reduced motion fallback. No real transactions until backend and integration checks pass.
- Validate core flows (orders, contact, emergencies), factual content, contrast, keyboard and touch, screen sizes, load under constrained network and device capability. Production performance goals: LCP ≤2.5s, INP ≤200ms, CLS ≤0.1 at 75th percentile where real-user data is available. Treat synthetic scores as proxies, not field data.

## Gate 3: portfolio
- Add Napolitanit and ARDO as approved concepts, label speculative work, write case studies with actual measured outcomes only.
- Create studio website and service packages; prospect outreach only with approval.

## Gate 4: orchestration
- Persist project/task state, formalize JSON handoff schema, connect models with least privilege, track cost and agent outputs, enforce human approvals, add regression suite.
- Start with one model and manual handoffs. Build independent quality reviewer before automating releases. Do not execute purchases, emails, or client deployments autonomously.

## Business release checklist
Client approval, contract and scope, asset rights, domain access, commercial hosting license, privacy/data handling, accessibility, security, error handling, rollback, support plan. Review business registration and tax obligations with qualified Israeli advice before invoicing.
