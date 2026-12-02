import Foundation

actor Fixture: StudioModel {
    var queue: [String]; var calls = 0; var prompts: [String] = []
    init(_ queue: [String]) { self.queue = queue }
    func generate(instructions: String, prompt: String) async throws -> String {
        calls += 1; prompts.append(instructions + prompt)
        guard !queue.isEmpty else { throw RuntimeError.budget }; return queue.removeFirst()
    }
}
func items(_ role: String, _ items: [String]) -> String {
    let x = ["role": role, "items": items] as [String: Any]
    return String(decoding: try! JSONSerialization.data(withJSONObject: x), as: UTF8.self)
}
func site(_ role: String, _ s: SiteSpec) -> String {
    let spec = try! JSONSerialization.jsonObject(with: JSONEncoder().encode(s))
    return String(decoding: try! JSONSerialization.data(withJSONObject: ["role":role,"site":spec]), as: UTF8.self)
}
@main struct RuntimeSmoke {
    static func main() async throws {
        let a = SiteSpec(title: "ARDO <script>", tagline: "Automate daily work", features: ["Route orders", "Review tasks", "Manage requests"], cta: "Explore features", theme: "dark")
        let b = SiteSpec(title: "ARDO workflows", tagline: "Review every proposed action before execution", features: ["Owner approves orders", "See pending tasks", "Review a local demo"], cta: "View capabilities", theme: "light")
        let plan = items("Director", ["Target merchants", "Explain automation", "Use an internal CTA"])
        let arch = items("Architect", ["Use semantic regions", "No external scripts", "Keep keyboard access"])
        let design = items("Designer", ["Dark canvas", "Readable type", "Clear spacing"])
        let critique = items("Critic", ["Explain approvals", "Avoid vague features", "Clarify what is a demo"])
        let good = [plan,arch,design,site("Developer",a),critique,site("Refiner",b)]
        let denied = Fixture(good)
        do { _ = try await IntelligentRuntime(model: denied).run(brief:"ARDO", consent:false); fatalError("consent") } catch StudioError.invalidInput {}
        let n = await denied.calls; precondition(n == 0); print("PASS consent before inference")
        let model = Fixture(good)
        let r = try await IntelligentRuntime(model:model).run(brief:"ARDO",consent:true)
        precondition(r.stages.map(\.role) == IntelligentRuntime.roles && r.calls == 6 && r.site == b && r.stages[4].attempts == 0)
        let prompts = await model.prompts; precondition(prompts[3].contains("Use semantic regions") && prompts[5].contains("Explain approvals")); print("PASS seven ordered stages and context handoff")
        let html = try a.html(); precondition(html.contains("&lt;script&gt;") && !html.contains("<script>") && html.hasSuffix("</html>") && html.contains("href=\"#features\"") && html.contains("id=\"features\"")); print("PASS complete escaped HTML and local CTA")
        let retry = Fixture([plan,items("Architect",["Target merchants", "Explain automation", "Use an internal CTA"]),arch,design,"{\"role\":\"Developer\",\"site\":",site("Developer",a),critique,site("Refiner",b)])
        let repaired = try await IntelligentRuntime(model:retry).run(brief:"ARDO",consent:true)
        precondition(repaired.calls == 8 && repaired.stages[1].attempts == 2 && repaired.stages[3].attempts == 2); print("PASS duplicate and truncated JSON repair")
        let wrong = Fixture([plan,arch,design,site("Critic",a),site("Critic",a)])
        do { _ = try await IntelligentRuntime(model:wrong).run(brief:"ARDO",consent:true); fatalError("wrong role") } catch RuntimeError.invalid(_) {}; print("PASS wrong-role output fails closed")
        let same = Fixture([plan,arch,design,site("Developer",a),critique,site("Refiner",a),site("Refiner",a)])
        do { _ = try await IntelligentRuntime(model:same).run(brief:"ARDO",consent:true); fatalError("same draft") } catch RuntimeError.invalid(_) {}; print("PASS unchanged refinement rejected")
        let exhausted = Fixture(["bad",plan,"bad",arch,"bad",design,site("Developer",a),critique,site("Refiner",b)])
        do { _ = try await IntelligentRuntime(model:exhausted).run(brief:"ARDO",consent:true); fatalError("budget") } catch RuntimeError.budget {}; let count = await exhausted.calls; precondition(count == 8); print("PASS hard eight-call budget")
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString); defer { try? FileManager.default.removeItem(at: dir) }
        let store = StudioMemory(url:dir.appendingPathComponent("memory.json"))
        let rec = StudioRecord(brief:"ARDO",result:"report",source:"fixture",runtime:r)
        do { try store.save(rec,approved:false); fatalError("approval") } catch StudioError.invalidInput {}
        try store.save(rec,approved:true); try store.save(rec,approved:true); let restored = try store.load(); precondition(restored.count == 1 && restored[0].runtime == r); print("PASS actual disk save/read and approval gate")
        let legacy = StudioRecord(brief:"Old",result:"Old report",source:"legacy"); try store.save(legacy,approved:true); let old = try store.load(); precondition(old.first?.runtime == nil && old.count == 2); print("PASS legacy record decoding")
        try store.clear(); let empty = try store.load(); precondition(empty.isEmpty); print("PASS clear local memory")
        precondition(!AppleLocalModel.ready); do { _ = try await AppleLocalModel().generate(instructions:"test",prompt:"test"); fatalError("unavailable") } catch StudioError.unavailable {}; print("PASS no fake provider response on Linux")
        if CommandLine.arguments.count > 1 { try b.html().write(to: URL(fileURLWithPath:CommandLine.arguments[1]),atomically:true,encoding:.utf8) }
    }
}
