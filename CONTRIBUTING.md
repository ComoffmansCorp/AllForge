<!-- Rewritten for AllForge by AllForge contributors. -->
# Contributing to AllForge

Start from `develop`. Use `feature/<name>` for functionality, `fix/<name>` for corrections and `release/<version>` for release preparation. Send focused pull requests to `develop`. Stabilized releases are promoted to `main`. Preview tags can point to release branches. Do not commit credentials, personal paths, customer code or private screenshots.

## Local checks

Use Bun 1.4.5 and Go. From the project root run the following commands.

```sh
bun port/goforge/design.ts --check
bun port/tools/docs-check.ts
bun test port/goforge/tests
(cd port/fixtures/goforge/user-service && go test ./...)
```

## Building for Apple silicon

Use macOS with Command Line Tools, Rust 1.100.0, cargo-gc 0.2.0, Zig 0.17.1, CMake, Node 24, Go and Python with dmgbuild 2.0.0. The native source consumes a pinned read-only checkout of Code - OSS. Only the macOS package is supported for this release.

```sh
git clone --depth 1 --branch 1.150.0 https://github.com/microsoft/vscode.git upstream
cargo install cargo-gc --version 0.2.0 --locked
port/tools/fetch-ghostty-zig-packages
port/tools/cargo-test goforge product::tests workbench::themes::tests workbench::menubar::tests
port/goforge/build-release
```

Release builds take committed files from Git, remap local paths and write the image and checksum to `dist/`. The packaging script verifies the pinned runtime archive, Go extension, Russian language pack and xterm.js assets. The dedicated [workflow](.github/workflows/ci.yml) and [release guide](docs/RELEASING.md) describe the checks. Historical port documents describe other platforms and build infrastructure. Use the local AllForge commands above for this project.
