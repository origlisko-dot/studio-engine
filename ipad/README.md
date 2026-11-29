# V12.6.1 Native iPad Foundation

Target: iPad Pro 11-inch 3rd generation M1, 8 GB RAM, 512 GB storage. Development candidate, no purchases, no deployment. Open the `ipad/FORM.swiftpm` package in free Swift Playground on iPad, using Browse if needed. Tap Run. The Apple app SDK and physical device are not available in the Linux QA environment, so app package import, build and live inference are device acceptance gates, not completed tests.

## Provider decisions
- Swift Playground: free on-device app development; no Mac required for this experiment.
- Apple Foundation Models: on-device default model, iPadOS 26+ and compatible SDK with Apple Intelligence enabled and available. English recommended. Apple runtime is proprietary but no paid API or package dependency. If framework absent or model unavailable, display an explicit unavailable state.
- MLX Swift: open-source route; iPad Metal support exists but Playground build compatibility is not established. No MLX provider in this release.
- llama.cpp: open source; investigate prebuilt XCFramework package and Playground compatibility before integration. Not connected.
- Locally AI: Qwen 3.5 supported by app; manual transfer implemented, not a direct API. Use an installed on-device model, not LM Link. App Store release notes mention Shortcuts; exact action inputs/output and local execution need device testing before automating.

Sources: https://developer.apple.com/swift-playground/ ; https://support.apple.com/guide/playgrounds-ipad/manage-playgrounds-itc106ff9caf/ipados ; https://developer.apple.com/documentation/FoundationModels/generating-content-and-performing-tasks-with-foundation-models ; https://support.apple.com/en-il/121115 ; https://github.com/ml-explore/mlx-swift ; https://github.com/ggml-org/llama.cpp ; https://apps.apple.com/il/app/locally-ai-by-lm-studio/id6741426692

## Run
1. Extract a ZIP containing FORM.swiftpm in Files on iPad. Open Swift Playground > Browse > FORM.swiftpm > Run.
2. In Locally select installed Qwen 3.5, test a short prompt in airplane mode (Wi-Fi off). Do not load several models at once. If model memory pressure occurs, try a smaller model.
3. In FORM enter a brief, then Manual Locally handoff > Copy prompt. Paste into Locally. Copy the answer back into FORM, Import response for review, then Approve & save. No automatic transfer, no verified provenance for pasted results.
4. Optional: enable Apple Intelligence in Settings (supported device language and Siri language), update iPadOS and Swift Playground, check availability in FORM. If available, enable consent and Run local workflow. Three fresh sequential model calls (Plan, Draft, Review), 450 max output tokens per call, no external tools. Share or explicitly save the candidate.
5. Close/reopen FORM and check Approved memory. Clear memory only on request. Memory is local JSON (40 records, bounded, not separately encrypted). Website/3D stations explicitly labeled future ports.

## QA
Linux Swift 6.2.1: `swiftc -swift-version 6 ipad/FORM.swiftpm/StudioCore.swift ipad/FORM.swiftpm/AppleModel.swift ipad/Tests/Smoke.swift -o /tmp/form-ipad-smoke && /tmp/form-ipad-smoke` — seven checks passed: consent, sequence and handoff with fixture, empty output, approval before write, disk persistence/deduplication, clearing disk, unavailable provider. `swiftc -frontend -parse ipad/FORM.swiftpm/StudioApp.swift ipad/FORM.swiftpm/AppleModel.swift ipad/FORM.swiftpm/Package.swift` — syntax parsed, not iPad SDK type-check. Git blobs match tested sources. No physical-device app build, UI render or actual Apple/Qwen generation verified. No previous-version full regression or WebGL verification in this phase. No change to main.
