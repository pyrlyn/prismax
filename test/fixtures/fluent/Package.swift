// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "PrismaxFluentFixture",
    platforms: [.macOS(.v15)],
    dependencies: [
        .package(url: "https://github.com/vapor/fluent-kit.git", exact: "1.57.0"),
        .package(url: "https://github.com/vapor/fluent-sqlite-driver.git", exact: "4.9.0"),
    ],
    targets: [
        .executableTarget(name: "Probe", dependencies: [
            .product(name: "FluentKit", package: "fluent-kit"),
            .product(name: "FluentSQLiteDriver", package: "fluent-sqlite-driver"),
        ]),
    ]
)
