// swift-tools-version: 5.9
import PackageDescription
import AppleProductTypes

let package = Package(
    name: "FORM",
    platforms: [.iOS("17.0")],
    products: [.iOSApplication(
        name: "FORM Studio",
        targets: ["AppModule"],
        bundleIdentifier: "local.form.studio.foundation",
        displayVersion: "12.6.2",
        bundleVersion: "2",
        appIcon: .placeholder(icon: .star),
        accentColor: .presetColor(.cyan),
        supportedDeviceFamilies: [.pad],
        supportedInterfaceOrientations: [.portrait, .landscapeRight, .landscapeLeft, .portraitUpsideDown(.when(deviceFamilies: [.pad]))]
    )],
    targets: [.executableTarget(name: "AppModule", path: ".")]
)
