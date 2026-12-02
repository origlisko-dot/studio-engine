import SwiftUI
import Foundation
import UIKit
import WebKit
import UniformTypeIdentifiers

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
    @State private var previewHTML: String?
    @State private var exporting = false
    @State private var document = ExportDocument(text: "")
    @State private var exportType: UTType = .html
    @State private var exportName = "index"
    @Environment(\.openURL) private var openURL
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
                let result = try await IntelligentRuntime(model: AppleLocalModel()).run(brief: input, consent: approved, memory: records) { role in
                    await MainActor.run { stage = role }
                }
                try Task.checkCancellation()
                let report = result.stages.map { "## \($0.role) · \(String(format: "%.2f", $0.seconds))s · attempts \($0.attempts)\n\($0.output)" }.joined(separator: "\n\n")
                candidate = StudioRecord(brief: input, result: report, source: "Apple on-device model — structured candidate", runtime: result)
                message = "Structured candidate received. Preview and review before saving."
            } catch is CancellationError { message = "Cancelled. No result saved." }
            catch { message = error.localizedDescription }
        }
    }
    private func prepareExport(_ text: String, type: UTType, name: String) {
        document = ExportDocument(text: text); exportType = type; exportName = name; exporting = true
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
            }.navigationTitle("FORM / 12.6.2")
        } detail: {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text("Intelligent Agent Runtime").font(.largeTitle.bold())
                    Text("iPad M1 · Seven stages · Local-first").foregroundStyle(.secondary)
                    GroupBox("Model availability") {
                        VStack(alignment: .leading, spacing: 10) {
                            Text(status).textSelection(.enabled)
                            Button("Check again", action: refresh).disabled(busy)
                            Text("Apple Foundation Models is the automatic provider. Locally shortcut launch is experimental; paste output manually.").font(.caption).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }
                    GroupBox("Project brief (English recommended)") {
                        VStack(alignment: .leading) {
                            TextEditor(text: $brief).frame(minHeight: 120).border(.secondary.opacity(0.4)).disabled(busy)
                            Text("\(brief.count)/1200 characters").font(.caption)
                            Toggle("Approve up to eight sequential local AI calls", isOn: $consent).disabled(busy)
                            HStack {
                                Button("Run local workflow", action: run).buttonStyle(.borderedProminent).disabled(busy || !ready || !consent || brief.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || brief.count > 1200)
                                if busy { Button("Cancel") { task?.cancel() }; ProgressView(); Text(stage) }
                            }
                            Button("Locally bridge / manual transfer") { manual = true; pasted = "" }.disabled(busy || brief.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || brief.count > 1200)
                        }
                    }
                    Text(message).foregroundStyle(.secondary).textSelection(.enabled)
                    if let candidate {
                        GroupBox("Candidate — human review required") {
                            VStack(alignment: .leading, spacing: 10) {
                                Text(candidate.source).font(.caption).foregroundStyle(.secondary)
                                if let runtime = candidate.runtime {
                                    Text("\(runtime.stages.count) stages · \(runtime.calls) model calls · \(String(format: "%.2f", runtime.seconds)) seconds").font(.headline)
                                    Text("Validation checks structure, not business claims or functional backend. No signup backend.").font(.caption).foregroundStyle(.secondary)
                                    HStack {
                                        Button("Preview website") { do { previewHTML = try runtime.site.html() } catch { message = error.localizedDescription } }.buttonStyle(.borderedProminent)
                                        Menu("Export files") {
                                            Button("index.html — standalone") { do { prepareExport(try runtime.site.html(), type: .html, name: "index") } catch { message = error.localizedDescription } }
                                            Button("style.css") { prepareExport(runtime.site.css, type: UTType(filenameExtension: "css") ?? .plainText, name: "style") }
                                            Button("site.json") { do { let data = try JSONEncoder().encode(runtime.site); prepareExport(String(decoding: data, as: UTF8.self), type: .json, name: "site") } catch { message = error.localizedDescription } }
                                            Button("report.txt") { prepareExport(candidate.result, type: .plainText, name: "report") }
                                        }
                                    }
                                }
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
            .fileExporter(isPresented: $exporting, document: document, contentType: exportType, defaultFilename: exportName) { result in
                switch result { case .success: message = "File exported."; case .failure(let error): message = error.localizedDescription }
            }
            .sheet(isPresented: Binding(get: { previewHTML != nil }, set: { if !$0 { previewHTML = nil } })) {
                NavigationStack { if let html = previewHTML { LocalPreview(html: html).navigationTitle("Offline website preview").toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { previewHTML = nil } } } } }
            }
            .sheet(isPresented: $manual) {
                NavigationStack { Form {
                    Section("Locally — experimental launch / manual return") {
                        Text("Create a shortcut named FORM AI Bridge: Shortcut Input → Ask Locally AI (Qwen 3.5 4B) → Quick Look or Copy to Clipboard. Launch is not a verified response API. Paste the response here manually.")
                        Button("Copy prompt") { if let p = try? StudioEngine.manualPrompt(brief) { UIPasteboard.general.string = p; message = "Prompt copied by request." } }
                        Button("Launch FORM AI Bridge") {
                            if let prompt = try? StudioEngine.manualPrompt(brief) {
                                var parts = URLComponents(); parts.scheme = "shortcuts"; parts.host = "run-shortcut"
                                parts.queryItems = [URLQueryItem(name: "name", value: "FORM AI Bridge"), URLQueryItem(name: "input", value: "text"), URLQueryItem(name: "text", value: prompt)]
                                if let url = parts.url { openURL(url) { accepted in if !accepted { message = "Could not open Shortcuts. Use Copy prompt instead." } } }
                            }
                        }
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

struct ExportDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.html, .plainText, .json, UTType(filenameExtension: "css") ?? .plainText] }
    var text: String
    init(text: String) { self.text = text }
    init(configuration: ReadConfiguration) throws { text = String(decoding: configuration.file.regularFileContents ?? Data(), as: UTF8.self) }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: Data(text.utf8)) }
}
struct LocalPreview: UIViewRepresentable {
    let html: String
    final class Coordinator: NSObject, WKNavigationDelegate {
        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let url = navigationAction.request.url?.absoluteString ?? ""
            decisionHandler(url == "about:blank" || url.hasPrefix("about:blank#") ? .allow : .cancel)
        }
    }
    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration(); config.defaultWebpagePreferences.allowsContentJavaScript = false; config.websiteDataStore = .nonPersistent()
        let web = WKWebView(frame: .zero, configuration: config); web.navigationDelegate = context.coordinator; web.loadHTMLString(html, baseURL: nil); return web
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
