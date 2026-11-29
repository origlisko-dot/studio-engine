import Foundation

actor FixtureModel: StudioModel {
    var calls = 0
    var prompts: [String] = []
    func generate(instructions: String, prompt: String) async throws -> String { calls += 1; prompts.append(prompt); return "fixture-\(calls)" }
}
struct EmptyModel: StudioModel { func generate(instructions: String, prompt: String) async throws -> String { "" } }
@main struct Smoke {
    static func main() async throws {
        let m = FixtureModel(), e = StudioEngine(model: m)
        do { _ = try await e.run(brief: "Test", consent: false); fatalError("consent") } catch StudioError.invalidInput {}
        let before = await m.calls; precondition(before == 0); print("PASS: consent gate")
        let r = try await e.run(brief: "Test", consent: true)
        let calls = await m.calls, prompts = await m.prompts
        precondition(calls == 3 && prompts[1].contains("fixture-1") && prompts[2].contains("fixture-2") && r.result.contains("## Review")); print("PASS: sequential roles and handoff (fixture model)")
        do { _ = try await StudioEngine(model: EmptyModel()).run(brief: "Test", consent: true); fatalError("empty response") } catch StudioError.invalidResult {}; print("PASS: rejects empty responses")
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: dir) }
        let store = StudioMemory(url: dir.appendingPathComponent("memory.json"))
        do { try store.save(r, approved: false); fatalError("approval") } catch StudioError.invalidInput {}
        precondition(!FileManager.default.fileExists(atPath: store.url.path)); print("PASS: no disk write without approval")
        try store.save(r, approved: true); try store.save(r, approved: true)
        let restored = try StudioMemory(url: store.url).load(); precondition(restored.count == 1 && restored[0].id == r.id && restored[0].result == r.result); print("PASS: real disk persistence and deduplication")
        try store.clear(); let empty = try store.load(); precondition(empty.isEmpty); print("PASS: delete local memory")
        precondition(!AppleLocalModel.ready); do { _ = try await AppleLocalModel().generate(instructions: "test", prompt: "test"); fatalError("provider") } catch StudioError.unavailable {}; print("PASS: no invented model output when framework unavailable")
    }
}
