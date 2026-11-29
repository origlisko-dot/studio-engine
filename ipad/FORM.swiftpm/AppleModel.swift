import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

struct AppleLocalModel: StudioModel {
    static var availability: String {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            switch SystemLanguageModel.default.availability {
            case .available: return "Available — on-device Apple model"
            case .unavailable(let reason): return "Unavailable: \(reason)"
            @unknown default: return "Unknown model availability"
            }
        }
        #endif
        return "Foundation Models requires iPadOS 26+ and a compatible SDK."
    }
    static var ready: Bool {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) { return SystemLanguageModel.default.isAvailable }
        #endif
        return false
    }
    func generate(instructions: String, prompt: String) async throws -> String {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            guard SystemLanguageModel.default.isAvailable else { throw StudioError.unavailable }
            let session = LanguageModelSession(model: .default, instructions: instructions)
            let response = try await session.respond(to: prompt, options: GenerationOptions(maximumResponseTokens: 450))
            return response.content
        }
        #endif
        throw StudioError.unavailable
    }
}
