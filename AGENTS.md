# Studio production contract

All roles below are task roles for AI-assisted execution, not running agents. The human owner approves scope, expenses, client communications, production releases and credentials.

## Workflow and required handoffs
| Role | Input | Required output |
|---|---|---|
| Studio Director | Business brief | Scope, task DAG, milestones, decisions and acceptance criteria |
| Research | Brief and sources | Source-backed reference matrix, user problems, competitor differentiators; no fabricated citations |
| Art Director | Research | Three materially different visual directions; select with owner before full client build |
| UX/UI | Selected direction | Mobile/desktop flows, semantic components, RTL if needed, keyboard and reduced motion states |
| 3D Artist | Product photos and dimensions | Original/licensed GLB or procedural asset, material references, geometry budgets |
| Motion Designer | Storyboard and components | Animation timings, triggers, reduced motion equivalent, interaction intent |
| Frontend Engineer | Approved specs | Working, responsive code, component registry and tests |
| Backend Engineer | Functional requirements | Data model, auth rules, API tests and failure states; secrets never in source |
| QA | Candidate release | Test evidence and defect list; no fabricated pass or unsupported performance claim |
| Growth/Sales | Approved service offer | Draft proposal and measurable conversion plan; no unapproved outreach/spend |

## Rules
- Separate concept renders, prototypes and production-ready code. Do not call one the other.
- Never overwrite a live site or deploy without the owner's explicit approval and rollback plan.
- Inspect source and asset licenses. Do not copy creative references pixel-for-pixel or reuse proprietary code.
- Build mobile and keyboard use first; do not hide primary actions behind animation.
- Respect reduced-motion preferences, provide accessible alternatives to canvas-only content, cap render resolution, and pause offscreen heavy animation in production.
- No fake analytics, placeholders represented as real content, claims of untested behavior, or API tokens committed to git.
- Use branches and reviewed changes. Report files changed, commands, results, limitations, and next actionable step.
- Keep a decision log and component registry. Every component needs input parameters, cleanup, fallback, and tests.
