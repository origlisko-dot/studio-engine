# V8 Creative Intelligence & Autonomous Production — 2026-11-26
## Baseline
V7 run 45801476704 failed an edited-title restore assertion. Fixed detached event handlers after refresh cloned state (fb53df4); added assertions before save. Re-run 45801881823 is separate. V8 branch is based on fix; acceptance requires both the V7 regression and V8 CI. No main mutation or purchases.
## Implementation gates
1. Multi-page schema: one V7 home with a 3D scene plus 1–8 content pages, safe unique slugs, consistent theme and relative navigation. Reject traversal and invalid imports. No arbitrary scripts, checkout or production backend.
2. Editor: select/add/remove pages, add/remove/edit sections, preview, import V7 local slot with its asset. Persist project and human-confirmed notes in IndexedDB; explicit two slots, not cloud backup. Reset export approval after edits and preview refresh. User must review all pages; checkbox is not a security boundary.
3. Export: separate static HTML pages packaged in ZIP32, uncompressed to avoid new dependency. Home embeds V7 runtime/asset, other pages static. Validate archive CRC and offline navigation. Keep asset attribution/MIT notice.
4. Asset optimizer: Node CLI, lossless recompression of PNG filtered bytes, repack GLB views with alignment, validate input/output with existing Khronos validator and restricted V7 preflight; reject overlaps, preserve pixels/triangles, keep original bytes if no improvement. No destructive writes, no JPEG/KTX2/Draco support. Re-import optimized file to obtain new fingerprint. Verify actual savings on synthetic test; no claims for all assets.
5. Creative memory: human decisions accepted/rejected with timestamp, local persistence and export; bounded three-role creative loop with source-linked retrieval and validated proposals. Screenshot only to critic in optional localhost model mode. No shell, autonomous deploy, unbounded iterations or training. Structural audit finds potential placeholders, not aesthetic quality. Model proposals do not automatically change project.
6. Test gates: all V1–V7, V8 schema/escaping/ZIP, memory and mock model protocol, actual PNG equality and GLB validation, browser save/reload, offline navigation. Real local inference and real-device art review separately required. No new runtime dependencies.
## Research and model selection
- Qwen/Qwen3-4B https://huggingface.co/Qwen/Qwen3-4B — Apache-2.0 text model, candidate for structured proposals; evaluate Hebrew and local latency, not downloaded.
- HuggingFaceTB/SmolVLM2-2.2B-Instruct https://huggingface.co/HuggingFaceTB/SmolVLM2-2.2B-Instruct — Apache-2.0 visual candidate; test screenshot text/visual accuracy, not guaranteed Hebrew quality.
- Qwen/Qwen2.5-VL-3B-Instruct https://huggingface.co/Qwen/Qwen2.5-VL-3B-Instruct — vision candidate, check exact model license separately before commercial use.
- sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 — Apache-2.0 multilingual embedding candidate, Hebrew listed; benchmark against existing BM25 before adoption.
- https://github.com/ollama/ollama/blob/main/docs/api.md — schema-constrained output and images. Reuse existing loopback adapter. User must configure offline runtime; tag filtering alone does not guarantee offline inference. No model auto-pull.
- https://github.com/langchain-ai/langgraph — stateful orchestration inspiration; keep bounded original runner pending durable checkpoint requirements.
- https://github.com/GrapesJS/grapesjs — serializable pages and reusable components, no commercial Studio SDK.
- https://github.com/donmccurdy/glTF-Transform — dedup/prune/resize research, defer dependency and lossy transforms; implement narrow lossless PNG optimization with zlib and Khronos validator.
- https://github.com/mapbox/pixelmatch — existing pixel regression utility, distinct from visual model critique.
Research is a targeted shortlist, not independent model benchmark. Exact hardware and model availability unknown. No downloads, no paid inference, no training. CI consumes GitHub account allowance; dependency lock still pending.
