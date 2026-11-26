# V4 research and architecture — 2026-11-26
Technical shortlist, not exhaustive benchmarking, legal advice or security audit.
| Project | Capability | Decision |
|---|---|---|
| https://github.com/huggingface/sentence-transformers | Dense embeddings, retrieval and reranking, Apache-2.0 framework | No model downloads; optional Ollama vectors; model license separate |
| https://github.com/ollama/ollama | Local inference runtime MIT, https://docs.ollama.com/api/embed and https://docs.ollama.com/api/chat | Bounded localhost adapter; JSON validation, no automatic model pulling |
| https://github.com/langchain-ai/langgraph | Stateful execution, human review | Original sequential runner; durable graph runtime deferred |
| https://github.com/pydantic/pydantic-ai | Typed output validation | Explicit schema and independent validation |
| https://github.com/huggingface/smolagents | Code/tool-agent approach | Defer arbitrary code tools outside scope |
| https://github.com/mapbox/pixelmatch | Pixel comparison, ISC | Adopt 7.1.0 in QA; pngjs 7.0.0 MIT |
| https://github.com/KhronosGroup/glTF-Validator | glTF validation, Apache-2.0 | Adopt 2.0.0-dev.3.10; external resources not fetched |
| https://github.com/donmccurdy/glTF-Transform | Asset optimization | Defer until measured asset budgets |
| https://github.com/GrapesJS/grapesjs | BSD-3-Clause core; serializable component editor | Learn from design; no commercial SDK |
| https://github.com/prevwong/craft.js | React editor, MIT | Defer; original restricted section editor |
| https://github.com/mrdoob/three.js | MIT 3D engine | Preserve V3 asset generation |
| https://github.com/agentskills/agentskills | Portable skill instructions | Add original skills, not remote scripts |
Retrieval: 12 manually curated source-linked notes; Unicode BM25 plus optional dense cosine/RRF. Embeddings recomputed per run, not a persistent vector DB. No live crawling or coverage claim. Source IDs validated, entailment requires human review. Three-role runner: at most three chat calls plus optional embedding call. No tools, shell, browser, file writes, spending, or publishing. Deterministic mode is not AI inference. Local model selection/license is operator responsibility; configure Ollama offline for sensitive data. Cloud tags rejected heuristically, not a network guarantee for Ollama itself. Actual inference needs live testing.
Builder: validated allowlist, escaped text, CSP and sandbox preview. JSON spec or runner report can be imported; only spec used, prior approvals and sources not trusted. Approval is a local UX gate, not authorization infrastructure. Exports are concepts, no actual contact/order backend, image ingestion, 3D embedding or deployment. V3 lab remains separate.
QA: pixel comparison at fixed viewport/state, same-session baseline detection, not persistent approved baseline or subjective art critic. Khronos validator checks asset format, not physical fidelity or license. No paid services chosen or billing settings changed; CI consumes quota. Lockfile, performance budgets, real-device review, larger corpus, orchestration persistence and full accessibility review pending.
