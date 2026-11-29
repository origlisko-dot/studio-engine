import SwiftUI
import Foundation
import UIKit

@main struct FORMApp: App {
    var body: some Scene { WindowGroup { StudioView() } }
}

struct StudioView: View {
    @State private var brief = ""
    @State private var consent = false
    @State private var busy = false
    @State private var stage = "Idle"
    @State private var status = AppleLocalModel.availability
    @State private var ready = AppleLocalModel.ready
    @State private var message = ""
    @State private var candidate: StudioRecord?
    @State private var records: [StudioRecord] = []
    @State private var task: Task<Void, Never>?
    @State private var pasted = ""
    @State private var manual = false
    @State private var clearConfirm = false
    @Environment(\.scenePhase) private var scenePhase
    private var store: StudioMemory {
        StudioMemory(url: URL.applicationSupportDirectory.appendingPathComponent("FORMStudio", isDirectory: true).appendingPathComponent("memory.json"))
    }
    private func refresh() {
        status = AppleLocalModel.availability; ready = AppleLocalModel.ready
        do { records = try store.load() } catch { message = "Memory could not be loaded: \(error.localizedDescription)" }
    }
    private func run() {
        guard !busy else { return }
        let input = brief, approved = consent
        candidate = nil; busy = true; consent = false; stage = "Starting"; message = ""
        task = Task { @MainActor in
            defer { busy = false; task = nil; stage = "Idle" }
            do {
                let result = try await StudioEngine(model: AppleLocalModel()).run(brief: input, consent: approved) { role in
                    await MainActor.run { stage = role }
                }
                try Task.checkCancellation()
                candidate = result; message = "Response received. Review before saving."
            } catch is CancellationError { message = "Cancelled. No result saved." }
            catch { message = error.localizedDescription }
        }
    }
    var body: some View {
        NavigationSplitView {
            List {
                Section("Workspace") {
                    Label("Local intelligence", systemImage: "cpu")
                    Label("Website Factory — future port", systemImage: "rectangle.3.group")
                    Label("3D Lab — future port", systemImage: "cube")
                }
                Section("Approved memory") {
                    ForEach(records) { item in
                        Button { if !busy { candidate = item } } label: { VStack(alignment: .leading) { Text(item.brief).lineLimit(2); Text(item.date, style: .date).font(.caption) } }.disabled(busy)
                    }
                    Button("Clear memory", role: .destructive) { clearConfirm = true }.disabled(busy || records.isEmpty)
                }
            }.navigationTitle("FORM / 12.6.1")
        } detail: {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text("Native Intelligence").font(.largeTitle.bold())
                    Text("iPad M1 · Local-first foundation").foregroundStyle(.secondary)
                    GroupBox("Model availability") {
                        VStack(alignment: .leading, spacing: 10) {
                            Text(status).textSelection(.enabled)
                            Button("Check again", action: refresh).disabled(busy)
                            Text("MLX and llama.cpp are not connected. Locally can be used manually; no direct API is claimed.").font(.caption).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }
                    GroupBox("Project brief (English recommended)") {
                        VStack(alignment: .leading) {
                            TextEditor(text: $brief).frame(minHeight: 120).border(.secondary.opacity(0.4)).disabled(busy)
                            Text("\(brief.count)/1200 characters").font(.caption)
                            Toggle("Approve three sequential local AI calls", isOn: $consent).disabled(busy)
                            HStack {
                                Button("Run local workflow", action: run).buttonStyle(.borderedProminent).disabled(busy || !ready || !consent || brief.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || brief.count > 1200)
                                if busy { Button("Cancel") { task?.cancel() }; ProgressView(); Text(stage) }
                            }
                            Button("Manual Locally handoff") { manual = true; pasted = "" }.disabled(busy || brief.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || brief.count > 1200)
                        }
                    }
                    Text(message).foregroundStyle(.secondary).textSelection(.enabled)
                    if let candidate {
                        GroupBox("Candidate — human review required") {
                            VStack(alignment: .leading, spacing: 10) {
                                Text(candidate.source).font(.caption).foregroundStyle(.secondary)
                                Text(candidate.result).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
                                HStack {
                                    Button("Approve & save") { do { try store.save(candidate, approved: true); refresh(); message = "Saved locally." } catch { message = error.localizedDescription } }.buttonStyle(.borderedProminent).disabled(busy)
                                    ShareLink(item: candidate.result)
                                }
                            }
                        }
                    }
                }.padding(24).frame(maxWidth: 850)
            }.navigationTitle("Studio").navigationBarTitleDisplayMode(.inline)
        }.task { refresh() }
            .onChange(of: scenePhase) { _, phase in if phase == .active { refresh() } }
            .confirmationDialog("Delete all approved local memory?", isPresented: $clearConfirm, titleVisibility: .visible) {
                Button("Delete", role: .destructive) { do { try store.clear(); records = []; candidate = nil; message = "Local memory cleared." } catch { message = error.localizedDescription } }
            }
            .sheet(isPresented: $manual) {
                NavigationStack { Form {
                    Section("Manual transfer — no API connection") {
                        Text("Copy the prompt into Locally yourself, run it with an on-device model, then paste its response here. The app cannot verify where it was generated.")
                        Button("Copy prompt") { if let p = try? StudioEngine.manualPrompt(brief) { UIPasteboard.general.string = p; message = "Prompt copied by request." } }
                        TextEditor(text: $pasted).frame(minHeight: 150)
                        Button("Import response for review") {
                            candidate = StudioRecord(brief: brief, result: pasted, source: "Manual paste — provider not verified")
                            manual = false; pasted = ""
                        }.disabled(pasted.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || pasted.count > 20_000)
                    }
                }.navigationTitle("Manual handoff").toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { manual = false } } } }
            }
    }
}
