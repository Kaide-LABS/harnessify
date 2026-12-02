# Research report -- Desktop app over a Node/TypeScript command-line engine (Harnessify): stack choice, engine connection, safe rendering, packaging, signing, updates, ac [OSA: truncated, the planner wrote 202 characters]

Generated 2026-12-02T11:30:37.632Z by OSA. Researched by claude-code using its built-in web search. Time range: last 2 years.
Values marked [uncertain] could not be verified from a source the agent opened; they are repeated under *Open uncertainties*.

## Findings

### Official documentation: Tauri
*Find the OFFICIAL documentation for "Tauri": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Tauri's current stable line is v2: the `tauri` crate, `@tauri-apps/api` and `@tauri-apps/cli` are all at 2.13.0 (crates.io publish date 2026-11-28), and a 3.0.0-alpha.6 pre-release exists that this build should not target. v2.tauri.app was unreachable from this environment, so the official docs were read from their source repository (tauri-apps/tauri-docs, branch v2) and versions from crates.io and npm. Tauri is added with `npm install -D @tauri-apps/cli@latest` then `npx tauri init`, and needs Rust (MSVC toolchain on Windows), Microsoft C++ Build Tools and WebView2; Node.js is a dev-only prerequisite. Tauri's core process is Rust, so the Node/TypeScript engine cannot run in-process: the documented route is a child process via the shell plugin, either a sidecar binary compiled from Node (the official guide uses `@yao-pkg/pkg`) or a scoped `Command.create`. The spec should weigh that against Electron, alongside the updater's mandatory signatures, capability-scoped arguments, CSP and per-OS webview differences.

**Key findings**
- Versions (crates.io API, read 2026-12-02): `tauri` max_stable_version 2.13.0, published 2026-11-28; prior releases 2.12.7 (2026-11-18), 2.12.6 (2026-11-16), 2.12.5 (2026-10-21). A pre-release 3.0.0-alpha.6 was published 2026-11-06.
- npm `latest` tags: `@tauri-apps/api` 2.13.0; `@tauri-apps/cli` 2.13.0 (engines node >= 10); `@tauri-apps/plugin-shell` 2.6.0 and `@tauri-apps/plugin-updater` 2.14.1, both depending on `@tauri-apps/api` ^2.12.0.
- MSRV: the tauri CHANGELOG says 2.13.0 'Set MSRV to 1.92' (2.12.0 raised it to 1.90). The shell plugin README states it 'requires a Rust version of at least 1.94', so the plugin, not core, sets the toolchain floor.
- Supported desktop platforms per the tauri README: Windows '10 and above', macOS '10.15 and above', Linux with webkit2gtk 4.1 for Tauri v2 (for example Ubuntu 22.04). The 2.12.0 changelog records Windows 7 support dropped via the `windows` 0.62 update.
- Process model: the Rust Core process is 'the only component with full access to the operating system'; the UI runs in OS webviews linked at runtime (Windows: Edge WebView2, macOS: WKWebView, Linux: webkitgtk). There is no Node.js runtime inside a Tauri app.
- Windows prerequisites: Microsoft C++ Build Tools with 'Desktop development with C++'; WebView2 ('already installed on Windows 10 (from version 1803 onward) and later'); Rust via `winget install --id Rustlang.Rustup` with `rustup default stable-msvc`; the VBSCRIPT optional feature only for MSI builds. macOS: Xcode or `xcode-select --install`. Debian/Ubuntu: libwebkit2gtk-4.1-dev, build-essential, curl, wget, file, libxdo-dev, libssl-dev, libayatana-appindicator3-dev, librsvg2-dev. Node.js is needed 'Only if you intend to use a JavaScript frontend framework'.
- Install: `npm install -D @tauri-apps/cli@latest`, `npx tauri init`, `npx tauri dev`; Cargo alternative `cargo install tauri-cli --version "^2.0.0" --locked`. Plugins are added with `npm run tauri add <plugin>`, or manually with `cargo add tauri-plugin-<name>`, `.plugin(tauri_plugin_<name>::init())` in `src-tauri/src/lib.rs`, and the `@tauri-apps/plugin-<name>` npm package.
- Sidecar: `bundle.externalBin: ["binaries/my-sidecar"]` in `src-tauri/tauri.conf.json`; a file with a `-$TARGET_TRIPLE` suffix must exist (e.g. `my-sidecar-x86_64-unknown-linux-gnu`, `.exe` on Windows); the triple comes from `rustc --print host-tuple` (Rust 1.84.0+). JS: `Command.sidecar('binaries/my-sidecar', args)`; Rust: `app.shell().sidecar("my-sidecar")` (filename only).
- Official 'Node.js as a sidecar' guide: packages a Node app 'to a self contained binary ... without requiring the end user to have a Node.js installation' using `@yao-pkg/pkg` (e.g. `pkg index.ts --output my-sidecar`); 'any other tool that can compile JavaScript or Typescript into a binary application will work'.
- Shell plugin permissions: 'By default all potentially dangerous plugin commands and scopes are blocked'. Capability entries use `shell:allow-execute` (for `execute()`) or `shell:allow-spawn` (for `spawn()`) with `allow: [{ name, sidecar: true, args }]`. `args` can be `true` (any), `false` (none), or an array of literal strings and `{ "validator": "<regex>" }` entries; runtime arguments must match exactly.
- Shell plugin JS API (guest-js source): `Command.create(program, args?, options?)`, `Command.sidecar(program, args?, options?)`, `spawn(): Promise<Child>`, `execute(): Promise<ChildProcess>`; `command.stdout`/`stderr` emit `data`; the command emits `close` (`{ code, signal }`) and `error`; `Child` has `pid`, `write(data)`, `kill()`; `SpawnOptions` = `{ cwd?, env?, encoding?, processGroup? }`.
- Shell plugin output is line-based by default (bytes until `\n` or `\r`), which suits newline-delimited JSON; raw mode is opt-in. Since 2.4.1 the `Terminated`/`close` event no longer fires before buffered stdout/stderr.
- Process-tree kill: plugin-shell 2.5.0 added `processGroup` (POSIX process group / Windows job object) so `kill()` ends the whole tree; 2.6.0 added `Command::kill_on_drop`. Without `processGroup`, 'only the child itself is killed, and any processes it spawned keep running'.
- IPC: `#[tauri::command]` + `.invoke_handler(tauri::generate_handler![...])`; JS `import { invoke } from '@tauri-apps/api/core'`. Events (`emit`, `emitTo`, `listen` from `@tauri-apps/api/event`) are JSON-only, and 'The event system is not designed for low latency or high throughput situations'. `tauri::ipc::Channel` is the streaming mechanism, 'used internally for streaming operations such as download progress, child process output and WebSocket messages'.
- Capabilities: JSON/TOML files in `src-tauri/capabilities`, all enabled by default unless listed explicitly in `tauri.conf.json`; fields `identifier`, `windows`, `permissions`, `platforms`, `remote`. They do not protect against overly broad scopes, system WebView vulnerabilities or supply-chain attacks.
- CSP: applied only if set under `app.security.csp`; Tauri hashes local scripts and adds nonces for styles and external scripts at build time. The docs caution against remote scripts such as CDNs because they 'introduce an attack vector'. Example `connect-src`: `ipc: http://ipc.localhost`.
- Isolation pattern: `app.security.pattern.use = "isolation"` with `options.dir`; a sandboxed layer intercepts every IPC message, encrypted with AES-GCM; 'highly recommended'. Known limit: ES Modules will not load in the isolation app on Windows.
- Windows installers: NSIS `-setup.exe` and WiX v3 `.msi`; '.msi installers can only be created on Windows'. WebView2 install modes: `downloadBootstrapper` (default, 0MB), `embedBootstrapper` (~1.8MB), `offlineInstaller` (~127MB), `fixedVersion` (~180MB), `skip`. NSIS installs per current user by default (no admin, under `%LOCALAPPDATA%`), with `perMachine` and `both` options. ARM64 builds use `--target aarch64-pc-windows-msvc`.
- Windows signing: config `bundle.windows.certificateThumbprint`, `digestAlgorithm`, `timestampUrl`, or a custom `signCommand` (documented for Azure Key Vault via relic and Azure Artifact Signing, formerly Trusted Signing, via `artifact-signing-cli`). The docs state 'an EV Certificate no longer gives your app an immediate reputation with Microsoft SmartScreen' and that Windows 11 Smart App Control 'blocks unknown unsigned apps'.
- macOS signing: a `Developer ID Application` certificate for distribution outside the App Store; 'Notarization is required when using a Developer ID Application certificate' and needs a paid Apple Developer account. Env vars: `APPLE_SIGNING_IDENTITY`, `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, and either `APPLE_API_ISSUER`/`APPLE_API_KEY`/`APPLE_API_KEY_PATH` or `APPLE_ID`/`APPLE_PASSWORD`/`APPLE_TEAM_ID`. Ad-hoc signing is `"signingIdentity": "-"`.
- Linux: bundle formats are Debian, Snap, AppImage, Flatpak, RPM and AUR. AppImage GPG signing uses `SIGN=1`, `SIGN_KEY`, `APPIMAGETOOL_SIGN_PASSPHRASE`, but 'AppImage does not validate the signature'. AppImages must be built on 'the oldest base system you intend to support' and grow from 2-6 MB to 70+ MB.
- Updater plugin: 'Tauri's updater needs a signature to verify that the update is from a trusted source. This cannot be disabled.' Keys: `tauri signer generate -w ~/.tauri/myapp.key`; build env `TAURI_SIGNING_PRIVATE_KEY` and optional `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` ('.env files do not work'). Config: `bundle.createUpdaterArtifacts: true`, `plugins.updater.pubkey` (key content, not a path), `endpoints` with `{{target}}`, `{{arch}}`, `{{current_version}}`, `windows.installMode` (`passive` default, `basicUi`, `quiet`). TLS is enforced in production.
- Updater manifests and artifacts: static JSON needs `version`, `platforms.<OS-ARCH>.url` and `.signature` (signature file contents inline); a dynamic server returns 204 for no update or 200 with `url`, `version`, `signature`. Artifacts: Linux `.AppImage` + `.sig`, macOS `.app.tar.gz` + `.sig`, Windows NSIS `setup.exe` and MSI + `.sig`. JS: `check()`, `update.downloadAndInstall(cb)`, then `relaunch()` from `@tauri-apps/plugin-process`; permission `updater:default`.
- Security fixes in range: 2.12.0 bound Channel IPC queue entries to their originating webview (GHSA-w28w-mhc8-qvjv); 2.11.1 enforces ACL checks for IPC requests from remote origins even when no AppManifest is configured.
- Tauri 2.0 stable was released on 2 October 2024 [uncertain: from a search result, page not opened].

**Recommendations**
- If the spec picks Tauri, pin to the v2 stable line (tauri 2.13.x, `@tauri-apps/api`/`@tauri-apps/cli` ^2.13, plugin-shell ^2.6, plugin-updater ^2.14) and state that 3.0.0-alpha is out of scope.
- State in the stack section that Tauri cannot host the Node/TypeScript engine in-process, so 'embed the engine' is not available under Tauri. The only Tauri-native primary path is spawning the harnessify CLI as a child process, which fits the 'spawn the CLI with --json and follow event logs' option. Electron's ability to embed Node is the main counter-argument the stack section must address.
- Make the engine-distribution decision explicit: (a) bundle the engine as a sidecar binary compiled from Node, with a per-target-triple build on every OS, or (b) run the user's installed `harnessify` through a scoped `Command.create`. Record that (a) needs a standalone-binary build of the engine, which is an engine-gap candidate unless an attached document says one exists.
- Run the engine process from the Rust core (or with a tightly scoped `shell:allow-spawn` capability), and specify literal arguments or regex validators rather than `args: true`, because the webview renders untrusted model output.
- Specify `processGroup: true` (plugin-shell 2.5.0 or later) for the engine spawn, so cancel kills the CLI and the provider CLIs it launches. Call this out for Windows, where it uses a job object.
- For live progress, parse line-delimited stdout from `command.stdout.on('data')` or forward it from Rust over a `tauri::ipc::Channel`. Do not design high-volume streaming on the global event system.
- In the safe-rendering section, require a restrictive `app.security.csp` with no remote or CDN scripts and no `unsafe-inline` for scripts, minimal per-window capability files, and no `remote` capability. Recommend the isolation pattern as an option, noting its Windows ES-module limit. State that CSP and capabilities are defence in depth, and that markdown and ANSI output must still be sanitised in the frontend.
- Open links in engine output with the opener plugin and a URL scope (`opener:allow-open-url`), not shell `open`.
- Packaging: Windows first with NSIS `-setup.exe`, per-user install and the default `downloadBootstrapper` WebView2 mode (or `embedBootstrapper` for flaky networks); build MSI only on Windows; DMG/app for macOS; AppImage plus deb/rpm for Linux, built on the oldest supported distro. Build each OS on its own CI runner rather than cross-compiling.
- Signing: the spec should say certificates do not give instant SmartScreen reputation, and recommend Azure Artifact Signing or Key Vault via `signCommand` for CI. macOS needs Developer ID Application plus notarization on a paid account. Linux AppImage signatures are not auto-verified.
- Auto-update: use `tauri-plugin-updater` with a static JSON manifest on an HTTPS host. Keep the minisign private key in CI secrets and document key-loss risk (losing it blocks updates to installed apps). Updater signing is separate from OS code signing and both are needed. Make update checks user-visible and opt-out to match the no-telemetry default.
- Accessibility and UI testing must cover three engines (WebView2/Chromium, WKWebView and WebKitGTK), since rendering and feature support differ, with the WebView2 path prioritised for Windows first.
- Avoid `createUpdaterArtifacts: "v1Compatible"`, v1-era config keys (`tauri`, `distDir`, `devPath`, allowlist) and v1 tutorials. Avoid the `skip` WebView2 mode.

**current version:** Tauri 2.13.0 (stable; `tauri` crate published 2026-11-28; `@tauri-apps/api` 2.13.0 and `@tauri-apps/cli` 2.13.0). Official plugins are versioned separately within major 2: `@tauri-apps/plugin-shell` 2.6.0, `@tauri-apps/plugin-updater` 2.14.1. Pre-release 3.0.0-alpha.6 (2026-11-06) is not stable.

**api surface**
- CLI: `npm install -D @tauri-apps/cli@latest`; `npx tauri init`; `npx tauri dev`; `npx tauri build` (optionally `--target <triple>`, `--no-bundle`); `tauri bundle --bundles <list>`; `tauri add <plugin>`; `tauri signer generate -w <path>`; `tauri migrate`
- Scaffold alternative: `npm create tauri-app@latest` [uncertain: the command sits in a page fragment that was not readable]
- Config `src-tauri/tauri.conf.json`: `app.security.csp`, `app.security.pattern` (`use: "isolation"`, `options.dir`), `app.withGlobalTauri`, `build.frontendDist`, `build.devUrl`, `bundle.externalBin`, `bundle.createUpdaterArtifacts`, `bundle.windows.{certificateThumbprint,digestAlgorithm,timestampUrl,signCommand}`, the WebView2 install mode and NSIS `installMode` under `bundle.windows`, `bundle.macOS.signingIdentity`, `plugins.updater.{pubkey,endpoints,windows.installMode}`
- Capabilities: `src-tauri/capabilities/*.json` with `identifier`, `windows`, `permissions`, `platforms`; permissions such as `core:default`, `shell:allow-spawn` / `shell:allow-execute` with `allow: [{ name, sidecar, args }]`, `updater:default`, `opener:allow-open-url`, `opener:allow-open-path`
- Shell permissions `shell:allow-kill` and `shell:allow-stdin-write` for `Child.kill()` / `Child.write()` [uncertain: identifiers not shown on the pages read]
- Rust core: `#[tauri::command]`, `tauri::Builder::default().plugin(...).invoke_handler(tauri::generate_handler![...])`, `tauri::ipc::Channel<T>` with `.send()`, `tauri::ipc::Response`, `Emitter::emit` / `emit_to` / `emit_filter`
- JS core: `import { invoke } from '@tauri-apps/api/core'`; `import { emit, emitTo, listen } from '@tauri-apps/api/event'`; a frontend-created Channel with `onmessage` passed to a command
- Shell plugin (JS, `@tauri-apps/plugin-shell`): `Command.create(program, args?, options?)`, `Command.sidecar(program, args?, options?)`, `.spawn(): Promise<Child>`, `.execute(): Promise<ChildProcess>`, `command.stdout.on('data', cb)`, `command.stderr.on('data', cb)`, `command.on('close', ({code, signal}) => ...)`, `command.on('error', cb)`, `child.pid`, `child.write(data)`, `child.kill()`, `SpawnOptions { cwd, env, encoding, processGroup }`
- Shell plugin (Rust, `tauri-plugin-shell`): `tauri_plugin_shell::init()`, `ShellExt::shell()`, `.sidecar("name")`, `.command("prog")`, `.args([...])`, `.spawn()`, `.output().await`, `CommandEvent::{Stdout, Stderr, Error, Terminated}`, `CommandChild::kill()`, `Command::set_process_group`, `Command::kill_on_drop`, `set_raw_out`
- Updater plugin: `import { check } from '@tauri-apps/plugin-updater'`; `update.downloadAndInstall((event) => ...)` with `Started` / `Progress` / `Finished`; `import { relaunch } from '@tauri-apps/plugin-process'`; build env `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
- Opener plugin: `openUrl(url)`, `openPath(path, app?)` from `@tauri-apps/plugin-opener`; Rust `app.opener().open_url(...)` / `open_path(...)`
- Signing env: macOS `APPLE_SIGNING_IDENTITY`, `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_API_ISSUER`, `APPLE_API_KEY`, `APPLE_API_KEY_PATH` (or `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`); Azure `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_CLIENT_SECRET`; Linux AppImage `SIGN`, `SIGN_KEY`, `APPIMAGETOOL_SIGN_PASSPHRASE`, `APPIMAGETOOL_FORCE_SIGN`
- Following run event-log files on disk would need the fs plugin (`@tauri-apps/plugin-fs`, including its watch feature) or a custom Rust command [uncertain: fs plugin docs not opened]
- Config, dialog and notification screens would likely use `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-store` and `@tauri-apps/plugin-notification` [uncertain: these plugin pages were not opened]

**pitfalls**
- No embedded Node: the backend is Rust, so the Node/TypeScript engine must be a separate process. Bundling it as a sidecar means compiling it to a standalone binary per target triple (the official guide uses `@yao-pkg/pkg`) and naming it `name-<target-triple>[.exe]`; a missing or misnamed file breaks the bundle.
- Sidecar binaries are per-platform and are not cross-compiled by Tauri; each OS and architecture (including Windows ARM64 and macOS arm64/x64) needs its own engine binary, built on a matching CI runner.
- `Command.sidecar()` in JS takes the full `externalBin` string (`'binaries/my-sidecar'`), while Rust `shell().sidecar()` takes only the filename. The capability entry must use the `externalBin` name with `sidecar: true`.
- Arguments are denied unless they match the capability scope exactly; `args: true` allows anything and weakens the sandbox for a UI that renders untrusted text. `execute()` and `spawn()` need different permissions (`shell:allow-execute` vs `shell:allow-spawn`).
- `kill()` only kills the direct child unless `processGroup` is set (plugin-shell 2.5.0 or later); otherwise provider CLIs spawned by the engine keep running after cancel.
- Before plugin-shell 2.4.1, `close` could fire before the last stdout/stderr lines, which would truncate a final DONE/FAILED event; require 2.4.1 or later.
- Running a user-installed npm CLI through `Command.create` on Windows may fail because npm global bins are `.cmd` shims rather than executables [uncertain: not verified in the Tauri docs read].
- MSRV moves in minor releases: tauri 2.12.0 raised it to 1.90 and 2.13.0 to 1.92; the shell plugin README states 1.94. Pin the Rust toolchain in CI and expect bumps.
- Tauri 2.12.0 dropped Windows 7 support (via `windows` 0.62); the README lists Windows 10 and above. Some docs pages still describe Windows 7 handling.
- Security fixes to stay current with: 2.12.0 (Channel IPC queue bound to originating webview, GHSA-w28w-mhc8-qvjv) and 2.11.1 (ACL enforced for remote-origin IPC). Shell plugin 2.2.1 changed `open` validation, and scope is no longer validated for Rust-side `ShellExt::shell()` calls.
- v1 to v2 breaking changes (v2 stable since October 2024 [uncertain: date from a search result]): the allowlist was replaced by capabilities and permissions; non-core APIs moved to plugins; config key `tauri` became `app`, `distDir` became `frontendDist`, `devPath` became `devUrl`; `@tauri-apps/api/tauri` became `@tauri-apps/api/core`; Rust `Window` became `WebviewWindow`; `TAURI_PRIVATE_KEY` became `TAURI_SIGNING_PRIVATE_KEY`; the built-in update dialog was removed. Older tutorials are wrong for v2.
- `shell.open` is superseded by the opener plugin; the shell docs redirect to it.
- Tauri 3 is in alpha (3.0.0-alpha.6 on crates.io, 2026-11-06). The updater docs say `createUpdaterArtifacts` 'will be removed in v3'. Reported v3 breaking changes include runtime selection via `tauri-runtime-wry` / `tauri-runtime-cef` crates and removal of the `tauri::wry` / `tauri::tao` re-exports [uncertain: from search results, release notes not opened].
- Updater: signature verification cannot be disabled; `pubkey` must be the key content, not a path; `.env` files are not read for the signing key; losing the private key blocks updates to installed apps; endpoints must be HTTPS in production; the manifest `signature` is the `.sig` file contents, not a URL.
- Windows: MSI can only be built on Windows and needs the VBSCRIPT feature; cross-compiling NSIS from Linux/macOS is a 'last resort' and needs an external signing command. EV certificates no longer bypass SmartScreen (since 2024), and Smart App Control on Windows 11 blocks unknown unsigned apps. The default NSIS install is per-user, and `perMachine`/`both` require admin.
- macOS: notarization needs a paid Apple Developer account and Apple hardware; ad-hoc signing does not prevent the Privacy & Security prompt.
- Linux: AppImage signatures are not verified automatically; AppImages must be built on the oldest supported distro (glibc) and are 70+ MB; ARM AppImages cannot be cross-compiled; the system must provide WebKitGTK 4.1.
- Webview differences: the UI runs on WebView2 (Chromium, evergreen) on Windows, WKWebView tied to the OS version on macOS, and WebKitGTK on Linux, so CSS/JS feature support and accessibility behaviour differ and need per-OS testing.
- CSP is only enforced if configured; remote/CDN scripts are discouraged. The isolation pattern cannot load ES Modules in its isolation app on Windows and adds AES-GCM overhead to every IPC message.
- Capabilities: every file in `src-tauri/capabilities` is enabled by default, and once any are listed in `tauri.conf.json` only those apply. Boundaries depend on window labels, and on Linux requests from an embedded iframe cannot be distinguished from the window itself.
- `generate_handler!` must be called once with all commands (only the last `invoke_handler` is used); command names must be unique; async commands cannot take borrowed arguments unless they return `Result`.

*As of: 2026-12-02 (tauri 2.13.0, published 2026-11-28; tauri-docs v2 branch as read on 2026-12-02)*

**Sources**
- [crates.io API: tauri crate](https://crates.io/api/v1/crates/tauri) (repo) -- "max_stable_version: 2.13.0 ... 2.13.0: 2026-11-28T13:31:05Z ... 3.0.0-alpha.6: 2026-11-06"
- [npm registry: @tauri-apps/api latest](https://registry.npmjs.org/@tauri-apps/api/latest) (repo) -- ""version":"2.13.0""
- [npm registry: @tauri-apps/cli latest](https://registry.npmjs.org/@tauri-apps/cli/latest) (repo) -- ""version":"2.13.0" ... "engines":{"node":">= 10"}"
- [npm registry: @tauri-apps/plugin-shell latest](https://registry.npmjs.org/@tauri-apps/plugin-shell/latest) (repo) -- ""version":"2.6.0" ... "@tauri-apps/api":"^2.12.0""
- [npm registry: @tauri-apps/plugin-updater latest](https://registry.npmjs.org/@tauri-apps/plugin-updater/latest) (repo) -- ""version":"2.14.1""
- [Tauri core CHANGELOG (tauri-apps/tauri, dev branch)](https://raw.githubusercontent.com/tauri-apps/tauri/dev/crates/tauri/CHANGELOG.md) (repo) -- "Set MSRV to 1.92."
- [Tauri README (tauri-apps/tauri)](https://raw.githubusercontent.com/tauri-apps/tauri/dev/README.md) (repo) -- "webkit2gtk 4.1 for Tauri v2 (for example Ubuntu 22.04)"
- [Tauri v2 docs source: Prerequisites](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/prerequisites.mdx) (official-docs) -- "WebView 2 is already installed on Windows 10 (from version 1803 onward) and later versions of Windows."
- [Tauri v2 docs source: Create a Project](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/create-project.mdx) (official-docs) -- "npm install -D @tauri-apps/cli@latest ... npx tauri init"
- [Tauri v2 docs source: Embedding External Binaries (sidecar)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/sidecar.mdx) (official-docs) -- "a binary with the same name and a `-$TARGET_TRIPLE` suffix must exist on the specified path"
- [Tauri v2 docs source: Node.js as a sidecar](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/learn/sidecar-nodejs.mdx) (official-docs) -- "to a self contained binary to be used as a sidecar in a Tauri application without requiring the end user to have a Node.js installation"
- [Tauri v2 docs source: Shell plugin](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/shell.mdx) (official-docs) -- "By default all potentially dangerous plugin commands and scopes are blocked and cannot be accessed."
- [plugins-workspace: shell plugin guest-js API source](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/guest-js/index.ts) (repo) -- "static sidecar(program: string, args?: string | string[], options?: SpawnOptions): Command<string>"
- [plugins-workspace: shell plugin process/mod.rs](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/src/process/mod.rs) (repo) -- "Sends a kill signal to the child and waits for it to exit. With `process_group` enabled this kills the whole process group (POSIX) or job object (Windows)."
- [plugins-workspace: shell plugin CHANGELOG](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/CHANGELOG.md) (repo) -- "Add `processGroup` option to spawn commands in a new process group (POSIX)"
- [plugins-workspace: shell plugin README](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/README.md) (repo) -- "This plugin requires a Rust version of at least 1.94"
- [Tauri v2 docs source: Updater plugin](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/updater.mdx) (official-docs) -- "Tauri's updater needs a signature to verify that the update is from a trusted source. This cannot be disabled."
- [Tauri v2 docs source: Content Security Policy](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/csp.mdx) (official-docs) -- "You should make it as restricted as possible"
- [Tauri v2 docs source: Capabilities](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/capabilities.mdx) (official-docs) -- "Once capabilities are explicitly enabled in the `tauri.conf.json`, only these are used in the application build."
- [Tauri v2 docs source: Isolation pattern](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/concept/Inter-Process%20Communication/isolation.md) (official-docs) -- "a way to intercept and modify Tauri API messages sent by the frontend before they get to Tauri Core"
- [Tauri v2 docs source: Process Model](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/concept/process-model.md) (official-docs) -- "the only component with full access to the operating system"
- [Tauri v2 docs source: Calling Rust from the Frontend](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/calling-rust.mdx) (official-docs) -- "import { invoke } from '@tauri-apps/api/core';"
- [Tauri v2 docs source: Calling the Frontend from Rust](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/calling-frontend.mdx) (official-docs) -- "The event system is not designed for low latency or high throughput situations."
- [Tauri v2 docs source: Windows Installer](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/windows-installer.mdx) (official-docs) -- "`.msi` installers can **only be created on Windows**"
- [Tauri v2 docs source: Windows Code Signing](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Sign/windows.mdx) (official-docs) -- "an EV Certificate no longer gives your app an immediate reputation with Microsoft SmartScreen."
- [Tauri v2 docs source: macOS Code Signing](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Sign/macos.mdx) (official-docs) -- "Notarization is required when using a _Developer ID Application_ certificate."
- [Tauri v2 docs source: Linux Code Signing](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Sign/linux.mdx) (official-docs) -- "AppImage does not validate the signature, so you can't rely on it to check whether the file has been tampered with or not."
- [Tauri v2 docs source: AppImage](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/appimage.mdx) (official-docs) -- "you must build your Tauri application using the oldest base system you intend to support"
- [Tauri v2 docs source: Distribute](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/index.mdx) (official-docs) -- "By default the `build` command automatically bundles your application for the configured formats."
- [Tauri v2 docs source: Opener plugin](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/opener.mdx) (official-docs) -- "allows you to open files and URLs in a specified, or the default, application"
- [Tauri v2 docs source: Webview Versions](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/reference/webview-versions.md) (official-docs) -- "WebView2 can update itself, you are guaranteed a relatively recent chromium build on all Windows targets."
- [Tauri v2 docs source: Upgrade from Tauri 1.0](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/migrate/from-tauri-1.mdx) (official-docs) -- "The v1 allowlist have been rewritten to a completely new system for permissions."


### Official documentation: Electron
*Find the OFFICIAL documentation for "Electron": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Electron's current stable line is 45: the npm `latest` tag is 45.6.0, and Electron 45.0.0 shipped with Chromium 156, V8 15.6 and Node.js v24.22.0, so its bundled Node satisfies the engine's Node.js 22+ requirement. It is installed with `npm install electron --save-dev`; since Electron 42 the binary downloads on first run of the `electron` bin (or via `npx install-electron`), not in a postinstall script. For this build the relevant surface is: a sandboxed, context-isolated renderer; a narrow `contextBridge`/`ipcRenderer.invoke` preload API; the engine spawned from the main process (`child_process.spawn` or `utilityProcess.fork`); `protocol.handle` plus a CSP for untrusted text; fuses; async `safeStorage`; and `autoUpdater` (Windows and macOS only). The main pitfalls from the last two years are the removal of Node shims from sandboxed preloads (45), ASAR limits on spawning, the `runAsNode` fuse trade-off, the removal of sync `safeStorage` in 46, and the Windows signing rules. electronjs.org was unreachable from this environment, so every docs fact was read from the same official docs' source files in the electron/electron and electron/website GitHub repositories.

**Key findings**
- Current stable: npm dist-tag `latest` = 45.6.0 (read 2026-12-02). Other tags: `45-x-y` 45.6.0, `44-x-y` 44.12.0, `43-x-y` 43.8.13, `alpha` 46.0.0-alpha.15.
- Electron 45.0.0 was announced on 2026-10-21 with Chromium 156.0.8078.48, V8 15.6 and Node.js v24.22.0. Electron 44.0.0 was announced on 2026-08-25 with Chromium 152.0.7977.54 and Node.js v24.18.1.
- Support policy: the latest three stable majors are supported, with a new major every 8 weeks (4 weeks alpha, 4 weeks beta). Supported now: 45, 44 and 43; the Electron 45 post says 42.x.y is end-of-support.
- Electron 46 is not stable: only 46.0.0-alpha.15 is on npm and no Electron 46 blog post exists yet. The main-branch docs already list breaking changes for 46 and 47.
- The npm package `electron@45.6.0` declares `engines.node >= 22.12.0`, has no `scripts` field (no postinstall), and exposes two bins: `electron` (cli.js) and `install-electron` (install.js).
- Install: `npm install electron --save-dev`. The binary is downloaded the first time Electron is run in development (`electron .`), or on demand with `npx install-electron --no`. `ELECTRON_SKIP_BINARY_DOWNLOAD` is no longer supported (since 42).
- Install environment variables: `ELECTRON_INSTALL_ARCH`, `ELECTRON_INSTALL_PLATFORM`, `ELECTRON_MIRROR`, `ELECTRON_CUSTOM_DIR`, `ELECTRON_CUSTOM_FILENAME`, `ELECTRON_GET_USE_PROXY`, `electron_config_cache`. The Windows cache is `$LOCALAPPDATA/electron/Cache`.
- Platform support per the README: Windows 10 and up (x64, arm64), macOS Ventura and up (Intel, Apple Silicon), Linux (x64, arm64). Windows ia32 and Linux armv7l binaries were dropped in 44.
- Secure defaults: `contextIsolation` on since 12.0.0, `nodeIntegration` off for remote content since 5.0.0, renderer sandbox on since 20.0.0. The security checklist has 20 items, including a CSP, limiting navigation and new windows, not passing untrusted content to `shell.openExternal`, validating the sender of every IPC message, and preferring custom protocols over `file://`.
- A sandboxed preload can `require` only `electron` (also `electron/renderer`, `electron/common`), which gives `contextBridge`, `crashReporter`, `ipcRenderer`, `nativeImage`, `webFrame` and `webUtils`. No Node built-ins or Node globals are available as of 45.
- `utilityProcess.fork(modulePath[, args][, options])` works only after app `ready`. Options include `env`, `execArgv`, `cwd`, `stdio` (`pipe`, `ignore` or `inherit`, default `inherit`) and `serviceName`. Only stdout and stderr can be configured; setting stdin to anything but `ignore` throws. Messaging is `child.postMessage` and `process.parentPort`.
- `ELECTRON_RUN_AS_NODE` starts Electron as a plain Node.js process and is ignored when the `runAsNode` fuse is disabled. With that fuse disabled `child_process.fork` throws, and the docs recommend utility processes instead.
- In packaged apps only `--max-http-header-size` and `--http-parser` are honoured in `NODE_OPTIONS`. Electron's Node `crypto` is built on BoringSSL, so the OpenSSL and FIPS flags are unsupported.
- ASAR limits: archives are read-only, the working directory cannot be inside an archive, and only `child_process.execFile` can run a binary inside one (`exec` and `spawn` cannot). Files that must exist on disk go in `app.asar.unpacked`. Since 45, file descriptors for archived files work only with `fs` and fail with `EBADF` in `child_process` stdio.
- Fuses (`@electron/fuses`) are flipped at package time, before code signing. Defaults: `runAsNode`, `nodeOptions`, `nodeCliInspect` and `grantFileProtocolExtraPrivileges` enabled; `embeddedAsarIntegrityValidation` and `onlyLoadAppFromAsar` disabled. ASAR integrity is supported on macOS from 16 and Windows from 30, and is set up automatically by `@electron/forge` 7.4.0+ and `@electron/packager` 18.3.1+.
- `autoUpdater` has no built-in Linux support. macOS uses Squirrel.Mac and the app must be signed. Windows picks Squirrel.Windows or the MSIX updater automatically. Methods: `setFeedURL`, `getFeedURL`, `checkForUpdates`, `quitAndInstall`.
- update.electronjs.org requires a public GitHub repository, builds published to GitHub Releases, macOS or Windows, and code signing on macOS. `update-electron-app` is the drop-in module and also supports static storage through `updateSource.baseUrl`.
- Windows signing: the docs say Microsoft has required EV certificates since June 2023, held on FIPS 140 Level 2 or Common Criteria EAL 4+ hardware, so CI needs cloud signing. Azure Artifact Signing (formerly Azure Trusted Signing) is described as the cheapest option but is limited to developers in certain countries. Tooling is `@electron/windows-sign`.
- macOS distribution needs code signing plus notarization, which requires Apple Developer Program membership and Xcode on a Mac. Tooling is `@electron/osx-sign` and `@electron/notarize`, both driven by Electron Forge.
- `safeStorage` is async-only from 46: `isAsyncEncryptionAvailable()`, `encryptStringAsync()` and `decryptStringAsync()`, which returns `{ shouldReEncrypt, result }`. Windows uses DPAPI, which protects against other users but not other apps in the same session. Linux can fall back to `basic_text`, which is effectively unprotected.
- Accessibility: Electron apps enable Chromium accessibility automatically when assistive technology such as JAWS or VoiceOver is present. `app.setAccessibilitySupportEnabled()` can force the accessibility tree on, but system assistive utilities override it.
- Packaging: the docs recommend Electron Forge. On Windows, rebranding must also rename `electron_wer.dll` to match the executable so crash capture keeps working.

**Recommendations**
- If the spec picks Electron, pin Electron 45.x and plan one major at a time, since each major is supported for only about 24 weeks. State that 46 is in alpha and removes the sync `safeStorage` methods and the `utilityProcess` force-kill.
- Justify the stack with the facts above: the Electron main process is Node.js 24, the engine needs Node 22+, and the app can drive a Node/TypeScript CLI in the same language. Prebuilt binaries cover Windows 10+ x64/arm64, macOS 13+ and Linux x64/arm64.
- Spawn the harnessify CLI from the main process only, never from the renderer, using `child_process.spawn` with `--json` and a line-buffered stdout reader. Forward parsed events to the renderer with `webContents.send`, and take commands through `ipcMain.handle` with sender validation.
- Decide explicitly which Node runtime runs the engine and record it as a packaging decision. The options are a Node on the user's PATH, `process.execPath` with `ELECTRON_RUN_AS_NODE=1` (needs the `runAsNode` fuse left enabled), or `utilityProcess.fork` (no stdin; uses `parentPort` messages, so it is not a plain CLI spawn).
- Ship the engine's files outside `app.asar` (`app.asar.unpacked` or extra resources). Never set the child's working directory inside the archive.
- Keep the renderer sandboxed and context-isolated with `nodeIntegration: false`. Bundle the preload into one file that requires only `electron` and exposes one function per action through `contextBridge.exposeInMainWorld`; never expose raw `ipcRenderer`.
- Render untrusted engine and model text as text. Serve the UI from a custom scheme (`protocol.registerSchemesAsPrivileged` plus `protocol.handle`) with a strict `script-src 'self'` CSP. Deny `will-navigate`, use `setWindowOpenHandler` to deny new windows, and pass only allowlisted https URLs to `shell.openExternal`.
- Flip fuses at package time, before signing: disable `nodeCliInspect` and `nodeOptions`, enable `embeddedAsarIntegrityValidation` and `onlyLoadAppFromAsar`, and disable `grantFileProtocolExtraPrivileges` when using a custom scheme. Disable `runAsNode` only if the engine is not launched through `ELECTRON_RUN_AS_NODE`.
- If the config editor ever stores secrets, use the async `safeStorage` API only, and on Linux check `getSelectedStorageBackend()` for `basic_text`. Keep secrets in the main process and send the renderer only a 'set / not set' flag.
- Package with Electron Forge. On Windows choose Squirrel.Windows or MSIX and sign through `@electron/windows-sign` with a cloud-held certificate. On macOS sign and notarize. On Linux distribute through package formats, because `autoUpdater` does not cover Linux.
- For updates, use `autoUpdater` with update.electronjs.org or `update-electron-app`, which fits a public GitHub repository. Guard with `app.isPackaged`, skip the check on `--squirrel-firstrun`, and never call `checkForUpdates()` twice in a row.
- Avoid `BrowserView` (use `WebContentsView`), `File.path` (use `webUtils.getPathForFile`), the `clipboard` module in the renderer, the `register*Protocol` methods, positional `console-message` arguments and `ELECTRON_SKIP_BINARY_DOWNLOAD`.
- In the accessibility section, state that the UI is ordinary web content, so semantic HTML, ARIA and keyboard support apply. Note that Chromium's accessibility tree turns on automatically with JAWS, NVDA or VoiceOver, and include manual screen-reader checks on Windows first.
- Treat this item's docs facts as read from the GitHub source of the official docs. Re-check the exact patch version and schedule on releases.electronjs.org before the spec is final.

**current version:** 45.6.0 (npm `latest` on 2026-12-02; the 45 line launched with Chromium 156 and Node.js v24.22.0). The 45.6.0 release date and exact bundled Node patch were not read [uncertain]. Electron 46 is in alpha (46.0.0-alpha.15); its stable date is expected around mid-December 2026 by the 8-week cadence [uncertain].

**api surface**
- Install and run: `npm install electron --save-dev`, `npx electron .`, `npx install-electron --no`; env `ELECTRON_INSTALL_ARCH`, `ELECTRON_INSTALL_PLATFORM`, `ELECTRON_MIRROR`, `electron_config_cache`
- Main process lifecycle: `app.whenReady()`, `app.isPackaged`, `app.getVersion()`, `app.enableSandbox()`, `app.quit()`
- Windows: `new BrowserWindow({ webPreferences: { preload, contextIsolation: true, sandbox: true, nodeIntegration: false } })`, `BrowserWindow.fromWebContents(event.sender)`
- Preload: `contextBridge.exposeInMainWorld('api', {...})`, `ipcRenderer.invoke(channel, ...args)`, `ipcRenderer.on(channel, listener)` wrapped so the event object is not leaked
- Main-side IPC: `ipcMain.handle(channel, handler)`, `ipcMain.on(channel, handler)`, `webContents.send(channel, payload)`; payloads must be structured-cloneable
- Engine process (primary path): Node `child_process.spawn` of the harnessify CLI with `--json` from the main process; alternatives are `utilityProcess.fork(modulePath, args, { stdio: 'pipe', cwd, env, serviceName })` or `ELECTRON_RUN_AS_NODE=1` with `process.execPath`
- `UtilityProcess`: `child.stdout`, `child.stderr`, `child.pid`, `child.postMessage()`, `child.kill()`, events `spawn`, `exit`, `message`, `error`
- Safe rendering and navigation: `protocol.registerSchemesAsPrivileged([...])` before `ready`, `protocol.handle(scheme, handler)` after `ready`, `net.fetch`, a `Content-Security-Policy` header via `session.webRequest.onHeadersReceived`, `webContents.setWindowOpenHandler`, the `will-navigate` event, `ses.setPermissionRequestHandler`, `shell.openExternal` (allowlisted URLs only)
- Files and dialogs: `dialog.showOpenDialog`, `dialog.showMessageBox`, `webUtils.getPathForFile(file)` for dropped files
- Secrets: `safeStorage.isAsyncEncryptionAvailable()`, `safeStorage.encryptStringAsync()`, `safeStorage.decryptStringAsync()`, `safeStorage.getSelectedStorageBackend()` (Linux)
- Updates: `autoUpdater.setFeedURL({ url })`, `autoUpdater.checkForUpdates()`, `autoUpdater.quitAndInstall()`, events `update-available`, `update-downloaded`, `error`, `before-quit-for-update`; or `update-electron-app` (`updateElectronApp({ updateSource })`)
- Hardening and packaging: `@electron/fuses` (`FuseV1Options.RunAsNode`, `EnableNodeOptionsEnvironmentVariable`, `EnableNodeCliInspectArguments`, `EnableEmbeddedAsarIntegrityValidation`, `OnlyLoadAppFromAsar`, `GrantFileProtocolExtraPrivileges`), Electron Forge, `@electron/packager`, `@electron/asar` with `app.asar.unpacked`, `@electron/windows-sign`, `@electron/osx-sign`, `@electron/notarize`
- Accessibility and notifications: `app.setAccessibilitySupportEnabled(enabled)`, `Notification` (macOS notifications need a signed app since 42)

**pitfalls**
- 42: `electron` no longer downloads its binary in a postinstall script. It downloads on first run of the `electron` bin or via `install-electron`, and `ELECTRON_SKIP_BINARY_DOWNLOAD` is unsupported. CI and offline builds must pre-fetch the binary.
- 45: sandboxed preloads lost the `events`, `timers` and `url` shims and the `Buffer`, `setImmediate` and `clearImmediate` globals. `require` loads only `electron`, so the preload must be bundled and use Web APIs.
- 45: file descriptors for files inside ASAR archives work only through `fs`. Native addons, `child_process` stdio and `net.Socket({ fd })` fail with `EBADF`.
- ASAR: `child_process.spawn` and `exec` cannot run binaries inside `app.asar` (only `execFile` can), and the working directory cannot be inside an archive. An engine packed in ASAR will not spawn unless unpacked.
- Disabling the `runAsNode` fuse breaks `ELECTRON_RUN_AS_NODE` and makes `child_process.fork` throw. Leaving it enabled lets external scripts run commands through the app. The choice has to be made together with how the engine is launched.
- Packaged apps honour only `--max-http-header-size` and `--http-parser` in `NODE_OPTIONS`. Electron's Node uses BoringSSL, so an engine that depends on OpenSSL or FIPS flags behaves differently under Electron's Node.
- `utilityProcess` cannot provide stdin (only stdout and stderr are configurable), so any CLI interaction that needs stdin must use `child_process.spawn` or message ports.
- 46 (alpha, on the main-branch docs): `utilityProcess` `child.kill()` sends only SIGTERM and no longer escalates to SIGKILL, so the app must handle an engine that ignores it. Windows also skips Node stdio init when `NUL` is unavailable, and `--experimental-transform-types` is removed.
- 45 deprecates and 46 removes the sync `safeStorage` methods (`isEncryptionAvailable`, `encryptString`, `decryptString`). On Linux the `basic_text` fallback is effectively unprotected.
- 44: Windows 32-bit (ia32) and Linux armv7l binaries were dropped and macOS 12 support was removed. The `clipboard` module is no longer available in renderers and its methods became Promise-based.
- 45: `window.open()` children of unsandboxed windows get their own sandboxed process with no opener link. Screen capture is now requested as `display-capture`, not `media`, in `setPermissionRequestHandler`.
- 43: dialogs default `defaultPath` to the Downloads folder, so the OS no longer remembers the last directory. 42: unsigned macOS apps' notifications are not shown and emit `failed`.
- 38: Linux defaults to native Wayland (`--ozone-platform` auto) and `ELECTRON_OZONE_PLATFORM_HINT` is removed. 36: GTK 4 is the default on GNOME, and `app.commandLine` lowercases switches and no longer propagates them to child processes.
- 35: an empty `urls` array in a `WebRequestFilter` no longer matches all URLs; use `<all_urls>`. This matters if the CSP is injected through `onHeadersReceived` with a filter. The `console-message` positional arguments were deprecated in 35 and removed in 47.
- 32: `File.path` was removed (use `webUtils.getPathForFile`) and the `webContents` navigation methods moved to `navigationHistory`. 30: `BrowserView` was deprecated in favour of `WebContentsView`.
- `autoUpdater` has no Linux support, requires a signed app on macOS, fails on the Squirrel.Windows first run until the file lock is released, and downloads the update twice if `checkForUpdates()` is called twice.
- Windows signing: EV certificates on hardware modules cannot be downloaded to CI, so cloud signing is needed. Azure Artifact Signing is limited to certain countries, and unsigned builds trigger Windows warnings.
- A CSP `<meta>` tag cannot be used for `file://` loads, and `file://` pages can read any local file after an XSS. Use a custom protocol with a path-traversal check.
- Only three majors are supported and a new one ships every 8 weeks, so a pinned major goes out of support in about 24 weeks. The `main` docs describe unreleased 46 and 47 behaviour, so read the `45-x-y` branch docs when targeting 45.
- The official docs' own Swift accessibility sample references an undefined `error` variable, so do not copy it verbatim. Electron 46 appears to move to Node.js 26, inferred from the breaking-change note [uncertain].

*As of: 2026-12-02 (npm `latest` = electron 45.6.0; docs read from the electron/electron `main` and `45-x-y` branches and the electron/website blog sources)*

**Sources**
- [npm registry: electron dist-tags](https://registry.npmjs.org/-/package/electron/dist-tags) (other) -- "latest: 45.6.0; alpha: 46.0.0-alpha.15; 44-x-y: 44.12.0; 43-x-y: 43.8.13"
- [npm registry: electron@latest package manifest](https://registry.npmjs.org/electron/latest) (other) -- "Version 45.6.0; engines node >= 22.12.0; bin: electron -> cli.js, install-electron -> install.js; no scripts field"
- [Electron 45.0.0 release post (electron/website blog source)](https://raw.githubusercontent.com/electron/website/main/blog/electron-45-0.md) (official-docs) -- "Chromium 156.0.8078.48, V8 15.6, Node.js v24.22.0 ... Electron 42.x.y has reached end-of-support"
- [Electron 44.0.0 release post (electron/website blog source)](https://raw.githubusercontent.com/electron/website/main/blog/electron-44-0.md) (official-docs) -- "Electron 41.x.y has reached end-of-support; no prebuilt binaries for win32-ia32 or linux-armv7l"
- [Electron docs: Breaking Changes (main branch)](https://raw.githubusercontent.com/electron/electron/main/docs/breaking-changes.md) (official-docs) -- "Electron will now download itself dynamically the first time that its main `bin` script is run"
- [Electron docs: Breaking Changes (45-x-y branch)](https://raw.githubusercontent.com/electron/electron/45-x-y/docs/breaking-changes.md) (official-docs) -- "Removed: Node.js module shims and `Buffer`, `setImmediate`, `clearImmediate` globals in sandboxed preload scripts"
- [Electron docs: Electron Releases (timelines)](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/electron-timelines.md) (official-docs) -- "The latest three stable major versions are supported by the Electron team."
- [Electron docs: Installation](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/installation.md) (official-docs) -- "npm install electron --save-dev ... is downloaded by default the first time you run Electron in development mode"
- [Electron README: Platform support](https://raw.githubusercontent.com/electron/electron/main/README.md) (repo) -- "Windows (Windows 10 and up): Electron provides `x64` (`amd64`) and `arm64` binaries for Windows."
- [Electron docs: Security](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/security.md) (official-docs) -- "You should be validating the `sender` of **all** IPC messages by default."
- [Electron docs: Process Sandboxing](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/sandbox.md) (official-docs) -- "sandboxed processes can only freely use CPU cycles and memory."
- [Electron docs: Context Isolation](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/context-isolation.md) (official-docs) -- "enabled by default since Electron 12"
- [Electron docs: Inter-Process Communication](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/ipc.md) (official-docs) -- "openFile: () => ipcRenderer.invoke('dialog:openFile')"
- [Electron docs: utilityProcess API](https://raw.githubusercontent.com/electron/electron/main/docs/api/utility-process.md) (official-docs) -- "utilityProcess.fork(modulePath[, args][, options]) ... `pipe` maps to ['ignore', 'pipe', 'pipe']"
- [Electron docs: Environment Variables](https://raw.githubusercontent.com/electron/electron/main/docs/api/environment-variables.md) (official-docs) -- "ELECTRON_RUN_AS_NODE: starts the process as a normal Node.js process; ignored if the `runAsNode` fuse is disabled"
- [Electron docs: ASAR Archives](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/asar-archives.md) (official-docs) -- "only `execFile` is supported to execute binaries inside ASAR archive."
- [Electron docs: Fuses](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/fuses.md) (official-docs) -- "Because they are flipped at package time before you code sign your app, the OS becomes responsible"
- [Electron docs: ASAR Integrity](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/asar-integrity.md) (official-docs) -- "supported on macOS from Electron 16.0.0 and on Windows from Electron 30.0.0"
- [Electron docs: protocol API](https://raw.githubusercontent.com/electron/electron/main/docs/api/protocol.md) (official-docs) -- "protocol.handle(scheme, handler) ... handler: (request: GlobalRequest) => Response | Promise<Response>"
- [Electron docs: autoUpdater API](https://raw.githubusercontent.com/electron/electron/main/docs/api/auto-updater.md) (official-docs) -- "There is no built-in support for auto-updater on Linux"
- [Electron docs: Updating Applications](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/updates.md) (official-docs) -- "a drop-in Node.js module that sets up autoUpdater and prompts the user with a native dialog."
- [Electron docs: Code Signing](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/code-signing.md) (official-docs) -- "currently limited to developers in certain countries"
- [Electron docs: safeStorage API](https://raw.githubusercontent.com/electron/electron/main/docs/api/safe-storage.md) (official-docs) -- "safeStorage.decryptStringAsync(encrypted) -> Promise<{ shouldReEncrypt: boolean, result: string }>"
- [Electron docs: Accessibility](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/accessibility.md) (official-docs) -- "Electron applications will automatically enable accessibility features in the presence of assistive technology."
- [Electron docs: Application Packaging / Distribution](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/application-distribution.md) (official-docs) -- "We recommend using Electron Forge"


### Official documentation: Node.js
*Find the OFFICIAL documentation for "Node.js": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Node.js is documented at nodejs.org/api, and as of 2 December 2026 the latest LTS is v26.14.0 ("Lithium"); v24.23.0 and v22.23.5 are also still supported LTS lines. The build's floor of Node.js 22 remains valid, but v22 reaches end-of-life on 30 April 2027, so the spec should treat 22 as the minimum and 24 or 26 as the tested target. Node.js is installed from the official Windows .msi, macOS .pkg or Linux tarballs on nodejs.org. For an app that spawns the harnessify CLI with --json and follows event logs, the relevant surface is node:child_process (spawn, kill), node:fs (watch, createReadStream), node:readline and process signals. The main pitfalls in the last two years are Windows-specific: .cmd/.bat shims fail with EINVAL unless a shell is used, passing args with shell: true is a runtime deprecation from v24 (DEP0190), and kill() on Windows is always a forced termination.

**Key findings**
- Latest LTS is v26.14.0 (codename Lithium), dated 2026-11-30 in nodejs.org/dist/index.json; the newest entry overall is v27.0.0-alpha.0.2.0 (2026-11-25), a pre-release that is not for production.
- Supported lines on the releases page on 2026-12-02: v26.14.0 (LTS), v24.23.0 (LTS, Krypton), v22.23.5 (LTS, Jod). v20 and v25 are EOL.
- nodejs/Release schedule.json dates: v22 start 2024-04-24, LTS 2024-10-29, maintenance 2025-10-21, end 2027-04-30; v24 start 2025-05-06, LTS 2025-10-28, maintenance 2026-10-20, end 2028-04-30; v26 start 2026-05-05, LTS 2026-10-28, maintenance 2027-10-20, end 2029-04-30; v27 start 2027-04-22, end 2030-04-30.
- Release model change: starting with 27.x Node.js moves to one major release per year (April) with LTS promotion in October; every release becomes LTS, preceded by a six-month Alpha phase. Node.js 26 is the last line under the old model.
- Official downloads for v26.14.0: Windows node-v26.14.0-x64.msi and node-v26.14.0-arm64.msi (plus win-x64 and win-arm64 .zip), macOS node-v26.14.0.pkg (plus darwin-x64 and darwin-arm64 tarballs), Linux x64, arm64, ppc64le and s390x .tar.xz, with signed SHASUMS256.txt.asc.
- The download page advises the Windows Installer (.msi) for system-wide installs, and says a .zip or .7z archive should be extracted to a directory not writable by untrusted users.
- Package-manager install commands such as `winget install OpenJS.NodeJS.LTS` appeared only in a search snippet; the page I opened did not show them [uncertain].
- child_process.spawn(command[, args][, options]) options documented for v26.14.0: shell (default false), windowsHide (default false), windowsVerbatimArguments, detached, stdio ('pipe', 'overlapped', 'ipc', 'ignore', 'inherit'), signal (AbortSignal), killSignal (default 'SIGTERM'), timeout.
- Since the April 2024 security releases (CVE-2024-27980, High; 18.x, 20.x, 21.x on Windows), Node.js errors with EINVAL if a .bat or .cmd file is passed to spawn or spawnSync without the shell option.
- DEP0190: passing an args array to spawn or execFile with shell: true or a shell path is documentation-deprecated in v22.15.0 and v23.11.0 and runtime-deprecated in v24.0.0, because the values are not escaped, only space-separated, which can lead to shell injection.
- Stdout and stderr pipes have limited, platform-specific capacity: if the child writes more than that without the output being read, the child blocks.
- On Windows there are no POSIX signals: kill() with SIGKILL, SIGTERM, SIGINT or SIGQUIT terminates the process forcefully and abruptly. On Linux, children of a killed child (for example a process started through a shell) are not terminated.
- subprocess.killed only means a signal was sent successfully; it does not mean the process has terminated.
- fs.watch(filename[, options][, listener]) is "not 100% consistent across platforms": the filename argument can be null, Linux and macOS watch the inode (delete and recreate stops events for the new file), network and virtualised file systems can be unreliable, and Windows emits no events if the watched directory is moved or renamed.
- readline.createInterface({ input, crlfDelay: Infinity }) with for await...of is the documented line-by-line pattern; it is slower than the 'line' event, can miss lines if async work happens between creating the interface and iterating, and does not forward input stream errors.
- Node.js 22 to 24 migration: no pre-built 32-bit Windows (x86) binaries since 23.0.0, no 32-bit armv7 Linux binaries since 24.0.0, macOS binaries require macOS 13.5 or later, Linux binaries need glibc 2.28 or later, and OpenSSL 3.5 runs at security level 2 (RSA, DSA and DH keys under 2048 bits and RC4 suites prohibited).
- Node.js 26.0.0 (2026-05-05): Temporal enabled by default, V8 14.6, Undici 8.0.2, module.register() runtime-deprecated (DEP0205), --experimental-transform-types removed, _stream_* modules removed, http writeHeader() removed, NODE_MODULE_VERSION 147. The release notes list no semver-major changes for child_process, fs, readline or process.
- Single executable applications are at stability 1.1 (Active development): `node --build-sea sea-config.json` exists since v25.5.0, tested on Windows, macOS arm64 only (x64 not supported) and Linux except Alpine and s390x. That flag is not available on Node 22 or 24 [uncertain: inferred from the 'since v25.5.0' note, not checked against v22/v24 docs].
- Security releases of 11 November 2026 fixed 22.23.5, 24.22.3 and 26.13.1. They include CVE-2026-123829 (recursive fs.watch name leak under the Permission Model, macOS and Windows) and CVE-2026-106071 (wildcard --allow-fs-read/--allow-fs-write over-match); none are listed for child_process.

**Recommendations**
- State the engine requirement as Node.js 22 or newer (per the attached CLI PRD), and name v24 or v26 LTS as the recommended runtime, with a note that v22 leaves support on 2027-04-30.
- In the packaging section, decide whether the app relies on a system Node.js or ships a pinned Node runtime beside the app. If it relies on the system one, the 'doctor' or first-run check should read the Node version and fail clearly below 22.
- On Windows, do not spawn the npm-generated harnessify.cmd shim directly: it fails with EINVAL without a shell, and shell: true with an args array triggers DEP0190 on Node 24 and later. Spawn the node executable with the CLI's JavaScript entry file as the first argument and shell left false.
- Never build a shell command string from the user's prompt or file paths. Pass them as separate args array elements with no shell, or through stdin or a file, to avoid the injection risk the docs warn about.
- Set windowsHide: true for spawned engine processes so no console window flashes.
- Always consume or ignore the child's stdout and stderr; an unread pipe will stall the engine.
- Design cancel around the documented signal limits: on Windows kill() is a hard stop with no graceful handler in the child, and on Linux grandchildren survive. If the attached engine documents do not describe a cooperative cancel path, record that as an engine gap rather than assuming one.
- For following event logs, do not rely on fs.watch alone. Combine it with a periodic size check or re-read, handle a null filename, and re-open the watch if the file is recreated.
- Read JSON lines with readline and crlfDelay: Infinity, attach the 'line' handler immediately after creating the interface, and handle stream errors on the underlying stream yourself.
- Parse each event line defensively and treat every string from the engine as untrusted text; Node.js gives no sanitising here.
- Do not make the single-executable feature the primary packaging route: it is still marked Active development, lacks macOS x64, and its build flag arrived after Node 22. Mention it only as a later option.
- Do not target 32-bit Windows, and set macOS 13.5 as the minimum if a Node 24 or newer runtime is bundled.
- Avoid the Node.js Permission Model as a security boundary for the app, given the two permission-related CVEs fixed in November 2026.
- Do not use Node 27 alpha builds for anything in the spec.

**current version:** v26.14.0 (latest LTS, "Lithium", released 2026-11-30). Other supported lines: v24.23.0 (LTS "Krypton", EOL 2028-04-30) and v22.23.5 (LTS "Jod", the build's minimum line, EOL 2027-04-30). v27.0.0-alpha.0.2.0 is a pre-release only.

**api surface**
- node:child_process: spawn(command[, args][, options]) with options shell (leave false), windowsHide, stdio, detached, signal, killSignal, timeout
- node:child_process: subprocess.kill([signal]), subprocess.killed, subprocess.stdout / subprocess.stderr streams, and the 'exit' / 'close' / 'error' events [uncertain: the event text was not in the portion of the page I read]
- node:fs: fs.watch(filename[, options][, listener]) with options persistent, recursive, encoding, signal; fs.watchFile as the slower stat-polling fallback
- node:fs: fs.createReadStream(path) for reading event log files (used in the official readline example)
- node:readline: readline.createInterface({ input, crlfDelay: Infinity }), the 'line' event, and for await...of over the interface
- process signals: 'SIGINT', 'SIGTERM', 'SIGBREAK' (Windows Ctrl+Break), 'SIGHUP'; process.kill(pid, 0) as a platform-independent existence test
- process.version / `node -v` for the Node.js 22-or-newer check [uncertain: not read on the process page; standard usage]
- Installers: node-v26.14.0-x64.msi / -arm64.msi (Windows), node-v26.14.0.pkg (macOS), node-v26.14.0-linux-x64.tar.xz / -arm64.tar.xz (Linux), SHASUMS256.txt.asc for verification
- Optional, later: `node --build-sea sea-config.json` (fields main, output, mainFormat, assets, useCodeCache, useSnapshot, execArgv), plus `signtool sign /fd SHA256` on Windows and `codesign --sign -` on macOS

**pitfalls**
- Windows: spawning a .cmd or .bat file (including npm bin shims) without the shell option fails with EINVAL since the April 2024 security releases (CVE-2024-27980).
- DEP0190: args array combined with shell: true is a runtime deprecation warning on Node 24 and later (documentation-only on 22.15+); the args are not escaped, so it is also an injection risk.
- DEP0196 (v22.17.0, v24.2.0, documentation-only): calling spawn functions with shell: '' is deprecated.
- DEP0209 (v26.8.2, documentation-only): using an AbortSignal to dispose of long-lived resources, including spawn() with signal, is deprecated in favour of `using`; AbortSignal remains fine for cancelling actions and timeouts.
- Windows has no graceful signal: SIGINT, SIGTERM and SIGKILL sent through kill() all terminate the target unconditionally, so the engine cannot run cleanup handlers when the app kills it.
- Linux: killing a child does not kill its own children, which matters if the engine spawns provider CLIs.
- subprocess.killed being true does not mean the process has exited.
- Unread stdout or stderr pipes block the child once the platform-specific pipe buffer fills.
- fs.watch: filename may be null, recreated files are not followed on Linux and macOS, network and virtualised file systems are unreliable, and Windows reports EPERM when the watched directory is deleted.
- readline async iteration can miss lines if anything asynchronous runs between createInterface() and the loop, and it does not forward input stream errors.
- Node 22 is in maintenance and ends on 2027-04-30; Node 20 and Node 25 are already EOL.
- From Node 23: no 32-bit Windows binaries. From Node 24: macOS 13.5 minimum, OpenSSL 3.5 security level 2, fs.F_OK-style constants and fs.existsSync with invalid types runtime-deprecated, dirent.path replaced by dirent.parentPath.
- From Node 26: module.register() runtime-deprecated, --experimental-transform-types removed, the extensionless CommonJS exception for type: module packages removed, _stream_* internal modules removed, native addons need rebuilding for NODE_MODULE_VERSION 147.
- Node 27 changes the release model (annual, every release LTS, alpha builds from October); alpha builds appear at the top of dist/index.json, so 'newest entry' is not the stable version.
- Single executable applications remain 'Active development', do not support macOS x64, and a blob must be built by the same Node.js version it is injected into.
- Permission Model flaws fixed in November 2026 (CVE-2026-123829, CVE-2026-106071) show it should not be the app's only safeguard.

*As of: 2026-12-02 (Node.js v26.14.0 LTS documentation; v24.23.0 and v22.23.5 are the latest in the other supported lines)*

**Sources**
- [Node.js Releases (previous releases)](https://nodejs.org/en/about/previous-releases) (official-docs) -- "Starting with Node.js 27, the release cycle will be annual and every major version will move to LTS status after its six-month Current phase (and six additional months of Alpha phase)."
- [Node.js dist index.json](https://nodejs.org/dist/index.json) (official-docs) -- "v26.14.0 | 2026-11-30 | Lithium"
- [Node.js Download](https://nodejs.org/en/download) (official-docs) -- "use the Windows Installer (.msi) for system-wide installations when possible. If you use a .zip or .7z archive for a system-wide installation, extract Node.js to a directory that is not writable by untrusted users."
- [Node.js download listing for v26.14.0 (package-manager/all page)](https://nodejs.org/en/download/package-manager/all) (official-docs) -- "node-v26.14.0-x64.msi, node-v26.14.0-arm64.msi ... node-v26.14.0.pkg ... node-v26.14.0-linux-x64.tar.xz ... SHASUMS256.txt.asc"
- [Node.js v26.14.0 documentation: Child process](https://nodejs.org/api/child_process.html) (official-docs) -- "On Windows, however, .bat and .cmd files are not executable on their own without a terminal, and therefore cannot be launched using child_process.execFile()."
- [Node.js documentation: Deprecated APIs (DEP0190)](https://nodejs.org/api/deprecations.html) (official-docs) -- "When an args array is passed to child_process.execFile or child_process.spawn with the option { shell: true } or { shell: '/path/to/shell' }, the values are not escaped, only space-separated, which can lead to shell injection."
- [Node.js v26.14.0 documentation: File system (fs.watch caveats)](https://nodejs.org/api/fs.html) (official-docs) -- "The fs.watch API is not 100% consistent across platforms, and is unavailable in some situations."
- [Node.js v26.14.0 documentation: Readline](https://nodejs.org/api/readline.html) (official-docs) -- "readline.createInterface() will start to consume the input stream once invoked. Having asynchronous operations between interface creation and asynchronous iteration may result in missed lines."
- [Node.js v26.14.0 documentation: Process (Signal events)](https://nodejs.org/api/process.html) (official-docs) -- "Windows does not support signals so has no equivalent to termination by signal, but Node.js offers some emulation with process.kill(), and subprocess.kill()"
- [Node.js v26.14.0 documentation: Single executable applications](https://nodejs.org/api/single-executable-applications.html) (official-docs) -- "To generate a single executable application directly, the --build-sea flag can be used. It takes a path to a configuration file in JSON format."
- [Node.js v22 to v24 migration guide](https://nodejs.org/en/blog/migrations/v22-to-v24) (official-docs) -- "Node.js no longer provides pre-built binaries for: 32-bit Windows (x86) as of Node.js 23.0.0. ... Pre-built binaries for macOS now require a minimum of macOS 13.5."
- [Node.js 26.0.0 (Current) release notes](https://nodejs.org/en/blog/release/v26.0.0) (official-docs) -- "module: runtime-deprecate module.register() (Geoffrey Booth) [#62401]"
- [Evolving the Node.js Release Schedule](https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule) (official-docs) -- "Starting with 27.x, Node.js will move from two major releases per year to one."
- [nodejs/Release schedule.json](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json) (repo) -- "v22: start 2024-04-24, lts 2024-10-29, maintenance 2025-10-21, end 2027-04-30, codename Jod"
- [Wednesday, April 10, 2024 Security Releases (CVE-2024-27980)](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2) (official-docs) -- "Node.js will now error with EINVAL if a .bat or .cmd file is passed to child_process.spawn and child_process.spawnSync without the shell option set."
- [Wednesday, November 11, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases) (official-docs) -- "22.x: 22.23.5; 24.x: 24.22.3; 26.x: 26.13.1"


### Official documentation: TypeScript
*Find the OFFICIAL documentation for "TypeScript": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

TypeScript's current stable release is 7.0.2 (npm dist-tag `latest`, read from the npm registry on 2026-12-02); it is the native (Go) port of the compiler and is installed per project with `npm install -D typescript`, which provides the `tsc` command. For this spec-only build, TypeScript is the language of the existing Harnessify engine (Node.js 22+) and of the planned desktop app, so the spec only needs to name a TypeScript line, the `tsc`/`tsconfig.json` settings, and the upgrade risks; it must add no .ts or .json files. The main risk is that 7.0 has no programmatic compiler API (Microsoft's typescript-go README lists API as "not ready"), and the 6.0 API lives on in the separate `@typescript/typescript6` package (6.0.2, binary `tsc6`). TypeScript 6.0 changed many defaults (strict on, module esnext, types [], rootDir fixed to the tsconfig directory) and deprecated options that 7.0 no longer supports. The official blog and typescriptlang.org could not be opened through the proxy, so the findings rest on the npm registry, Microsoft's GitHub repositories (including the docs-site source for the release notes) and the Node.js docs.

**Key findings**
- npm registry, `typescript` dist-tags (read 2026-12-02): latest = 7.0.2, rc = 7.0.1-rc, beta = 7.1.0-beta, next = 7.1.0-dev.20261202.1.
- npm registry, typescript@7.0.2 manifest: bin is {"tsc":"bin/tsc"}; engines is {"node":">=16.20.0"}; there is no `main` field; `exports` maps "." to ./lib/version.cjs plus `./unstable/*` entries; platform-specific binaries ship as pinned packages such as @typescript/typescript-linux-arm 7.0.2 in optionalDependencies.
- Install command from the microsoft/TypeScript README: `npm install -D typescript` for the latest stable version, and `npm install -D typescript@next` for nightly builds.
- microsoft/typescript-go README: the repo "was the staging repo for the TypeScript 7.0 release during the native port process, which is now completed"; for 7.0 RC and later the command is `tsc` (the preview package @typescript/native-preview used `tsgo`).
- typescript-go README status table: type checking, JS emit, declaration emit, watch mode, build mode/project references and incremental build are all "done"; Language service (LSP) is "in progress" (nearly all features implemented); API is "not ready".
- npm registry, @typescript/typescript6@latest: version 6.0.2, bin {"tsc6":"bin/tsc6"}, main ./lib/typescript.js. This is the package that still exposes the classic JavaScript compiler API.
- TypeScript 6.0 release notes (docs-site source): new defaults are strict on, `module` esnext, `target` floating to the most recent supported ECMAScript version, `types` = [] and `rootDir` = the directory containing tsconfig.json; `noUncheckedSideEffectImports` is on.
- TypeScript 6.0 release notes: `target: es5`, `moduleResolution node/node10`, `baseUrl`, `downlevelIteration`, import `asserts` syntax and `module`-keyword namespaces are deprecated; `moduleResolution: classic` and `--outFile` are removed; AMD/UMD/SystemJS module values are no longer supported; the safer esModuleInterop behaviour and JavaScript strict mode are always on.
- TypeScript 6.0 release notes: `"ignoreDeprecations": "6.0"` silences the deprecations in 6.0 only, and "TypeScript 7.0 will not support any of these deprecated options".
- TypeScript 5.8 release notes: `--erasableSyntaxOnly` errors on TypeScript-only constructs with runtime behaviour; `--module nodenext` allows `require()` of ESM while `node18` disallows it; Node.js 22 no longer accepts import assertions using `assert`.
- TypeScript 5.9 release notes: `tsc --init` generates a minimal tsconfig; `--module node20` is stable and implies `--target es2023`; `import defer` works only under `--module preserve` and `esnext`; `ArrayBuffer` is no longer a supertype of several TypedArray types, which can surface new errors with `Buffer`.
- Node.js docs (v26.14.0 page): type stripping is enabled by default from v23.6.0 and v22.18.0 and marked stable from v25.2.0 and v24.12.0; Node performs no type checking, ignores tsconfig.json, requires file extensions in imports, and recommends TypeScript 5.8 or newer.
- typescript-go CHANGES.md: TypeScript 7 drops Closure-style JSDoc features and constructor-function support in JS files, reports conflicting declarations at all contributing sites, uses UTF-8 node offsets, and does not aim to match the old compiler's declaration output exactly.
- [uncertain] Release dates: TypeScript 7.0 announced 8 July 2026, 7.0 RC 18 June 2026, TypeScript 6.0 announced 23 March 2026. These come from search-result listings of devblogs.microsoft.com; the posts themselves could not be opened.
- [uncertain] The 7.0 announcement reportedly says 7.0 "does not ship with an API" and that a new, different API is expected in 7.1. This wording is from search snippets only; the opened README confirms only that the API is "not ready".
- [uncertain] Secondary blogs report that tools loading `typescript` as a library (typescript-eslint type-aware rules, ts-node, ts-jest, vue-tsc) do not yet work on 7.0 and use @typescript/typescript6 as a workaround. I did not open those pages.

**Recommendations**
- In the spec's stack section, state TypeScript as the app language shared with the Node/TypeScript engine, and name the version line explicitly: `typescript` 7.0.x for `tsc` type-checking and builds, pinned exactly in the future app's devDependencies. Present this as a build-time instruction for the teammate; the spec itself must add no package.json or tsconfig.json.
- Have the spec tell the teammate to check which TypeScript version the engine repository already pins before choosing the app's version, and to keep the app and engine on the same major version so shared types (event shapes, config types) compile identically. The engine's actual TypeScript version is not stated in this research and must come from the attached documents or the engine-gaps list.
- Specify an explicit tsconfig for the app instead of relying on defaults: set `strict`, `module` (nodenext for the Node side), `target`, `rootDir` and `types` (for example ["node"]) explicitly, because the 6.0 defaults changed and 7.0 rejects the deprecated options.
- Avoid any design that depends on the TypeScript compiler API at build or run time (custom transformers, ts-node, ts-jest, programmatic `ts.createProgram`). If a tool needs it, the spec should name @typescript/typescript6 as the stopgap and flag it as a risk to revisit when 7.1 is stable.
- Do not adopt the 7.1.0-beta or `next` builds for the app; use the `latest` dist-tag only.
- Avoid deprecated or removed options in any tsconfig guidance: `baseUrl`, `moduleResolution: node`, `target: es5`, `outFile`, AMD/UMD/SystemJS modules, `downlevelIteration`, and `ignoreDeprecations` as a long-term fix.
- If the spec mentions running .ts files directly with Node.js, say that Node strips types without checking them, ignores tsconfig.json, and rejects enums, runtime namespaces and parameter properties; recommend `erasableSyntaxOnly` and `verbatimModuleSyntax` and keep `tsc --noEmit` as the type-check step.
- Treat renderer bundling (Vite, esbuild or similar) as separate from type-checking: the bundler transpiles, and `tsc --noEmit` checks. Have the spec list linting support for TypeScript 7 as an item for the teammate to verify at build time.
- Before the spec quotes the 7.0 release date or the 7.1 API plan, have a human open the official announcement on devblogs.microsoft.com; otherwise mark those statements as unverified.

**current version:** 7.0.2 (npm dist-tag `latest` on 2026-12-02; previous major line available as @typescript/typescript6 6.0.2; 7.1.0-beta is pre-release)

**api surface**
- npm install -D typescript (per-project install; provides the `tsc` binary)
- tsc --noEmit (type-check only, used alongside a bundler)
- tsc -p tsconfig.json (compile a project)
- tsc --build / project references (if the app and engine share types across packages)
- tsc --watch (development)
- tsc --init (generates a minimal tsconfig since 5.9)
- tsconfig.json compilerOptions to set explicitly: strict, target, module, moduleResolution, rootDir, outDir, types, lib, noEmit
- tsconfig.json compilerOptions for Node-run code: erasableSyntaxOnly, verbatimModuleSyntax, rewriteRelativeImportExtensions
- --module nodenext or node20 for Node.js-side code
- @typescript/typescript6 (binary `tsc6`, classic JS compiler API) only as a stopgap for tools that need the programmatic API
- Node.js built-in type stripping (`node file.ts`, `--no-strip-types` to disable) as an optional way to run erasable-syntax TypeScript without a build step

**pitfalls**
- TypeScript 7.0 has no usable programmatic compiler API: the typescript-go README lists API as "not ready", and the 7.0.2 package has no `main` and exports only ./lib/version.cjs plus `./unstable/*` paths. Anything that does `import ts from 'typescript'` to compile or analyse code will not work on 7.0.
- [uncertain] The replacement API is reported to arrive in 7.1 (currently 7.1.0-beta on npm) and to differ from the old one; the timing and shape come from search snippets, not an opened official page.
- [uncertain] Type-aware lint rules and tools such as ts-node, ts-jest and vue-tsc are reported by secondary sources not to support 7.0 yet; verify at build time.
- 6.0 flipped defaults: strict is on, `module` is esnext, `target` floats to the newest ECMAScript version, `types` is [] (so @types/node and test globals are no longer picked up automatically), and `rootDir` is always the tsconfig directory (output layout can change). Set all of these explicitly.
- Options deprecated in 6.0 are not supported in 7.0: `target: es5`, `moduleResolution node/node10`, `baseUrl`, `downlevelIteration`, import `asserts`, `module`-keyword namespaces; `outFile`, `moduleResolution: classic` and AMD/UMD/SystemJS were already removed in 6.0. `ignoreDeprecations: "6.0"` works only on 6.0.
- 7.0 installs a native binary through platform-specific optional packages (for example @typescript/typescript-linux-arm). Installs with `--no-optional` or `--ignore-scripts`-style restrictions, or lockfiles created on one OS and used on another (Windows-first with macOS and Linux CI), can leave the binary missing.
- The 7.0 language service is listed as "in progress" in the typescript-go README, so editor features may differ from 6.0.
- 7.0 changes JS/JSDoc checking (no Closure-style types, no constructor functions, stricter call checks) and does not guarantee identical declaration output to 6.0; this matters if the engine ships .js files with JSDoc types or published .d.ts files.
- 5.9 made `ArrayBuffer` no longer a supertype of several TypedArray types, which can produce new errors with Node `Buffer`; 5.7 made TypedArrays generic. Expect type errors when upgrading older Node-facing code.
- Node.js type stripping does no type checking, ignores tsconfig.json (so `paths` do not work), requires explicit file extensions and `import type`, and rejects enums, runtime namespaces, parameter properties and decorators. It is on by default from Node 22.18.0 but only marked stable from 24.12.0 and 25.2.0.
- Node.js 22 rejects import assertions written with `assert`; use `with` for JSON imports.
- The preview package @typescript/native-preview and its `tsgo` command are superseded; from 7.0 RC the command is `tsc`, and the typescript-go repo was due to be archived in September 2026.

*As of: 2026-12-02 (npm registry dist-tag latest = typescript 7.0.2)*

**Sources**
- [npm registry: typescript dist-tags](https://registry.npmjs.org/-/package/typescript/dist-tags) (other) -- "latest: 7.0.2 ... rc: 7.0.1-rc ... beta: 7.1.0-beta ... next: 7.1.0-dev.20261202.1"
- [npm registry: typescript@latest manifest](https://registry.npmjs.org/typescript/latest) (other) -- ""version":"7.0.2" ... "engines":{"node":">=16.20.0"} ... "bin":{"tsc":"bin/tsc"}"
- [npm registry: typescript@7.0.2 manifest](https://registry.npmjs.org/typescript/7.0.2) (other) -- ""exports":{".":"./lib/version.cjs","./unstable/fs":"./dist/api/fs.js","./package.json":"./package.json","
- [npm registry: @typescript/typescript6@latest manifest](https://registry.npmjs.org/@typescript/typescript6/latest) (other) -- ""name":"@typescript/typescript6" ... "version":"6.0.2" ... "bin":{"tsc6":"bin/tsc6"} ... "main":"./lib/typescript.js""
- [microsoft/TypeScript README (official repository)](https://raw.githubusercontent.com/microsoft/TypeScript/main/README.md) (repo) -- "For the latest stable version: npm install -D typescript"
- [microsoft/typescript-go README (official repository, TypeScript 7 native port)](https://raw.githubusercontent.com/microsoft/typescript-go/main/README.md) (repo) -- "This was the staging repo for the TypeScript 7.0 release during the native port process, which is now completed!"
- [microsoft/typescript-go CHANGES.md (intentional differences in TypeScript 7)](https://raw.githubusercontent.com/microsoft/typescript-go/main/CHANGES.md) (repo) -- "In TypeScript 7, conflicting declarations now consistently error in all contributing sites."
- [TypeScript 6.0 release notes (official handbook source, microsoft/TypeScript-Website)](https://raw.githubusercontent.com/microsoft/TypeScript-Website/v2/packages/documentation/copy/en/release-notes/TypeScript%206.0.md) (official-docs) -- "In TypeScript 6.0, the default `types` value will be `[]` (an empty array)."
- [TypeScript 5.9 release notes (official handbook source, microsoft/TypeScript-Website)](https://raw.githubusercontent.com/microsoft/TypeScript-Website/v2/packages/documentation/copy/en/release-notes/TypeScript%205.9.md) (official-docs) -- "In TypeScript 5.9, a plain `tsc --init` with no other flags will generate the following `tsconfig.json`:"
- [TypeScript 5.8 release notes (official handbook source, microsoft/TypeScript-Website)](https://raw.githubusercontent.com/microsoft/TypeScript-Website/v2/packages/documentation/copy/en/release-notes/TypeScript%205.8.md) (official-docs) -- "When this flag is enabled, TypeScript will error on most TypeScript-specific constructs that have runtime behavior."
- [TypeScript 5.7 release notes (official handbook source, microsoft/TypeScript-Website)](https://raw.githubusercontent.com/microsoft/TypeScript-Website/v2/packages/documentation/copy/en/release-notes/TypeScript%205.7.md) (official-docs) -- "To support this scenario, we've added a new compiler option called `--rewriteRelativeImportExtensions`."
- [Node.js documentation: Modules: TypeScript (v26.14.0)](https://nodejs.org/api/typescript.html) (official-docs) -- "Type stripping is compatible with most versions of TypeScript but we recommend version 5.8 or newer with the following `tsconfig.json` settings."


### Official documentation: Model Context Protocol
*Find the OFFICIAL documentation for "Model Context Protocol": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The Model Context Protocol (MCP) is an open JSON-RPC 2.0 protocol whose official specification marks revision 2026-07-28 as the latest; versions are date strings, not semver. It is not installed as such: a client enables it by launching a server as a subprocess over stdio (or calling it over Streamable HTTP), normally through an official SDK such as the TypeScript client package @modelcontextprotocol/client 2.4.0 (Node >=20) or the older single package @modelcontextprotocol/sdk 1.32.2 (Node >=18). For this build MCP matters in two places: as the engine-connection candidate that the spec must pick or demote, and as a Kiroween criterion. The 2026-07-28 revision is a large breaking change (no initialize handshake, no sessions, new server/discover, required per-request _meta fields), so the spec must not assume which revision the harnessify MCP server speaks unless an attached document says so. I could not open modelcontextprotocol.io directly (the proxy refused it), so the specification facts come from the same pages' source files in the official modelcontextprotocol/modelcontextprotocol repository.

**Key findings**
- Latest specification revision is 2026-07-28: the official docs navigation labels it "Version 2026-07-28 (latest)" and marks it as the default.
- Versions are date strings. Each request declares its version in _meta (io.modelcontextprotocol/protocolVersion, required) together with io.modelcontextprotocol/clientCapabilities (required); over HTTP the version also goes in the MCP-Protocol-Version header.
- The versioning page calls 2026-07-28 and later "modern" (per-request metadata) and 2025-11-25 and earlier "legacy" (session with an initialize handshake). There is no negotiation handshake; an unsupported version returns UnsupportedProtocolVersionError listing the supported versions.
- All messages must follow JSON-RPC 2.0. Request IDs must be a string or integer and never null. Every result must include resultType ("complete" or "input_required").
- stdio transport: the client launches the server as a subprocess; messages are newline-delimited and must not contain embedded newlines; the server must write nothing to stdout except valid MCP messages; the client should not treat stderr output as an error; shutdown is by closing the server's stdin, then forcibly terminating if it does not exit.
- Streamable HTTP transport: servers must validate the Origin header (DNS rebinding), should bind only to 127.0.0.1 when local, and should authenticate; every POST must carry MCP-Protocol-Version, Mcp-Method and Mcp-Name headers.
- Server features are Resources, Prompts and Tools; tools are defined as "Functions for the AI model to execute". Tool discovery is tools/list, invocation is tools/call with name and arguments; execution failures come back as results with isError: true, protocol failures as JSON-RPC errors.
- Spec security text: hosts must obtain explicit user consent before invoking any tool; there should always be a human able to deny tool invocations; clients must treat tool annotations as untrusted unless the server is trusted.
- 2026-07-28 changelog removals: protocol sessions and the Mcp-Session-Id header; initialize and notifications/initialized; the HTTP GET endpoint; resources/subscribe and resources/unsubscribe; ping; logging/setLevel; notifications/roots/list_changed; SSE Last-Event-ID resumability; tasks/list and blocking tasks/result.
- 2026-07-28 additions: server/discover (servers must implement it), subscriptions/listen, Multi Round-Trip Requests (InputRequiredResult with a client retry carrying inputResponses), ttlMs and cacheScope on cacheable results, and tasks moved to the io.modelcontextprotocol/tasks extension.
- Deprecated in 2026-07-28 with earliest removal in the first revision on or after 2027-07-28: Roots, Sampling, Logging and OAuth Dynamic Client Registration. The HTTP+SSE transport has been deprecated since 2025-03-26.
- TypeScript SDK: the main branch is v2 and its README calls it the stable release line, released 2026-07-27, with v1.x getting bug and security fixes for at least six months after that. v2 splits into @modelcontextprotocol/client and @modelcontextprotocol/server.
- npm registry, read 2026-12-02: @modelcontextprotocol/client latest is 2.4.0 (engines.node >=20, zod ^4.2.0, exports include ./stdio); @modelcontextprotocol/sdk latest is 1.32.2 (engines.node >=18, zod ^3.25 || ^4.0). Both run on the engine's Node.js 22 or newer.

**Recommendations**
- In the engine-connection section, do not make MCP the primary path. Cite the specification's own framing: tools are functions for a model to execute, hosts must get user consent per tool call, and the protocol is request/response with opt-in notification streams. A desktop app that needs a full, replayable run event log and a single approval gate fits spawn-the-CLI-with-JSON better. This is a recommendation drawn from the MCP spec; what the harnessify MCP server actually exposes must come from the attached documents.
- State MCP's demoted role in one sentence: it stays the route for AI assistants, including Kiro, to reach the engine, which also serves the Kiroween MCP criterion. Keep the 'no AI coding assistant between app and engine' statement separate from this.
- Do not write which MCP revision, transport, tools or resources the harnessify MCP server supports unless an attached document says so. If the app would need that information, put it in the engine-gaps list as 'MCP server revision and tool list not documented'.
- If the spec mentions an MCP client library for a later roadmap step, name @modelcontextprotocol/client 2.x with StdioClientTransport and pin an exact version; say that a server written against the v1 SDK or a legacy revision needs a compatibility check first.
- In the safe-rendering section, treat any text arriving through MCP (tool results, tool descriptions, annotations, resource contents) as untrusted, citing the spec's rule that tool annotations are untrusted unless the server is trusted.
- For the Kiroween section, describe MCP use as Kiro connecting to an MCP server during development and show it in the demo; check Kiro's own documentation for the config file location, as this item did not cover it.
- Avoid HTTP+SSE, Sampling, Roots, MCP Logging and Dynamic Client Registration in anything the spec proposes; all are deprecated.

**current version:** MCP specification revision 2026-07-28 (marked latest in the official docs). TypeScript SDK: @modelcontextprotocol/client 2.4.0 on the v2 line, @modelcontextprotocol/sdk 1.32.2 on the maintained v1 line.

**api surface**
- Protocol role for this build: an MCP client launching the harnessify MCP server over the stdio transport (subprocess, newline-delimited JSON-RPC 2.0 on stdin and stdout). Whether the engine's server supports this is for the attached documents to confirm.
- Install the client: npm install @modelcontextprotocol/client (2.x, Node >=20). On the v1 line: npm install @modelcontextprotocol/sdk (1.32.2, Node >=18).
- import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'; StdioClientTransport comes from '@modelcontextprotocol/client/stdio'.
- new Client({ name, version }); new StdioClientTransport({ command: 'node', args: [...] }); await client.connect(transport); client.close().
- client.getServerVersion(), client.getServerCapabilities(), client.getInstructions(), client.getDiscoverResult().
- Protocol methods: server/discover, tools/list, tools/call (name and arguments; result has content, optional structuredContent, isError and resultType), plus resources and prompts methods and subscriptions/listen.
- SDK request helpers such as client.listTools() and client.callTool() [uncertain]: the page documenting request methods in v2 was not opened.
- Per-request _meta fields in modern revisions: io.modelcontextprotocol/protocolVersion and io.modelcontextprotocol/clientCapabilities, both required; a request missing them is rejected with -32602.
- Streamable HTTP headers, only if HTTP is ever used: MCP-Protocol-Version, Mcp-Method, Mcp-Name.

**pitfalls**
- Revision 2026-07-28 breaks compatibility with 2025-11-25 and earlier: no initialize handshake, no sessions or Mcp-Session-Id, no ping, no logging/setLevel, no resources/subscribe. A client and server on different eras need dual-era support or a fallback.
- server/discover is mandatory for modern servers and resultType is required on every result; results from older servers that omit resultType are treated as complete.
- stdio is fragile around stdout: anything the server prints to stdout that is not a valid MCP message breaks the stream, and messages must not contain embedded newlines. Engine logs must go to stderr.
- SSE resumability was removed: a broken stream loses the in-flight request and the client must reissue it with a new request ID. MCP alone gives no replay of missed progress events.
- Error codes were renumbered in 2026-07-28: resource-not-found moved from -32002 to -32602, UnsupportedProtocolVersion to -32022, HeaderMismatch to -32020, MissingRequiredClientCapability to -32021.
- Roots, Sampling, Logging and Dynamic Client Registration are deprecated with removal possible from the first revision on or after 2027-07-28; HTTP+SSE has been deprecated since 2025-03-26.
- Tasks, the long-running-operation feature, are no longer in the core spec; they moved to the io.modelcontextprotocol/tasks extension with polling via tasks/get, so long engine runs over MCP depend on an optional extension.
- TypeScript SDK v2 changed package names and import paths (@modelcontextprotocol/sdk became @modelcontextprotocol/client and @modelcontextprotocol/server, with stdio on a /stdio subpath) and needs Node >=20 and zod 4; v1 code does not carry over unchanged.
- The v2 client package README notes TypeScript 6.0 and later no longer auto-includes @types packages, so tsconfig needs "types": ["node"].
- The v2 SDK guide says connect() runs the initialize handshake while the 2026-07-28 spec removes that handshake; how the SDK chooses between legacy and modern behaviour per server was not read [uncertain].
- The spec expects explicit user consent before each tool invocation and a human able to deny calls; that model is built for AI hosts and overlaps awkwardly with the app's single approval gate.
- The modelcontextprotocol.io site could not be opened from this environment; the specification facts come from the page sources in the official repository's main branch, which could in principle differ slightly from the published site.

*As of: 2026-12-02 (MCP specification revision 2026-07-28; @modelcontextprotocol/client 2.4.0; @modelcontextprotocol/sdk 1.32.2)*

**Sources**
- [MCP docs navigation (docs.json), official specification repository](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/docs.json) (official-docs) -- "Version 2026-07-28 (latest)"
- [MCP Specification 2026-07-28: Key Changes (changelog)](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/changelog.mdx) (official-docs) -- "Fetched summary (paraphrase): the initialize and notifications/initialized handshake is removed; each request carries the protocol version and client capabilities in _meta (SEP-2575)."
- [MCP Specification 2026-07-28: Overview](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/index.mdx) (official-docs) -- "Hosts must obtain explicit user consent before invoking any tool"
- [MCP Specification 2026-07-28: Base Protocol](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/index.mdx) (official-docs) -- "All messages between MCP clients and servers MUST follow the JSON-RPC 2.0 specification"
- [MCP Specification 2026-07-28: Versioning](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/versioning.mdx) (official-docs) -- "There is no negotiation handshake."
- [MCP Specification 2026-07-28: stdio transport](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/transports/stdio.mdx) (official-docs) -- "In the stdio transport, the client launches the MCP server as a subprocess."
- [MCP Specification 2026-07-28: Streamable HTTP transport](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/transports/streamable-http.mdx) (official-docs) -- "Servers MUST validate the Origin header on all incoming connections to prevent DNS rebinding attacks."
- [MCP Specification 2026-07-28: Tools](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/server/tools.mdx) (official-docs) -- "clients MUST consider tool annotations to be untrusted unless they come from trusted servers."
- [MCP Specification 2026-07-28: Deprecated features registry](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/deprecated.mdx) (official-docs) -- "Pass directories or files via tool parameters, resource URIs, or server configuration"
- [MCP TypeScript SDK v2 docs: Connect a client](https://ts.sdk.modelcontextprotocol.io/v2/clients/connect) (official-docs) -- "import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';"
- [modelcontextprotocol/typescript-sdk README (main branch)](https://raw.githubusercontent.com/modelcontextprotocol/typescript-sdk/main/README.md) (repo) -- "bug fixes and security updates for at least six months after the v2 release (2026-07-27)"
- [modelcontextprotocol/typescript-sdk packages/client README](https://raw.githubusercontent.com/modelcontextprotocol/typescript-sdk/main/packages/client/README.md) (repo) -- "The MCP (Model Context Protocol) TypeScript client SDK. Build MCP clients that connect to MCP servers."
- [npm registry metadata: @modelcontextprotocol/client latest](https://registry.npmjs.org/@modelcontextprotocol/client/latest) (other) -- "Model Context Protocol implementation for TypeScript - Client package"
- [npm registry metadata: @modelcontextprotocol/sdk latest](https://registry.npmjs.org/@modelcontextprotocol/sdk/latest) (other) -- "Model Context Protocol implementation for TypeScript"


### Official documentation: Kiro IDE
*Find the OFFICIAL documentation for "Kiro IDE": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Kiro IDE is the desktop editor of Kiro, Amazon's agentic development platform, and its official documentation lives at kiro.dev/docs with the IDE changelog at kiro.dev/changelog/ide. I could not open kiro.dev directly (the proxy refused every attempt), so everything below except the official GitHub README comes from search-engine extracts of kiro.dev pages and is marked [uncertain]. The latest IDE line appears to be 1.5, with patch 1.5.49 dated 25 Nov 2026 [uncertain]. For this build the relevant surface is the workspace .kiro folder: specs, steering, hooks and MCP config, which the Kiroween section must describe. The main pitfall is the 1.0 hooks change from .kiro.hook files to .kiro/hooks/*.json [uncertain].

**Key findings**
- Opened and read: the official kirodotdev/Kiro README describes Kiro as 'an agentic AI development platform that helps developers and teams plan, build, and review software', working across IDE, CLI, Web, Mobile and Crew.
- Opened and read: the README says the GitHub repo is a public tracker for bugs and ideas, does not host Kiro's source code, and states no software licence.
- Opened and read: the README lists Specs, Steering, Hooks, Powers, MCP, custom agents, Agent Skills, .kiroignore and checkpoints as capabilities, and links to kiro.dev/docs/getting-started/installation/ for install and kiro.dev/downloads/ for the IDE.
- [uncertain] Version: the IDE changelog lists 'Latest Patches' 1.5.49 (25 Nov 2026), 1.5.44 (25 Nov 2026) and 1.5.37 (24 Nov 2026); the 1.5 minor entry is 1.5.11, dated 20 Nov 2026. A downloads-page extract showed '1.4.154 Latest', which may be a stale cache.
- [uncertain] Install: download the installer from kiro.dev for macOS (Intel and Apple Silicon), Windows 10/11 (x64 or ARM64) or Linux (Ubuntu 24+, Debian 13+, Fedora 40+, Arch, Mint 22+; x86_64 or ARM64).
- [uncertain] Sign-in: GitHub, Google, AWS Builder ID or AWS IAM Identity Center; no AWS account is needed.
- [uncertain] Specs: saved under .kiro/specs/ as three files: requirements.md (or bugfix.md for bugfix specs), design.md and tasks.md. Feature-spec requirements use EARS notation, and the workflow can be requirements-first or design-first.
- [uncertain] Quick Spec generates all three spec files in one pass with no approval gates; Plan mode produces no requirements, design or tasks files.
- [uncertain] Steering: Markdown files in .kiro/steering/ (workspace) and ~/.kiro/steering/ (global). Kiro generates product.md, tech.md and structure.md as foundational files.
- [uncertain] Steering inclusion is set in YAML front matter at the very top of the file, with modes always (default), fileMatch (with fileMatchPattern glob), manual and auto (matched on the description field).
- [uncertain] AGENTS.md files in the workspace root, subdirectories or the global steering folder are always included and do not support inclusion modes.
- [uncertain] Hooks (IDE 1.x): each hook is a JSON file at .kiro/hooks/<id>.json with top-level "version": "v1" and a "hooks" array. Each hook needs name, trigger and action (type command or agent); matcher, timeout (seconds, default 60 for command actions) and enabled are optional.
- [uncertain] Hook triggers use PascalCase: SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop, PostFileCreate, PostFileSave, PostFileDelete, PreTaskExec, PostTaskExec and Manual. Newer versions add SubagentStop, PostCompact and PermissionRequest.
- [uncertain] MCP: workspace config is .kiro/settings/mcp.json and user config is ~/.kiro/settings/mcp.json; they merge, with workspace taking precedence and agent-config mcpServers ranking highest.
- [uncertain] MCP server properties: local (stdio) servers take command (required), args, env, disabled, autoApprove and disabledTools. Remote servers take url (required; HTTPS, or HTTP for localhost), headers, env, oauth, oauthScopes, disabled, autoApprove and disabledTools. Environment values can use ${VAR}.
- [uncertain] The 'How Kiro works' page says the IDE, CLI, Web and Mobile apps all talk to one agent harness, so the same steering, hooks and MCP config apply across surfaces.
- [uncertain] Kiroween 2026: the Devpost page asks for a video under three minutes and submissions close 4 Dec 2026 at 2:00 PM PT, matching the attached rules. Third-party guides say .kiro must sit at the repo root and not be git-ignored. Devpost could not be opened.
- Not confirmed here: the Kiro third-party-harness terms caveat. Nothing I read addressed it, so acceptance criterion 25 should keep the 'unverified against Kiro's own pages' marking.

**Recommendations**
- In the Kiroween section, name the exact Kiro artefacts the project will show: .kiro/specs/<feature>/requirements.md, design.md and tasks.md; .kiro/steering/product.md, tech.md and structure.md; .kiro/hooks/*.json; and .kiro/settings/mcp.json. Mark each path 'per Kiro docs, verify on kiro.dev before submission', because kiro.dev could not be opened during this research.
- Do not create any .kiro files in this build. The deliverable may only add Markdown under docs/desktop-app/, and hooks and MCP config are .json files, which acceptance criterion 3 forbids. Describe them as follow-up work for the teammate.
- For the Kiroween MCP item, describe registering the Harnessify MCP server as a local stdio entry (command and args) in .kiro/settings/mcp.json. Keep it clearly separate from the app's runtime path, so the spec still has exactly one primary app-to-engine path with no AI coding assistant in between.
- Cite full requirements/design/tasks specs as the Kiroween spec evidence. Avoid relying on Plan mode, which leaves no spec files, and note that Quick Spec skips approval gates.
- Write any hook examples in the 1.x format (.kiro/hooks/*.json, version v1, PascalCase triggers such as PostFileSave or PreToolUse). Do not use the 0.x .kiro.hook format or camelCase trigger names.
- Put always-on project rules in .kiro/steering with front matter on the first line, and state that the root .kiro folder must be committed and never listed in .gitignore.
- Do not pin the spec to an exact Kiro IDE patch version. Say 'Kiro IDE 1.x (1.5 line as of late November 2026, unverified)' and tell the teammate to check kiro.dev/changelog/ide/.
- Do not describe Kiro IDE as open source. The open-source-licence requirement in the Kiroween criteria applies to the Harnessify repository, not to Kiro.
- Keep the Kiro terms caveat worded exactly as in the attached CLI spec and marked unverified, because this research did not confirm it.

**current version:** [uncertain] Kiro IDE 1.5.49 (patch dated 25 Nov 2026; 1.5 minor entry 1.5.11 dated 20 Nov 2026), from a search extract of kiro.dev/changelog/ide/. The page could not be opened, and a downloads-page extract showed '1.4.154 Latest'.

**api surface**
- [uncertain] .kiro/specs/<feature>/requirements.md (or bugfix.md), design.md, tasks.md: spec files with EARS-style requirements
- [uncertain] .kiro/steering/*.md: workspace steering, with foundational files product.md, tech.md, structure.md; global steering in ~/.kiro/steering/
- [uncertain] Steering YAML front matter on the first line of the file: inclusion mode always | fileMatch (with fileMatchPattern) | manual | auto (with description); the exact front-matter key name was not confirmed
- [uncertain] AGENTS.md at the workspace root: always included, no inclusion modes
- [uncertain] .kiro/hooks/<id>.json: {"version": "v1", "hooks": [{name, trigger, matcher?, action: {type: "command" | "agent"}, timeout?, enabled?}]}
- [uncertain] Hook triggers: SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop, PostFileCreate, PostFileSave, PostFileDelete, PreTaskExec, PostTaskExec, Manual
- [uncertain] .kiro/settings/mcp.json (workspace) and ~/.kiro/settings/mcp.json (user): mcpServers entries with command, args, env, disabled, autoApprove, disabledTools for local servers; url, headers, oauth for remote servers
- Root .kiro folder committed to the public repo and not git-ignored (Kiroween requirement from the attached rules; Kiro stores specs, steering, hooks and settings there)
- Kiro IDE installer from https://kiro.dev/downloads/ (link read in the official README)

**pitfalls**
- [uncertain] Breaking change in IDE 1.0: hooks moved from .kiro.hook files to .kiro/hooks/*.json, and the when/then fields became trigger/matcher/action. The legacy file stays on disk but is no longer loaded after migration.
- [uncertain] Official sources conflict on hook migration: the 'What's new in 1.0' page says legacy hooks will not run until migrated by hand from the Agent Hooks panel, while the 1.0.52 changelog says hooks auto-migrate. Assume the manual step is needed.
- [uncertain] Hook trigger names are PascalCase in the v1 schema (Stop, PreToolUse); the 0.x and CLI 2.x camelCase names (agentStop, preToolUse) are legacy. Names such as FileEdit or FileCreate do not appear in the docs.
- [uncertain] The hooks field inside a custom agent config is CLI-only; the IDE ignores agents that contain it.
- [uncertain] Steering files are not loaded automatically for custom agents; they must be added to the agent's resources (for example file://.kiro/steering/**/*.md).
- [uncertain] Steering front matter must be at the very top of the file, with no blank lines or content before it, or the inclusion mode will not apply.
- [uncertain] Remote MCP servers must use HTTPS (HTTP only for localhost); workspace mcp.json overrides the user file, and agent-config mcpServers override both.
- [uncertain] Plan mode writes no spec files and Quick Spec skips approval gates, so neither is good evidence of spec-driven work for Kiroween judging.
- [uncertain] 1.0 introduced a capability-based permissions model; the docs tell users to review their permissions config after upgrading.
- The kirodotdev/Kiro GitHub repo is an issue tracker only, with no source code and no stated software licence, so Kiro IDE must not be described as open source.
- Version numbering in the extracts is inconsistent (1.0.x, 1.4.x and 1.5.x entries with conflicting dates and a '1.4.154 Latest' label), so any exact version in the spec needs a manual check on kiro.dev.
- kiro.dev and kiroween.devpost.com could not be opened in this research (proxy refused), so every kiro.dev-derived detail needs a human check before the spec presents it as verified.
- The Kiro third-party-harness terms caveat was not confirmed against Kiro's own pages here.

*As of: 2 December 2026. The official GitHub README was read directly; kiro.dev content is from search-engine extracts reporting IDE 1.5.49 (25 Nov 2026) [uncertain].*

**Sources**
- [kirodotdev/Kiro README (official Kiro GitHub repository)](https://raw.githubusercontent.com/kirodotdev/Kiro/main/README.md) (repo) -- "Kiro is an agentic AI development platform that helps developers and teams plan, build, and review software."
- [IDE changelog - Kiro](https://kiro.dev/changelog/ide/) (official-docs) -- "[uncertain: page not opened, proxy refused kiro.dev; search extract] Latest Patches: 1.5.49 Nov 25, 2026; 1.5.44 Nov 25, 2026; 1.5.37 Nov 24, 2026."
- [Installation - Get Started - Docs - Kiro](https://kiro.dev/docs/getting-started/installation/) (official-docs) -- "[uncertain: page not opened; search extract] IDE - macOS (Intel + Apple Silicon), Windows 10/11 on x64 or ARM64, or Linux (Ubuntu 24+, Debian 13+, Fedora 40+, Arch, Mint 22+) on x86_64 or ARM64."
- [Specs - Features - Docs - Kiro](https://kiro.dev/docs/specs/) (official-docs) -- "[uncertain: page not opened; search extract] Every spec produces three core files: requirements.md (or bugfix.md), design.md and tasks.md."
- [Steering - Features - Docs - Kiro](https://kiro.dev/docs/steering/) (official-docs) -- "[uncertain: page not opened; search extract] AGENTS.md do not support inclusion modes and are always included."
- [Hooks - Features - Docs - Kiro](https://kiro.dev/docs/hooks/) (official-docs) -- "[uncertain: page not opened; search extract] Each hook file is a standalone JSON file at .kiro/hooks/<id>.json."
- [Hook triggers - Hooks - Features - Docs - Kiro](https://kiro.dev/docs/hooks/types/) (official-docs) -- "[uncertain: page not opened; search extract] Triggers include SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop, PostFileCreate, PostFileSave, PostFileDelete, PreTaskExec, PostTaskExec, Manual."
- [Configuration - MCP - Features - Docs - Kiro](https://kiro.dev/docs/mcp/configuration/) (official-docs) -- "[uncertain: page not opened; search extract] If both files exist, configurations are merged with workspace settings taking precedence."
- [What's new in 1.0 - IDE 1.x - Docs - Kiro](https://kiro.dev/docs/ide/whats-new-v1/) (official-docs) -- "[uncertain: page not opened; search extract] Legacy hooks won't execute until you migrate them."
- [0.x reference - IDE 1.x - Docs - Kiro](https://kiro.dev/docs/ide/0x-reference/) (official-docs) -- "[uncertain: page not opened; search extract] In 1.0 hooks moved from .kiro.hook files to .kiro/hooks/*.json files using a versioned JSON schema."
- [Agent config changes - What's new in 1.0 - IDE 1.x - Docs - Kiro](https://kiro.dev/docs/ide/whats-new-v1/agent-config/) (official-docs) -- "[uncertain: page not opened; search extract] The hooks field in agent configs is CLI-only, and IDE ignores agents containing this field."
- [Kiroween 2026 - Devpost](https://kiroween.devpost.com/) (other) -- "[uncertain: page not opened, proxy refused; search extract] Video under three minutes, uploaded publicly to YouTube; judges need not watch past three minutes."


### Official documentation: Kiro CLI
*Find the OFFICIAL documentation for "Kiro CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Kiro CLI's official documentation lives at kiro.dev/docs/cli, but that host was blocked from this research environment, so no kiro.dev page was opened. Everything attributed to kiro.dev below comes from search-index summaries and is marked [uncertain]. The newest version I could verify from an opened source is 3.8.1, in the Agent Client Protocol (ACP) registry entry for Kiro CLI, which lists macOS and Linux binaries only. Opened AWS and Kiro GitHub sources confirm the surface the Harnessify engine would use for Kiro as a provider: `kiro-cli login`, `kiro-cli chat --no-interactive` with tool-trust flags and `--model`, `kiro-cli chat --list-models --format json` with a per-model `rate_multiplier`, and `kiro-cli acp` as a JSON-RPC 2.0 stdio server. The Kiro third-party-harness terms caveat was not confirmed against Kiro's own pages, so the spec must keep it marked unverified.

**Key findings**
- Verified (ACP registry `kiro/agent.json`, opened 2026-12-02): Kiro CLI version is 3.8.1, launched as `./kirocli/bin/kiro-cli` with args `["acp"]`, with archives under `https://prod.download.cli.kiro.dev/stable/3.8.1/`.
- Verified (same registry entry): binaries are listed for darwin-aarch64, darwin-x86_64, linux-x86_64, linux-aarch64 and the two Linux musl variants; there is no Windows binary in that entry.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Verified (same doc): sign-in is required before any chat turn; commands needing a model otherwise "drop into an interactive device-code login and block". Sign-in is `kiro-cli login --license free --use-device-flow` or `kiro-cli login --license pro` (IAM Identity Center start URL and region). `KIRO_HOME` redirects the global `~/.kiro` directory.
- Verified (same doc): headless form is `kiro-cli chat --no-interactive --trust-all-tools --model <model> "prompt"`; `--no-interactive` requires a prompt argument; `--trust-tools=<names>` approves only named tools; `--effort` and `--agent` also exist.
- Verified (same doc): headless output is ANSI-coloured text, not JSON; the run summary goes to stderr as "▸ Credits: 0.21 • Time: 17s"; Kiro reports credits and no token counts.
- Verified (same doc): `kiro-cli chat --list-models --format json` returns machine-readable models, requires login, and each model has a `rate_multiplier` credit weight (examples given: claude-opus-5 = 2.2, qwen3-coder-next = 0.05). Per-run credits already include the multiplier.
- Verified (same doc): kiro-cli supports only Kiro's managed, Bedrock-backed models and cannot target self-hosted or OpenAI-compatible endpoints.
- Verified (kirodotdev/KiroCrew `docs/architecture/overview.md`): Kiro's own Crew product drives the CLI with `kiro-cli acp --agent-engine v3` (default) or `kiro-cli acp --agent <name>`, describes ACP as "a JSON-RPC 2.0 stdio interface any orchestrator can drive", and notes kiro-cli reads agent specs from `~/.kiro/agents/`.
- Verified (kirodotdev/Kiro README): the CLI is positioned for "Terminal-native work, headless automation, and CI/CD"; the official setup page is https://kiro.dev/docs/cli/setup/ and the same README links official Specs, Steering, Hooks and MCP docs. The repo is an issue tracker, not product source.
- [uncertain] Search summary of kiro.dev/changelog/cli/ (not opened): top entry is 3.8.0, dated 30 Nov 2026 (UserPromptSubmit hook can block a prompt; MCP servers can serve skills). A third-party tally gave 3.6.2 on 25 Nov 2026, so releases are landing every few days.
- [uncertain] Search summary of kiro.dev/changelog/cli/3-0/ and kiro.dev/docs/cli/v3/ (not opened): 3.0.0 made V3 the default agent harness, made Kiro CLI a single standalone `kiro-cli` binary, and retired the Classic interface, the desktop app and inline autocomplete.
- [uncertain] Search summary of kiro.dev/docs/cli/v3/ (not opened): `kiro-cli doctor` is retired in V3 and points to `kiro-cli diagnostic` or `kiro-cli issue`; `autocomplete`, `inline`, `translate`, `theme` and `dashboard` are unavailable; the built-in AWS tool is gone (AWS access via MCP servers).
- [uncertain] Search summary of kiro.dev/docs/cli/v3/hooks-migration/ and kiro.dev/docs/hooks/ (not opened): hooks are now standalone `.kiro/hooks/*.json` files (global in `~/.kiro/hooks/`) or a profile-scoped array; `/upgrade-agent` converts old hooks.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- [uncertain] Search summary of kiro.dev/docs/cli/headless/ (not opened): headless auth uses a stored login or the `KIRO_API_KEY` environment variable; a stored login takes precedence and the CLI reports which is used at startup. API keys are reported as limited to Pro, Pro+, Pro Max and Power plans.
- [uncertain] Search summary of kiro.dev/docs/cli/acp/ and kiro.dev/docs/cli/v3/acp-migration/ (not opened): ACP methods are initialize, session/new, session/load, session/prompt, session/cancel, session/set_mode; `session/set_model` is CLI v2 only; V3 adds session/list and session/fork and changes models via session/set_config_option; V3 uses newline-delimited JSON-RPC 2.0.
- [uncertain] Search summary of kiro.dev/faq/ (not opened): the Pricing & Plans FAQ reportedly lists permitted surfaces (Kiro IDE, Kiro CLI, Kiro Web, iOS and Android apps, Kiro Crew, ACP compatible IDEs, automation in software development such as CI/CD reviews) and states "Use through third-party automation harnesses (such as OpenClaw) that route requests outside of Kiro's native interfaces is not permitted." This wording was not read on Kiro's page.

**Recommendations**
- Keep the Kiro terms caveat exactly as worded in the attached CLI spec and mark it "unverified against Kiro's own pages": this research could not open kiro.dev/faq/ or any Kiro terms page. Add a pointer that kiro.dev/faq/ (Pricing & Plans) is the page a teammate should read before enabling the Kiro provider.
- Keep Kiro CLI as an opt-in provider in the providers and models section; the reported FAQ restriction on third-party automation harnesses [uncertain] is reason enough not to enable it by default.
- Do not describe the desktop app as calling `kiro-cli` directly. The app talks only to the harnessify engine; any Kiro command in the spec should be attributed to the engine's attached documents, or placed in the engine-gaps list if those documents do not state it.
- In the model list UI, show Kiro's cost as a credit multiplier (`rate_multiplier`) and Kiro usage as credits, not tokens. If the attached engine documents do not expose Kiro credits or multipliers, record that as an engine gap rather than inventing an event.
- Distinguish Harnessify's own doctor from Kiro's: do not tell users to run `kiro-cli doctor`, since it is reportedly retired in CLI 3.x [uncertain]. Word any Kiro sign-in check as whatever the attached engine documents say the engine runs.
- State a Windows caveat for the Kiro provider: Kiro CLI on Windows reportedly needs Windows 11 and PowerShell [uncertain], and the ACP registry entry ships no Windows binary. On a Windows-first app the Kiro seat may be unavailable or limited, and the UI should show it as not installed rather than failing.
- Do not hard-code a Kiro CLI version in the spec. It moved from 2.x to 3.8.1 within about two months; say "3.x, checked 2 December 2026" and have the app display whatever version the engine reports.
- For the Kiroween section, cite Kiro's official feature docs for specs, steering, hooks and MCP by URL (kiro.dev/docs/specs/, /steering/, /hooks/, /mcp/), and note that the hook file layout `.kiro/hooks/*.json` is the reported V3 format [uncertain] to be checked before the demo.
- Avoid relying on parsing Kiro's headless stdout: it is ANSI text with the credit summary on stderr, as observed on 2.18.1.

**current version:** 3.8.1 (verified from the ACP registry entry for Kiro CLI, opened 2 December 2026). The official changelog at kiro.dev/changelog/cli/ was not opened; a search summary shows 3.8.0 dated 30 November 2026 as its top entry [uncertain].

**api surface**
- The desktop app itself uses no Kiro CLI API; only the harnessify engine would invoke `kiro-cli`. The items below are what the engine's Kiro provider depends on.
- `kiro-cli login --license free --use-device-flow` and `kiro-cli login --license pro`: sign-in (verified on 2.18.1)
- `kiro-cli chat --no-interactive [--trust-all-tools | --trust-tools=<names>] [--model <model>] [--agent <name>] [--effort <level>] "prompt"`: headless run (verified on 2.18.1)
- `kiro-cli chat --list-models --format json`: model list with `rate_multiplier` per model; requires login (verified on 2.18.1)
- `kiro-cli acp`, `kiro-cli acp --agent-engine v3`, `kiro-cli acp --agent <name>`: JSON-RPC 2.0 over stdio (verified from the ACP registry and Kiro Crew docs)
- `KIRO_HOME` environment variable: relocates `~/.kiro` (verified on 2.18.1); `~/.kiro/agents/` holds agent specs (verified from Kiro Crew docs)
- stderr run summary line "▸ Credits: <n> • Time: <n>s": the only cost signal, in credits (verified on 2.18.1)
- `KIRO_API_KEY` environment variable for headless auth, with stored login taking precedence [uncertain]
- `kiro-cli chat --resume` / `-r`, `kiro-cli whoami`, `kiro-cli --version`, `kiro-cli update`, `kiro-cli diagnostic`, `kiro-cli issue`, `kiro-cli --v3` [uncertain]
- ACP methods initialize, session/new, session/load, session/prompt, session/cancel, session/set_mode; V3 adds session/list, session/fork, session/set_config_option [uncertain]
- Kiro project files for the Kiroween criteria: root `.kiro/` folder with specs, steering, hooks (`.kiro/hooks/*.json`) and MCP config [uncertain]

**pitfalls**
- kiro.dev was unreachable from this research environment, so nothing from Kiro's own documentation site, changelog, FAQ or terms was read first-hand. The terms caveat is therefore unconfirmed.
- Reported terms restriction [uncertain]: Kiro's FAQ is said to forbid use of a subscription through third-party automation harnesses that route requests outside Kiro's native interfaces. Harnessify driving Kiro CLI could fall under this, which is why the provider must be opt-in and carry the caveat.
- Breaking change in 3.0.0 [uncertain]: V3 harness became the default; Classic interface, the desktop app and inline autocomplete were retired; Kiro CLI is now one standalone `kiro-cli` binary. The 2.18.1 sample doc saw three binaries (`kiro-cli`, `kiro-cli-chat`, `kiro-cli-term`), so install-detection logic based on those names may be stale.
- `kiro-cli doctor` reportedly no longer runs diagnostics in V3 and redirects to `kiro-cli diagnostic` or `kiro-cli issue` [uncertain]. Do not confuse it with Harnessify's doctor.
- Hook format changed in V3 to standalone `.kiro/hooks/*.json` files [uncertain]; older hook examples will not match, which matters for the Kiroween hooks criterion.
- ACP differences between engines [uncertain]: `session/set_model` is v2 only, and V3 changes models through `session/set_config_option`.
- Windows support is narrower than macOS/Linux: reported as Windows 11 with PowerShell only [uncertain], and the verified ACP registry entry has no Windows binary.
- Any command that needs a model blocks on an interactive device-code login if the user is not signed in (verified on 2.18.1). A background engine call would appear to hang.
- Headless output is ANSI-coloured text, not JSON, and Kiro reports credits rather than tokens (verified on 2.18.1). Token usage for a Kiro seat cannot be shown.
- Non-interactive runs need tool trust pre-granted; `--trust-all-tools` auto-approves every tool call (verified on 2.18.1), which is a safety consideration for the approval-gate and warnings sections.
- Kiro CLI supports only Kiro-managed, Bedrock-backed models (verified on 2.18.1); model names from other providers cannot be assigned to a Kiro seat.
- Release cadence is very fast: a third-party tally counted 104 CLI releases between 17 Nov 2025 and 25 Nov 2026 [uncertain], and the version moved from 2.x in October 2026 to 3.8.1 by 2 December 2026. Version-specific statements go stale quickly.
- API-key headless auth is reportedly limited to paid plans (Pro, Pro+, Pro Max, Power), and a stored login silently takes precedence over `KIRO_API_KEY` [uncertain].

*As of: 2 December 2026. Kiro CLI 3.8.1 per the ACP registry entry opened that day; headless and model-list details verified only against an AWS sample doc written for kiro-cli 2.18.1; kiro.dev pages not opened.*

**Sources**
- [Agent Client Protocol registry: kiro/agent.json (Kiro CLI entry)](https://raw.githubusercontent.com/agentclientprotocol/registry/main/kiro/agent.json) (repo) -- ""name": "Kiro CLI", "version": "3.8.1" ... "cmd": "./kirocli/bin/kiro-cli", "args": ["acp"]"
- [Kiro Crew architecture overview (kirodotdev/KiroCrew, official Kiro organisation docs)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/architecture/overview.md) (official-docs) -- "a JSON-RPC 2.0 stdio interface any orchestrator can drive"
- [Kiro Crew README (kirodotdev/KiroCrew)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/README.md) (official-docs) -- "runs on `kiro-cli`, which you install and sign in to separately."
- [Kiro README (kirodotdev/Kiro, official issue and feedback tracker)](https://raw.githubusercontent.com/kirodotdev/Kiro/main/README.md) (repo) -- "Terminal-native work, headless automation, and CI/CD"
- [aws-samples/sample-agentic-coding-harness-benchmarks: docs/kiro-cli-setup.md](https://raw.githubusercontent.com/aws-samples/sample-agentic-coding-harness-benchmarks/main/docs/kiro-cli-setup.md) (repo) -- "Verified version at time of writing: kiro-cli 2.18.1."


### Official documentation: Kiro specs
*Find the OFFICIAL documentation for "Kiro specs": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Kiro specs are a built-in feature of Kiro (IDE, CLI, Web), not a separately versioned or installed library; you get them by installing Kiro and starting a Spec workflow. I could not open any kiro.dev page: the session proxy refused every fetch to that host, so the details below come from search-result excerpts of the official pages and are marked [uncertain]. The only official source I opened and read is the kirodotdev/Kiro repository README, which confirms specs structure requirements, design decisions and implementation tasks. Per the excerpts, each spec lives in .kiro/specs/<feature-name>/ as requirements.md (or bugfix.md), design.md and tasks.md, and is meant to be committed with the code [uncertain]. For this build, the Kiroween section should describe that layout as planned evidence of Kiro use, without creating any .kiro files, since the diff may only add Markdown under docs/desktop-app/.

**Key findings**
- Verified (official README, opened 2026-12-02): Kiro's capabilities include specs to 'structure requirements, design decisions, and implementation tasks', plus Requirements Analysis to find contradictions and gaps before coding; the same README lists Steering, Hooks and MCP as separate features and points to https://kiro.dev/docs/specs/ as the specs documentation.
- Verified (official README): the kirodotdev/Kiro repository is only the public issue and feedback tracker; Kiro's product source is not hosted there, and the README gives no product version number.
- [uncertain] Storage and files (search excerpt of kiro.dev/docs/specs/, not opened): each spec is a folder .kiro/specs/<feature-name>/ containing requirements.md (or bugfix.md for bugfix specs), design.md and tasks.md.
- [uncertain] requirements.md holds user stories and acceptance criteria in EARS notation, pattern 'WHEN [condition/event] THE SYSTEM SHALL [expected behavior]' (search excerpt of kiro.dev/docs/specs/ and /feature-specs/requirements-first/, not opened).
- [uncertain] Workflows (search excerpts, not opened): Feature spec Requirements-First (Requirements -> Design -> Tasks), Feature spec Design-First (Design -> Requirements -> Tasks), Bugfix spec (bugfix.md covering current behaviour, expected behaviour and unchanged behaviour, then design.md and tasks), and Quick Spec (generates all three files in one pass with no approval gates between phases).
- [uncertain] How a spec is created in the IDE (search excerpt, not opened): the + button under Specs in the Kiro pane, or choosing Spec from the chat pane or the workflow selector on the 'Let's build' screen; Kiro then asks Feature or Bug Fix and, for a feature, Requirements-First or Design-First.
- [uncertain] Kiro CLI 3.x commands (search excerpt of kiro.dev/docs/cli/v3/ pages, not opened): /spec lists specs, /spec new <feature-name>, /spec run, /spec view, /spec analyze_requirements; /spec is unavailable while a cloud session is active.
- [uncertain] Task execution (search excerpts of kiro.dev/docs/specs/best-practices/ and changelog/ide/0-12/, not opened): 'Run All Tasks' runs only incomplete tasks marked required, and since IDE 0.12 groups independent tasks into parallel waves from a dependency graph; tests and documentation tasks can be marked optional (since IDE 0.4); 'Sync Files' on tasks.md regenerates tasks after requirements.md is edited.
- [uncertain] Version control guidance (search excerpt of kiro.dev/docs/specs/best-practices/, not opened): 'Specs are designed to be version-controlled' and should be stored in the project repository alongside the code; any number of specs per repo is allowed, with one spec per feature recommended.
- [uncertain] Dates from search excerpts, not opened: Design-First and Bugfix specs arrived in IDE 0.10 (18 Feb 2026); Parallel Task Execution, Quick Plan and Requirements Analysis in IDE 0.12 (about May 2026, date from secondary sources); Kiro CLI 3.0 with /spec launched 3 Nov 2026.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]

**Recommendations**
- In the Kiroween section, state that the project's Kiro specs will live at .kiro/specs/<feature-name>/ with requirements.md, design.md and tasks.md, and cite https://kiro.dev/docs/specs/ as the official reference; mark the layout as unverified against Kiro's own pages, because this research could not open them.
- Do not create any .kiro/ files in this build: the acceptance criteria allow only Markdown files directly under docs/desktop-app/. Describe the planned .kiro/specs, steering, hooks and MCP content in the spec text instead.
- Plan one Kiro spec per roadmap step (for example read-only-run-viewer, start-approve-cancel-resume, providers-models-config, swarm-views-memory, backlog), which matches Kiro's one-spec-per-feature guidance [uncertain] and gives the judges five visible spec folders.
- Write the desktop spec's per-step yes/no checks so they can be lifted into EARS-style acceptance criteria (WHEN ... THE SYSTEM SHALL ...) when the teammate generates requirements.md in Kiro.
- Tell the teammate to commit .kiro/specs and to check that .gitignore does not exclude .kiro, since the Kiroween rules need a root .kiro folder that is not git-ignored.
- Recommend the Requirements-First workflow rather than Quick Spec for the demo, because its phase-by-phase files show spec-driven development more clearly; treat this as a suggestion, not an engine or rules requirement.
- Avoid describing Kiro UI labels, slash commands or version numbers as fact in the spec; have the teammate confirm them in the installed Kiro version before recording the demo.
- Avoid treating Kiro specs as something the Harnessify app or engine must read or produce; nothing in the locked build requires that, and the attached documents are the only basis for engine claims.

**current version:** Kiro specs have no version of their own; they ship inside Kiro. Latest releases seen in search excerpts of the official changelog, not opened: Kiro IDE 1.5.49 (25 Nov 2026) [uncertain] and Kiro CLI 3.8.0 (30 Nov 2026) [uncertain]. The official README I opened states no version.

**api surface**
- [uncertain] .kiro/specs/<feature-name>/requirements.md: user stories and EARS acceptance criteria
- [uncertain] .kiro/specs/<feature-name>/design.md: technical architecture and implementation approach
- [uncertain] .kiro/specs/<feature-name>/tasks.md: discrete, trackable implementation tasks, with required and optional markers
- [uncertain] .kiro/specs/<feature-name>/bugfix.md: replaces requirements.md in a Bugfix spec
- [uncertain] Kiro IDE: + under Specs in the Kiro pane, or the Spec workflow in the chat pane; then Feature (Requirements-First or Design-First) or Bug Fix
- [uncertain] Kiro IDE: Quick Spec from the 'Let's build' workflow options
- [uncertain] Kiro IDE: Run All Tasks, Sync Files and Analyze Requirements actions on spec files
- [uncertain] Kiro CLI 3.x: /spec, /spec new <feature-name>, /spec run, /spec view, /spec analyze_requirements
- Official reference URL named in the opened README: https://kiro.dev/docs/specs/

**pitfalls**
- I could not open kiro.dev at all in this session (proxy refused the connection on every attempt), so every UI label, command, path and version here other than the README statements is unverified and must be rechecked before it is stated as fact.
- [uncertain] IDE 1.0 removed the old Vibe/Spec mode picker: new sessions start with a general agent and a workflow selector offers Spec, Plan, Bug Fix and Quick Spec. Tutorials from 2025 that say 'choose Spec mode' are out of date.
- [uncertain] IDE 1.0 also moved hooks from legacy .kiro.hook files to a versioned JSON format in .kiro/hooks/ and replaced Trusted Commands with permissions.yaml; this matters for the hooks part of the Kiroween section and for any older hook examples.
- [uncertain] Kiro CLI 3.0 (3 Nov 2026) is a single standalone kiro-cli binary that retired the desktop app and inline shell autocomplete; /spec exists only in the 3.x line (early access began in late 2.x).
- [uncertain] Quick Spec skips the approval gates between requirements, design and tasks, so it gives weaker evidence of a reviewed spec process for judging.
- [uncertain] Run All Tasks skips tasks marked optional, so tests or documentation marked optional at task generation will not be run unless made required.
- [uncertain] Writes to .kiro/specs prompt for approval while a workspace is untrusted, which can stall a live demo.
- The search index showed two conflicting IDE version lines (1.0.437 dated 1 Sep 2026 against 1.4.x and 1.5.x in Nov 2026), so I could not confirm the IDE version lineage.
- A .gitignore entry covering .kiro would hide the specs from the judges; Kiro's guidance is to commit specs [uncertain], and the Kiroween rules attached to the build require the folder not to be git-ignored.

*As of: 2026-12-02. Verified content is the kirodotdev/Kiro README as fetched on that date; all kiro.dev details are search-index excerpts, with the latest changelog entries seen dated 25-30 Nov 2026 [uncertain].*

**Sources**
- [kirodotdev/Kiro README (official Kiro repository)](https://raw.githubusercontent.com/kirodotdev/Kiro/main/README.md) (official-docs) -- "Use Specs to structure requirements, design decisions, and implementation tasks."
- [kirodotdev/KiroCrew README (official Kiro Crew repository)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/README.md) (repo) -- "User data lives under `~/.kiro/crew` by default"
- [kirodotdev/powers README (official Kiro Powers repository)](https://raw.githubusercontent.com/kirodotdev/powers/main/README.md) (repo) -- "MCP Servers: None (Knowledge Base Power)"


### Official documentation: Kiro steering
*Find the OFFICIAL documentation for "Kiro steering": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

I could not open kiro.dev: the session proxy refused every direct fetch, so all kiro.dev facts below come from search-engine extracts of the official pages and are marked [uncertain]. The only page I opened myself is the official kirodotdev/Kiro README, which confirms steering is a core Kiro feature documented at https://kiro.dev/docs/steering/. Steering is not a separately versioned library: it is plain Markdown in `.kiro/steering/` (workspace) or `~/.kiro/steering/` (global), with optional YAML front matter that controls when each file loads [uncertain]. It is enabled simply by the files existing; the IDE can generate three foundation files, product.md, tech.md and structure.md [uncertain]. For this spec-only build, the Kiroween section should describe a committed root `.kiro/steering/` with those three always-included files, and must not create them, because the diff may only touch Markdown under docs/desktop-app/.

**Key findings**
- Verified by opening the page: the official kirodotdev/Kiro README lists steering as a way to guide agents with project conventions, names it among the items that carry across Kiro surfaces (with specs, permissions, hooks, MCP servers and custom agents), and links https://kiro.dev/docs/steering/ as its documentation. The README gives no version number (copyright 2026).
- [uncertain] Locations: workspace steering lives in `.kiro/steering/` and works on IDE, CLI, Web and mobile; global steering lives in `~/.kiro/steering/` and works on IDE and CLI only. Steering from all scopes is merged, not overridden (kiro.dev/docs/steering/ and kiro.dev/docs/configuration/, search extract).
- [uncertain] Foundation files: the IDE's Kiro panel has a 'Generate Steering Docs' button (or the + menu's Foundation option) that creates product.md (purpose, users, features), tech.md (frameworks, libraries, tools, constraints) and structure.md (file organisation, naming, architecture) in `.kiro/steering/`.
- [uncertain] Inclusion modes are set in YAML front matter at the very top of the file between triple dashes: `inclusion: always` (the default), `inclusion: fileMatch` with `fileMatchPattern` (one glob such as `components/**/*.tsx`, or an array such as ["**/*.ts", "**/*.tsx"]), `inclusion: manual` (loaded only when referenced in chat), and `inclusion: auto` (requires `name` and `description`; loaded when a request matches the description and also exposed as a slash command).
- [uncertain] File references: `#[[file:<relative_file_name>]]` pulls a live workspace file into steering and works across surfaces. IDE and CLI V3 also accept a line or inclusive range (`#[[file:docs/api-guidelines.md:12-28]]`) and a one-level folder listing (`#[[folder:config]]`). Paths resolve from the workspace root for workspace steering, from `~/.kiro/steering/` for global steering, and from the containing folder for AGENTS.md. An unresolved reference leaves a visible marker.
- [uncertain] AGENTS.md: picked up automatically from `~/.kiro/steering/` or the workspace root, does not support inclusion modes and is always included. Nested AGENTS.md in subdirectories arrived in IDE 1.0.309 and CLI 2.18.0 (12 Aug 2026).
- [uncertain] Kiro CLI: V3 supports all four inclusion modes; in V1 and V2 only `always` files load automatically, and fileMatch and manual files are excluded from automatic loading.
- [uncertain] Custom agents: since CLI 2.7.0 they inherit default resources (steering, skills, AGENTS.md); CLI 2.10.0 added `chat.disableInheritingDefaultResources` to turn that off. The steering page still shows adding `"resources": ["file://.kiro/steering/**/*.md"]` explicitly. From CLI 3.1.0 an agent loads at most 32 `file://` resources and 100,000 characters in total, with each file capped at 50,000 characters and 1 MiB.
- [uncertain] History: global steering was introduced in IDE 0.5 (0.5.9 dated 3 Nov 2025); CLI 2.27.0 added 'Live Steering Context' (file references resolved when the steering document loads, subject to the session's file-read policy); IDE 1.4.86 added 'Steering Warnings'.
- [uncertain] Latest versions in the changelog extracts: Kiro CLI 3.8.0 (30 Nov 2026) and Kiro IDE 1.5.49 (25 Nov 2026). No December 2026 entries were visible.
- [uncertain] Security guidance from the Kiro blog on global steering (about a year old): never put API keys, secrets, database credentials, internal URLs, customer data or proprietary algorithms in steering files, because they are plain-text Markdown that is often shared or synced and is not encrypted.

**Recommendations**
- In the Kiroween section, state that the repo will carry a root `.kiro/steering/` folder, committed and not git-ignored, with product.md, tech.md and structure.md. Describe each file's intended content (Harnessify desktop product purpose; Node.js 22+/TypeScript engine and the chosen desktop stack; repo layout and naming).
- Do not create any `.kiro/` file in this build. Acceptance criterion 2 allows only Markdown under docs/desktop-app/, so steering files are described as a later roadmap or submission task.
- Keep the three foundation files on the default `inclusion: always` and keep them short. If scoped rules are wanted (for example UI components or untrusted-text rendering), specify `inclusion: fileMatch` with an explicit `fileMatchPattern` and tell the teammate to check it actually matches.
- Rely on workspace steering only for the hackathon evidence. Global steering in `~/.kiro/steering/` is not in the repo, so judges cannot see it, and it has open bug reports.
- Use `#[[file:docs/desktop-app/harnessify-desktop-spec.md]]` in steering to point Kiro at the spec instead of copying its text. Stick to the whole-file form, which is the one documented as working on every surface.
- State that steering files must never contain secrets, which matches the build's rule that the config editor never shows secrets.
- Mark every Kiro steering detail in the spec as unverified against Kiro's own pages. This research could not open kiro.dev directly, and a teammate should re-check https://kiro.dev/docs/steering/ before the 4 December 2026 deadline.
- Do not describe Harnessify as reading, writing or showing Kiro steering files unless an attached engine document says so. Steering is a Kiro feature used to build the project, not an engine feature.
- Do not use `inclusion: auto` in the spec's examples, because two official pages disagree on whether it can be set in front matter.

**current version:** Steering has no version of its own; it ships with Kiro. Latest seen: Kiro CLI 3.8.0 (30 Nov 2026) and Kiro IDE 1.5.49 (25 Nov 2026) [uncertain] — from search extracts of kiro.dev/changelog, not opened directly.

**api surface**
- Workspace steering folder at the repo root: `.kiro/steering/*.md`, committed and not git-ignored [uncertain]
- Foundation files: `.kiro/steering/product.md`, `.kiro/steering/tech.md`, `.kiro/steering/structure.md`, created by hand or via 'Generate Steering Docs' in the IDE's Kiro panel [uncertain]
- YAML front matter at the top of a steering file: `inclusion: always` (default), `inclusion: fileMatch` plus `fileMatchPattern: "<glob>"` or an array of globs, `inclusion: manual` [uncertain]
- `inclusion: auto` with required `name` and `description` (IDE; conflicting statement for CLI V3) [uncertain]
- Live file reference inside steering: `#[[file:<path relative to workspace root>]]` [uncertain]
- Optional `AGENTS.md` at the workspace root, always included, no inclusion modes [uncertain]
- Global steering at `~/.kiro/steering/` (IDE and CLI only; not needed for this build) [uncertain]
- Custom-agent opt-in: `"resources": ["file://.kiro/steering/**/*.md"]`; CLI setting `chat.disableInheritingDefaultResources` [uncertain]

**pitfalls**
- [uncertain] Official pages disagree on `inclusion: auto`: the steering page shows it set in front matter with `name` and `description`, while the CLI V3 new-features page says auto is determined by the harness and is not configurable in front matter.
- [uncertain] Behaviour depends on the surface and version: Kiro CLI V1/V2 load only `always` files and skip fileMatch and manual files; only CLI V3 supports all modes. Global steering is unavailable on Web and mobile.
- [uncertain] Custom-agent loading changed over time: the steering page says steering is not loaded automatically for custom agents, while CLI 2.7.0+ inherits default resources and 2.10.0 added a switch to disable that. CLI 3.1.0+ caps agents at 32 file resources and 100,000 characters.
- [uncertain] Reported bugs in kirodotdev/Kiro (issue pages not opened, fix status unknown): #9117 and #6171 global steering not loaded; #9176 fileMatch not working for global steering; #7950 kiro-cli 2.2.0 ignoring `inclusion: manual`; #11095 an unmatchable `fileMatchPattern` accepted silently so the file never loads; #11467 fileMatch not matching across roots in multi-root workspaces.
- [uncertain] Front matter must be the very first thing in the file, between triple dashes; otherwise the inclusion mode is not read.
- [uncertain] AGENTS.md cannot be scoped: it is always included, so a large one costs context on every request.
- [uncertain] Steering files are plain text that is committed and shared; Kiro's guidance is never to put API keys, credentials, internal URLs or customer data in them.
- A git-ignored `.kiro/` folder would hide steering from the judges; the build's criteria require a root `.kiro` folder that is not git-ignored.
- Research limitation: kiro.dev could not be opened from this session (the proxy refused the connection), so none of the kiro.dev wording was read first-hand and it should be re-checked before the spec presents it as confirmed.

*As of: 2 December 2026. The README was opened on that date. kiro.dev content is from search-engine extracts whose newest dated entries are CLI 3.8.0 (30 Nov 2026) and IDE 1.5.49 (25 Nov 2026) [uncertain].*

**Sources**
- [kirodotdev/Kiro README (official repository) — opened and read](https://raw.githubusercontent.com/kirodotdev/Kiro/main/README.md) (repo) -- "Paraphrase of the fetched page: steering is listed as a way to guide agents with project conventions and as one of the items that carry across Kiro surfaces; docs link https://kiro.dev/docs/steering/; changelog link https://kiro.dev/changelog/."
- [Steering - Features - Docs - Kiro (official docs) — [uncertain] NOT opened, proxy refused the connection; content is a search-engine extract](https://kiro.dev/docs/steering/) (official-docs) -- "[uncertain] Search extract: AGENTS.md files do not support inclusion modes and are always included; fileMatch files are automatically included only when working with files that match the specified pattern; Kiro CLI V3 supports all four inclusion modes: always, fileMatch, manual, and auto."
- [New features in V3 - CLI - Docs - Kiro (official docs) — [uncertain] NOT opened; search-engine extract](https://kiro.dev/docs/cli/v3/new-features/) (official-docs) -- "[uncertain] Search extract: Modes: always, fileMatch, manual, auto. The auto mode is determined by the harness based on context — not directly configurable in file front matter."
- [Configuration reference - Custom agents - Docs - Kiro (official docs) — [uncertain] NOT opened; search-engine extract](https://kiro.dev/docs/custom-agents/configuration-reference/) (official-docs) -- "[uncertain] Search extract: with Kiro CLI 3.1.0 or later, an agent loads at most 32 file:// resource files and 100,000 characters in total."
- [Workflow Delegation, Live Steering Context, and Saved Prompt Commands - Kiro CLI 2.27 changelog (official) — [uncertain] NOT opened; search-engine extract](https://kiro.dev/changelog/cli/2-27/) (official-docs) -- "[uncertain] Search extract: the whole-file #[[file:...]] form works across surfaces; referenced content resolves when the Steering document loads, subject to the session's file-read policy."
- [Remote MCP, global steering, sequential hooks, and simplified trusted commands - Kiro IDE 0.5 changelog (official) — [uncertain] NOT opened; search-engine extract](https://kiro.dev/changelog/ide/0-5/) (official-docs) -- "[uncertain] Search extract: this release introduces global steering rules and project-specific agent configuration."
- [CLI changelog - Kiro (official) — [uncertain] NOT opened; search-engine extract](https://kiro.dev/changelog/cli/) (official-docs) -- "[uncertain] Search extract: latest CLI release 3.8.0 dated Nov 30, 2026; the IDE changelog shows 1.5.49 dated Nov 25, 2026."
- [Stop repeating yourself: why global steering is the AI context layer you've been missing - Kiro blog — [uncertain] NOT opened; search-engine extract](https://kiro.dev/blog/stop-repeating-yourself/) (article) -- "[removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]"
- [kirodotdev/Kiro issue #9117 (global steering files not loaded) — [uncertain] NOT opened, GitHub returned HTTP 403; search-engine extract](https://github.com/kirodotdev/Kiro/issues/9117) (forum) -- "[uncertain] Search extract: global steering files in ~/.kiro/steering/ were not loaded in Kiro 0.12.263."
- [kirodotdev/Kiro issue #7950 (kiro-cli 2.2.0 ignores inclusion: manual) — [uncertain] NOT opened; search-engine extract](https://github.com/kirodotdev/Kiro/issues/7950) (forum) -- "[uncertain] Search result title: Regression in 2.2.0: agents ignores inclusion: manual front matter on workspace steering files."


### Official documentation: Kiro hooks
*Find the OFFICIAL documentation for "Kiro hooks": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Kiro hooks are documented officially at https://kiro.dev/docs/hooks/ (linked from the official Kiro README, which I opened), but every kiro.dev page was refused by this session's network proxy, so the hook details below come from search-result summaries of kiro.dev and are marked [uncertain]. The only corroboration I opened is a third-party repository (HookForge) that checked the Kiro docs on 26 November 2026. [uncertain] Since Kiro IDE 1.0, hooks are standalone JSON files at .kiro/hooks/<id>.json with a top-level "version": "v1" and a "hooks" array; each hook has name, trigger, optional matcher, and an action of type "command" or "agent". They need no separate install: they ship with the Kiro IDE and Kiro CLI and are enabled by placing a file in .kiro/hooks/ or creating one from the Agent Hooks panel. For this spec-only build, the Kiroween section can describe the planned hooks but must not add them, because hook files are .json and acceptance criteria 2 and 3 forbid them in this diff.

**Key findings**
- Opened and verified: the official Kiro README (github.com/kirodotdev/Kiro) lists Hooks as a core feature ('React to agent events with Hooks'), says hooks follow the project across Kiro surfaces through one shared agent harness, and links https://kiro.dev/docs/hooks/ as the hooks documentation.
- Not opened: every fetch of kiro.dev (docs, changelog, llms.txt) failed with 'proxy refused the connection', as did aws.amazon.com, docs.rs, dev.to and dev.classmethod.jp. All kiro.dev facts below are from search-result summaries only.
- [uncertain] Official hook pages reported by search (not opened): https://kiro.dev/docs/hooks/ (main and field reference), https://kiro.dev/docs/hooks/types/ (hook triggers), https://kiro.dev/docs/hooks/management/, https://kiro.dev/docs/ide/whats-new-v1/hooks/ (1.0 migration), https://kiro.dev/docs/cli/v3/hooks/ and https://kiro.dev/docs/cli/v3/hooks-migration/ (CLI V3), https://kiro.dev/docs/ide/0x-reference/ and https://kiro.dev/docs/cli/2x-reference/ (legacy).
- [uncertain] File format per kiro.dev summaries: one standalone JSON file per hook at .kiro/hooks/<id>.json, wrapper {"version": "v1", "hooks": [...]}; fields are name (required), description (documentation only), trigger (required), matcher (optional, defaults to always-match), action (required), timeout (default 60 seconds, 0 = unlimited) and enabled (default true).
- [uncertain] action.type is "command" (shell command, deterministic, receives the event as JSON on stdin; needs action.command) or "agent" (prompt injected into the conversation; needs action.prompt).
- [uncertain] Triggers use PascalCase names. Names seen in summaries: PostFileSave, PostFileCreate, PostFileDelete, PreToolUse, PostToolUse, UserPromptSubmit, Stop, PreTaskExec, PermissionRequest, Pre/Post Compaction, and Manual (CLI V3). I could not confirm the full list or exact spellings.
- [uncertain] Matcher: for file triggers it is a regex against the file path; for PreToolUse/PostToolUse it is a tool selector or a regex against the tool ID.
- [uncertain] Blocking: a PreToolUse command hook that exits with code 2 denies the tool call; PostToolUse and PostFileSave cannot block; a Stop command hook can return a 'decision: block' JSON to make the agent take another turn.
- Opened third-party corroboration (HookForge, checked against the Kiro docs on 26 November 2026, reviewed in Kiro IDE 1.4.236): hooks live at .kiro/hooks/<id>.json with version "v1" and a hooks array; its example has name, trigger PostFileSave, a matcher for .py files, a command action, timeout 120 and enabled true. Its README counts 13 documented canonical IDE 1.x trigger names and says PermissionRequest is agent-only.
- [uncertain] Creating a hook in the IDE: click + in the Agent Hooks section of the Kiro panel and choose 'Ask Kiro to create a hook'; 'Guided Hook Creation' is named in the IDE 1.0.242 changelog title.
- [uncertain] Global (user-level) hooks live in ~/.kiro/hooks/ and run alongside workspace hooks; they arrived in IDE 1.0.182 (20 July 2026) and CLI 2.13.0 V3 early access (17 July 2026).
- [uncertain] Recent hook changes per changelog summaries: IDE 1.0.116 made hooks fire on agent file writes, creates and deletes; IDE 1.2.56 (8 October 2026) 'Flexible Hook Matching'; IDE 1.4.121 (5 November 2026) Pre and Post Compaction triggers; IDE 1.4.236 (18 November 2026) Permission Request hooks and PreToolUse input rewriting; CLI 3.4.0 (16 November 2026) the same for the CLI.

**Recommendations**
- In the Kiroween section, describe hooks as workspace hook files under the root .kiro/hooks/ folder, one JSON file per hook, and state that the root .kiro folder must be committed and not git-ignored.
- Do not add any .kiro/hooks/*.json file in this build: acceptance criteria 2 and 3 allow only Markdown under docs/desktop-app/. Write the planned hooks as prose or a Markdown table (name, trigger, matcher, action type, purpose) and assign creating them to a roadmap step.
- Mark the hook schema details in the spec as 'unverified against kiro.dev at research time' and have the teammate confirm them against https://kiro.dev/docs/hooks/ and https://kiro.dev/docs/hooks/types/ before authoring hook files.
- Propose two or three hooks judges can see working: a file-save hook on the spec Markdown that runs a citation or link check (command action), a file-save hook on source files that runs lint or tests, and an agent-action hook that asks Kiro to update docs when engine-facing code changes.
- Keep command actions cross-platform (for example call a Node script), because the build is Windows first and hook commands run in the local shell. [uncertain] I could not confirm which shell Kiro uses on Windows.
- Avoid the legacy .kiro.hook (when/then) format, hooks embedded in CLI 2.x agent configs, and manual/userTriggered hooks; use the v1 trigger/matcher/action format only.
- Do not rely on global hooks in ~/.kiro/hooks/ for the submission: they are outside the repository, so judges cannot see them.
- Do not rely on a hook blocking behaviour (exit code 2) in the demo unless it has been tested on the installed Kiro version; blocking rules differ by trigger and by surface.
- In the under-three-minute demo, show one hook firing live (for example saving a file triggers the check) and show the hook file in .kiro/hooks/ next to specs and steering.

**current version:** [uncertain] Hook file schema version "v1" (introduced with Kiro IDE 1.0; corroborated by an opened third-party file, not by an opened official page). Kiro IDE about 1.5.x: changelog summary shows 1.5.11 dated 20 November 2026, with fragments mentioning 1.5.37 to 1.5.49 on 24-25 November 2026. Kiro CLI 3.4.0 dated 16 November 2026. Hooks are a built-in Kiro feature with no separate version number.

**api surface**
- [uncertain] Workspace hook file: .kiro/hooks/<id>.json at the repository root (must be committed, not git-ignored)
- [uncertain] Wrapper: {"version": "v1", "hooks": [ ... ]}
- [uncertain] Hook fields: name (required), description, trigger (required), matcher (optional regex or tool selector), action (required), timeout (default 60 s), enabled (default true)
- [uncertain] action: {"type": "command", "command": "..."} or {"type": "agent", "prompt": "..."}
- [uncertain] Triggers most useful to this project: PostFileSave, PostFileCreate, PostFileDelete (file events), PreToolUse and PostToolUse (tool events), UserPromptSubmit, Stop
- [uncertain] Command hooks read the event as JSON on stdin; exit code 2 blocks on triggers that can block (PreToolUse)
- [uncertain] IDE entry point: Agent Hooks section of the Kiro panel, + button, 'Ask Kiro to create a hook'; hooks can be toggled on and off there
- [uncertain] Global hooks: ~/.kiro/hooks/ (not for the submission)
- [uncertain] Migration commands for old CLI hooks: 'kiro-cli agent migrate' or '/upgrade-agent' (summaries disagree on which)

**pitfalls**
- I could not open any kiro.dev page (proxy refused), so the exact schema, trigger list and blocking rules are unverified; the spec must not present them as confirmed.
- [uncertain] Breaking change at Kiro IDE 1.0: the old .kiro.hook files with when/then keys were replaced by .kiro/hooks/*.json with trigger/matcher/action. Legacy hooks show an upgrade badge and do not run until migrated; the old files stay on disk but are no longer loaded.
- [uncertain] Trigger names changed in the migration (for example fileEdited became PostFileSave). Guides from 2025 use the old names and format.
- [uncertain] Manual hooks conflict: legacy userTriggered hooks are not migrated to v1 and the IDE 1.0 notes say manual hooks were replaced by manual steering files, yet the CLI V3 trigger table lists a Manual trigger.
- [uncertain] Trigger lists differ between the IDE and the CLI; some triggers exist on only one surface.
- [uncertain] UserPromptSubmit blocking is described inconsistently: one page says exit code 2 blocks the prompt, the CLI V3 migration page says the prompt is sent regardless and the hook output is passed to the agent as context.
- [uncertain] Since IDE 1.0.116, file hooks also fire on agent-made writes, creates and deletes, so a file-save hook that itself edits files can trigger repeatedly; scope matchers narrowly.
- [uncertain] The official 0.x reference page shows a 'Current format (1.0)' example that still uses when/then, contradicting the 1.0 hooks page; follow the main hooks page.
- [uncertain] Hooks are changing quickly: new triggers landed in November 2026 (PermissionRequest, Pre/Post Compaction), and IDE 1.4.86 fixed hook toggles that failed without an error.
- [uncertain] CLI 2.x hooks embedded in agent configs with camelCase keys are a compatibility input only; the standalone v1 file is the current form.
- Hook files are .json, so creating them is outside this spec-only build (acceptance criteria 2 and 3); the Kiroween section can only describe them.
- A git-ignored .kiro folder, or hooks kept only in ~/.kiro/hooks/, would leave the public repository with no visible hook usage for judges.

*As of: 2026-12-02. Official README opened on this date; kiro.dev content is from search summaries reflecting roughly late November 2026 [uncertain]; HookForge corroboration reflects a 26 November 2026 docs snapshot.*

**Sources**
- [Kiro (official kirodotdev/Kiro repository README)](https://raw.githubusercontent.com/kirodotdev/Kiro/main/README.md) (official-docs) -- "React to agent events with Hooks, add on-demand tools and knowledge through Powers, and connect external systems with MCP."
- [HookForge README (third-party Kiro hook builder, checked against Kiro docs 26 November 2026)](https://raw.githubusercontent.com/KylieWen/hookforge/main/README.md) (repo) -- "All 13 documented canonical IDE 1.x trigger names in the 26 November 2026 snapshot."
- [HookForge example hook file .kiro/hooks/hookforge-safe-test-runner.json (third-party)](https://raw.githubusercontent.com/KylieWen/hookforge/main/.kiro/hooks/hookforge-safe-test-runner.json) (repo) -- ""trigger": "PostFileSave" (as reported by the fetch tool's summary of the file; version "v1", command action, timeout 120, enabled true)"


### Official documentation: Kiro powers
*Find the OFFICIAL documentation for "Kiro powers": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Kiro powers are a Kiro feature, not a versioned library: a power is a directory that bundles a manifest, optional MCP server configuration and steering or skills, which Kiro loads on keyword match. I could not open kiro.dev (the network proxy refused every request), so the only sources I read myself are files in the official kirodotdev/powers GitHub repository and one third-party repository; everything attributed to kiro.dev pages below comes from search-result summaries and is marked [uncertain]. The opened repo files confirm two formats: the original POWER.md front-matter format and a newer plugin.json manifest that points at the Agent Plugins 1.0.0 schema. For this spec-only build, powers matter only to the Kiroween section, as an optional 'which powers did you use' note or a planned 'Harnessify power' wrapping the engine's MCP server. No power files can be added in this build, because acceptance criteria 2 and 3 forbid adding .json files or anything outside Markdown under docs/desktop-app/.

**Key findings**
- Verified (official repo README, opened 2026-12-02): the kirodotdev/powers repository holds a subset of powers; 'Additional powers are published and hosted independently by their respective authors.' It points to kiro.dev/powers for the full registry and kiro.dev/docs/powers/ for documentation.
- Verified (official repo README): the power-builder power is described as 'Create new Kiro powers using the Agent Plugins specification' and 'migrate existing POWER.md-based powers to the agent-plugins standard', so there are two formats, with POWER.md the older one.
- Verified (power-builder/plugin.json in the official repo): the manifest fields are $schema = https://agent-plugins.org/schemas/1.0.0/plugin.schema.json, name, version ('1.0.0'), description, author {name, url}, keywords (array), license ('MIT') and repository.
- Verified (terraform/POWER.md and saas-builder/POWER.md in the official repo): the POWER.md format uses YAML front matter with name, displayName, description, keywords (array) and author, followed by Markdown sections such as Overview, Available Steering Files, Available MCP Servers, Configuration and Troubleshooting.
- Verified (terraform/mcp.json in the official repo): a power's mcp.json has a top-level mcpServers object; each server entry carries command, args, env and disabled (for example command 'docker', args ['run','-i','--rm','hashicorp/terraform-mcp-server']).
- Verified (third-party miroapp/miro-ai docs): install steps in the Kiro IDE are to open the Powers panel, click 'Add power from GitHub', then enter the repository and select the power path; for local development, click 'Add power from Local Path' and select the directory. That guide lists the POWER.md fields name, displayName and description as required and keywords as optional, and remote MCP entries with url, disabled, autoApprove and headers.
- Verified (official repo README): unless a power's own licence says otherwise, Kiro users get a non-exclusive licence to access, download and use powers for personal or commercial purposes. The Databricks power is installed with its own CLI ('databricks aitools install --agents kiro').
- [uncertain] kiro.dev/docs/powers/create/ (search summary only, not opened): plugin.json is the required file; mcp.json and skills/ are optional; Kiro-specific files live in dev.kiro/ at the power root, where dev.kiro/INSTRUCTIONS.md replaces the body of a legacy POWER.md. Kiro reads plugin.json when present and otherwise falls back to POWER.md front matter.
- [uncertain] kiro.dev/docs/powers/installation/ (search summary only): legacy-format powers register their MCP servers in ~/.kiro/settings/mcp.json under a Powers section; Agent Plugins-format powers have their MCP servers managed internally and are not written to that file. A GitHub-installed repo must have a valid manifest at its root; private repos are installed from a cloned local path.
- [uncertain] kiro.dev changelog and blog (search summaries only): powers were introduced in Kiro IDE 0.7 ('Powers, Auto Summarization and Slash Commands'); Kiro IDE 1.0.288 added powers in the Agent Plugin format; the blog 'Kiro powers now support Agent Plugins' says Agent Plugins 1.0.0 is an open, vendor-neutral spec.
- [uncertain] kiro.dev CLI changelog (search summaries only): Kiro CLI gained '/powers install <name|path>' and '/powers uninstall <name>' in local V3 sessions, plus 'kiro-cli powers install' and 'kiro-cli powers uninstall'. The summaries disagree on whether this was 2.25.0 (28 Sep 2026) or 2.29.0 (9 Oct 2026). The V3 docs reportedly say IDE-installed powers are detected by CLI sessions.
- [uncertain] Kiroween 2026 rules (search summary only; kiroween.devpost.com/rules was not reachable): the rules reportedly ask entrants which Kiro powers they used, alongside specs, steering, hooks and MCP. The locked acceptance criteria for this build do not list powers.

**Recommendations**
- Treat powers as optional in the Kiroween section: the locked criteria require specs, steering, hooks, MCP, a public licensed repo, a root .kiro folder and a demo under three minutes. Mention powers only as an extra and mark the statement as unverified against Kiro's own pages.
- If the spec proposes a 'Harnessify power', mark it planned and describe it only in prose: a directory with a manifest plus an mcp.json pointing at the engine's MCP server. Cite an attached document for the MCP server's existence or put it in the engine-gaps list.
- Do not add any power files in this build: plugin.json and mcp.json are .json files, which acceptance criterion 3 forbids, and criterion 2 allows only Markdown under docs/desktop-app/.
- Do not route the desktop app's engine connection through a power or through Kiro. A power is a Kiro-side packaging of MCP and steering, and the build requires no AI coding assistant between app and engine.
- If a power is described for later work, recommend the plugin.json (Agent Plugins 1.0.0) format for new work and note that POWER.md is the older format. Mark the 'recommended' claim as unverified, since the kiro.dev create page could not be opened.
- Do not rely on an installed power to satisfy the root .kiro folder criterion. Powers appear to install at user level [uncertain], so the repo's .kiro folder still needs its own specs, steering and hooks committed and not git-ignored.
- Before the spec is finalised, have a teammate open kiro.dev/docs/powers/, kiro.dev/docs/powers/create/ and kiro.dev/docs/powers/installation/ in a browser to confirm the [uncertain] items. Menu labels and CLI version numbers are the least reliable.

**current version:** Powers have no standalone version number; they ship as a feature of Kiro. The verified format version is Agent Plugins schema 1.0.0 (from the $schema URL in the official power-builder/plugin.json). [uncertain] Host versions from search summaries only: introduced in Kiro IDE 0.7; Agent Plugins format supported from Kiro IDE 1.0.288; Kiro CLI power commands from 2.25.0 or 2.29.0; Kiro CLI v3.0.0 dated 3 Nov 2026 and v3.3.0 dated 12 Nov 2026 per a third-party tracker.

**api surface**
- plugin.json manifest (Agent Plugins 1.0.0): $schema, name, version, description, author {name, url}, keywords [], license, repository. Verified.
- POWER.md (older format) YAML front matter: name, displayName, description, keywords [], author, followed by Markdown guidance sections. Verified.
- mcp.json at the power root: mcpServers.<serverName> with command, args, env, disabled for local servers (verified); url, headers, autoApprove, disabled for remote servers (verified from a third-party guide only).
- Kiro IDE Powers panel: 'Add power from GitHub' and 'Add power from Local Path'. Verified from a third-party guide; labels may have changed.
- [uncertain] dev.kiro/INSTRUCTIONS.md and dev.kiro/ steering files, plus a skills/ directory of Agent Skills, in the Agent Plugins format.
- [uncertain] Kiro CLI: '/powers', '/powers install <name|path>', '/powers uninstall <name>', 'kiro-cli powers install', 'kiro-cli powers uninstall' (V3 sessions).
- [uncertain] ~/.kiro/settings/mcp.json 'Powers' section, where legacy-format powers register their MCP servers.

**pitfalls**
- kiro.dev was unreachable from this research environment, so no official docs page was read directly. The official source cited is the kirodotdev/powers repository; all kiro.dev details need human confirmation.
- Format change within the research window: powers began as POWER.md and now also use plugin.json (Agent Plugins 1.0.0). The official power-builder power is plugin.json-only (its POWER.md path returns 404), while other official powers such as terraform and saas-builder still ship POWER.md. [uncertain] kiro.dev reportedly calls POWER.md 'legacy' but still supported.
- [uncertain] MCP registration differs by format: legacy powers write to ~/.kiro/settings/mcp.json, Agent Plugins powers do not. Guidance that tells users to look in that file will be wrong for newer powers.
- Sources conflict on whether mcp.json is required: the third-party Miro guide lists it as required, while the kiro.dev summary says it is optional [uncertain].
- [uncertain] Powers were IDE-only at first; CLI support arrived in late 2026, and search summaries disagree on the version (2.25.0 versus 2.29.0) and say the '/powers' commands apply to V3 sessions. Do not state a CLI version in the spec without checking.
- [uncertain] Kiro CLI 3.0 reportedly moved hooks to standalone .kiro/hooks/*.json files and changed the hook format. This affects the Kiroween 'hooks' item more than powers, but it would catch out a teammate following older guides.
- Powers install outside the repository [uncertain], so using one leaves no trace in the repo's root .kiro folder; it cannot stand in for committed specs, steering and hooks.
- Adding a real power to this repo would break acceptance criteria 2 and 3 (.json files, files outside docs/desktop-app/). Keep any power idea as prose in the spec.
- Menu labels differ across sources ('Add power from GitHub', 'Add power from Local Path', 'Add Custom Power', 'Import power from a folder'); the last two come from search summaries only [uncertain].

*As of: 2026-12-02. Verified facts are from the kirodotdev/powers repository main branch as read on this date; kiro.dev pages could not be opened, so facts attributed to them are unverified search summaries.*

**Sources**
- [kirodotdev/powers README (official Kiro powers repository)](https://raw.githubusercontent.com/kirodotdev/powers/main/README.md) (official-docs) -- "Additional powers are published and hosted independently by their respective authors."
- [kirodotdev/powers: power-builder/plugin.json (official Agent Plugins-format manifest)](https://raw.githubusercontent.com/kirodotdev/powers/main/power-builder/plugin.json) (repo) -- "Create new Kiro Powers using the Agent Plugins specification, or migrate existing POWER.md-based powers to the agent-plugins standard."
- [kirodotdev/powers: terraform/POWER.md (POWER.md-format example)](https://raw.githubusercontent.com/kirodotdev/powers/main/terraform/POWER.md) (repo) -- "displayName: "Deploy infrastructure with Terraform""
- [kirodotdev/powers: terraform/mcp.json (power MCP configuration example)](https://raw.githubusercontent.com/kirodotdev/powers/main/terraform/mcp.json) (repo) -- ""mcpServers": { "terraform": { "command": "docker""
- [kirodotdev/powers: saas-builder/POWER.md (POWER.md-format example)](https://raw.githubusercontent.com/kirodotdev/powers/main/saas-builder/POWER.md) (repo) -- "displayName: "SaaS Builder""
- [miroapp/miro-ai: Kiro powers overview (third-party)](https://raw.githubusercontent.com/miroapp/miro-ai/main/docs/kiro/overview.md) (repo) -- "Click **Add power from GitHub**"
- [miroapp/miro-ai: Kiro power development guide (third-party)](https://raw.githubusercontent.com/miroapp/miro-ai/main/docs/kiro/power-development.md) (repo) -- "A Kiro power is a directory containing:"


### Official documentation: Kiro pricing page
*Find the OFFICIAL documentation for "Kiro pricing page": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

[uncertain] I could not open any page in this session: every fetch of kiro.dev (and of every other host tried) was refused by the session proxy, so everything below comes from search-engine extracts of the official pages, not from pages I read. Those extracts say the Kiro pricing page (kiro.dev/pricing) is an unversioned web page listing Free (50 credits), Pro $20 (1,000), Pro+ $40 (2,000), Pro Max $100 (5,000) and Power $200 (10,000) per user per month, with prepaid add-on credits at $0.04 each. For this build the page matters in two ways: per-model credit multipliers (Auto is the 1.0x baseline) and the third-party-harness clause, which the extracts place on kiro.dev/faq and kiro.dev/docs/billing/related-questions rather than on the pricing page. Because nothing was read directly, the research stage did NOT confirm the Kiro terms caveat; the spec must keep the attached CLI spec's wording and mark it unverified against Kiro's own pages (criterion 25).

**Key findings**
- [uncertain] Access failure: about 20 fetch attempts were refused by the proxy (kiro.dev pricing, billing, FAQ, the AWS blog, third-party guides, even example.com); web.archive.org is blocked by the tool and one GitHub issue returned HTTP 403. No fact below was read from an opened page.
- [uncertain] Plans per search extracts of kiro.dev/pricing: Free $0 with 50 credits; Pro $20 with 1,000; Pro+ $40 with 2,000; Pro Max $100 with 5,000; Power $200 with 10,000, all per user per month. Enterprise is billed through AWS.
- [uncertain] Add-on credits cost $0.04 each on paid plans; packs run from $5 (125 credits) to $100, with at most 5 packs held at once. They are used only after plan credits run out and expire 12 months after purchase. Free cannot buy them; monthly plan credits do not roll over.
- [uncertain] A Kiro changelog entry dated 1 July 2026 says add-on credits replaced the earlier month-end overage model for individual paid plans. Enterprise plans keep pay-per-use overage.
- [uncertain] A Kiro blog post says that from 1 November 2026 a first upgrade from Free gets the rest of that month free plus 500 trial credits usable for 12 months, and that plan fees and credits are prorated on mid-month upgrades.
- [uncertain] Credit multipliers per extracts of kiro.dev/docs/models/available-models: Auto 1.0x (baseline), Claude Sonnet 5.5 1.3x, Claude Opus 5 2.2x, Claude Opus 5.5 2.0x. The docs reportedly warn that models with the same multiplier do not necessarily use the same credits per task.
- [uncertain] Harness clause as returned by search for kiro.dev/faq and kiro.dev/docs/billing/related-questions: "Use through third-party automation harnesses (such as OpenClaw) that route requests outside of Kiro's native interfaces is not permitted." This is a search extract, not a verified quote.
- [uncertain] Permitted surfaces per the same extracts: Kiro IDE, Kiro CLI, Kiro Web, Kiro for iOS and Android apps, Kiro Crew, ACP-compatible IDEs, and automation in software development (for example reviews during CI/CD). No extract defined "native interfaces", so it is unclear whether a harness that spawns the real Kiro CLI is covered by the ban.
- [uncertain] Kiro CLI: `/usage` shows usage and remaining credits, adds credits used in the session from CLI 3.1.0, and prints the full breakdown in non-interactive runs. Headless use is `KIRO_API_KEY` with `kiro-cli chat --no-interactive "prompt"`; a browser login from `kiro-cli login` takes precedence over the key.
- [uncertain] An aws-samples setup note tied to kiro-cli 2.18.1 says `kiro-cli chat --list-models --format json` (login required) returns the managed models with a per-model `rate_multiplier`, and `--model <MODEL>` selects one. I found no official kiro.dev reference for these flags.

**Recommendations**
- Keep the Kiro terms caveat exactly as worded in the attached CLI spec and mark it "unverified against Kiro's own pages"; this research did not confirm it by direct read.
- Have a person open kiro.dev/faq and kiro.dev/docs/billing/related-questions before the spec is treated as final, and record the date read; only then drop the unverified marking.
- Do not put Kiro prices, credit allowances or multipliers into the spec as fixed facts. If mentioned at all, label them "as reported December 2026, unverified" and link to kiro.dev/pricing.
- State that credit multipliers and model flags shown in the app come from the harnessify engine's own output as the attached documents describe it. Do not describe any Kiro CLI flag (`--list-models`, `rate_multiplier`, `/usage`) as something the engine uses unless an attached document says so; otherwise put it in the engine-gaps list.
- Keep Kiro as an opt-in provider in the providers and models section, with the terms caveat shown next to the opt-in control and the user's explicit acknowledgement required.
- Do not claim that Harnessify's use of Kiro CLI is permitted or prohibited by Kiro's terms. Present it as an open question the user must check against Kiro's current pages.
- For token and credit usage in live progress, cite the attached engine document for the data source; do not promise a live Kiro credit balance unless an attached document says the engine exposes one.

**current version:** [uncertain] Not versioned: kiro.dev/pricing is a live web page. Latest dated changes found in search extracts are the 1 July 2026 switch to add-on credits and the 1 November 2026 free-trial change; neither was confirmed by opening the page.

**api surface**
- [uncertain] None from the pricing page itself: it is a reference web page with no install step and no API. The build only links to https://kiro.dev/pricing/ and to the terms pages https://kiro.dev/faq/ and https://kiro.dev/docs/billing/related-questions/.
- [uncertain] Kiro CLI `/usage` reports credits used and remaining. Describe it in the spec only if an attached engine document says harnessify reads it.
- [uncertain] `kiro-cli chat --list-models --format json` reportedly returns a per-model `rate_multiplier`, and `--model <MODEL>` selects a model. This is third-party sourced and tied to kiro-cli 2.18.1; treat it as an engine-gap candidate, not an engine fact.
- [uncertain] Headless sign-in: `KIRO_API_KEY` with `kiro-cli chat --no-interactive`. It is relevant to sign-in checks only if the attached documents describe it.

**pitfalls**
- [uncertain] The research could not open kiro.dev at all, so the Kiro terms caveat remains unconfirmed; treating search extracts as confirmation would breach criterion 25.
- [uncertain] Billing model changed on 1 July 2026: month-end overage for individual plans was replaced by prepaid add-on credits. Older official pages still describe overage, so the pages disagree with each other.
- [uncertain] The billing docs' tier table reportedly omits Pro Max while the pricing page lists it. The plan line-up has changed several times since August 2025.
- [uncertain] Multipliers change with model releases (Opus 5 at 2.2x, Opus 5.5 at 2.0x), and the same multiplier does not mean the same credits per task; a hardcoded table in the spec would go stale.
- [uncertain] "Native interfaces" is not defined in any extract found, so whether a harness that drives the real Kiro CLI falls under the ban is unclear. A related GitHub issue reportedly says the official answer "seems to be no" for third-party harness use, with no enforcement seen.
- [uncertain] API-key headless sign-in is reportedly limited to Pro, Pro+ and Power subscribers per the CLI 2.0 changelog, and a browser login overrides the key; a sign-in check may therefore read differently per plan.
- [uncertain] One older Kiro CLI page reportedly describes `/usage` as showing context-window usage rather than credits, so its output differs by CLI version.

*As of: 2 December 2026, from search-engine extracts only [uncertain]; no page was opened, so page dates are unconfirmed.*

**Sources**
- [Pricing - Kiro](https://kiro.dev/pricing/) (official-docs) -- "[uncertain] NOT OPENED (proxy refused the fetch). Search extract, not a verified quote: Pro, Pro+, Pro Max and Power at $20, $40, $100 and $200 per user per month with 1,000, 2,000, 5,000 and 10,000 credits; add-on credits $0.04 each."
- [Related questions - Billing - Docs - Kiro](https://kiro.dev/docs/billing/related-questions/) (official-docs) -- "[uncertain] NOT OPENED. Search extract: "Use through third-party automation harnesses (such as OpenClaw) that route requests outside of Kiro's native interfaces is not permitted.""
- [FAQs - Kiro](https://kiro.dev/faq/) (official-docs) -- "[uncertain] NOT OPENED. Search extract: subscriptions can be used with Kiro IDE, Kiro CLI, Kiro Web, Kiro for iOS and Android apps, Kiro Crew, ACP compatible IDEs, and automation in software development (ex: reviews during CI/CD)."
- [Purchasing add-on credits - Billing - Docs - Kiro](https://kiro.dev/docs/billing/add-on-credits/) (official-docs) -- "[uncertain] NOT OPENED. Search extract: minimum purchase $5 (125 credits), maximum $100 per pack, up to 5 packs; unused add-on credits expire 12 months after purchase."
- [Add-on credits for individual plans (Kiro changelog)](https://kiro.dev/changelog/general/add-on-credits/) (official-docs) -- "[uncertain] NOT OPENED. Search extract: "Add-on credits replace the previous overage model with a prepaid approach that gives you full control over spending.""
- [Kiro's new free trial gives you 500 extra credits - Kiro](https://kiro.dev/blog/kiros-new-free-trial-gives-you-500-extra-credits/) (official-docs) -- "[uncertain] NOT OPENED. Search extract: "starting on November 1, we're changing how the Kiro free trial works. If you upgrade to Pro for the first time, the rest of that month is on us.""
- [Available models - Models - Docs - Kiro](https://kiro.dev/docs/models/available-models/) (official-docs) -- "[uncertain] NOT OPENED. Search extract: "Cost is relative to Auto (1.0x baseline)"; Claude Sonnet 5.5 has a 1.3x Kiro credit multiplier."
- [Slash commands - Commands and Reference - Docs - Kiro](https://kiro.dev/docs/reference/slash-commands/) (official-docs) -- "[uncertain] NOT OPENED. Search extract: in non-interactive runs, /usage prints the full usage breakdown instead of a one-line summary."
- [Authentication - Get Started - Docs - Kiro](https://kiro.dev/docs/getting-started/authentication/) (official-docs) -- "[uncertain] NOT OPENED. Search extract: set KIRO_API_KEY and run kiro-cli chat --no-interactive "your prompt here"; the browser session from kiro-cli login takes precedence."
- [aws-samples/sample-agentic-coding-harness-benchmarks: docs/kiro-cli-setup.md](https://github.com/aws-samples/sample-agentic-coding-harness-benchmarks/blob/main/docs/kiro-cli-setup.md) (repo) -- "[uncertain] NOT OPENED. Search extract: kiro-cli chat --list-models --format json (requires login) returns the managed models and a per-model rate_multiplier; tied to kiro-cli 2.18.1."


### Official documentation: Claude Code
*Find the OFFICIAL documentation for "Claude Code": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Claude Code's official documentation is at code.claude.com/docs. On 2026-12-02 the npm dist-tags showed 2.1.331 on the stable channel and 2.1.334 on latest. It installs as a native binary (PowerShell, CMD or curl installer, WinGet, Homebrew, apt/dnf/apk, or the npm package, which now only delivers the same native binary), and runs natively on Windows 10 1809+ without admin rights. For this build, Claude Code is one of five providers behind the harnessify engine, so the app does not call it directly; the relevant surface is `claude --version`, `claude doctor`, `claude auth status` (JSON, exit code 0 or 1), model aliases and full model names, and non-interactive `claude -p` with `--output-format json|stream-json`. The main pitfalls are a fast release cadence with version-gated behaviour, permission and `--bare` default changes for `-p`, and Anthropic's rule that third-party apps must not offer claude.ai login or handle subscription credentials.

**Key findings**
- Versions as of 2026-12-02: npm dist-tags for @anthropic-ai/claude-code are stable 2.1.331, latest 2.1.334, next 2.1.334; the top entry of the GitHub CHANGELOG.md is also 2.1.334.
- Release channels: `autoUpdatesChannel` is `latest` (default) or `stable`; stable is 'typically about one week old, skipping releases with major regressions'. `minimumVersion` pins a floor, `DISABLE_AUTOUPDATER=1` stops background updates, and `DISABLE_UPDATES` blocks all update paths.
- System requirements: macOS 13.0+, Windows 10 1809+ or Windows Server 2019+, Ubuntu 20.04+, Debian 10+, Alpine 3.19+; 4 GB+ RAM; x64 or ARM64; internet connection required.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Only native installs auto-update in the background. WinGet, Homebrew, apt, dnf and apk installs do not auto-update by default; Homebrew and WinGet can opt in with `CLAUDE_CODE_PACKAGE_MANAGER_AUTO_UPDATE=1`.
- The npm package requires Node.js 22 or later to install, but 'installs the same native binary as the standalone installer' and 'the installed `claude` binary does not itself invoke Node'.
- Native Windows needs no admin rights and Git for Windows is optional (without it Claude Code uses the PowerShell tool instead of Bash). Sandboxing is not supported on native Windows or WSL 1, only on WSL 2. The uninstall instructions show the native binary at %USERPROFILE%\.local\bin\claude.exe.
- `claude --version` prints a string such as `2.1.211 (Claude Code)`. `claude doctor` 'prints read-only installation and settings diagnostics without starting a session, including install health, settings-file validation errors, and any warnings with suggested fixes'.
- `claude auth status` shows authentication status as JSON (`--text` for human-readable) and exits 0 if logged in, 1 if not. Its `authMethod` is one of none, claude.ai, oauth_token, api_key, api_key_helper or third_party; `configDirectory` needs v2.1.268+ and `loginExpiresAt` needs v2.1.318+.
- Accounts: Claude Code requires a Pro, Max, Ultra, Team, Enterprise or Console account (the free claude.ai plan has no access), or a third-party provider (Amazon Bedrock, Google Cloud's Agent Platform, Microsoft Foundry).
- Credential storage: macOS Keychain; Linux ~/.claude/.credentials.json (mode 0600); Windows %USERPROFILE%\.claude\.credentials.json. `CLAUDE_CONFIG_DIR` relocates it.
- Authentication precedence: cloud provider variables, then ANTHROPIC_AUTH_TOKEN, ANTHROPIC_API_KEY (always used in `-p` when present), apiKeyHelper, CLAUDE_CODE_OAUTH_TOKEN (one-year token from `claude setup-token`), Anthropic profiles, and last the subscription OAuth login from /login.
- Non-interactive use: `claude -p "query"` with `--output-format text|json|stream-json`. The JSON output carries `result`, `session_id`, `total_cost_usd` and a per-model cost breakdown (client-side estimates). Exit code is 0 on success and non-zero on failure.
- Streaming: stream-json is newline-delimited JSON; token streaming needs `--verbose --include-partial-messages`. `system/init` is normally the first event (model, tools, mcp_servers, plugins, capabilities); `system/api_retry` events carry attempt, max_retries, retry_delay_ms, error_status and an error category.
- Sessions and limits: `--continue`, `--resume <id|name|path to .jsonl>`, `--session-id <UUID>`, `--fork-session`, `--no-session-persistence`, `--max-turns`, `--max-budget-usd`, `--fallback-model`.
- Cancel: SIGTERM makes `claude -p` exit with code 143, leaving the in-progress turn unfinished with no result recorded; SIGINT ends the turn instead. `CLAUDE_CODE_RESUME_INTERRUPTED_TURN=1` makes resume continue the interrupted turn.
- Models: aliases are default, best, opus (Opus 5.5), sonnet (Sonnet 5.5), haiku (Haiku 5.5), fable (Fable 5.2), opusplan, and `[1m]` variants; they resolve differently per provider and change over time. Set with `--model`, ANTHROPIC_MODEL or the `model` setting. Effort levels are low, medium, high, xhigh and max. Some models need a minimum version (Sonnet 5.5 needs v2.1.284+, Opus 5.5 needs v2.1.280+).
- Terms: 'Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users', and developers may not collect, store or intermediate Claude.ai credentials. An end user signing in to the unmodified Claude Code binary with their own subscription is not prevented.
- Branding: you may say in plain text that a product runs Claude Code, but may not use the Claude Code or Anthropic names or logos in your product name or logo, or in a way that suggests endorsement.

**Recommendations**
- Treat this as background for the providers and models section only. The spec must not claim the harnessify engine runs any specific `claude` command or flag unless an attached document says so; anything else goes in the engine-gaps list.
- For the doctor and sign-in checks, have the app show what the engine reports. Where the attached documents do not expose Claude Code's version, auth method or login expiry, list that as an engine gap; the upstream primitives that could fill it are `claude --version`, `claude doctor` and `claude auth status`.
- Never build a claude.ai login flow, token field or credential store for Claude Code in the app. Sign-in guidance should tell the user to run `claude auth login` (or `claude` then /login) in their own terminal, which also satisfies the 'config editor never shows secrets' rule.
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- Show model identifiers exactly as the engine reports them and note that aliases such as `opus` and `sonnet` drift over time and per provider. Recommend full model names (for example `claude-opus-5-5`) for reproducible seat assignments, and surface a 'model requires newer Claude Code' hint when relevant.
- Record the Claude Code version with each run, and prefer feature detection (the `capabilities` array in `system/init`) over version-string comparison, because flags and event fields are version-gated across 2.1.x.
- Recommend the native installer or WinGet on Windows in onboarding text, and state that WinGet installs do not auto-update. Do not bundle or modify the Claude Code binary in the app installer; the documented terms cover running it as published, with each end user authenticating with their own credentials.
- Treat all Claude Code output that reaches the app (result text, stream-json content, tool results, stderr warnings) as untrusted text and route it through the spec's safe-rendering rules.
- In the telemetry section, note that Claude Code has its own separate telemetry and update behaviour that the app does not control; describe the app's telemetry as off by default without implying it governs provider CLIs.
- Refer to it in plain text as 'Claude Code'; avoid Anthropic or Claude Code logos, and avoid any wording that suggests endorsement.

**current version:** 2.1.331 on the stable channel; 2.1.334 on the latest channel (npm dist-tags and GitHub changelog, read 2026-12-02)

**api surface**
- claude --version (prints e.g. `2.1.211 (Claude Code)`)
- claude doctor (read-only installation and settings diagnostics; also reports auto-update state)
- claude auth status [--text] (JSON by default; exit 0 if logged in, 1 if not; fields authMethod, configDirectory, loginExpiresAt)
- claude auth login / claude auth logout / claude setup-token (run by the user in their own terminal, never proxied by the app)
- claude update / claude install [version|stable|latest]
- claude -p "<prompt>" --output-format text|json|stream-json [--verbose --include-partial-messages]
- JSON result fields: result, session_id, total_cost_usd, per-model usage, structured_output (with --json-schema), permission_denials
- stream-json events: system/init, system/api_retry, assistant and user messages with parent_tool_use_id, stream_event, result, keep_alive lines, permission_denied
- --model <alias|full name>, --effort, --fallback-model
- --permission-mode default|manual|acceptEdits|plan|auto|dontAsk|bypassPermissions; --allowedTools; --disallowedTools; --tools; --permission-prompts none
- --continue, --resume <id|name|path>, --session-id <uuid>, --fork-session, --no-session-persistence
- --max-turns, --max-budget-usd, --bare, --settings, --setting-sources, --mcp-config, --strict-mcp-config, --append-system-prompt
- Environment variables: ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, CLAUDE_CODE_OAUTH_TOKEN, ANTHROPIC_MODEL, CLAUDE_CONFIG_DIR, DISABLE_AUTOUPDATER, DISABLE_UPDATES, CLAUDE_CODE_GIT_BASH_PATH
- Settings keys: autoUpdatesChannel, minimumVersion, model, env (in ~/.claude/settings.json or .claude/settings.json)
- Signals: SIGINT ends the current turn; SIGTERM exits with code 143 and leaves the turn unfinished

**pitfalls**
- Release cadence is very fast (patch numbers above 330 in the 2.1 line) and many behaviours are version-gated, so parsers and spec text written against one version go stale quickly.
- `-p` permission default changed: 'With Claude Code v2.1.302 or later, `claude -p` runs start in Manual mode when nothing sets a permission mode', and calls needing approval are denied unless allowed by rule, hook or prompt tool.
- `--bare` 'will become the default for `-p` in a future release'. Bare mode skips hooks, skills, plugins, MCP servers, auto memory and CLAUDE.md, and never reads OAuth credentials, the keychain or CLAUDE_CODE_OAUTH_TOKEN, so subscription logins stop working under it.
- Without `--bare`, a `-p` session runs the project's `.claude/settings.json` hooks and connects `.mcp.json` servers even in a never-trusted folder, with no trust dialog.
- v2.1.333 changed argument handling: `--allowedTools` and `--tools` now stop the launch on some lists passed as several values; pass one comma-separated value.
- stream-json can emit more than one `result` message (background work or task notifications can start another turn), and since v2.1.333 it emits `keep_alive` lines; consumers must find results by `type` and ignore unknown lines.
- If ANTHROPIC_API_KEY is set, `-p` always uses it in preference to the subscription login, which can silently change billing or fail if the key's organisation is disabled.
- Stored claude.ai logins expire and use does not extend them; unattended runs fail with 'Login expired' unless renewed. `loginExpiresAt` is only in `claude auth status` from v2.1.318.
- Model aliases move: `sonnet`, `opus` and `default` resolve differently per provider and over time (v2.1.332 changed `sonnet` on Bedrock Mantle and marked Sonnet 4, Opus 4 and Opus 4.1 as retired on Foundry).
- The npm package name `@anthropic-ai/claude-code` is now only the CLI installer; the programmatic SDK moved to `@anthropic-ai/claude-agent-sdk` (Python `claude-agent-sdk`), and from v0.1.0 the SDK no longer uses Claude Code's system prompt by default.
- `npm update -g` may not move to the newest release, and `sudo npm install -g` breaks self-update; the docs single out npm 12 for a separate fix path.
- WinGet upgrades may fail while Claude Code is running because Windows locks the executable, and package managers can lag behind update notifications.
- Sandboxing is not supported on native Windows; without Git for Windows the Bash tool is unavailable and PowerShell is used, so tool behaviour differs between Windows machines.
- Piped stdin is capped at 10 MB, and a slow stdout reader is given only 30 seconds to drain before exit.
- The legal terms forbid third-party apps from offering claude.ai login, storing or intermediating Claude.ai credentials, modifying the binary, or using Claude Code or Anthropic names and logos in product branding.
- [uncertain] Whether `claude doctor` offers machine-readable (JSON) output or stable exit codes: the pages read describe only printed diagnostics, and the doctor row of the CLI reference was not read in full.

*As of: 2026-12-02 (Claude Code stable 2.1.331 / latest 2.1.334; documentation pages read on this date)*

**Sources**
- [Advanced setup - Claude Code Docs](https://code.claude.com/docs/en/setup) (official-docs) -- "`"stable"`: use a version that is typically about one week old, skipping releases with major regressions"
- [CLI reference - Claude Code Docs](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "`claude auth status` | Show authentication status as JSON. Use `--text` for human-readable output. Exits with code 0 if logged in, 1 if not."
- [Run Claude Code programmatically - Claude Code Docs](https://code.claude.com/docs/en/headless) (official-docs) -- "`--bare` is the recommended mode for scripted and SDK calls that don't need hooks, and will become the default for `-p` in a future release."
- [Authentication - Claude Code Docs](https://code.claude.com/docs/en/authentication) (official-docs) -- "On Windows, credentials are stored in `%USERPROFILE%\.claude\.credentials.json` and inherit the access controls of your user profile directory"
- [Legal and compliance - Claude Code Docs](https://code.claude.com/docs/en/legal-and-compliance) (official-docs) -- "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users."
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config) (official-docs) -- "Aliases point to the recommended version for your provider and update as new models ship. To pin a version, use a full model name"
- [Migrate to Claude Agent SDK - Claude Code Docs](https://code.claude.com/docs/en/agent-sdk/migration-guide) (official-docs) -- "The Claude Code SDK has been renamed to the **Claude Agent SDK** and its documentation has been reorganized."
- [anthropics/claude-code CHANGELOG.md](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md) (repo) -- "2.1.334 (topmost entry); 2.1.333: `--allowedTools` and `--tools` now stop the launch on some lists given as several values"
- [npm registry dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.331","latest":"2.1.334","next":"2.1.334"}"


### Official documentation: Codex CLI
*Find the OFFICIAL documentation for "Codex CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Codex CLI is OpenAI's open-source (Apache-2.0) terminal coding agent; the npm registry reports 0.173.0 as the latest stable version on 2 December 2026. It installs with `npm install -g @openai/codex`, `brew install --cask codex`, or OpenAI's install scripts, including a PowerShell installer for Windows. The surface relevant to this build is `codex exec --json` (JSONL events on stdout) plus `codex login status` and `codex doctor` for the providers screen. The official docs site developers.openai.com/codex could not be opened from this environment, so findings come from OpenAI's own repository (README, docs/ and CLI source on the main branch) and the npm registry. The desktop app should not call Codex itself: the Harnessify engine drives it, and the spec should cite only the attached documents for how.

**Key findings**
- npm registry `latest` for @openai/codex is 0.173.0; the package declares engines node >=16 and bin `codex` -> `bin/codex.js`.
- npm dist-tags show an alpha channel at 0.175.0-alpha.4 and per-platform builds for linux-x64, linux-arm64, darwin-x64, darwin-arm64, win32-x64 and win32-arm64.
- Release date of 0.173.0 is reported as 2026-12-02T02:16:28Z, previous stable 0.172.0, by third-party trackers seen only in search results [uncertain].
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Sign-in per README: ChatGPT account is recommended (Plus, Pro, Business, Edu or Enterprise plans); API key is also supported with extra setup.
- `codex exec` (alias `e`) runs Codex non-interactively; `--json` (alias `--experimental-json`) prints events to stdout as JSONL.
- JSONL event types in source: thread.started, turn.started, turn.completed, turn.failed, item.started, item.updated, item.completed, error.
- Item types in source: agent_message, reasoning, command_execution, file_change, mcp_tool_call, collab_tool_call, web_search, todo_list, error.
- Usage fields in source: input_tokens, cached_input_tokens, cache_write_input_tokens, output_tokens, reasoning_output_tokens; no credit or cost field is among them.
- Other `codex exec` flags in source: `--output-last-message`/`-o FILE`, `--output-schema FILE`, `--skip-git-repo-check`, `--ephemeral`, `--ignore-user-config`, `--strict-config`, `--color`, and subcommands `resume [SESSION_ID] [--last] [--all]`, `fork`, `review`.
- [removed by OSA: this line looked like an instruction aimed at an AI (governance)]
- In exec mode, stdout carries only the final message (or only JSONL with `--json`); everything else goes to stderr.
- Exec exits with code 1 when a turn fails or is interrupted, and when run outside a Git repository without `--skip-git-repo-check` (message: "Not inside a trusted directory and --skip-git-repo-check was not specified.").
- Exec cannot answer approval prompts: source rejects them with "command execution approval is not supported in exec mode".
- Top-level commands in source include `login` (with `status`, `--with-api-key` reading from stdin, `--device-auth`, `--with-access-token`), `logout`, `doctor` ("Diagnose local Codex installation, config, auth, and runtime health."), `mcp`, `plugin`, `features`, `update`, `sandbox`, `resume`, `fork`; `app-server`, `remote-control` and `exec-server` are marked experimental.
- The repo's docs/exec.md, docs/authentication.md and docs/config.md are now stubs that point to developers.openai.com/codex/noninteractive, /codex/auth, /codex/config-basic, /codex/config-advanced and /codex/config-reference.
- docs/install.md lists system requirements: macOS 12+, Ubuntu 20.04+/Debian 10+, or Windows 11 via WSL2; Git 2.23+ optional; 4 GB RAM minimum, 8 GB recommended.
- OpenAI's Windows docs are reported to describe native Windows sandbox modes `elevated` (preferred) and `unelevated` (fallback), a Windows 10 version 1809 minimum, and WSL2 as a third route; seen only in search results [uncertain].

**Recommendations**
- In the providers and models section, describe Codex only through what the attached Harnessify documents say the engine does (doctor, sign-in checks, model lists); put anything else in the engine-gaps list.
- Do not have the desktop app spawn `codex` directly; the locked build has one primary path from app to the Harnessify engine with no AI coding assistant in between.
- If the spec gives install help for Codex, list the npm command and the PowerShell installer for Windows, and link to developers.openai.com/codex rather than restating details that change every few days.
- Record the Codex version the engine was tested against and show the detected version in the doctor view, because stable releases ship roughly weekly and alphas more often.
- Treat token usage from Codex as token counts only; do not promise credit or cost figures from Codex events unless an attached document says the engine supplies them.
- Avoid any spec wording that depends on experimental Codex surfaces (`app-server`, `remote-control`, `exec-server`) or on a `codex mcp-server` command.
- Before the spec is finalised, have a teammate open developers.openai.com/codex/noninteractive, /codex/windows and /codex/changelog in a browser to confirm the items flagged as uncertain here.
- Note in the Windows-first reasoning that Codex's Windows story has changed recently and that the repo's own install page still says WSL2, so the providers screen should surface the engine's doctor result rather than assume Codex works natively.

**current version:** 0.173.0 (npm `latest` dist-tag for @openai/codex, read 2026-12-02; alpha channel at 0.175.0-alpha.4). Release date reported as 2026-12-02 by third-party trackers [uncertain].

**api surface**
- Install: `npm install -g @openai/codex` (Node >=16 for the launcher), `brew install --cask codex`, or the install.sh / install.ps1 scripts
- `codex --version` for the version shown in a doctor view
- `codex login status` for sign-in checks; `codex login --with-api-key` (key read from stdin); `codex login --device-auth`; `codex logout`
- `codex doctor` for Codex's own install, config, auth and runtime health check
- `codex exec --json [PROMPT]` with JSONL events thread.started, turn.started, turn.completed, turn.failed, item.started, item.updated, item.completed, error
- `codex exec` options: `-m/--model`, `-s/--sandbox read-only|workspace-write|danger-full-access`, `-C/--cd DIR`, `--add-dir DIR`, `--skip-git-repo-check`, `--ephemeral`, `-o/--output-last-message FILE`, `--output-schema FILE`, `-p/--profile`
- `codex exec resume [SESSION_ID] --last` to continue a session
- Usage object on events: input_tokens, cached_input_tokens, cache_write_input_tokens, output_tokens, reasoning_output_tokens
- Config at `$CODEX_HOME/config.toml` (default location ~/.codex per official docs not opened here [uncertain])
- Which of these the Harnessify engine actually calls is not established by this research; the spec must take that from the attached documents [uncertain]

**pitfalls**
- The official docs host developers.openai.com (and the GitHub releases page) could not be opened from this environment; flags and events here come from source on the main branch, which may be ahead of the 0.173.0 release.
- Release cadence is very high (0.173.0 stable with 0.175.0 alphas already published), so any pinned flag or event name can go stale within weeks.
- `--full-auto` is not defined in the exec, shared-options or TUI flag files on main; it appears to have been removed, so scripts using it may fail [uncertain].
- `--json` still carries the alias `--experimental-json`, and item types have grown (collab_tool_call, todo_list); parsers must ignore unknown event and item types rather than fail.
- Third-party mirrors show a different event schema (`turn/started` method style) from the dotted names in OpenAI's source; do not copy event names from mirrors.
- Exec exits 1 outside a Git repository unless `--skip-git-repo-check` is passed, and exits 1 on a failed or interrupted turn.
- Exec mode cannot answer approval prompts; a run whose config requires approval fails rather than waits.
- Windows guidance is inconsistent: README ships a PowerShell installer and npm has win32-x64/arm64 builds, but docs/install.md still says Windows 11 via WSL2; native sandbox modes and the Windows 10 1809 minimum are from search results only [uncertain].
- WSL1 is reported as unsupported since Codex 0.115 because the Linux sandbox moved to bubblewrap [uncertain].
- `codex login --api-key` is deprecated and hidden; the key must be piped on stdin with `--with-api-key`.
- `--profile` now layers `$CODEX_HOME/<name>.config.toml` on the base config; older `[profiles.<name>]` tables in config.toml may no longer behave the same [uncertain].
- Top-level `codex marketplace` no longer parses; marketplace commands live under `codex plugin marketplace`.
- No `mcp-server` command appeared in the top-level subcommand list read from main; do not assume Codex can be run as an MCP server by that name [uncertain].
- The npm package is a Node launcher around a native Rust binary; the original TypeScript CLI was replaced in 2025, so older tutorials and flags from that era do not apply [uncertain].
- Codex usage events report tokens only, with no credit or price figure.

*As of: 2026-12-02 (npm latest 0.173.0; CLI source read from the openai/codex main branch, which may be ahead of 0.173.0)*

**Sources**
- [openai/codex README.md (official repository)](https://raw.githubusercontent.com/openai/codex/main/README.md) (official-docs) -- "We recommend signing into your ChatGPT account to use Codex as part of your Plus, Pro, Business, Edu, or Enterprise plan."
- [openai/codex docs/install.md](https://raw.githubusercontent.com/openai/codex/main/docs/install.md) (official-docs) -- "System requirements: macOS 12+, Ubuntu 20.04+/Debian 10+, or Windows 11 via WSL2; Git 2.23+ optional; 4 GB RAM minimum (8 GB recommended) [paraphrased by fetch tool]"
- [openai/codex docs/exec.md](https://raw.githubusercontent.com/openai/codex/main/docs/exec.md) (official-docs) -- "For information about non-interactive mode, see [this documentation](https://developers.openai.com/codex/noninteractive)."
- [openai/codex docs/authentication.md](https://raw.githubusercontent.com/openai/codex/main/docs/authentication.md) (official-docs) -- "For information about Codex CLI authentication, see this documentation"
- [openai/codex docs/config.md](https://raw.githubusercontent.com/openai/codex/main/docs/config.md) (official-docs) -- "Full configuration reference: https://developers.openai.com/codex/config-reference"
- [npm registry: @openai/codex latest](https://registry.npmjs.org/@openai/codex/latest) (other) -- ""version":"0.173.0" ... "engines":{"node":">=16"} ... "bin":{"codex":"bin/codex.js"}"
- [npm registry: @openai/codex dist-tags](https://registry.npmjs.org/-/package/@openai/codex/dist-tags) (other) -- "latest 0.173.0; alpha 0.175.0-alpha.4; platform builds for linux-x64, linux-arm64, darwin-x64, darwin-arm64, win32-x64, win32-arm64 [summarised by fetch tool]"
- [openai/codex codex-rs/exec/src/cli.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/exec/src/cli.rs) (repo) -- "Print events to stdout as JSONL."
- [openai/codex codex-rs/exec/src/exec_events.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/exec/src/exec_events.rs) (repo) -- ""thread.started", "turn.started", "turn.completed", "turn.failed", "item.started", "item.updated", "item.completed", "error""
- [openai/codex codex-rs/exec/src/lib.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/exec/src/lib.rs) (repo) -- "Not inside a trusted directory and --skip-git-repo-check was not specified."
- [openai/codex codex-rs/cli/src/main.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/cli/src/main.rs) (repo) -- "Diagnose local Codex installation, config, auth, and runtime health."
- [openai/codex codex-rs/utils/cli/src/shared_options.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/utils/cli/src/shared_options.rs) (repo) -- "Select the sandbox policy to use when executing model-generated shell commands."
- [openai/codex codex-rs/utils/cli/src/sandbox_mode_cli_arg.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/utils/cli/src/sandbox_mode_cli_arg.rs) (repo) -- "Standard type to use with the `--sandbox` (`-s`) CLI option."
- [openai/codex codex-rs/tui/src/cli.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/tui/src/cli.rs) (repo) -- "Configure when the model requires human approval before executing a command."
- [openai/codex CHANGELOG.md](https://raw.githubusercontent.com/openai/codex/main/CHANGELOG.md) (repo) -- "Fix missing command lifecycle events when unified exec cannot create a process."


### Official documentation: OpenCode
*Find the OFFICIAL documentation for "OpenCode": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

OpenCode (anomalyco/opencode, MIT) now ships two live lines: V2, npm package `@opencode/cli` at 2.4.3 (changelog date 2026-11-29), and V1, npm package `opencode-ai` at 1.19.6. Both install an `opencode` executable, so the desktop app's doctor and provider screens must report which major version is present rather than assume one. The official site opencode.ai was unreachable from this environment, so every docs fact below was read from the docs' MDX source in the official repository (V2 under `services/site/src/docs/content/`, V1 at tag v1.19.6). The surface relevant to Harnessify's provider and model views is `opencode --version`, `opencode auth list`, `opencode models`, and `opencode run --format json` with `--model`, `--agent`, `--session`/`--continue` and `--auto`. V1 to V2 breaks plugins, the server API and client package, and terminal config, and it moves credentials from `auth.json` into a SQLite database.

**Key findings**
- V2 version: the repository root `package.json` and `packages/cli/package.json` on the `dev` branch both read 2.4.3, and npm `@opencode/cli` has dist-tag `latest` = 2.4.3. The official CHANGELOG dates v2.4.3 as 2026-11-29.
- V1 version: npm `opencode-ai` `latest` is 1.19.6 (MIT, bin `opencode`), with per-platform optional binary packages including `opencode-windows-x64` and `opencode-windows-arm64`. A git tag `v1.19.6` exists and its docs were readable. Its release date was not confirmed.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- V2 on Windows: the V2 intro says "Windows package managers are not supported" and points to standalone Windows CLI zips (ARM64, x64, x64 baseline) or the desktop installers. The repository README separately says Windows is covered by the desktop app and the npm/bun/pnpm/yarn packages. The two statements were not reconciled [uncertain].
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- V1 CLI reference (v1.19.6): `opencode run [message..]` takes `--command`, `--continue/-c`, `--session/-s`, `--fork`, `--share`, `--model/-m` (provider/model), `--agent`, `--file/-f`, `--format` (default or json), `--title`, `--attach`, `--password/-p`, `--username/-u`, `--dir`, `--port`, `--variant`, `--thinking`, `--auto`.
- Other V1 commands: `opencode models [provider]` with `--refresh` and `--verbose`; `opencode auth login|list|logout`; `opencode serve` with `--port`, `--hostname`, `--mdns`, `--mdns-domain`, `--cors`; `opencode session list --format json`; `opencode export [sessionID]`; `opencode stats`; `opencode acp`; `opencode upgrade [target]` with `--method` and `--major`. Global flags are `--version/-v`, `--print-logs`, `--log-level` and `--pure`.
- V2 CLI commands page: `opencode run "<message>"` takes `--model`, `--continue`, `--session <id>`, `--format json` (newline-delimited JSON), `--file <path>`, `--agent`, `--auto` and `--archived`. Server-backed commands take `--standalone` (private server) and `--server <url>`. The page lists flags only through examples and defers to each command's `--help`.
- Other V2 commands: `opencode auth list` (with `--format json`), `auth login <provider> --method key`, `auth logout|switch|export|import`; `opencode models`; `opencode serve` with `--hostname`, `--port`, `--cors`; `opencode service start|restart|status|stop|get|set|unset`; `opencode upgrade [version] --method`; `opencode acp`.
- V2 changelog notes on `run`: v2.2.6 (2026-11-06) added `--archived` and `-w`/`--worktree`, made `run` wait for background jobs, and made SIGTERM exit with code 143.
- V1 server: `opencode serve` defaults to port 4096 and hostname 127.0.0.1, serves an OpenAPI spec at `/doc`, and streams events over SSE at `GET /event` ("First event is `server.connected`, then bus events"). `OPENCODE_SERVER_PASSWORD` enables HTTP basic auth with default username `opencode`. The V1 SDK is `@opencode-ai/sdk` (`createOpencode`, `createOpencodeClient`, `client.event.subscribe()`).
- V2 migration guide lists three breaking changes: V1 plugins do not run in V2; the server API has new contracts and integrations must move to `@opencode/client`; layered `tui.json(c)` files become one global `~/.config/opencode/cli.json`. `OPENCODE_SERVER_USERNAME` is no longer supported, and `OPENCODE_PASSWORD` is the new password variable (`OPENCODE_SERVER_PASSWORD` still works).
- Credential storage differs by major version. V1 stores credentials in `~/.local/share/opencode/auth.json`. V2 stores API keys and OAuth tokens in the server's SQLite database, usually `~/.local/share/opencode/opencode.db` (print it with `opencode debug paths db`), and imports a legacy `auth.json` during migration. Windows-specific paths are not documented on the pages read.
- Config: `opencode.json` or `opencode.jsonc`, globally at `~/.config/opencode/opencode.json` and per project, merged rather than replaced, with schema `https://opencode.ai/config.json`. `{env:VAR}` and `{file:path}` substitutions keep keys out of the file. V2 reads the same locations as V1.
- Permissions (V1 docs): values are `allow`, `ask` and `deny`, and most default to `allow`. `--auto` approves requests that are not explicitly denied, and explicit `deny` rules still apply. The legacy `tools` boolean config has been deprecated since v1.1.1.
- Subscription caveat (V1 providers page): "There are plugins that allow you to use your Claude Pro/Max models with OpenCode. Anthropic explicitly prohibits this." The bundled plugins were removed in 1.3.0. V2 instead offers a "Claude Agent" provider that uses a local Claude Code login (Claude Code 2.1.248 or later).
- OpenCode's own desktop app is Electron (`packages/desktop` is described as the "Electron desktop application" in CONTRIBUTING.md) and ships as .dmg, .exe, .deb, .rpm and AppImage.

**Recommendations**
- In the spec, describe OpenCode only as far as the attached Harnessify documents do. Use this research to word version and sign-in caveats, and put anything the attached documents do not state about how the engine drives OpenCode in the engine-gaps list.
- Have the doctor view show the detected OpenCode version and major line (1.x or 2.x), taken from whatever the engine reports. Call it out as an engine gap if the attached documents do not say the engine reports it.
- Do not have the desktop app call OpenCode directly, since the build allows one path between app and engine. OpenCode sign-in state and model lists should come through harnessify's doctor and model commands.
- If the spec mentions how a user signs in to OpenCode, point to the user running `opencode auth login` (or `/connect` in the TUI) themselves and to `opencode auth list` for checking. The app must not read `auth.json` or `opencode.db`, which hold secrets.
- Avoid depending on the OpenCode HTTP server API, the `@opencode-ai/sdk` package, or plugins in any app design. All three changed incompatibly between V1 and V2, and V2 changelog entries keep altering the public event and SDK surface.
- Treat `opencode run --format json` output as untrusted, schema-unstable text in the safe-rendering section. The official pages read do not document the event fields.
- For the Windows-first requirement, note that V1 docs recommend WSL and that V2 Windows install guidance is inconsistent between the docs intro and the README. The doctor screen should give install guidance per detected platform rather than one fixed command.
- Record the Anthropic subscription prohibition from the V1 docs as an independence or terms note beside OpenCode in the providers section. Keep it separate from the Kiro third-party-harness caveat, which this item did not research.

**current version:** V2: 2.4.3 (npm `@opencode/cli`, dist-tag latest; official CHANGELOG dates it 2026-11-29). V1 line still published: 1.19.6 (npm `opencode-ai`, dist-tag latest; release date not confirmed [uncertain]).

**api surface**
- opencode --version (V1 global flag `--version/-v`; V2 troubleshooting page uses `opencode --version`)
- opencode auth list (V1 alias `ls`; V2 supports `--format json`)
- opencode auth login (V1 flags `--provider/-p`, `--method/-m`; V2 form `opencode auth login <provider> --method key`); interactive terminal required for API-key entry in V2
- opencode auth logout (V2 form `opencode auth logout <provider> <account>`)
- opencode models [provider] (V1 flags `--refresh`, `--verbose`; output as provider/model); V2 `opencode models` with no documented flags
- opencode run "<message>" --format json --model <provider/model> --agent <name> (present in both V1 and V2 docs)
- opencode run --continue / --session <id> (resume a session; both versions)
- opencode run --auto (auto-approve permission requests not explicitly denied; both versions)
- opencode run --file <path> (attach files; both versions)
- opencode run --dir <path> (V1 docs only; not on the V2 commands page)
- opencode run --standalone / --server <url> (V2 only: private server or a named server)
- opencode upgrade [target] --method <curl|npm|pnpm|bun|brew> --major (V1); opencode upgrade [version] --method (V2)
- Config files: `~/.config/opencode/opencode.json(c)`, `<project>/opencode.json(c)`, `<project>/.opencode/`; schema `https://opencode.ai/config.json`; keys `model`, `small_model`, `provider` (V1) or `providers` (V2 custom providers), `permission`, `enabled_providers`, `disabled_providers`
- Environment variables (V1): `OPENCODE_CONFIG`, `OPENCODE_CONFIG_DIR`, `OPENCODE_CONFIG_CONTENT`, `OPENCODE_PERMISSION`, `OPENCODE_DISABLE_AUTOUPDATE`, `OPENCODE_GIT_BASH_PATH` (Git Bash path on Windows)
- Not for this build, reference only: `opencode serve` (V1 default 127.0.0.1:4096, OpenAPI at `/doc`, SSE at `/event`), `@opencode-ai/sdk` (V1), `@opencode/client` (V2), `opencode acp`

**pitfalls**
- Two major lines share one executable name. V1 (`opencode-ai`, 1.19.6) and V2 (`@opencode/cli`, 2.4.3) both install `opencode`, and the V2 guide says to remove a package-managed V1 first because the V2 curl installer replaces the V1 binary. A machine may hold either, so version detection is required.
- Package and install names changed: npm `opencode-ai` became `@opencode/cli`, the install script moved from `opencode.ai/install` to `opencode.ai/v2/install`, and the Homebrew tap formula is now `opencode-v2`. Old install instructions silently install V1.
- V1 plugins do not run in V2 and must be ported to the new plugin API.
- The server API and client package changed in V2: integrations must move from the V1 HTTP API and `@opencode-ai/sdk` to the V2 API and `@opencode/client`. `OPENCODE_SERVER_USERNAME` is no longer supported in V2.
- V2 keeps changing its public surface in minor releases. v2.1.0 (2026-10-20) removed the `session.compacted` event and changed provider fields ("Integrations must adopt the new fields"); v2.2.x changed `@opencode/ai` exports; v2.4.0 (2026-11-23) renamed `experimental_image_generate` to `generate_image` and made some endpoints return partial lists at startup while plugins load.
- Credential location moved from `~/.local/share/opencode/auth.json` (V1) to the SQLite database `opencode.db` (V2). Any tool that checked sign-in by reading `auth.json` breaks on V2; use `opencode auth list` instead.
- V2 routes commands through a shared background service by default (`opencode service ...`), with `--standalone` for a private server. Environment-variable API keys must be set on the server process (`opencode service set env NAME VALUE`), so a key exported only in the calling shell may not be seen.
- V2 does not run language servers: `lsp` config is accepted and preserved but there are no LSP tools or diagnostics.
- Session sharing was removed in V2 (v2.0.30, 2026-10-15), so V1's `--share` flag and `share` config have no V2 equivalent; the OpenCode GitHub Action is no longer published as of v2.2.0 (2026-10-27).
- V2 flag differences on `run`: the V2 commands page does not list `--dir`, `--attach`, `--variant`, `--thinking` or `--title`, and a V2 changelog entry mentions a removed `--port` argument. The V2 page lists flags by example only, so confirm with `opencode run --help` on the installed version.
- The JSON event fields emitted by `opencode run --format json` are not documented on the official pages read, in either version. Parsers must tolerate unknown and changed fields.
- Terminal config moved from layered `tui.json(c)` to one global `~/.config/opencode/cli.json` in V2; earlier, V1 deprecated `theme`, `keybinds` and `tui` keys inside `opencode.json` in favour of `tui.json`.
- V1 deprecated the `tools` boolean config in v1.1.1 in favour of `permission`. Permissions default to `allow` for most tools, so an unconfigured OpenCode edits files and runs commands without asking.
- Anthropic subscription use: V1 docs state Anthropic explicitly prohibits using Claude Pro/Max through OpenCode plugins, and the bundled plugins were removed in 1.3.0.
- Windows: V1 docs recommend WSL over native Windows; the V2 intro says Windows package managers are not supported and points to zip downloads, while the README says npm-family packages cover Windows [uncertain which applies to npm on Windows].
- Secondary articles (search snippets only, not opened) say V2 launched in October 2026 and that `opencode upgrade --major` has existed since v1.19.0 released 11 October [uncertain]. The `--major` flag itself is confirmed in the v1.19.6 CLI docs; the 2.0.0 release date was not found in the changelog portions read [uncertain].
- The rendered site opencode.ai (and v2.opencode.ai) could not be opened from this environment; docs facts come from the MDX source in the official repository, which may be slightly ahead of or behind the published pages.

*As of: 2026-12-02 (V2 2.4.3 per the official CHANGELOG entry dated 2026-11-29; V1 1.19.6 per the npm registry)*

**Sources**
- [OpenCode V2 docs source: Intro (rendered at opencode.ai/docs)](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/index.mdx) (official-docs) -- "Windows package managers are not supported"
- [OpenCode V2 docs source: CLI Commands](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/cli/commands.mdx) (official-docs) -- "`--format json` emits newline-delimited JSON for scripts (paraphrased by the reader tool; flag names exact)"
- [OpenCode V2 docs source: Migrate from V1](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/migrate-v1.mdx) (official-docs) -- "V1 plugin implementations do not run in V2."
- [OpenCode V2 docs source: CLI Providers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/cli/providers.mdx) (official-docs) -- "Saved API keys and OAuth tokens live in the server's SQLite database."
- [OpenCode V2 docs source: Providers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/providers.mdx) (official-docs) -- "Use your Claude plan or another Claude Code login."
- [OpenCode V2 docs source: Troubleshooting](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/troubleshooting.mdx) (official-docs) -- "Do not delete or edit service files or the database while troubleshooting."
- [OpenCode V2 docs navigation (list of docs pages)](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/lib/navigation.ts) (repo) -- "Migrate from V1 | migrate-v1 (navigation entry, as listed by the reader tool)"
- [OpenCode docs layout notes (where V1 and V2 docs live)](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/README.md) (repo) -- "The V2 docs at `/docs` and the V1 docs at `/v1/docs` are part of this app (`src/docs/`, see `src/docs/AGENTS.md`)."
- [OpenCode V1 docs source at tag v1.19.6: CLI](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/cli.mdx) (official-docs) -- "run [message..]: flags --command, --continue/-c, --session/-s, --fork, --share, --model/-m, --agent, --file/-f, --format, ... --auto (flag names exact, descriptions paraphrased)"
- [OpenCode V1 docs source at tag v1.19.6: Intro](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/index.mdx) (official-docs) -- "For the best experience on Windows, we recommend using Windows Subsystem for Linux (WSL)."
- [OpenCode V1 docs source at tag v1.19.6: Server](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/server.mdx) (official-docs) -- "Set `OPENCODE_SERVER_PASSWORD` to protect the server with HTTP basic auth."
- [OpenCode V1 docs source at tag v1.19.6: Config](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/config.mdx) (official-docs) -- "Configuration files are merged together, not replaced."
- [OpenCode V1 docs source at tag v1.19.6: Permissions](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/permissions.mdx) (official-docs) -- "As of `v1.1.1`, the legacy `tools` boolean config is deprecated and has been merged into `permission`."
- [OpenCode V1 docs source at tag v1.19.6: Providers](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/providers.mdx) (official-docs) -- "There are plugins that allow you to use your Claude Pro/Max models with OpenCode. Anthropic explicitly prohibits this."
- [OpenCode V1 docs source at tag v1.19.6: SDK](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/sdk.mdx) (official-docs) -- "starts both a server and a client"
- [OpenCode V1 docs source at tag v1.19.6: Windows (WSL)](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/windows-wsl.mdx) (official-docs) -- "we recommend using Windows Subsystem for Linux (WSL) for the best experience."
- [OpenCode CHANGELOG.md (dev branch)](https://raw.githubusercontent.com/anomalyco/opencode/dev/CHANGELOG.md) (repo) -- "v2.4.3 (2026-11-29); v2.0.30: "Remove the retired session-sharing backend and unavailable `/share` command.""
- [OpenCode README (dev branch)](https://raw.githubusercontent.com/anomalyco/opencode/dev/README.md) (repo) -- "npm i -g @opencode/cli@latest      # or bun/pnpm/yarn"
- [OpenCode CONTRIBUTING.md (dev branch)](https://raw.githubusercontent.com/anomalyco/opencode/dev/CONTRIBUTING.md) (repo) -- "`packages/desktop`: Electron desktop application (as listed by the reader tool)"
- [OpenCode root package.json (dev branch)](https://raw.githubusercontent.com/anomalyco/opencode/dev/package.json) (repo) -- ""version": "2.4.3" ... "packageManager": "bun@1.4.4""
- [OpenCode packages/cli/package.json (dev branch)](https://raw.githubusercontent.com/anomalyco/opencode/dev/packages/cli/package.json) (repo) -- "name @opencode/cli, version 2.4.3, bin: opencode, opencode2"
- [OpenCode packages/cli/src/index.ts (dev branch, registered commands)](https://raw.githubusercontent.com/anomalyco/opencode/dev/packages/cli/src/index.ts) (repo) -- ""upgrade", "uninstall", "acp", "api", "login", "models", "stats", "mini", "run", "pair", "reload", "serve""
- [npm registry: @opencode/cli latest](https://registry.npmjs.org/@opencode/cli/latest) (other) -- "version 2.4.3; repository git+https://github.com/anomalyco/opencode.git; license MIT"
- [npm registry: opencode-ai latest](https://registry.npmjs.org/opencode-ai/latest) (other) -- "version 1.19.6; bin opencode; license MIT"


### Official documentation: Antigravity
*Find the OFFICIAL documentation for "Antigravity": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Antigravity is Google's agent coding product; the part this build touches is the Antigravity CLI, whose binary is `agy`, and the newest version in the official changelog is 1.5.22. It installs through an official script (bash on macOS/Linux, PowerShell or CMD on Windows) and signs in through the system keyring with a Google Sign-In fallback. The relevant surface is headless print mode (`agy -p` with `--output-format json` or `stream-json`), plus `agy models`, `agy usage` and `agy mcp`. The main pitfalls are frequent releases that changed headless defaults, exit codes and permission behaviour. The antigravity.google/docs site refused every connection from this environment, so anything known only from its search snippets, and the separate desktop app version (about 2.37.0), is [uncertain].

**Key findings**
- Official README (google-antigravity/antigravity-cli, main branch, read 2 December 2026): the binary is `agy`; running `agy` with no arguments opens a terminal user interface.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Official README authentication: 'The CLI authenticates via the system keyring, falling back to Google Sign-In if no active session exists.' It opens the default browser locally, prints an authorisation URL over SSH, and `/logout` clears saved credentials. Enterprise access connects a GCP project during onboarding.
- The official CHANGELOG.md runs from 1.0.0 ('Initial release of the Antigravity CLI.') to 1.5.22 at the top of the file. It carries no release dates.
- Headless mode: 1.1.8 added `--output-format` to print mode (`-p` / `--print`), including `stream-json` ('a strongly-typed NDJSON event stream') and `--json-schema`. 1.1.15 added `--input-format stream-json`, which reads newline-delimited JSON prompts from stdin.
- Headless result fields named in the changelog: `status` (1.5.13), `finished_reason` (1.4.11), `denied_actions` (1.1.27), a usage object with token accounting (1.1.8), and an `init` event in `stream-json` (1.1.9).
- Models: 1.0.5 added `--model` and a `models` subcommand to list available models. 1.1.5 added `--effort` and stable model slugs. 1.1.12 added machine-readable output for `models` and `agents` through `--output-format`. 1.3.4 lets `--model` take a base model name without `--effort`.
- Quota: 1.5.22 added `agy usage` 'to check account quota from the command line without starting a conversation'. `-p "/usage"` answers without an agent turn (1.1.11), and piped and `--json` output keep UTC timestamps (1.2.15).
- Sign-in options in the changelog: Google sign-in via the OS keyring; `GEMINI_API_KEY` with `modelProvider: "gemini"` in `settings.json` (1.1.13); Application Default Credentials, Business sign-in and Workforce Identity Federation (1.1.10).
- MCP and editor integration: 1.1.16 added `agy mcp` subcommands (`add`, `remove`, `list`, `enable`, `disable`), with servers stored in `mcp_config.json`. 1.5.0 added `agy acp`, which runs the CLI as an Agent Client Protocol server over stdio.
- Sessions: `--conversation` with aliases `-r` and `--resume` (1.5.16), `--continue` (1.5.9), and `agy conversations list` / `clean` (1.5.19). Conversations are stored in `~/.gemini/antigravity-cli/conversations` by default (1.5.15).
- Config locations named in the changelog: shared `~/.gemini/config/` (including `hooks.json`, `config.json`, `plugins`, `projects/`), CLI-specific `~/.gemini/antigravity-cli/`, and workspace `<workspace>/.agents/hooks.json`.
- Permission modes: `default`, `accept-edits` and `plan` (1.1.0); Auto mode (1.3.5), selectable with `--mode auto`; `--sandbox`; `--dangerously-skip-permissions`.
- Not opened, known from search snippets only [uncertain]: official pages antigravity.google/docs/cli/install, /docs/cli/headless/ and /docs/cli/reference/ exist; install paths are ~/.local/bin/agy and C:\Users\<username>\AppData\Local\agy\bin; `agy --version` verifies the install; a separate Python SDK installs with `pip install google-antigravity`; the desktop app is at about v2.37.0 (30 November 2026); Antigravity CLI replaced Gemini CLI, retired June 2026; the software is proprietary.
- Nothing in the README or changelog mentions per-model credit multipliers for Antigravity. The changelog refers only to 'AI credits', plan quota and an 'Out of credits' status.

**Recommendations**
- Keep the app out of direct contact with `agy`. The locked build has one path from app to engine, so Antigravity facts belong in the providers and models section as provider background, and every statement about what Harnessify does with Antigravity must still cite an attached document.
- Label every Antigravity fact in the spec as 'external, as of Antigravity CLI 1.5.22 (changelog read 2 December 2026)'. The CLI went from 1.0.0 to 1.5.22 in many small releases, so the facts will age quickly.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- If the attached documents show the engine detecting or checking Antigravity, describe the sign-in check in terms of that engine output. If they do not, list an Antigravity sign-in or quota check as an engine gap instead of specifying an `agy` call from the app.
- Treat any Antigravity credit multiplier or model flag shown in the model list as coming from the engine's own data in the attached documents. Antigravity's README and changelog do not confirm such values.
- Record a minimum Antigravity CLI version as an open question for the engine owner. 1.5.20 and 1.5.22 fixed headless exit-code and JSON error reporting that an engine parsing `agy` output would rely on.
- Pass all Antigravity-originated text (model output, error lines such as `AGY_ERROR`, MCP tool output) through the spec's safe-rendering rules as untrusted text.
- Before the spec is final, have a person open antigravity.google/docs/cli/headless/ and /docs/cli/reference/ in a browser to confirm the items marked [uncertain]; this environment could not reach them.

**current version:** Antigravity CLI 1.5.22 (top entry of the official CHANGELOG.md on main, read 2 December 2026; the file gives no release date). The separate Antigravity desktop app is about v2.37.0, dated 30 November 2026 [uncertain], which comes from a search snippet of a third-party tracker and was not opened.

**api surface**
- `agy`: starts the interactive terminal UI (README)
- `agy -p "<prompt>"` / `--print` / `--prompt`: headless single-prompt run (changelog 1.1.8, 1.2.x)
- `--output-format json` or `stream-json`: machine-readable result or NDJSON event stream (changelog 1.1.8)
- `--input-format stream-json`: newline-delimited JSON prompts on stdin (changelog 1.1.15); it requires `--output-format stream-json` [uncertain] (search snippet of the official headless page only)
- `--json-schema <schema or file>`: enforce structured output; stricter validation since 1.2.14
- `--print-timeout`: headless time limit; exit code 3 when it cuts a turn short (changelog 1.5.0)
- `--model <slug>` and `--effort <level>`: model and reasoning effort (changelog 1.0.5, 1.1.5, 1.3.4)
- `--mode <default|accept-edits|plan|auto>`: agent mode, honoured in headless runs since 1.1.12
- `--conversation <id>` / `-r` / `--resume`, and `--continue`: resume a saved conversation (changelog 1.5.16, 1.5.9)
- `--sandbox`, `--dangerously-skip-permissions`, `--settings <file>`, `--agent <name>`: flags named in the changelog
- `agy models` (with `--output-format`) and `agy agents`: list available models and agents (changelog 1.0.5, 1.1.12)
- `agy usage`: account quota without starting a conversation (changelog 1.5.22); also `-p "/usage"`
- `agy mcp add|remove|list|enable|disable`: manage MCP servers stored in `mcp_config.json` (changelog 1.1.16)
- `agy acp`: Agent Client Protocol server over stdio (changelog 1.5.0)
- `agy conversations list|clean`: saved conversations and their disk usage (changelog 1.5.19)
- `agy --help` (changelog 1.5.0) and `agy --version` [uncertain] (search snippet only)
- Sign-in: OS keyring with Google Sign-In fallback, `/logout`, `GEMINI_API_KEY` with `modelProvider: "gemini"` in `settings.json`, or Application Default Credentials
- Config and state: `~/.gemini/config/` (shared `hooks.json`, `config.json`, plugins, `projects/`), `~/.gemini/antigravity-cli/` (cache, conversations), `<workspace>/.agents/hooks.json`
- Headless result fields: `status`, `finished_reason`, `denied_actions`, usage token counts; `init` event in `stream-json`

**pitfalls**
- 1.5.7 changed the default Agent Mode from Default to Auto for sessions with no saved mode, including headless `-p` runs. Unattended behaviour therefore differs across versions unless `--mode` is set explicitly.
- 1.5.2 changed `--dangerously-skip-permissions`: commands on the system command denylist are blocked, and headless `-p` runs with that flag treat terminal commands differently. The fetched quote was truncated, so read the full entry.
- 1.5.20: a headless run with an unknown `--conversation` id now exits non-zero with `conversation "<id>" not found`. Earlier versions silently started a new conversation with exit code 0.
- Exit codes shifted over time: empty-response failures became non-zero in 1.1.1; code 3 arrived for mid-stream model or agent errors with an `AGY_ERROR` line (1.2.10) and for `--print-timeout` expiry (1.5.0); code 2 arrived for certain launch and `-p` conditions (1.5.11, 1.5.12).
- 1.2.6 changed the default headless timeout from 5 minutes to unlimited. Since 1.5.0, `-p` runs without `--print-timeout` wait for background tasks to finish, so a run can hang.
- 1.5.22 fixed print mode with `json` or `stream-json` overwriting terminal run errors, and fixed usage and cost totals missing `run_workflow` child agents. Older versions under-report errors and usage.
- 1.5.14 and 1.5.16 widened Auto mode to read, create or edit files outside the workspace without asking. The fetched quotes were truncated.
- 1.1.28 changed URL fetching from always allowed to ask first. 1.1.3 made headless runs soft-deny tools that need confirmation, printing a notice on stderr.
- Storage and config paths moved between versions: `~/.gemini/antigravity-cli/` versus the shared `~/.gemini/config/` (1.0.8, 1.1.0), and conversations moved to `~/.gemini/antigravity-cli/conversations` in 1.5.15.
- Windows: print-mode output was silently discarded before 1.0.15; BOM-prefixed JSON config files failed to parse before 1.1.23 and 1.2.16; the terminal sandbox does not run on some Windows versions (1.4.1, 1.4.3); Auto mode needs Windows 11 24H2 or later for personal accounts (1.4.4); 1.5.14 fixed a Windows path security issue in workspace permission rules.
- 1.1.0 replaced `/planning` with `/plan` and removed `/fast`. 1.2.2 warns about deprecated `unsandboxed` permission rules.
- The changelog has no dates, so mapping a version to the two-year research window relies on third-party trackers [uncertain]; one search snippet dated 1.5.18 to 26 November 2026.
- Search snippets say Antigravity CLI replaced Gemini CLI (retired June 2026) and that the CLI is proprietary software [uncertain]. Neither claim was opened and read, and the README and changelog do not mention Gemini CLI.
- Name collisions: 'Antigravity' also names the desktop app and IDE (separate version numbers), a Python SDK package `google-antigravity` [uncertain], and Python's unrelated `antigravity` joke module. The spec should say 'Antigravity CLI (`agy`)' each time.

*As of: 2 December 2026; Antigravity CLI 1.5.22 is the top entry of CHANGELOG.md on the main branch of google-antigravity/antigravity-cli*

**Sources**
- [Antigravity CLI README (google-antigravity/antigravity-cli, main branch)](https://raw.githubusercontent.com/google-antigravity/antigravity-cli/main/README.md) (official-docs) -- "The CLI authenticates via the system keyring, falling back to Google Sign-In if no active session exists."
- [Antigravity CLI CHANGELOG.md (google-antigravity/antigravity-cli, main branch)](https://raw.githubusercontent.com/google-antigravity/antigravity-cli/main/CHANGELOG.md) (repo) -- "Added the `agy usage` subcommand to check account quota from the command line without starting a conversation"


### Official documentation: Microsoft WebView2
*Find the OFFICIAL documentation for "Microsoft WebView2": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

WebView2 only matters to this build if the spec picks Tauri, which renders through the system WebView2 Runtime on Windows; the spec should say so in its stack, packaging and auto-update sections. The current stable Runtime is 158.0.4370.33 (21 Nov 2026) and the current Release SDK is 1.0.4370.26 (16 Nov 2026); the Runtime has shipped a new major version every 2 weeks since v152. It is installed either as the shared, self-updating Evergreen Runtime (included in Windows 11, present on most Windows 10 devices, otherwise added by a ~2 MB bootstrapper or an offline installer) or as an app-bundled Fixed Version of over 250 MB that the app must patch itself. The main pitfalls in the last 2 years are the faster cadence, a tightened Fixed Version sandbox/ACL requirement from v159, and Runtime diagnostic data that the app cannot fully switch off. learn.microsoft.com was refused by the proxy, so every Microsoft fact below was read from the Markdown source of those pages in the MicrosoftDocs/edge-developer repository, not from the rendered pages.

**Key findings**
- Stable Runtime versions listed (runtime release-notes index, ms.date 11/21/2026): 158.0.4370.33 (Nov. 21, 2026), 157.0.4341.42 (Nov. 6, 2026), 156.0.4314.42 (Oct. 23, 2026), 155.0.4283.45 (Oct. 12, 2026), 154.0.4258.31 (Sep. 28, 2026), 153.0.4234.32 (Sep. 11, 2026), 152.0.4191.53 (Aug. 28, 2026). Preview Runtime 159.0.4402.13 (Nov. 21, 2026) is for early testing only.
- SDK versions listed (SDK release-notes index, ms.date 11/16/2026): Release SDK 1.0.4370.26 for Runtime 158 (Nov. 16, 2026), which requires WebView2 158.0.4370.26 or later for full API compatibility; Prerelease SDK 1.0.4392-prerelease for Runtime 159 (Nov. 11, 2026). The NuGet package is Microsoft.Web.WebView2. SDKs are released when there are bug fixes, security fixes, new APIs or features, not on a fixed schedule.
- Cadence: the Runtime 150 notes state that from version 152 (Aug. 28, 2026) the Runtime moves to a 2-week release cadence and that 151 is the final 4-week release. The runtime index confirms a 2-week cadence in sync with Microsoft Edge.
- The minimum Runtime version able to load WebView2 is 86.0.616.0, and it changes only when a breaking change occurs in the web platform. Release SDK APIs are stable and forward-compatible; Prerelease/Experimental APIs are not (versioning page, ms.date 04/25/2023, older than the 2-year range).
- Evergreen distribution (distribution page, ms.date 06/27/2024, slightly older than the range): the Runtime updates automatically with no action from the app. It is included in Windows 11, and the vast majority of Windows 10 devices already have it, but a small number do not.
- Evergreen installers: the bootstrapper is about 2 MB and downloads the matching Runtime; the standalone installer is a full offline installer. Silent commands are MicrosoftEdgeWebview2Setup.exe /silent /install and MicrosoftEdgeWebView2RuntimeInstaller{X64/X86/ARM64}.exe /silent /install. Running elevated installs per-machine.
- Runtime detection: read the pv (REG_SZ) value under HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5} and HKEY_CURRENT_USER\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}; it is valid only if greater than 0.0.0.0. Alternatively call GetAvailableCoreWebView2BrowserVersionString, where nullptr means no Runtime.
- Fixed Version distribution: the Runtime is not auto-updated, the binaries are over 250 MB, it cannot be installed by an installer, and it cannot run from a network or UNC path. Only the most-patched builds of the latest and second-latest major releases are downloadable, so teams must archive the versions they need.
- Supported OS (WebView2 overview page, ms.date 06/10/2025): the same Windows versions as Microsoft Edge, namely Windows 10 (1709 and later, including LTSC editions), Windows 11, and Windows Server 2016/2019/2022. WebView2 is Windows-only, so macOS and Linux builds use other system webviews.
- User data folder (ms.date 06/26/2026): the default location is the directory the app .exe runs in. Installers usually put the app in a protected area where the folder cannot be created, so a custom folder next to the app's other data should be set. One folder allows at most one WebView2 session at a time, and uninstall may need to clean it up.
- Security guidance ("Develop secure WebView2 apps", ms.date 07/14/2026): treat all web content as untrusted, validate web messages and host-object parameters, design specific messages instead of generic proxies, and check the origin before ExecuteScript or PostWebMessageAsJson/String. Turn off AreHostObjectsAllowed, IsWebMessageEnabled, IsScriptEnabled and AreDefaultScriptDialogsEnabled when not needed, block navigations in NavigationStarting/FrameNavigationStarting, and host WebView2 in a non-elevated process.
- Local content (ms.date 02/21/2025): NavigateToString has a 2 MB limit, a null origin and no external resources. file:// URLs give each path its own origin and lack secure-context APIs. SetVirtualHostNameToFolderMapping gives an HTTP(S) origin but is slow for media and loads no source maps. WebResourceRequested is the slowest and runs on the UI thread.
- Privacy (data-privacy page, ms.date 06/02/2023, older than the range): WebView2 collects required diagnostic data regardless of settings, and optional data is governed by the Windows Diagnostic data setting, which the developer does not control. SmartScreen is on by default; if it is left on, the app must give users notice that it includes Microsoft Defender SmartScreen and sends user information to Microsoft. Setting IsCustomCrashReportingEnabled to true stops Windows sending crash data to Microsoft.
- Tauri v2 Windows installer docs: bundle.windows.webviewInstallMode.type accepts downloadBootstrapper (default, needs internet, +0 MB), embedBootstrapper (~1.8 MB), offlineInstaller (~127 MB), fixedRuntime (~180 MB, needs a path) and skip (not recommended). bundle.windows.minimumWebview2Version can force a Runtime update at install time.
- Tauri prerequisites page: "Tauri uses Microsoft Edge WebView2 to render content on Windows", and WebView2 is already installed on Windows 10 from version 1803 onward and later versions of Windows.

**Recommendations**
- If the spec picks Tauri, name WebView2 Evergreen as the Windows rendering engine and say plainly that the app does not ship or update the browser engine: Windows updates it every 2 weeks, independently of the app's own auto-update.
- Packaging section: keep Tauri's default webviewInstallMode of downloadBootstrapper (or embedBootstrapper for about 1.8 MB) for the normal installer. Mention offlineInstaller (about 127 MB) as the option for air-gapped users, and do not use skip.
- Avoid Fixed Version unless a hard requirement appears. It adds 180 to 250+ MB, makes the team responsible for security patching on a 2-week cadence, and from v159 needs ACL grants on the runtime folder in installer, updater and repair flows.
- Set bundle.windows.minimumWebview2Version only if the UI depends on a recent web-platform feature; otherwise leave it unset and rely on Evergreen.
- Safe-rendering section: treat engine output (plans, logs, diffs, research text) as untrusted in the webview. Use narrow typed messages between UI and host with validation on both sides and no generic proxy, block unexpected navigations and new windows, and never run WebView2 elevated. Load the UI from the framework's app origin rather than file:// or NavigateToString (2 MB limit, null origin).
- Packaging section: state that the WebView2 user data folder must live in a per-user writable app-data location, not next to the executable under Program Files, and say whether uninstall removes it.
- Telemetry section: say the app's own telemetry is off by default, and disclose separately that the WebView2 Runtime collects Microsoft diagnostic data governed by the Windows Diagnostic data setting, which the app cannot fully disable. Record a decision to either disable SmartScreen reputation checking or include the required user notice.
- Roadmap checks: add a yes/no check that the app starts on a clean Windows 10 machine without WebView2 (the installer adds it), and a check against the Edge Beta/preview Runtime to catch 2-week regressions early.
- Accessibility section: rely on standard HTML/ARIA exposed through WebView2's UI Automation tree and test with Narrator and JAWS or NVDA on each Runtime update, because recent Runtime notes list screen-reader and UIA regressions and fixes. I could not open an official WebView2 accessibility page (404), so treat this guidance as [uncertain].
- If the spec picks Electron instead, WebView2 is not used because Electron bundles its own Chromium [uncertain: no source opened for this in this research]; in that case this item reduces to a short note explaining why WebView2 is irrelevant.

**current version:** WebView2 Runtime 158.0.4370.33 (stable, Nov. 21, 2026); Release SDK 1.0.4370.26 (Nov. 16, 2026, NuGet Microsoft.Web.WebView2). Preview Runtime 159.0.4402.13 and Prerelease SDK 1.0.4392-prerelease are not stable. On the 2-week cadence a stable 159 is due around early December 2026 [uncertain: not yet listed in the release notes I read].

**api surface**
- Tauri config: bundle.windows.webviewInstallMode { type: downloadBootstrapper | embedBootstrapper | offlineInstaller | fixedRuntime (+ path) | skip }
- Tauri config: bundle.windows.minimumWebview2Version (for example "110.0.1531.0")
- Evergreen bootstrapper silent install: MicrosoftEdgeWebview2Setup.exe /silent /install
- Evergreen standalone silent install: MicrosoftEdgeWebView2RuntimeInstaller{X64/X86/ARM64}.exe /silent /install
- Runtime detection: registry value pv (REG_SZ) under ...\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5} in HKLM (WOW6432Node) and HKCU, or GetAvailableCoreWebView2BrowserVersionString
- Environment creation: CreateCoreWebView2EnvironmentWithOptions / CoreWebView2Environment.CreateAsync with userDataFolder and browserExecutableFolder (called by the framework, not written by hand in a Tauri app)
- Host-to-web messaging: CoreWebView2.PostWebMessageAsJson, PostWebMessageAsString, WebMessageReceived (with a Source check); the framework's IPC sits on top of this
- Script injection: AddScriptToExecuteOnDocumentCreatedAsync, ExecuteScriptAsync
- CoreWebView2Settings hardening switches: IsScriptEnabled, IsWebMessageEnabled, AreHostObjectsAllowed, AreDefaultScriptDialogsEnabled
- Navigation control: NavigationStarting, FrameNavigationStarting; also PermissionRequested and DownloadStarting to deny by default
- Local content: SetVirtualHostNameToFolderMapping (with CoreWebView2HostResourceAccessKind) or WebResourceRequested
- Privacy switches: IsCustomCrashReportingEnabled, IsReputationCheckingRequired (SmartScreen)
- Environment variables: WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS, WEBVIEW2_BROWSER_EXECUTABLE_FOLDER (WEBVIEW2_* variables are ignored in elevated processes)

**pitfalls**
- Cadence change (Aug. 28, 2026, v152): a new Evergreen major version arrives every 2 weeks instead of every 4, so the UI can meet a new engine version between app releases; test against the preview Runtime or Edge preview channels.
- Fixed Version breaking change from v159 (currently preview): app-managed unpackaged Fixed Version runtimes on Windows 10 and 11 must have icacls grants for *S-1-15-2-2 and *S-1-15-2-1 with (OI)(CI)(RX) on the runtime folder, kept through install, update and repair. Microsoft says not to use no-sandbox as a workaround.
- The older distribution page (2024) still says the ACL step applies only to Windows 10 for Fixed Version 120+ and does not affect Windows 11. The v159 notes extend it to Windows 11, so the two pages currently disagree; follow the newer release notes.
- Fixed Version downloads cover only the latest and second-latest major releases. With a 2-week cadence that window is about 4 weeks, so a pinned runtime goes stale quickly and must be archived by the team.
- Size figures differ by source: Microsoft says Fixed Version adds over 250 MB, while Tauri's docs say fixedRuntime adds about 180 MB and offlineInstaller about 127 MB. Treat installer-size numbers in the spec as approximate.
- A small number of Windows 10 devices have no WebView2 Runtime, and the default downloadBootstrapper mode needs internet at install time; offline installs need offlineInstaller.
- The default user data folder is next to the executable and is not writable under Program Files, which makes WebView2 creation fail unless a custom folder is set. A user data folder also cannot be shared across simultaneous sessions with different environment options or across logon sessions.
- WebView2 collects required diagnostic data regardless of app settings, and SmartScreen is on by default with a notice obligation. A "no telemetry by default" claim must be scoped to the app's own telemetry, not the Runtime's.
- The Runtime 158 notes say it stamps the browser-authoritative origin on the host pipe to prevent spoofing of WebMessageReceivedEventArgs.Source (the Runtime 150 notes list the same hardening). Machines on older Runtimes lack it, so message handlers should still validate content and not trust Source alone.
- Runtime 158 deprecates the PPAPI process-kind and process-failure enum values (kept for compatibility but no longer emitted). v159 removes the msAbydosHandwritingAttr browser flag. Runtime 150/151 changed handwriting behaviour in WindowToVisual hosting. None of these affects a standard windowed Tauri app.
- NavigateToString is limited to 2 MB with a null origin, and file:// content lacks secure-context APIs and shared storage; neither suits an app UI.
- Prerelease SDK and Experimental APIs are not forward-compatible and can be removed; the spec should rely only on Release SDK APIs.
- WebView2 is Windows-only: the macOS and Linux builds render with different system webviews, so UI behaviour and accessibility must be tested per platform [uncertain: no source naming the macOS and Linux webviews was opened in this research].

*As of: 2026-12-02. Runtime release-notes index ms.date 11/21/2026 (stable Runtime 158.0.4370.33); SDK release-notes index ms.date 11/16/2026 (Release SDK 1.0.4370.26). Some concept pages are older: distribution 06/27/2024, versioning 04/25/2023, data-privacy 06/02/2023.*

**Sources**
- [Release notes for the WebView2 Runtime (Markdown source of the Microsoft Learn page, MicrosoftDocs/edge-developer)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/runtime/index.md) (official-docs) -- "The WebView2 Runtime has a 2-week release cadence, in sync with Microsoft Edge."
- [Release notes for WebView2 SDKs (Markdown source of the Microsoft Learn page)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/sdk/index.md) (official-docs) -- "WebView2 SDKs and WebView2 Prerelease SDKs are released when there are bug fixes, security fixes, new APIs or features"
- [Release SDK 1.0.4370.26, for Runtime 158 (Nov. 16, 2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/sdk/1-0-4370-26.md) (official-docs) -- "requires WebView2 158.0.4370.26 or later"
- [Runtime 158.0.4370.33 (Nov. 21, 2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/runtime/158.md) (official-docs) -- "Starting with v159, WebView2 is strengthening the renderer sandbox for app-managed Fixed Version deployments."
- [Preview Runtime 159.0.4402.13 (Nov. 21, 2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/runtime/159.md) (official-docs) -- "This is a Preview Runtime, for early testing."
- [Runtime 150.0.4078.44 (Jul. 7, 2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/runtime/150.md) (official-docs) -- "Starting with version 152 (Aug. 28, 2026), the WebView2 Runtime moves to a 2-week release cadence."
- [Runtime 152.0.4191.53 (Aug. 28, 2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/runtime/152.md) (official-docs) -- "Fixed an issue that could cause WebView2 apps to crash during startup."
- [Distribute your app and the WebView2 Runtime (ms.date 06/27/2024)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/distribution.md) (official-docs) -- "The Evergreen WebView2 Runtime will be included as part of the Windows 11 operating system."
- [Evergreen vs. Fixed Version of the WebView2 Runtime (ms.date 10/10/2025)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/evergreen-vs-fixed-version.md) (official-docs) -- "The Fixed Version runtime can't be installed by using an installer."
- [Prerelease and Release SDKs for WebView2 (ms.date 04/25/2023)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/versioning.md) (official-docs) -- "The WebView2 APIs in a Release SDK package are stable and forward-compatible."
- [Develop secure WebView2 apps (ms.date 07/14/2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/security.md) (official-docs) -- "Validate web messages and host object parameters before consuming them, because web messages and parameters can be malformed"
- [Manage user data folders (ms.date 06/26/2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/user-data-folder.md) (official-docs) -- "A UDF can only have at most one WebView2 session at a time."
- [Using local content in WebView2 apps (ms.date 02/21/2025)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/working-with-local-content.md) (official-docs) -- "has a size limit of 2MB"
- [Data and privacy in WebView2 (ms.date 06/02/2023)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/data-privacy.md) (official-docs) -- "WebView2 collects required data that's necessary to maintain performance and reliability."
- [Introduction to Microsoft Edge WebView2 (ms.date 06/10/2025)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/index.md) (official-docs) -- "The Windows operating systems that are supported by Webview2 are the same as those supported by Microsoft Edge."
- [Overview of WebView2 APIs (ms.date 08/11/2025; first 100,000 characters read)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/overview-features-apis.md) (official-docs) -- "send messages to the web content that's within the WebView2 control."
- [Tauri v2 docs: Windows Installer (Markdown source, tauri-apps/tauri-docs v2 branch)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/windows-installer.mdx) (official-docs) -- "The installers by default download the WebView2 bootstrapper and executes it if the runtime is not installed."
- [Tauri v2 docs: Prerequisites (Markdown source, tauri-apps/tauri-docs v2 branch)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/prerequisites.mdx) (official-docs) -- "WebView 2 is already installed on Windows 10 (from version 1803 onward) and later versions of Windows."


### Official documentation: WebKitGTK
*Find the OFFICIAL documentation for "WebKitGTK": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

WebKitGTK only matters to this build if the spec picks Tauri: it is the Linux webview Tauri uses, while Electron bundles Chromium and never touches it. The current stable release is WebKitGTK 2.54.4, confirmed from the official WebKit repository's 2.54 release branch because webkitgtk.org and docs.webkit.org were blocked from this environment. It is a system library installed from the distribution's packages, not something the app enables; Tauri v2 builds against the GTK3 API version 4.1 (package libwebkit2gtk-4.1-dev, runtime libwebkit2gtk-4.1-0). In the last two years the engine moved its rendering from cairo to Skia, dropped libsoup2 builds, and kept causing blank-window problems on NVIDIA graphics that Tauri documents workarounds for. The spec should treat the Linux webview version as outside the app's control, unlike WebView2 on Windows, which updates itself.

**Key findings**
- Current stable is WebKitGTK 2.54.4: the 2.54 release branch sets SET_PROJECT_VERSION(2 54 4) and its release notes list 2.54.4, 2.54.3, 2.54.2, 2.54.1 and 2.54.0 in that order.
- Release dates come from search results only, since webkitgtk.org could not be opened: 2.54.0 on 16 September 2026 and 2.54.4 on 2 December 2026 [uncertain].
- The development series on the main branch is 2.55.x (2.55.1 notes include 'Remove texture mapper support' and 'Add API to support Global Privacy Control (GPC) signalling'); it is not stable.
- Only two API versions exist in 2.54: '6.0' when built with GTK4 (the default, USE_GTK4 ON) and '4.1' when built with GTK3; any other value is a fatal build error.
- Minimum dependencies in 2.54: GTK 4.6.0 (GTK4) or GTK 3.22.0 (GTK3), GLib 2.70.0, libsoup 3.0.0, ICU 70.1, Wayland 1.20.
- The bubblewrap sandbox build option is ON by default on Linux, and WebDriver support is ON by default.
- Tauri v2's official prerequisites install the 4.1 API: Debian/Ubuntu 'libwebkit2gtk-4.1-dev', Arch 'webkit2gtk-4.1', Fedora 'webkit2gtk4.1-devel', Alpine 'webkit2gtk-4.1-dev', Gentoo 'net-libs/webkit-gtk:4.1'; the openSUSE command lists 'webkit2gtk3-devel'.
- A Tauri .deb declares runtime dependencies on 'libwebkit2gtk-4.1-0' and 'libgtk-3-0' (plus 'libappindicator3-1' if the tray is used), so the webview comes from the user's distribution, not the installer.
- Tauri's wry library states that WebKitGTK provides webviews on Linux and requires GTK; its 'linux-body' feature needs WebKit2GTK 2.40 or above.
- The upstream dependencies policy supports each Debian major and each Ubuntu LTS until one year after the next one ships: Debian 12 until 9 August 2026 (already past), Ubuntu 24.04 until 23 April 2027, Debian 13 and Ubuntu 26.04 to be determined.
- Rendering changes by development version: Skia replaced cairo in 2.45.1, the cairo option was removed in 2.53.1, and the web process compositor moved to Skia in 2.53.3. Building with libsoup2 was removed in 2.51.1.
- WebKitSettings in 2.54 marks enable-hyperlink-auditing deprecated since 2.50, enable-dns-prefetching since 2.48 and enable-offline-web-application-cache since 2.44; hardware-acceleration-policy defaults to ALWAYS.
- Tauri's own webview-versions page is out of date for Linux: its table stops at WebKitGTK 2.36 (Ubuntu 22.04) and it calls itself 'a very incomplete list'.

**Recommendations**
- In the stack section, name WebKitGTK as the Linux cost of Tauri: a third rendering engine (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux) whose version the distribution controls. Electron avoids this by shipping one Chromium everywhere, and it also ships the Node runtime the engine needs.
- If the spec picks Tauri, state the Linux requirement as the webkit2gtk-4.1 API (GTK3, libsoup3) and list the per-distribution package names from Tauri's prerequisites page; do not reference webkit2gtk-4.0 or webkitgtk-6.0.
- If the spec picks Tauri, set a Linux support floor (Ubuntu 22.04 or Debian 12 are Tauri's baseline examples, with Ubuntu 24.04 the safer primary target) and build Linux packages on the oldest supported base system in Docker or GitHub Actions, as Tauri's packaging docs advise.
- Do not rely on the newest web platform features in the UI; test the safe-rendering rules (content security policy, sanitised Markdown, no raw HTML from run output) on WebKitGTK as well as WebView2, because the Linux engine can be much older than the Windows one.
- Add a Linux graphics fallback to the settings or troubleshooting section: document WEBKIT_DISABLE_DMABUF_RENDERER=1 and __NV_DISABLE_EXPLICIT_SYNC=1 as opt-in fixes for NVIDIA blank windows, and do not ship them as unconditional defaults.
- Avoid transparent main windows, WebGL-dependent views and heavy backdrop filters in the design; plain DOM rendering for logs, diffs and progress keeps the app clear of most WebKitGTK graphics bugs.
- In the accessibility section, require a Linux screen-reader check with Orca; WebKitGTK exposes accessibility through AT-SPI.
- Do not write in the spec that the AppImage bundles WebKitGTK or that the app controls webview updates on Linux; the Tauri pages read do not say that.

**current version:** 2.54.4 (stable 2.54 series; API versions webkit2gtk-4.1 for GTK3 and webkitgtk-6.0 for GTK4)

**api surface**
- No direct WebKitGTK calls: the app reaches it only through Tauri/wry on Linux, and not at all under Electron.
- Build-time system packages for the 4.1 API: libwebkit2gtk-4.1-dev (Debian/Ubuntu), webkit2gtk-4.1 (Arch), webkit2gtk4.1-devel (Fedora), webkit2gtk-4.1-dev (Alpine), net-libs/webkit-gtk:4.1 (Gentoo).
- Runtime package dependencies declared by a Tauri .deb: libwebkit2gtk-4.1-0 and libgtk-3-0, plus libappindicator3-1 if the tray is used.
- Troubleshooting environment variables from Tauri's Linux graphics page: WEBKIT_DISABLE_DMABUF_RENDERER=1, WEBKIT_DISABLE_COMPOSITING_MODE=1, __NV_DISABLE_EXPLICIT_SYNC=1; kernel parameter nvidia_drm.modeset=1 for NVIDIA drivers older than 545.
- WebKitSettings properties Tauri/wry may set on the app's behalf: enable-developer-extras, enable-javascript, javascript-can-access-clipboard, hardware-acceleration-policy, enable-write-console-messages-to-stdout, user-agent.
- WebKitSettings properties the app must leave at their safe values: disable-web-security, allow-file-access-from-file-urls, allow-universal-access-from-file-urls.
- Tauri bundler option bundleMediaFramework for AppImage; leave it off, since the app plays no audio or video and it grows the bundle from the '2-6 MB range to 70+ MB'.

**pitfalls**
- NVIDIA and Wayland: Tauri documents blank or white windows, flicker and crashes on resize, with errors such as 'AcceleratedSurfaceDMABuf was unable to construct a complete framebuffer' and 'Error 71 (Protocol error) dispatching to Wayland display'. The workarounds trade away the fast rendering path, and Tauri says to ship an unconditional override only 'if you have verified your app is affected'.
- Rendering stack churn: Skia replaced cairo for 2D rendering (2.45.1), the cairo option was removed (2.53.1), the compositor switched from TextureMapper to Skia (2.53.3), and TextureMapper is removed in development version 2.55.1. Rendering behaviour therefore differs between distributions on 2.44, 2.48 and 2.54.
- 'Remove support for building with libsoup2' landed in 2.51.1, and the 2.54 build accepts only API versions 4.1 and 6.0. Anything tied to the old webkit2gtk-4.0 API, as Tauri v1 was [uncertain], cannot use current WebKitGTK.
- GTK3 is the legacy track: upstream builds GTK4 by default and 2.53.1 notes 'The on-demand hardware acceleration policy is now deprecated in GTK3 API', while Tauri v2 still uses the GTK3 4.1 API.
- Version skew: the distribution sets the WebKitGTK version, and upstream support for Debian 12 ended 9 August 2026 and for Ubuntu 22.04 on 25 April 2025, so users on those systems may run an engine without current fixes.
- Tauri's webview-versions table is stale (newest entry 2.36), so it cannot be cited for the versions current distributions ship.
- glibc: a Linux build made on a new distribution raises the minimum glibc and fails on older systems; Tauri says to build on the oldest base system to be supported.
- WebGL is unreliable on WebKitGTK: Tauri notes context creation can succeed on a slow path with no error and that the renderer string reports 'Apple GPU' on Linux, hiding the real backend.
- A search summary said 2.54 requires Ninja to build because the CMake Makefile generator is no longer supported [uncertain]; this affects only those compiling WebKitGTK, not app builds.
- Security advisory WSA-2026-0006 was reported as issued on 29 September 2026 [uncertain]; its content was not read. Security fixes reach Linux users only through distribution updates, not the app's auto-updater.
- Older than the two-year range but still relevant: ATK accessibility was replaced by AT-SPI DBus interfaces in 2.37.1, so Linux screen-reader support depends on a working AT-SPI bus.
- webkitgtk.org, docs.webkit.org and v2.tauri.app were unreachable from this environment; findings were read from the same projects' source repositories, and the hosted API reference pages were not opened.

*As of: 2026-12-02 (WebKitGTK 2.54.4 on the webkitglib/2.54 branch; Tauri v2 docs as published on the tauri-docs v2 branch)*

**Sources**
- [WebKitGTK NEWS (official release notes), webkitglib/2.54 branch](https://raw.githubusercontent.com/WebKit/WebKit/webkitglib/2.54/Source/WebKit/gtk/NEWS) (official-docs) -- "Fix the build when using the bundled libsysprof-capture library."
- [WebKitGTK NEWS, main branch (development series 2.55.x)](https://raw.githubusercontent.com/WebKit/WebKit/main/Source/WebKit/gtk/NEWS) (official-docs) -- "Remove the option to use cairo for 2D rendering."
- [WebKit OptionsGTK.cmake, webkitglib/2.54 branch](https://raw.githubusercontent.com/WebKit/WebKit/webkitglib/2.54/Source/cmake/OptionsGTK.cmake) (repo) -- "SET_PROJECT_VERSION(2 54 4)"
- [WebKitSettings.cpp, webkitglib/2.54 branch](https://raw.githubusercontent.com/WebKit/WebKit/webkitglib/2.54/Source/WebKit/UIProcess/API/glib/WebKitSettings.cpp) (repo) -- "WEBKIT_HARDWARE_ACCELERATION_POLICY_ALWAYS"
- [WebKitGTK and WPE WebKit Dependencies Policy (source of docs.webkit.org)](https://raw.githubusercontent.com/WebKit/Documentation/main/docs/Ports/WebKitGTK%20and%20WPE%20WebKit/DependenciesPolicy.md) (official-docs) -- "We support each Ubuntu LTS until one year after the release of the next Ubuntu LTS."
- [Tauri v2 docs: Prerequisites (source file)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/prerequisites.mdx) (official-docs) -- "sudo apt install libwebkit2gtk-4.1-dev"
- [Tauri v2 docs: Webview Versions (source file)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/reference/webview-versions.md) (official-docs) -- "The table below is a very incomplete list of the most commonly used distributions and their WebKit versions."
- [Tauri v2 docs: Debian packaging (source file)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/debian.mdx) (official-docs) -- "specifying the dependencies `libwebkit2gtk-4.1-0` and `libgtk-3-0`"
- [Tauri v2 docs: AppImage packaging (source file)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/appimage.mdx) (official-docs) -- "you must build your Tauri application using the oldest base system you intend to support."
- [Tauri v2 docs: Linux Graphics Issues (source file)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/Debug/linux-graphics.md) (official-docs) -- "Fixes the DMABUF framebuffer error and the `Error 71` crash, at the cost of the faster rendering path."
- [wry README (Tauri's webview library)](https://raw.githubusercontent.com/tauri-apps/wry/dev/README.md) (repo) -- "[WebKitGTK](https://webkitgtk.org/) is used to provide webviews on Linux which requires GTK,"


### Official documentation: electron-builder
*Find the OFFICIAL documentation for "electron-builder": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

electron-builder's stable line is v26: npm `latest` is 26.18.0 (published 2026-10-20), with a newer patch 26.18.1 (2026-10-26) under the `v26` dist-tag; v27 is alpha only (`next` = 27.0.0-alpha.15, 2026-11-21). It is installed as a dev dependency (`npm install --save-dev electron-builder`, or yarn/pnpm/bun) and configured under the `build` key of package.json or in `electron-builder.yml`; auto-update needs the separate runtime package `electron-updater` (latest 6.8.11). If the spec picks Electron, this build would use the NSIS target (Windows first), DMG plus zip (macOS), AppImage/deb (Linux), `extraResources`/`asarUnpack` to ship the harnessify CLI outside the ASAR archive so it can be spawned, the `win.signtoolOptions`/`win.azureSignOptions` and `CSC_*` signing settings, and `publish` plus electron-updater. The rendered site www.electron.build was blocked by my network proxy, so I read the same official documentation from its Markdown source in the electron-userland/electron-builder repository, at the `electron-builder@26.18.0` tag for v26 and at `master` for v27. The main pitfall is that the repository's `master` docs (and, as far as search results indicate, the default pages on the docs site) now describe v27, whose config keys, Node floor (22.12.0) and updater behaviour differ from stable v26.

**Key findings**
- npm dist-tags on 2026-12-02: latest = 26.18.0, v26 = 26.18.1, next = 27.0.0-alpha.15.
- npm publish times: 25.0.0 on 2024-07-15, 26.0.0 on 2025-01-26, 26.18.0 on 2026-10-20, 26.18.1 on 2026-10-26, 27.0.0-alpha.0 on 2026-06-11, 27.0.0-alpha.15 on 2026-11-21.
- electron-builder 26.18.0 declares engines node >=14.0.0, bin `electron-builder` (./cli.js) and `install-app-deps`, main out/index.js, typings out/index.d.ts. v27 requires Node.js >=22.12.0 and ships as native ES modules.
- electron-updater's npm `latest` is 6.8.11; the v27 line pairs with electron-updater 7.0.0-alpha.x.
- Install (v26 README): `yarn add electron-builder --dev`, with npm, pnpm or bun as alternatives. Yarn 3 PnP is not supported: set `nodeLinker: "node-modules"`.
- Config lives in package.json under the top-level `build` key, or in a file passed with `--config` (default `electron-builder.yml`; json, json5, toml, js/ts also supported). Do not name a JS config `electron-builder.js`.
- Auto-updatable targets (v26 docs): macOS DMG, Linux AppImage/DEB/Pacman/RPM, Windows NSIS. Squirrel.Windows is not supported, and a macOS app must be signed for auto-update to work.
- Auto-update setup (v26 docs): add `electron-updater` as an app dependency, configure `publish`, build, use `autoUpdater` from electron-updater and call `autoUpdater.checkForUpdatesAndNotify()`; do not call `setFeedURL`. The build generates `app-update.yml` and `latest*.yml`.
- Packaging content (v26 docs): `**/*` from the app directory is included by default, production `node_modules` are always included, ASAR is on by default, `extraResources` copies into `resources/` outside the ASAR (recommended for native binaries and CLI tools), and `asarUnpack` extracts files to `app.asar.unpacked/`.
- Windows signing (v26 docs): classic signtool options sit under `win.signtoolOptions`; Azure Trusted Signing sits under `win.azureSignOptions` (publisherName, endpoint, certificateProfileName, codeSigningAccountName) with AZURE_TENANT_ID, AZURE_CLIENT_ID and AZURE_CLIENT_SECRET. EV certificates cannot be exported, which blocks ordinary CI signing.
- Signing env vars: CSC_LINK, CSC_KEY_PASSWORD, CSC_NAME, CSC_IDENTITY_AUTO_DISCOVERY, CSC_KEYCHAIN, WIN_CSC_LINK, WIN_CSC_KEY_PASSWORD. With no credentials the build proceeds unsigned unless `forceCodeSigning: true` (from the master docs; the env var names are long-standing).
- Cross-building is limited: "Don't expect that you can build an app for all platforms on one platform"; macOS code signing works only on macOS and native dependencies compile only on the target platform, so use one CI runner per OS.
- Publishing: providers are Bitbucket, GitHub, GitLab, Keygen, S3, Snap Store, Spaces and Generic; the first `publish` entry is the default update server. `--publish` takes onTag, onTagOrDraft, always or never. Implicit publishing on CI is deprecated in v26 and removed in v27.
- NSIS: one-click installer is the default; `oneClick: false` gives the assisted installer with a per-user or per-machine choice. `--x64 --arm64` produces a single installer. Do not change `appId` after release, because the installer GUID derives from it (from the master NSIS page).
- 26.15.0 (2026-06-05) replaced the Go `app-builder-bin` binary with a TypeScript implementation; 26.16.0 added `allowMissingDependencies`; 26.17.0 added `store-asar` differential updates.

**Recommendations**
- If the spec picks Electron, name electron-builder 26.x as the packager (pin `^26.18.0` or exact 26.18.1) with electron-updater 6.8.x, and say v27 is alpha as of 2026-12-02 and must not be adopted until it is stable.
- Give the reader the v26 docs explicitly (the repo tag `electron-builder@26.18.0` under website/docs, or the site's /v26/ pages) and warn that the repository's `master` docs describe v27 keys such as `win.sign` and `crossOriginHeaders`.
- Specify targets as NSIS for Windows (the first platform), DMG plus zip for macOS, and AppImage plus deb for Linux; these are the auto-updatable defaults. Do not use Squirrel.Windows, MSI or portable for the update channel.
- Describe engine packaging in prose only: ship the harnessify CLI and its production dependencies via `extraResources` or `asarUnpack` and resolve it from `process.resourcesPath`, so the app can spawn it with `--json`. The spec must not add any config file, since the acceptance criteria forbid .json, .toml and .js changes.
- Specify one CI runner per OS (Windows, macOS, Linux) and `--publish never` on non-release builds; state `publish` explicitly instead of relying on CI auto-detection.
- For Windows signing, recommend Azure Trusted Signing (`win.azureSignOptions`) or an OV certificate through `WIN_CSC_LINK`/`WIN_CSC_KEY_PASSWORD` held in CI secrets, and set `forceCodeSigning: true` on release builds so an unsigned build fails loudly.
- For macOS, require a Developer ID Application certificate, hardened runtime and notarization; say auto-update will not work on an unsigned macOS build.
- Square auto-update with the no-telemetry rule: an update check is a network request to the publish feed, so the spec should make it user-visible and switchable, and say it carries no usage data.
- Avoid the private-GitHub update path (it needs a token on the user's machine); use public GitHub Releases, which also fits the Kiroween public-repo requirement.
- If the spec picks Tauri instead, record electron-builder only as the rejected alternative's packager and keep these version facts in the comparison.

**current version:** 26.18.0 (npm `latest`, published 2026-10-20); 26.18.1 is the newest 26.x patch (npm tag `v26`, 2026-10-26); 27.0.0-alpha.15 is pre-release only (npm tag `next`, 2026-11-21). Companion electron-updater: 6.8.11.

**api surface**
- Install: `npm install --save-dev electron-builder` (or `yarn add electron-builder --dev`); runtime dependency `electron-updater` for updates
- CLI: `electron-builder` (default build command), `electron-builder --dir` (unpacked test build), `electron-builder --win nsis`, `--mac dmg zip`, `--linux AppImage deb`, architecture flags `--x64 --arm64`
- CLI: `-c, --config <path>`, `-p, --publish onTag|onTagOrDraft|always|never`, `electron-builder install-app-deps` (postinstall rebuild of native dependencies)
- Config location: package.json top-level `build` key, or `electron-builder.yml` (json/json5/toml/js/ts also supported)
- Config keys: `appId`, `productName`, `files`, `extraResources`, `extraFiles`, `asar`, `asarUnpack`, `directories`, `publish`, `forceCodeSigning`, `electronFuses`
- Windows (v26): `win.target`, `win.signtoolOptions` (certificateFile, certificateSubjectName, certificateSha1, custom `sign` hook), `win.azureSignOptions` (publisherName, endpoint, certificateProfileName, codeSigningAccountName), `win.verifyUpdateCodeSignature`
- NSIS: `nsis.oneClick`, `nsis.perMachine`, `nsis.allowToChangeInstallationDirectory`, `nsis.include` (build/installer.nsh)
- macOS: `mac.target` (dmg plus zip), `mac.category`, `mac.hardenedRuntime`, `mac.entitlements`, `mac.identity`, `mac.notarize` [uncertain: I did not open the notarization page; key and Apple env var names are from memory]
- Linux: `linux.target` (AppImage, deb, rpm, pacman, snap)
- Signing env vars: `CSC_LINK`, `CSC_KEY_PASSWORD`, `CSC_NAME`, `CSC_IDENTITY_AUTO_DISCOVERY`, `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`, `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `GH_TOKEN`/`GITHUB_TOKEN` (publishing)
- Publish providers: `github` (default when GH_TOKEN is set), `generic`, `s3`, `gitlab`, `bitbucket`, `keygen`, `spaces`, `snapStore`
- electron-updater 6.x: `autoUpdater.checkForUpdatesAndNotify()`, `checkForUpdates()`, `autoDownload`, `quitAndInstall()`; events `error`, `checking-for-update`, `update-available`, `update-not-available`, `download-progress`, `update-downloaded`
- Generated files: `app-update.yml` (inside resources), `latest.yml`/`latest-mac.yml`/`latest-linux.yml`, `.blockmap`; `dev-app-update.yml` for testing updates unpackaged; `stagingPercentage` in latest.yml for staged rollouts
- Programmatic: `build({ targets: Platform.WINDOWS.createTarget(), config })` from `electron-builder`

**pitfalls**
- Docs/version mismatch: the repository's `master` docs describe v27 (alpha), and the search results I saw suggest the default pages on www.electron.build do too (I could not open the site), with v26 under /v26/. v27 renames keys (signing moves to `win.sign` with `type: "azure"`) and adds a `migrate-schema` command, so copying examples across versions breaks builds.
- v27 (pre-release) raises the build-time Node floor to 22.12.0 and goes ESM; v26 still declares node >=14. The harnessify engine's Node 22 requirement is unrelated to electron-builder's own requirement.
- v27 changes updater behaviour: `autoUpdater.crossOriginHeaders` is mandatory, plain http feeds are rejected, Windows signature verification fails closed (a missing or non-DN `publisherName` fails the build), `latest*.yml` must be Ed25519-signed, `autoInstallOnAppQuit` becomes `autoInstallEvent`, and `quitAndInstall` takes an options object.
- Implicit publishing on CI is deprecated in v26 and removed in v27 (`npm run release` no longer publishes); always pass `--publish` explicitly.
- With no certificate, the build silently produces unsigned artifacts unless `forceCodeSigning: true`; an unsigned macOS build cannot auto-update.
- EV certificates cannot be exported and so cannot be used in ordinary CI; the v27 docs add that since 2024 EV no longer gives immediate SmartScreen reputation.
- Auto-update works only with NSIS on Windows; Squirrel.Windows is not supported. Staged rollouts and pulling a bad release require a higher version number.
- Private GitHub update feeds need `GH_TOKEN` on the user's machine and are rate limited (5000 requests per user per hour); the docs call this unsuitable for all users.
- Cross-compiling is unreliable: macOS signing only works on macOS and native modules compile only on their target platform, so a per-OS CI matrix is needed.
- Executables cannot run from inside the ASAR; the engine CLI must go through `extraResources` or `asarUnpack`. Do not change `appId` after release (the NSIS GUID derives from it).
- Yarn PnP is unsupported (`nodeLinker: node-modules`); several 26.15 to 26.18 fixes concern pnpm and workspace dependency collection, so pnpm monorepos should use the latest 26.x patch.
- 26.15.0 replaced the Go `app-builder-bin` helper with a TypeScript implementation, so behaviour may differ from older 26.x and 25.x builds.
- [uncertain] The fuse `runAsNode: false` (shown in the electron-builder fuses example) would disable ELECTRON_RUN_AS_NODE, which matters if the app runs the harnessify CLI on Electron's bundled Node instead of a separate Node 22 runtime. This is my inference from Electron's fuse semantics, not something the electron-builder page states.
- [uncertain] 26.0.0 (2025-01-26) is reported to have removed deprecated win/mac option fields (signing fields moved under `win.signtoolOptions`). I saw this only in a search snippet for 26.0.0-alpha.9 and could not open the 26.0.0 release notes.
- [uncertain] 25.0.0 (2024-07-14/15): the changelog portion I could read showed no explicit breaking-change section, but the entry was cut off.

*As of: 2026-12-02 (npm registry and GitHub source read on this date; stable electron-builder 26.18.0/26.18.1, pre-release 27.0.0-alpha.15, electron-updater 6.8.11)*

**Sources**
- [npm registry: electron-builder (dist-tags and publish times)](https://registry.npmjs.org/electron-builder) (other) -- ""latest": "26.18.0" ... "v26": "26.18.1" ... "next": "27.0.0-alpha.15"; 26.18.0: "2026-10-20T21:24:08.041Z""
- [npm registry: electron-builder 26.18.0 manifest](https://registry.npmjs.org/electron-builder/26.18.0) (other) -- ""engines":{"node":">=14.0.0"} ... "bin":{"electron-builder":"./cli.js","install-app-deps":"./install-app-deps.js"}"
- [npm registry: electron-builder 26.18.1 manifest](https://registry.npmjs.org/electron-builder/26.18.1) (other) -- ""version":"26.18.1" ... "engines":{"node":">=14.0.0"}"
- [npm registry: electron-updater latest](https://registry.npmjs.org/electron-updater/latest) (other) -- ""version":"6.8.11""
- [electron-builder README at tag electron-builder@26.18.0](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/README.md) (official-docs) -- "yarn add electron-builder --dev ... Yarn 3 uses PnP by default, but electron-builder still needs node-modules."
- [Auto Update (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/features/auto-update.md) (official-docs) -- "macOS application must be signed in order for auto updating to work. ... Squirrel.Windows is not supported. ... Do not call `setFeedURL`."
- [Windows Code Signing (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/features/code-signing/code-signing-win.md) (official-docs) -- "it is not possible to export the EV Certificate ... Additional fields can be provided under `win.azureSignOptions`"
- [macOS Code Signing (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/features/code-signing/code-signing-mac.md) (official-docs) -- "signing is skipped for all architectures"
- [Configuration (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/configuration.md) (official-docs) -- "using the `build` key on the top level ... do not name it `electron-builder.js`. It will conflict"
- [Application Contents (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/contents.md) (official-docs) -- "`package.json` and `node_modules/**/*` (production only) are always included regardless of patterns."
- [Publish (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/publish.md) (official-docs) -- "This implicit publishing behavior is deprecated and will be disabled in electron-builder v27."
- [Windows targets (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/win.md) (official-docs) -- "The top-level win key contains a set of options instructing electron-builder on how it should build Windows targets."
- [Adding Electron Fuses (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/tutorials/adding-electron-fuses.md) (official-docs) -- "set electron-builder configuration property `electronFuses: FuseOptionsV1` to activate electron-builder's integration."
- [CHANGELOG.md at tag electron-builder@26.18.0](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/CHANGELOG.md) (repo) -- "26.18.0 (2026-10-20) ... 26.15.0 (2026-06-05): the Go `app-builder-bin` binary was fully replaced by a TypeScript implementation"
- [CHANGELOG.md on master (v27 alphas)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/CHANGELOG.md) (repo) -- "27.0.0-alpha.15 (2026-11-20)"
- [README on master (v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/README.md) (official-docs) -- "Node.js >=22.12.0 is required for v27."
- [CLI (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/cli.md) (official-docs) -- "electron-builder --win --arm64 ... electron-builder --mac --publish never"
- [v27 Breaking Changes (official docs source, master)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/migration/v27-breaking-changes.md) (official-docs) -- "raises the minimum runtime to Node.js 22.12.0 ... Windows update signature verification fails closed"
- [Migrating from v26 to v27 (official docs source, master)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/migration/v26-to-v27.md) (official-docs) -- "web-installer updates are rejected (`ERR_UPDATER_WEB_INSTALLER_DISABLED`) unless it is `false`."
- [What's New in v27 (official docs source, master)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/migration/whats-new-v27.md) (official-docs) -- "Signed update manifests: `latest*.yml` files are Ed25519-signed and verified by electron-updater before download."
- [Auto Update (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/features/auto-update.md) (official-docs) -- "Set `autoUpdater.crossOriginHeaders`, which is required"
- [Code Signing overview (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/features/code-signing/code-signing.md) (official-docs) -- "`WIN_CSC_LINK`: Windows certificate path or base64 string. Falls back to `CSC_LINK` if unset"
- [Windows Code Signing (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/features/code-signing/code-signing-win.md) (official-docs) -- "since 2024 no longer earns SmartScreen reputation immediately"
- [NSIS (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/nsis.md) (official-docs) -- "If you build both ia32 and x64 arch (`--x64 --ia32`), you will always get one installer."
- [Multi Platform Build (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/features/multi-platform-build.md) (official-docs) -- "Don't expect that you can build an app for all platforms on one platform. ... macOS Code Signing works only on macOS."


### Official documentation: electron-updater
*Find the OFFICIAL documentation for "electron-updater": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

electron-updater is the auto-update runtime from the electron-builder project, and it only applies if the spec picks Electron. The current stable release on npm is 6.8.11 (published 2026-10-20); 6.8.12 exists under the `v26` dist-tag and 7.0.0-alpha.14 under `next`. It is installed as an app dependency, fed by electron-builder's `publish` config, and driven through the `autoUpdater` singleton: properties, `checkForUpdates`, `downloadUpdate`, `quitAndInstall` and eight events. No breaking changes are labelled in the 6.3 to 6.8 line, but the 7.0 alpha line breaks several of those calls and the master-branch docs already describe 7.0 behaviour. The electron.build site was unreachable from this environment, so the docs were read from their source files in the official repository at the `electron-updater@6.8.11` tag and on master.

**Key findings**
- npm `latest` is 6.8.11, published 2026-10-20T21:25:16Z, MIT licence, with no `engines`, `type` or `exports` field (CommonJS entry `out/main.js`, typings `./out/main.d.ts`).
- Other dist-tags: `v26` is 6.8.12 (published 2026-10-26) and `next` is 7.0.0-alpha.14 (published 2026-11-21).
- Install per the 6.8.11 docs: add `electron-updater` as an app dependency, configure `publish`, build so the `.yml` metadata files are produced, import `autoUpdater` from `electron-updater` instead of `electron`, then call `checkForUpdatesAndNotify()` or handle events yourself.
- The docs say not to call `setFeedURL`; electron-builder generates an internal `app-update.yml` at build time.
- Supported auto-update targets: Windows NSIS; macOS DMG, with a ZIP target also required for Squirrel.Mac and `latest-mac.yml`; Linux AppImage, DEB, Pacman and RPM. Squirrel.Windows is not supported.
- The singleton picks its updater by platform: `NsisUpdater` on win32, `MacUpdater` on darwin, otherwise `AppImageUpdater` unless a `package-type` file in `process.resourcesPath` says deb, rpm or pacman.
- Defaults in 6.8.11 source: `autoDownload = true`, `autoInstallOnAppQuit = true`, `autoRunAppAfterInstall = true`, `allowPrerelease = false`, `allowDowngrade = false`, `disableWebInstaller = false`, `disableDifferentialDownload = false`, `forceDevUpdateConfig = false`.
- 6.8.11 signatures: `checkForUpdates(): Promise<UpdateCheckResult | null>`, `downloadUpdate(cancellationToken?): Promise<Array<string>>`, `quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void`.
- `isUpdaterActive()` returns true only when the app is packaged or `forceDevUpdateConfig` is set; otherwise `checkForUpdates()` returns null.
- `UpdateCheckResult` has `isUpdateAvailable` (added in 6.5.0), `updateInfo`, optional `downloadPromise` and `cancellationToken`, and a deprecated `versionInfo`.
- Event names in 6.8.11: `login`, `checking-for-update`, `update-available`, `update-not-available`, `update-cancelled`, `download-progress`, `update-downloaded`, `error`; the docs also list `appimage-filename-updated` for Linux AppImage.
- The docs state a macOS app must be code-signed for auto-update to work, and that electron-updater validates code signatures on Windows as well as macOS.
- Staged rollouts are set by hand with `stagingPercentage` in `latest.yml` or `latest-mac.yml`; a broken release is pulled by publishing a higher version, not by reusing the number.
- GitHub provider limits per the 6.8.11 docs: 5,000 API requests per user per hour, up to 3 per update check; the private-repo provider is for special cases only and needs `GH_TOKEN`.
- Additions in range: macOS differential downloads and `minimumSystemVersion` (6.3.0, 2024-07-15), pacman updates (6.4.0), `isUpdateSupported` hook (6.5.0), GitLab provider (6.6.7 and 6.7.0), download-progress events from the multi-range differential downloader (6.8.0, 2026-01-14).
- Hardening in range: Windows signature check uses LiteralPath (6.3.0); auto-update flow hardened against relative PATH entries, path traversal and environment-variable interception (6.8.8, 2026-05-31); credential headers no longer sent cross-origin on differential downloads, with a 10-redirect limit (6.8.12).

**Recommendations**
- If the spec picks Electron, name electron-updater 6.8.x as the update mechanism and pin an exact version (6.8.11 is npm `latest`). Do not adopt 7.0.0-alpha, and write the spec so the documented 7.0 breaks are a known future migration.
- Target NSIS on Windows (the Windows-first path), DMG plus ZIP on macOS, and AppImage as the baseline on Linux, since these are the documented auto-update targets.
- Set `autoUpdater.autoDownload = false` and call `checkForUpdates()` then `downloadUpdate()` on user action, instead of `checkForUpdatesAndNotify()`. This fits the no-telemetry-by-default constraint, because the update check is then a disclosed, user-controllable network call.
- Decide `autoInstallOnAppQuit` explicitly in the spec, because its default is true and 7.0 replaces it with `autoInstallEvent`.
- Keep all updater calls in the Electron main process and forward only the event payloads to the renderer over IPC; treat release notes in `UpdateInfo` as untrusted text under the spec's safe-rendering rules.
- Require code signing in the signing section as a precondition for updates: macOS updates do not work unsigned, and Windows NSIS updates are signature-validated.
- Do not call `setFeedURL`; rely on the `publish` config and the generated `app-update.yml`.
- Use a public GitHub Releases or generic HTTPS feed. Avoid the private GitHub provider, which the docs reserve for special cases and which needs a token in the app.
- Serve updates over HTTPS only and avoid NSIS web installers, since 7.0 rejects plain-http feeds and disables web installers by default.
- For update-UI testing, use `dev-app-update.yml` with `forceDevUpdateConfig = true`, and do final testing on an installed build, especially on Windows, as the docs advise.
- When reading the docs, use the copy at the `electron-updater@6.8.11` tag; the master-branch page documents 7.0 and would lead a teammate to write `crossOriginHeaders`, which 6.x does not have.

**current version:** 6.8.11 (npm `latest`, published 2026-10-20). 6.8.12 is published under the `v26` dist-tag (2026-10-26) and 7.0.0-alpha.14 is the pre-release under `next` (2026-11-21).

**api surface**
- Install: add `electron-updater` as a runtime dependency of the app (for example `npm install electron-updater`)
- Import (CommonJS): `const { autoUpdater } = require("electron-updater")`
- Import (ESM/TypeScript): the 6.x docs use a default import and destructure `autoUpdater` from it, for ESM compatibility
- electron-builder `publish` configuration, which generates `app-update.yml` in the packaged app and `latest.yml` / `latest-mac.yml` metadata
- `autoUpdater.autoDownload: boolean` (default true)
- `autoUpdater.autoInstallOnAppQuit: boolean` (default true)
- `autoUpdater.autoRunAppAfterInstall: boolean` (default true)
- `autoUpdater.allowPrerelease: boolean` (default false, GitHub only)
- `autoUpdater.allowDowngrade: boolean` (default false; setting `channel` turns it on)
- `autoUpdater.channel: string | null`
- `autoUpdater.logger: Logger | null` (`info`, `warn`, `error`, optional `debug`; docs recommend electron-log)
- `autoUpdater.forceDevUpdateConfig: boolean` with a `dev-app-update.yml` in the project root, for development testing
- `autoUpdater.disableWebInstaller: boolean` and `autoUpdater.disableDifferentialDownload: boolean`
- `autoUpdater.isUpdateSupported` hook: `(updateInfo: UpdateInfo) => boolean | Promise<boolean>`
- `autoUpdater.checkForUpdates(): Promise<UpdateCheckResult | null>`
- `autoUpdater.checkForUpdatesAndNotify(downloadNotification?): Promise<UpdateCheckResult | null>`
- `autoUpdater.downloadUpdate(cancellationToken?: CancellationToken): Promise<Array<string>>`
- `autoUpdater.quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void`
- `autoUpdater.isUpdaterActive(): boolean`
- `UpdateCheckResult`: `isUpdateAvailable`, `updateInfo`, `downloadPromise?`, `cancellationToken?`
- Events: `checking-for-update`, `update-available` (info), `update-not-available` (info), `download-progress` (`bytesPerSecond`, `percent`, `total`, `transferred`), `update-downloaded` (info plus `downloadedFile`), `update-cancelled` (info), `error` (Error), `login`
- `stagingPercentage` field in `latest.yml` / `latest-mac.yml` for staged rollouts (edited by hand)

**pitfalls**
- The master-branch docs describe 7.0 alpha, not 6.x: they tell you to set `autoUpdater.crossOriginHeaders`, which does not appear in the 6.8.11 docs. The public electron.build site could not be opened, so which version it shows by default is [uncertain].
- 7.0 alpha breaks, per the changelog: native ESM requiring Node.js >=22.12.0; `crossOriginHeaders` required; `quitAndInstall` takes one options object; `autoInstallOnAppQuit` replaced by `autoInstallEvent`; `downloadUpdate()` resolves to `{ updateFile, packageFile? }` instead of an array; `disableWebInstaller` defaults to true; plain-http feeds and https-to-http redirects rejected; `verifyUpdateCodeSignature` deprecated.
- Master docs state a planned v28 change: the `autoInstallEvent` default becomes `"onNextLaunch"` and sha2-only metadata will be rejected.
- Blockmap format: binary `.blockmap` files need electron-updater 7.0.0-alpha.13 or later, so the builder and updater versions must be kept compatible.
- 6.x is CommonJS with no `exports` map, so a named ESM import can fail in some bundler setups; the 6.x docs work around this with a default import.
- `autoDownload` and `autoInstallOnAppQuit` both default to true, so an app that just calls `checkForUpdates()` will download and install silently unless the spec sets them.
- `checkForUpdates()` returns null in an unpackaged app unless `forceDevUpdateConfig` is set, so update UI appears dead in development.
- macOS auto-update does not work on an unsigned app, and a ZIP target must be built alongside the DMG.
- Squirrel.Windows is not supported; only the NSIS target auto-updates on Windows.
- Changing the Windows signing certificate or publisher requires a transition release, per the master docs.
- The GitHub provider is rate-limited (5,000 requests per user per hour, up to 3 per check).
- `stagingPercentage` is not written by electron-builder; it is a manual edit of the metadata file, and a pulled release must be superseded by a higher version number.
- Behaviour changes inside 6.x without a major bump: concurrent downloads limited to 1 (6.3.2), RPM updater no longer uninstalls before updating (6.3.0), Windows and Linux ARM builds stay on ARM (6.6.4), draft releases filtered in the private GitHub provider (6.8.5), cached update file names with path components rejected (6.8.11).
- Differential downloads were unreliable before late 2026: 6.8.10 fixed multi-range downloads falling back to full downloads on real servers, and 6.8.12 fixed credential headers breaking range requests against pre-signed S3/R2 URLs.
- 6.8.12 carries credential-header and redirect hardening but is not the npm `latest` tag, so a plain install gets 6.8.11; why it sits under `v26` only is [uncertain].
- The 6.3.0 LiteralPath signature-check fix is believed to correspond to CVE-2024-39698 [uncertain]; the advisory page could not be opened, so versions before 6.3.0 should simply be avoided.

*As of: 2026-12-02 (npm registry and electron-builder repository read on this date; stable 6.8.11, v26 tag 6.8.12, next 7.0.0-alpha.14)*

**Sources**
- [electron-builder docs source: Auto Update (tag electron-updater@6.8.11)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-updater%406.8.11/website/docs/features/auto-update.md) (official-docs) -- "macOS apps must be code-signed for auto-updating to work (paraphrased by the fetch tool; page lists NSIS, DMG+ZIP, AppImage/DEB/Pacman/RPM as targets and says not to call setFeedURL)"
- [electron-builder docs source: Auto Update (master branch, documents 7.0 alpha)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/features/auto-update.md) (official-docs) -- "macOS application must be signed in order for auto updating to work."
- [npm registry: electron-updater latest](https://registry.npmjs.org/electron-updater/latest) (other) -- ""version": "6.8.11" ... "main": "out/main.js" ... "license": "MIT""
- [npm registry: electron-updater packument (dist-tags and publish times)](https://registry.npmjs.org/electron-updater) (other) -- "latest: 6.8.11; next: 7.0.0-alpha.14; v26: 6.8.12; time 6.8.11: 2026-10-20T21:25:16.751Z"
- [electron-updater CHANGELOG.md (master, 7.0.0-alpha.14 down to 6.3.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/packages/electron-updater/CHANGELOG.md) (repo) -- "`autoUpdater.crossOriginHeaders` is required; `quitAndInstall` takes a single options object; `autoInstallOnAppQuit` is replaced by `autoInstallEvent` (fetch-tool summary of the 7.0 alpha entries)"
- [electron-updater CHANGELOG.md (tag electron-updater@6.8.12)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-updater%406.8.12/packages/electron-updater/CHANGELOG.md) (repo) -- "differential downloads made with single range requests no longer send credential headers"
- [electron-updater source: AppUpdater.ts (tag electron-updater@6.8.11)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-updater%406.8.11/packages/electron-updater/src/AppUpdater.ts) (repo) -- "checkForUpdates(): Promise<UpdateCheckResult | null>"
- [electron-updater source: main.ts (tag electron-updater@6.8.11)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-updater%406.8.11/packages/electron-updater/src/main.ts) (repo) -- "export declare const autoUpdater: AppUpdater"
- [electron-updater source: types.ts (tag electron-updater@6.8.11)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-updater%406.8.11/packages/electron-updater/src/types.ts) (repo) -- "export const DOWNLOAD_PROGRESS = "download-progress"
export const UPDATE_DOWNLOADED = "update-downloaded""
- [electron-updater package.json (tag electron-updater@6.8.11)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-updater%406.8.11/packages/electron-updater/package.json) (repo) -- ""name": "electron-updater", "version": "6.8.11", "main": "out/main.js""


### Official documentation: Tauri updater plugin
*Find the OFFICIAL documentation for "Tauri updater plugin": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The Tauri updater plugin is the official `tauri-plugin-updater` Rust crate plus the `@tauri-apps/plugin-updater` JavaScript package; the current stable version of both is 2.14.1 (28 Oct 2026), with a 3.0.0-alpha line that the spec should not target. It is enabled with `tauri add updater`, a minisign key pair from `tauri signer generate`, `bundle.createUpdaterArtifacts: true`, and a `plugins.updater` block holding `pubkey` and HTTPS `endpoints`, plus the `updater:default` permission. The app-side surface is `check()` returning `Update | null`, then `download` / `install` / `downloadAndInstall` with Started/Progress/Finished events, then `relaunch()` from the process plugin. Update signatures are mandatory and separate from OS code signing, and on Windows (this build's first platform) the app exits when the installer starts. The tauri.app docs site refused connections here, so the guide was read from its source file in the official tauri-apps/tauri-docs repository.

**Key findings**
- Current stable is 2.14.1 for both packages: crates.io reports max_stable_version 2.14.1 (published 2026-10-28) and npm dist-tags.latest is 2.14.1 (published 2026-10-28T00:05Z).
- A pre-release line exists: 3.0.0-alpha.3 (2026-10-14), with a declared rust_version of 1.95 against 1.90 for 2.14.1.
- npm 2.14.1 depends on `@tauri-apps/api` ^2.12.0.
- Install is `npm run tauri add updater` (or `cargo tauri add updater`). The manual route is `cargo add tauri-plugin-updater --target 'cfg(any(target_os = "macos", windows, target_os = "linux"))'` plus `npm install @tauri-apps/plugin-updater`.
- Rust registration goes in `lib.rs` under `#[cfg(desktop)]`: `app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;`. The plugin supports Windows, macOS and Linux only.
- Signing keys come from `tauri signer generate -w ~/.tauri/myapp.key`. The public key goes in `tauri.conf.json` as key content, not a file path. Losing the private key means no further updates can reach existing installs.
- Build-time variables are `TAURI_SIGNING_PRIVATE_KEY` (key content or path) and the optional `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. The guide states `.env` files do not work; on Windows they are set with PowerShell `$env:`.
- `bundle.createUpdaterArtifacts` is `true` for new apps or `"v1Compatible"` when migrating from v1; the guide says the setting will be removed in v3.
- v2 artifacts are `.sig` files beside the NSIS and MSI installers on Windows, `myapp.app.tar.gz` + `.sig` on macOS, and `myapp.AppImage` + `.sig` on Linux.
- Plugin config keys (from `config.rs` on the v2 branch): `pubkey` (required), `endpoints`, `dangerousInsecureTransportProtocol`, `dangerousAcceptInvalidCerts`, `dangerousAcceptInvalidHostnames`, `requireSignedVersion`, `allowDowngrades` (all booleans default false), and `windows.installMode` / `windows.installerArgs`.
- `windows.installMode` accepts `passive` (default, progress bar and no interaction), `basicUi` (needs user interaction) and `quiet` (no feedback, generally not recommended).
- Endpoints must be HTTPS in release builds unless `dangerousInsecureTransportProtocol` is true; a non-HTTPS endpoint returns `Error::InsecureTransportProtocol` in release and only warns in debug.
- Endpoint URLs support `{{current_version}}`, `{{target}}` (linux, windows, darwin) and `{{arch}}` (x86_64, i686, aarch64, armv7). The next endpoint is tried only on a non-2XX status.
- Static JSON manifest: `version`, `platforms.<OS-ARCH>.url` and `platforms.<OS-ARCH>.signature` are required; `notes` and `pub_date` (RFC 3339) are optional. `signature` is the content of the `.sig` file, and the whole file is validated before the version is compared.
- Dynamic server: respond 204 No Content for no update, or 200 with JSON where `url`, `version` and `signature` are required.
- The `updater:default` permission set contains exactly `allow-check`, `allow-download`, `allow-install` and `allow-download-and-install`.
- Default Cargo features are `rustls-tls`, `system-proxy` and `zip`; `native-tls` and `native-tls-vendored` are optional.
- The v2-branch README states a minimum Rust version of 1.94, while crates.io records 1.90 for 2.14.1 [uncertain: the README may describe unreleased branch state].

**Recommendations**
- In the auto-update section, name `tauri-plugin-updater` / `@tauri-apps/plugin-updater` on the 2.x stable line (2.14.1 as of 2 Dec 2026) and tell the teammate to keep the crate and npm package on the same version; do not target 3.0.0-alpha.
- Specify a user-initiated or prompted flow: `check()`, show `version` and `body`, `downloadAndInstall` with a progress bar driven by Started/Progress/Finished, then `relaunch()`. This is my suggestion, as it fits the no-tracking-by-default constraint better than a silent background check.
- State in the telemetry section that an update check is an outbound request that sends the current version, target and arch to the endpoint when the URL uses those variables, and give it an on/off setting.
- Treat release notes (`Update.body`) and `rawJson` as untrusted text and route them through the spec's safe-rendering rules.
- For Windows first, keep `installMode` at the default `passive`, and require the app to finish or checkpoint engine work before install because the app exits when the installer launches. Block or warn on installing while a harnessify run is live (my inference from the Windows exit behaviour).
- Describe the two signing layers separately: the mandatory updater minisign key, and OS code signing (Authenticode, Apple notarization), which the updater does not replace.
- Require the private key to live in CI secrets as `TAURI_SIGNING_PRIVATE_KEY`, with an offline backup, since a lost key strands every existing install.
- Use HTTPS endpoints only and leave `dangerousInsecureTransportProtocol`, `dangerousAcceptInvalidCerts`, `dangerousAcceptInvalidHostnames` and `allowDowngrades` at false; consider `requireSignedVersion: true` for a new app with no legacy signatures.
- Recommend a static JSON manifest on a release host as the simplest endpoint, and note that every platform entry must be valid or the check fails for all platforms.
- Grant `updater:default` only in the main window's capability file, and add the process plugin permission needed for `relaunch()`.
- Because publishing is out of scope, present all of this as design guidance with yes/no roadmap checks (for example: 'Does the app show the new version and notes before installing?').
- Avoid describing Linux coverage beyond AppImage as settled; the official guide documents AppImage, and the changelog's Deb/RPM mentions are not reflected in it.

**current version:** 2.14.1 (Rust crate tauri-plugin-updater and npm @tauri-apps/plugin-updater, both released 2026-10-28). Pre-release 3.0.0-alpha.3 exists and is not stable.

**api surface**
- CLI: `npm run tauri add updater` / `cargo tauri add updater`
- CLI: `tauri signer generate -w <path>` to create the update signing key pair
- Build environment: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
- tauri.conf.json: `bundle.createUpdaterArtifacts: true`
- tauri.conf.json: `plugins.updater.pubkey`, `plugins.updater.endpoints` (HTTPS, with `{{target}}`, `{{arch}}`, `{{current_version}}`)
- tauri.conf.json: `plugins.updater.windows.installMode` (`passive` | `basicUi` | `quiet`) and `windows.installerArgs`
- tauri.conf.json (optional hardening): `plugins.updater.requireSignedVersion`; `allowDowngrades` left false
- Capability: `updater:default` (allow-check, allow-download, allow-install, allow-download-and-install)
- Rust: `tauri_plugin_updater::Builder::new().build()` registered under `#[cfg(desktop)]`
- Rust (optional): `UpdaterExt` with `app.updater()?.check().await?`, `download_and_install(progress, finished)`, `updater_builder()` with `on_before_exit`, `endpoints`, `pubkey`, `timeout`, `proxy`, `header`, `version_comparator`
- JS: `check(options?: CheckOptions): Promise<Update | null>` with `headers`, `timeout`, `proxy`, `target`
- JS: `Update` fields `currentVersion`, `version`, `date`, `body`, `rawJson`
- JS: `Update.download(onEvent?, options?)`, `Update.install(options?)`, `Update.downloadAndInstall(onEvent?, options?)`, `Update.close()`
- JS: `DownloadEvent` union: `Started` (`contentLength?`), `Progress` (`chunkLength`), `Finished`
- JS: install option `restartAfterInstall` (Windows; default true)
- JS: `relaunch()` from `@tauri-apps/plugin-process` after install on macOS and Linux
- Server: static JSON manifest (`version`, `platforms.<OS-ARCH>.url`, `.signature`) or dynamic endpoint (204 for none; 200 with `url`, `version`, `signature`)

**pitfalls**
- Breaking in 2.12.0: `allowDowngrades` was removed from the JS `check` call and is now only `plugins.updater.allowDowngrades` in config (default false, ignored when a custom default version comparator is set). Code written against 2.8–2.11 that passes it to `check()` no longer works.
- Breaking in 2.5.0: `UpdaterBuilder::new` was removed; use `UpdaterExt::updater_builder`.
- 2.10.0 moved to `reqwest` 0.13; apps using `UpdaterBuilder::configure_client` must match that `reqwest` version.
- 2.13.0 raised the plugin's MSRV to 1.90, and the v2-branch README now says 1.94 [uncertain: which applies to 2.14.1]; pin the Rust toolchain in the spec's packaging section.
- 2.13.1, 2.13.3 and 2.14.1 changed public error types or messages through dependency bumps (`windows-rs`, `minisign-verify` 0.3, `zip` 9); do not match on error strings.
- 2.13.3 rejects non-canonical minisign signatures, so sign releases with a current Tauri CLI.
- Since 2.14.0, `Update::install` verifies package bytes before installing, and `Updater::check` returns `None` rather than a target error when the release is not an update and has no entry for the current target.
- Windows: the app exits when the installer launches. Use `on_before_exit` for clean-up; a declined UAC prompt surfaces as an installer launch error such as 'Access is denied' (2.14.0).
- macOS and Linux: the new version does not run until the app is relaunched.
- macOS: versions before 2.13.2 could delete the installed app on a failed install; require 2.13.2 or later.
- Linux: AppImage updates failed with `os error 18` when the temp directory was a separate mount until 2.14.0; payloads that are not an AppImage are rejected.
- `pubkey` must be the key content, not a file path, and `.env` files are not read for the signing variables.
- One malformed platform entry in the static JSON breaks the update check for every platform.
- `Update.available` is deprecated and always true; test for `check()` returning `null`.
- `createUpdaterArtifacts` is slated for removal in v3 and the 3.0 alphas are already published, so the spec should pin the 2.x line and flag v3 as a future migration.
- Custom URL variables are not supported in endpoints; only a custom `{{target}}` can be set.
- The official guide says downgrades need a Rust `version_comparator` override and does not mention the `allowDowngrades` config key; the guide lags the 2.12.0 changelog here.
- Deb/RPM/NSIS/MSI 'all bundle types' support appears in the 2.10.0 changelog, but the guide documents only AppImage for Linux [uncertain: whether Deb/RPM self-update is supported for production use].

*As of: 2026-12-02 (tauri-plugin-updater and @tauri-apps/plugin-updater 2.14.1, released 2026-10-28)*

**Sources**
- [Tauri docs: Updater plugin guide (source file updater.mdx in the official tauri-apps/tauri-docs repo, v2 branch; the rendered page at https://v2.tauri.app/plugin/updater/ refused connections through the proxy)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/updater.mdx) (official-docs) -- "`.env` files do _not_ work!"
- [tauri-plugin-updater CHANGELOG (tauri-apps/plugins-workspace, v2 branch)](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/updater/CHANGELOG.md) (repo) -- "**Breaking change:** the `allowDowngrades` option was removed from the `check` command"
- [tauri-plugin-updater README (tauri-apps/plugins-workspace, v2 branch)](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/updater/README.md) (repo) -- "This plugin requires a Rust version of at least **1.94**"
- [Updater plugin JavaScript API source (guest-js/index.ts)](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/updater/guest-js/index.ts) (repo) -- "function check(options?: CheckOptions): Promise<Update | null>"
- [Updater plugin config source (src/config.rs)](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/updater/src/config.rs) (repo) -- "`allowDowngrades` (alias `allow-downgrades`), bool, default false (as summarised by the fetch tool; not a verbatim excerpt)"
- [Updater plugin default permission set (permissions/default.toml)](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/updater/permissions/default.toml) (repo) -- "The full workflow from checking for updates to installing them is enabled."
- [Updater plugin Cargo.toml (v2 branch)](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/updater/Cargo.toml) (repo) -- "Package version 2.14.1; default features rustls-tls, system-proxy, zip (as summarised by the fetch tool; not a verbatim excerpt)"
- [crates.io API: tauri-plugin-updater](https://crates.io/api/v1/crates/tauri-plugin-updater) (other) -- "max_stable_version: 2.14.1 (updated_at 2026-10-28T00:04:11Z)"
- [npm registry: @tauri-apps/plugin-updater](https://registry.npmjs.org/@tauri-apps/plugin-updater) (other) -- "dist-tags.latest: 2.14.1 (published 2026-10-28T00:05:15.953Z)"


### Official documentation: Tauri shell and sidecar plugin
*Find the OFFICIAL documentation for "Tauri shell and sidecar plugin": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The Tauri shell plugin (`tauri-plugin-shell` on crates.io, `@tauri-apps/plugin-shell` on npm) is at stable 2.6.0, released 2026-10-28, and is the official way for a Tauri 2 app to spawn child processes and bundled sidecar binaries. It is installed with `tauri add shell` and registered with `.plugin(tauri_plugin_shell::init())`. JavaScript-side use is gated by capability permissions with a per-command scope (`name`, `cmd`, `args`, `sidecar`). For Harnessify, if the spec picks Tauri, the engine would be reached either as a bundled sidecar (`bundle.externalBin` plus `Command.sidecar` / `app.shell().sidecar`) or as a scoped external command (`Command.create`), using `spawn()` with line-by-line stdout events for live progress. The main cost is that a Node/TypeScript engine is not a native binary: Tauri's own Node sidecar guide requires compiling it to a per-target-triple executable first, and warns that its short-lived example is not the pattern for long-lived processes. The rendered v2.tauri.app pages were unreachable from this environment, so the docs were read from the official docs source repository (tauri-apps/tauri-docs, v2 branch).

**Key findings**
- Current stable is 2.6.0 for both the Rust crate and the npm package; crates.io shows it created 2026-10-28 with MSRV 1.90 and not yanked. Rust and JS package versions have been kept in sync since 2.2.0.
- A 3.0.0-alpha line exists (3.0.0-alpha.3, 2026-10-14, MSRV 1.95); it is pre-release and should not be targeted.
- Tauri core stable is 2.13.0 (2026-11-28, MSRV 1.92). The npm plugin 2.6.0 depends on `@tauri-apps/api` `^2.12.0`.
- Install: `npm run tauri add shell` (or `cargo tauri add shell`); manual route is `cargo add tauri-plugin-shell` plus `npm install @tauri-apps/plugin-shell`, then `.plugin(tauri_plugin_shell::init())` in `src-tauri/src/lib.rs`.
- Sidecar config: list binaries under `bundle.externalBin` in `tauri.conf.json`; relative paths resolve from `src-tauri`. A file with the same name plus a `-$TARGET_TRIPLE` suffix must exist (for example `my-sidecar-x86_64-unknown-linux-gnu`, with `.exe` on Windows). The triple comes from `rustc --print host-tuple` (Rust 1.84+), or by parsing `rustc -Vv` on older versions.
- Naming differs by side: Rust takes the filename only (`app.shell().sidecar("my-sidecar")`), while JavaScript takes the `externalBin` string (`Command.sidecar('binaries/my-sidecar')`).
- Permissions: `shell:allow-execute` covers `execute()` and `shell:allow-spawn` covers `spawn()`. Separate identifiers exist for `shell:allow-kill` and `shell:allow-stdin-write`, each with a `deny-` twin. The default set only allows `open` for http(s), tel and mailto links.
- Scope entry shape is `{ name, cmd, sidecar?, args? }`. `args: true` allows any arguments, `false` or unset allows none, and an array lists fixed strings or `{ "validator": "<regex>" }` entries that must match in order.
- JS API: `Command.create(program, args?, options?)`, `Command.sidecar(program, args?, options?)`, `command.spawn(): Promise<Child>`, `command.execute(): Promise<ChildProcess>`, `command.stdout.on('data')`, `command.stderr.on('data')`, `command.on('close' | 'error')`, `child.write()`, `child.kill()`, `child.pid`. `SpawnOptions` is `{ cwd?, env?, encoding?, processGroup? }`.
- Rust API: `Command` has `arg`, `args`, `env`, `envs`, `env_clear`, `current_dir`, `set_raw_out`, `set_process_group`, `kill_on_drop`, `spawn() -> (Receiver<CommandEvent>, CommandChild)`, `status()`, `output()`. `CommandEvent` is `Stdout(Vec<u8>)`, `Stderr(Vec<u8>)`, `Error(String)`, `Terminated(TerminatedPayload { code, signal })`. `CommandChild` has `write`, `kill`, `pid`.
- Output is delivered one event per line by default, split on `\n` or `\r`; raw mode (`set_raw_out(true)` or `encoding: 'raw'`) delivers unsplit byte chunks.
- On Windows the plugin always sets `CREATE_NO_WINDOW`, so a spawned CLI shows no console window. The sidecar path is resolved next to the app executable, with `.exe` appended.
- The plugin kills tracked child processes on app exit (`RunEvent::Exit`). Version 2.5.0 added `processGroup` / `set_process_group` to kill the whole process tree (job object on Windows, process group on POSIX); 2.6.0 added Rust-only `kill_on_drop`.
- Tauri's Node.js sidecar guide compiles the Node app with `@yao-pkg/pkg` and renames the output with the target triple. It states the guide is desktop-only, and that its example is short-lived and one command at a time, so long-lived apps should consider other IPC such as stdin/stdout, a localhost server or local sockets.

**Recommendations**
- If the spec picks Tauri, name the shell plugin 2.6.0 on Tauri 2.13.x as the engine-connection mechanism and pin to the 2.x line; avoid 3.0.0-alpha.
- Use `spawn()` rather than `execute()` for runs. `execute()` only returns collected output at the end, while `spawn()` gives per-line stdout/stderr events plus `close` and `error`, which suits a live progress view.
- Enable `processGroup` (JS) or `set_process_group(true)` (Rust) for the engine process, so that cancel kills the whole tree. Without it only the direct child is killed, and the engine itself starts provider CLIs.
- Prefer spawning from Rust behind a small set of app-defined commands that build the argument list themselves. Since 2.2.1 Rust-side calls are not scope-validated, so the Rust code must do its own argument checking and never pass webview-supplied strings straight through.
- If spawning from JavaScript instead, write a tight scope: one named entry for the engine, fixed argument strings where possible, anchored validators for the variable ones, and never `args: true`. Grant only the identifiers used (`shell:allow-spawn`, `shell:allow-kill`, and `shell:allow-stdin-write` only if stdin is used).
- State the Tauri cost honestly in the stack section. A Node 22 engine must either be compiled into one sidecar binary per target triple (Windows, macOS Intel and Arm, Linux), or the app must spawn a user-installed `harnessify` or `node` via `Command.create`, which adds a Node prerequisite and PATH discovery. Electron ships Node already, which is relevant to acceptance criterion 13.
- Do not use `shell.open` for links or revealing artifacts; use the opener plugin (`tauri-plugin-opener`) and keep the shell plugin's `open` disabled.
- Treat stdout and stderr lines as untrusted text in the renderer. Decode as UTF-8 and handle `CommandEvent::Error` / the `error` event for decode failures.
- Do not describe any engine flag or output format in the spec on the strength of this research; the plugin only transports bytes, and what the engine emits must be cited from the attached engine documents.

**current version:** tauri-plugin-shell 2.6.0 (crate) and @tauri-apps/plugin-shell 2.6.0 (npm), released 2026-10-28; Tauri core 2.13.0. A 3.0.0-alpha.3 pre-release exists and is not stable.

**api surface**
- Install: `npm run tauri add shell`, or `cargo add tauri-plugin-shell` plus `npm install @tauri-apps/plugin-shell`
- Register: `tauri::Builder::default().plugin(tauri_plugin_shell::init())` in `src-tauri/src/lib.rs`
- Config: `bundle.externalBin: ["binaries/<name>"]` in `src-tauri/tauri.conf.json`, with the file `src-tauri/binaries/<name>-<target-triple>[.exe]`
- Capability file `src-tauri/capabilities/default.json`: `{ "identifier": "shell:allow-spawn", "allow": [{ "name": "binaries/<name>", "sidecar": true, "args": [ ... ] }] }`
- Permission identifiers: `shell:allow-spawn`, `shell:allow-execute`, `shell:allow-kill`, `shell:allow-stdin-write` (each with a `deny-` twin); `shell:allow-open` is not to be used
- Scope entry fields: `name`, `cmd`, `sidecar`, `args` (`true`, `false`, or an array of strings and `{ "validator": "<regex>" }`)
- JS: `Command.sidecar(program, args?, options?)` and `Command.create(program, args?, options?)` from `@tauri-apps/plugin-shell`
- JS: `command.spawn(): Promise<Child>`, `command.execute(): Promise<ChildProcess>`, `command.stdout.on('data', cb)`, `command.stderr.on('data', cb)`, `command.on('close', cb)`, `command.on('error', cb)`
- JS: `child.pid`, `child.write(data)`, `child.kill()`
- JS `SpawnOptions`: `cwd`, `env`, `encoding` (including `'raw'`), `processGroup`
- Rust: `use tauri_plugin_shell::ShellExt; app.shell().sidecar("<name>")` and `app.shell().command("<program>")`
- Rust `Command`: `arg`, `args`, `env`, `envs`, `env_clear`, `current_dir`, `set_raw_out`, `set_process_group`, `kill_on_drop`, `spawn`, `status`, `output`
- Rust: `tauri_plugin_shell::process::CommandEvent::{Stdout, Stderr, Error, Terminated}`, `TerminatedPayload { code, signal }`, `CommandChild::{write, kill, pid}`
- Companion for links and files: `tauri-plugin-opener` (`openUrl`, `openPath`) instead of `shell.open`

**pitfalls**
- A Node/TypeScript engine cannot be a sidecar as-is: `externalBin` expects a native executable per target triple, so the engine must be compiled (the official guide uses `@yao-pkg/pkg`) once per OS and architecture. The guide's rename script only works for the host architecture.
- The official Node sidecar guide says its example is short-lived and handles one command at a time, and that long-lived apps should consider other IPC methods; it gives no worked long-running pattern.
- Sidecar naming mismatch: Rust `sidecar()` takes only the filename, while JS `Command.sidecar()` and the capability `name` take the `externalBin` path such as `binaries/my-sidecar`. Mixing them up produces a not-allowed or not-found error.
- `execute()` and `spawn()` need different permissions (`shell:allow-execute` vs `shell:allow-spawn`); `kill()` and `write()` need `shell:allow-kill` and `shell:allow-stdin-write`. None are in the default permission set.
- Arguments must match the capability exactly and in order; since 2.0.0-rc.0 validators match the whole string. `args` unset means no arguments are allowed.
- Security fix in 2.2.1: the default `open` validation regex was previously skipped when the `open` config was unset. The same release states that Rust calls through `ShellExt::shell()` are no longer scope-validated, so Rust-side spawning has no capability safety net.
- `Shell::open` is deprecated since 2.1.0 in favour of `tauri-plugin-opener`; the shell docs page redirects readers to the Opener plugin.
- Killing: without `processGroup` / `set_process_group(true)` (added in 2.5.0), `kill()` ends only the direct child, leaving grandchildren running. `kill_on_drop` (2.6.0) is Rust-only, defaults to false and has no effect on JS-spawned processes.
- Output handling: default mode splits on both `\n` and `\r` and expects UTF-8, with decode failures surfacing as `CommandEvent::Error`. Before 2.4.1 the close event could fire before the last stdout/stderr output on fast-exiting processes.
- Windows: sidecars with dots in the filename were broken before 2.3.1. The plugin always sets `CREATE_NO_WINDOW`, so the CLI cannot show its own console.
- MSRV is moving: 2.4.0 raised the plugin MSRV to 1.90, Tauri 2.13.0 needs Rust 1.92, and the v2-branch README already says 1.94 (unreleased). `rustc --print host-tuple` needs Rust 1.84+.
- Breaking changes from Tauri 1: `@tauri-apps/api/shell` and `tauri::api::process` were removed, the allowlist was replaced by capability files, and `tauri > bundle` moved to top-level `bundle`. During the v2 betas the scope property `command` was renamed to `cmd`.
- [uncertain] A GitHub issue (tauri-apps/tauri #15134) is titled as reporting that the NSIS installer does not replace an `externalBin` sidecar on reinstall; the issue page returned 403 and was not read, so its status and scope are unverified.
- [uncertain] Bundled sidecar binaries are generally expected to need code signing along with the app on Windows and macOS; this was not checked against a Tauri signing page in this research.

*As of: 2026-12-02 (tauri-plugin-shell 2.6.0 released 2026-10-28; tauri 2.13.0 released 2026-11-28)*

**Sources**
- [Tauri docs source: Embedding External Binaries (sidecar) — rendered at v2.tauri.app/develop/sidecar](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/sidecar.mdx) (official-docs) -- "a binary with the same name and a `-$TARGET_TRIPLE` suffix must exist on the specified path."
- [Tauri docs source: Shell plugin — rendered at v2.tauri.app/plugin/shell](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/shell.mdx) (official-docs) -- ".plugin(tauri_plugin_shell::init())"
- [Tauri docs source: Node.js as a sidecar — rendered at v2.tauri.app/learn/sidecar-nodejs](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/learn/sidecar-nodejs.mdx) (official-docs) -- "any other tool that can compile JavaScript or Typescript into a binary application will work."
- [Tauri docs source: Upgrade from Tauri 1.0](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/migrate/from-tauri-1.mdx) (official-docs) -- "`@tauri-apps/api/shell` module removed. Use `@tauri-apps/plugin-shell` instead."
- [Tauri docs source: Opener plugin](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/opener.mdx) (official-docs) -- "cargo add tauri-plugin-opener"
- [plugins-workspace: shell plugin CHANGELOG.md (v2 branch)](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/CHANGELOG.md) (repo) -- "Latest: 2.6.0 — added a `kill_on_drop` option (paraphrased by the fetch tool; 2.5.0 added `processGroup`, 2.2.1 fixed the `open` validation vulnerability)"
- [plugins-workspace: shell plugin README.md (v2 branch)](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/README.md) (repo) -- "This plugin requires a Rust version of at least **1.94**"
- [plugins-workspace: shell plugin guest-js/index.ts (JS API source)](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/guest-js/index.ts) (repo) -- "has a scope configuration that forces you to restrict the programs and arguments that can be used."
- [plugins-workspace: shell plugin permissions reference](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/permissions/autogenerated/reference.md) (repo) -- "`shell:allow-spawn`: Enables the spawn command without any pre-configured scope."
- [plugins-workspace: shell plugin src/process/mod.rs (Rust Command API)](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/src/process/mod.rs) (repo) -- "With `process_group` enabled this kills the whole process group (POSIX) or job object (Windows)."
- [plugins-workspace: shell plugin src/lib.rs](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/src/lib.rs) (repo) -- "#[deprecated(since = "2.1.0", note = "Use tauri-plugin-opener instead.")]"
- [crates.io API: tauri-plugin-shell](https://crates.io/api/v1/crates/tauri-plugin-shell) (other) -- "max_stable_version: 2.6.0; 2.6.0 created_at 2026-10-28, rust_version 1.90"
- [npm registry: @tauri-apps/plugin-shell latest](https://registry.npmjs.org/@tauri-apps/plugin-shell/latest) (other) -- "version 2.6.0; dependency `@tauri-apps/api` `^2.12.0`; license MIT OR Apache-2.0"
- [crates.io API: tauri](https://crates.io/api/v1/crates/tauri) (other) -- "max_stable_version: 2.13.0; created_at 2026-11-28, rust_version 1.92"


### Official documentation: Microsoft code signing (Trusted Signing and SmartScreen)
*Find the OFFICIAL documentation for "Microsoft code signing (Trusted Signing and SmartScreen)": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Microsoft's managed code-signing service is now called Azure Artifact Signing; it was formerly Trusted Signing, and the Microsoft Learn docs live under /azure/artifact-signing. It is a non-versioned Azure service enabled by registering the Microsoft.CodeSigning resource provider, creating an account (Basic or Premium), passing identity validation in the Azure portal, and creating a Public Trust certificate profile. Signing runs on Windows through SignTool with the Artifact Signing dlib and a metadata.json file, or through the azure/artifact-signing-action@v2 GitHub Action. Both Tauri (bundle.windows.signCommand) and electron-builder (Azure signing options) wrap that same path. For this Windows-first spec the key point is that no certificate type gives instant SmartScreen trust: EV stopped bypassing SmartScreen in 2024, Artifact Signing builds reputation over time, and only Microsoft Store distribution avoids first-download warnings. Individual developers can only use Public Trust if they are in the United States or Canada, so the spec needs a fallback path.

**Key findings**
- Naming: the service is 'Artifact Signing' in the current Microsoft Learn docs (overview ms.date 01/02/2026). The Tauri docs say it was 'previously called Azure Code Signing/Azure Trusted Signing'. Client tooling was renamed to match: az extension 'artifact-signing', NuGet 'Microsoft.ArtifactSigning.Client', WinGet 'Microsoft.Azure.ArtifactSigningClientTools', GitHub Action 'azure/artifact-signing-action', and roles 'Artifact Signing Identity Verifier' and 'Artifact Signing Certificate Profile Signer'.
- Unchanged identifiers: the Azure resource provider is still 'Microsoft.CodeSigning', the dlib file is still 'Azure.CodeSigning.Dlib.dll', and endpoints are still https://<region>.codesigning.azure.net (for example eus, wus2, weu, neu).
- Eligibility (quickstart, ms.date 05/21/2026): Public Trust is available to organizations in the United States, Canada, European Union, United Kingdom, Australia, New Zealand, Japan, South Korea, Singapore, Switzerland, Norway and Israel. 'Individual developers must be located in the United States or Canada', and the billing account must have Account Type 'Individual'.
- Identity validation can only be completed in the Azure portal, not the Azure CLI. The quickstart says processing 'takes from 1 to 30 business days'. Renewal opens 60 days before expiry and can take 1-20 business days; if it lapses, certificate renewal stops and signing halts.
- Certificates are short-lived: 'Artifact Signing certificates are renewed daily and are valid for only 72 hours' (certificate management page, ms.date 09/30/2026). RFC 3161 timestamping is therefore required in practice; the recommended endpoint is http://timestamp.acs.microsoft.com.
- Keys are held in FIPS 140-3 level 3 HSMs with zero-touch lifecycle management, so no hardware token is needed. The file is hashed locally ('Your file never leaves your endpoint').
- SignTool setup (integrations page, ms.date 05/14/2026): Windows SDK SignTool with the minimum version printed as '10.0.2261.755', the .NET 8.0 Runtime, and the Microsoft.ArtifactSigning.Client dlib (latest on NuGet: 1.0.151). The page states the '20348 Windows SDK version isn't supported with our dlib'.
- Authentication uses DefaultAzureCredential. The signer needs the 'Artifact Signing Certificate Profile Signer' role, and a region/endpoint mismatch 'commonly causes a 403 Forbidden error'.
- GitHub Action: azure/artifact-signing-action@v2 runs only on Windows runners (windows-2022 and windows-2025; Windows Arm is not supported). It recommends OpenID Connect via azure/login.
- SmartScreen (Microsoft Learn, ms.date 05/04/2026): it evaluates publisher reputation and file-hash reputation. 'EV certificates no longer bypass SmartScreen.' With Artifact Signing, 'reputation accumulates over time based on download volume and behavior'. 'Unsigned files must build reputation anew with every update.' There is no manual submission mechanism for consumer endpoints, and building reputation can take several weeks and hundreds of clean installs.
- Smart App Control on Windows 11 'will block execution of unsigned files unless the file has a positive reputation', and it applies to all executables, not only downloaded ones.
- Code signing options (Microsoft Learn, ms.date 04/20/2026): Artifact Signing costs 'Approximately $9.99/month' and is 'Recommended for non-Store distribution'. OV certificates cost $150-300/year and need HSM key storage since June 2023. EV costs $400+/year with the same SmartScreen behaviour as OV since 2024. Microsoft Store distribution shows no warnings. The page points open-source projects to SignPath Foundation for free signing.
- The Artifact Signing FAQ (ms.date 11/17/2026) says it does not issue EV certificates and has no plan to. A custom Common Name or Organization is not supported: the CN is always the validated legal name. Billing is not prorated, and the pricing page says billing starts when the account is created.
- Tauri v2 docs: signing uses bundle.windows.signCommand with the 'artifact-signing-cli' cargo tool and the AZURE_CLIENT_ID, AZURE_CLIENT_SECRET and AZURE_TENANT_ID environment variables. The docs recommend Windows 11 SDK 10.0.26100.0 or later and .NET 8.
- electron-builder (master source): the Azure signing config takes type 'azure', publisherName as a full Distinguished Name, endpoint, certificateProfileName and codeSigningAccountName. The timestamp server defaults to http://timestamp.acs.microsoft.com. The signtool /dlib integration arrived in toolsets.winCodeSign 1.3.0, and the legacy PowerShell integration is deprecated.
- [uncertain] The Azure pricing page could not be opened. Its search-result text gave Basic 5,000 and Premium 100,000 signatures per month, with one and ten certificate profiles of each type respectively. The Premium price was not confirmed.
- [uncertain] The Microsoft blog post announcing general availability and the rename (reported as January 2026) could not be opened; the date comes from a search result only.

**Recommendations**
- In the signing section, name the service 'Azure Artifact Signing (formerly Trusted Signing)' and cite learn.microsoft.com/azure/artifact-signing. Use the new tool names throughout.
- Make Artifact Signing (Public Trust profile, Basic tier) the primary Windows signing path, run in CI on a Windows runner with azure/artifact-signing-action@v2 and OpenID Connect login rather than a stored client secret where possible.
- State eligibility as a precondition: the publisher must be an organization in a supported country or an individual in the United States or Canada. Record a fallback for anyone else: an OV certificate on an HSM or cloud key service, SignPath Foundation for the open-source repo, or Microsoft Store distribution.
- Do not recommend an EV certificate for SmartScreen reasons; Microsoft says the premium is 'no longer justified'.
- Write the SmartScreen expectation honestly: early downloads will show 'Windows protected your PC' with the verified publisher name until reputation builds. Sign every release with the same identity, never modify files after signing, and warn early testers and the demo audience.
- Always timestamp with http://timestamp.acs.microsoft.com using SHA256, because certificates last 72 hours and untimestamped signatures expire with them.
- Start identity validation early (up to 30 business days) and put the renewal window (60 days before expiry) on the release checklist.
- Do not hard-pin the leaf certificate in update verification, because it rotates daily. Verify the updater against the stable publisher subject (the validated legal name) or the updater's own signature scheme.
- For the stack-specific hook, cite Tauri's bundle.windows.signCommand with artifact-signing-cli, or electron-builder's Azure signing options with a full Distinguished Name as publisherName. Check the exact flags against the tool version pinned at build time.
- Keep Azure credentials in CI secrets only; this matches the build's rule that secrets are never displayed.
- Avoid describing unsigned or self-signed installers as acceptable for public release: Smart App Control blocks unsigned files and self-signed certificates block installation for public users.

**current version:** Azure Artifact Signing is a generally available Azure service with no version number (renamed from Trusted Signing; general availability reported as January 2026 [uncertain]). Current client pieces: Microsoft.ArtifactSigning.Client dlib 1.0.151 on NuGet, GitHub Action azure/artifact-signing-action@v2, Azure CLI extension 'artifact-signing', .NET 8.0 Runtime, and Windows SDK SignTool (docs print the minimum as '10.0.2261.755', which is probably a typo for 10.0.22621.755 [uncertain]; Tauri recommends SDK 10.0.26100.0 or later).

**api surface**
- az provider register --namespace "Microsoft.CodeSigning"
- az extension add --name artifact-signing
- az artifact-signing create -n <Account> -l <region> -g <ResourceGroup> --sku Basic
- az artifact-signing certificate-profile create -g <ResourceGroup> --account-name <Account> -n <Profile> --profile-type PublicTrust --identity-validation-id <guid>
- Azure portal only: identity validation request and renewal (needs the 'Artifact Signing Identity Verifier' role)
- Role assignment: 'Artifact Signing Certificate Profile Signer' on the certificate profile for the CI identity
- winget install -e --id Microsoft.Azure.ArtifactSigningClientTools (or nuget install Microsoft.ArtifactSigning.Client -x)
- metadata.json: { "Endpoint": "https://<region>.codesigning.azure.net", "CodeSigningAccountName": "...", "CertificateProfileName": "...", optional "CorrelationId", optional "ExcludeCredentials": [...] }
- signtool.exe sign /v /debug /fd SHA256 /tr "http://timestamp.acs.microsoft.com" /td SHA256 /dlib "<dlib folder>\x64\Azure.CodeSigning.Dlib.dll" /dmdf "<path>\metadata.json" <file>
- GitHub Actions: azure/login@v3 with OpenID Connect, then azure/artifact-signing-action@v2 with endpoint, signing-account-name, certificate-profile-name, files-folder, files-folder-filter, file-digest: SHA256, timestamp-rfc3161: http://timestamp.acs.microsoft.com, timestamp-digest: SHA256
- Environment credentials for non-OIDC use: AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET
- If Tauri: tauri.conf.json bundle.windows.signCommand = "artifact-signing-cli -e <endpoint> -a <account> -c <profile> -d <description> %1" (tool installed with cargo install artifact-signing-cli)
- If Electron: electron-builder Azure signing config (search results name the key win.azureSignOptions) with type 'azure', publisherName as a full Distinguished Name, endpoint, certificateProfileName, codeSigningAccountName, and optional timestampRfc3161 and additionalMetadata

**pitfalls**
- Rename: Trusted Signing became Artifact Signing. Older guides, package names, action names and role names using the old name are stale, yet the resource provider (Microsoft.CodeSigning), dlib file name and endpoint domain did not change. Mixed naming is expected.
- No instant SmartScreen trust: the EV bypass was removed in 2024 and Artifact Signing also builds reputation over time. A new signed installer will still warn at first.
- The Electron code-signing tutorial contradicts Microsoft: it says Artifact Signing 'gets rid of SmartScreen warnings' and that Microsoft requires EV since June 2023. Follow Microsoft's pages, not that tutorial, on these two points.
- Individual developers outside the United States and Canada cannot get Public Trust; organizations are limited to the listed countries.
- Microsoft's own pages disagree on organization eligibility: the code signing options page (04/20/2026) lists only USA, Canada, EU and UK, while the newer quickstart (05/21/2026) adds eight more. Trust the quickstart and recheck before committing.
- Identity validation is portal-only, can take up to 30 business days and expires. A lapsed validation stops certificate renewal and therefore signing.
- Certificates last 72 hours: a signature without a timestamp becomes invalid within days, and anything pinned to the leaf certificate breaks daily.
- A custom publisher name is not possible: the CN is the validated legal name. For an individual, a personal legal name appears in the UAC and SmartScreen prompts.
- Region mismatch between the endpoint URI and the account or profile gives 403 Forbidden; a missing 'Artifact Signing Certificate Profile Signer' role also gives 403.
- Toolchain traps: Windows SDK 20348 is unsupported by the dlib, the dlib and SignTool architectures must match, the .NET 8 runtime is required, and the 0x80070032 'SignerSign() failed' error means SignTool is outdated.
- Signing is Windows-bound in Microsoft's tooling: the GitHub Action runs only on Windows runners and not on Windows Arm. Tauri says a custom sign command is mandatory when cross-compiling from Linux or macOS.
- electron-builder: a bare publisherName (not a full Distinguished Name) fails the build since v27 per the master source, and the old PowerShell integration is deprecated. The Electron docs still label the electron-builder path as beta.
- Billing starts at account creation and is not prorated. The Premium price and overage rates were not confirmed [uncertain].
- The general-availability date and the list of what existing customers had to change at the rename could not be read from the Microsoft blog post [uncertain].
- Smart App Control on Windows 11 blocks unsigned executables regardless of how they arrived, so unsigned preview builds may not run for some users.

*As of: 2026-12-02 (Microsoft Learn pages dated between 12/30/2025 and 11/17/2026; Microsoft.ArtifactSigning.Client 1.0.151 on NuGet; azure/artifact-signing-action@v2)*

**Sources**
- [What is Artifact Signing? (Microsoft Learn source, azure-docs)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/overview.md) (official-docs) -- "Artifact Signing is a Microsoft fully managed, end-to-end signing solution that simplifies the certificate signing process"
- [Quickstart: Set up Artifact Signing (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/quickstart.md) (official-docs) -- "Individual developers must be located in the United States or Canada."
- [Set up signing integrations to use Artifact Signing (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/how-to-signing-integrations.md) (official-docs) -- "20348 Windows SDK version isn't supported with our dlib"
- [Artifact Signing FAQ (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/faq.yml) (official-docs) -- "No, Artifact Signing doesn't issue Extended Validation (EV) certificates."
- [Artifact Signing certificate management (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/concept-certificate-management.md) (official-docs) -- "Artifact Signing certificates are renewed daily and are valid for only 72 hours."
- [Artifact Signing trust models (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/concept-trust-models.md) (official-docs) -- "Public Trust is one of the two trust models that are provided in Artifact Signing and is the most commonly used model."
- [Renew Artifact Signing identity validation (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/how-to-renew-identity-validation.md) (official-docs) -- "Failure to renew Identity Validation before the expiration date will stop certificate renewal."
- [SmartScreen reputation for Windows app developers (Microsoft Learn source, windows-dev-docs)](https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/package-and-deploy/smartscreen-reputation.md) (official-docs) -- "EV certificates no longer bypass SmartScreen."
- [Code signing options for Windows app developers (Microsoft Learn source, windows-dev-docs)](https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/package-and-deploy/code-signing-options.md) (official-docs) -- "Paying the EV premium ($400+/year) solely to avoid SmartScreen warnings is no longer justified"
- [Azure/artifact-signing-action README](https://raw.githubusercontent.com/Azure/artifact-signing-action/main/README.md) (repo) -- "uses: azure/artifact-signing-action@v2"
- [NuGet version index for Microsoft.ArtifactSigning.Client](https://api.nuget.org/v3-flatcontainer/microsoft.artifactsigning.client/index.json) (other) -- "1.0.151"
- [Tauri v2 docs: Windows Code Signing (docs source)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Sign/windows.mdx) (official-docs) -- "artifact-signing-cli -e https://wus2.codesigning.azure.net -a MyAccount -c MyProfile -d MyApp %1"
- [electron-builder winOptions.ts (WindowsAzureSigningConfig)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/packages/app-builder-lib/src/options/winOptions.ts) (repo) -- "The legacy PowerShell integration is deprecated"
- [Electron docs: Code Signing tutorial (source)](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/code-signing.md) (official-docs) -- "Azure Artifact Signing is currently limited to developers in certain countries."


### Official documentation: Apple notarization
*Find the OFFICIAL documentation for "Apple notarization": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Apple notarization is an unversioned hosted service (the Apple notary service), not an installable library. It is reached through `xcrun notarytool` and `xcrun stapler`, which ship with Xcode 13 or later, or through the Notary REST API at `https://appstoreconnect.apple.com/notary/v2` when a macOS dependency must be avoided. For the Harnessify desktop app, the macOS release must be signed with a Developer ID Application certificate, with the hardened runtime and a secure timestamp on every executable, including any bundled Node engine binary. The build is then submitted as a DMG, PKG or ZIP and the ticket stapled; Tauri and Electron both wrap this flow behind credentials supplied as environment variables or options. The only breaking change still relevant is the 1 November 2023 retirement of `altool` and Xcode 13-or-earlier uploads; since macOS Sequoia (announced 6 August 2024) users can no longer Control-click past Gatekeeper, so shipping un-notarized is no longer practical.

**Key findings**
- Apple defines the service as: "an automated system that scans your software for malicious content, checks for code-signing issues, and returns the results to you quickly"; it is not App Review.
- Apple's stated requirements are: a Developer ID application or installer certificate (not Mac Distribution, ad hoc, Apple Developer or local development certificates), hardened runtime enabled, a secure timestamp in the signature, and linking against the macOS 10.9 SDK or later.
- Since macOS 10.15, all software built after 1 June 2019 and distributed with Developer ID must be notarized to run; Mac App Store software is exempt.
- `notarytool` first shipped in Xcode 13, which requires macOS 11.3; Apple engineered the tool to run back to macOS 10.15 if copied from a newer system. `DEVELOPER_DIR` lets a build keep an older Xcode selected while using a newer `notarytool`.
- The notary service accepts UDIF disk images, signed flat installer packages and ZIP archives, and processes nested containers. A `.app` cannot be uploaded directly; Apple's command for zipping it is `/usr/bin/ditto -c -k --keepParent "$APP_PATH" "$ZIP_PATH"`.
- Credentials are either an app-specific password (`--apple-id`, `--team-id`, `--password`) or an App Store Connect API key (`--issuer`, `--key-id`, `--key`). Either can be saved once with `notarytool store-credentials PROFILE` and reused with `--keychain-profile PROFILE`.
- `notarytool submit ... --wait` blocks until the service finishes and prints the status (for example `status: Accepted`); `--webhook URL` asks the service to call back instead. `notarytool log <id> file.json` downloads a JSON log whose `status` is `Invalid` with an `issues` array on failure.
- Apple says to always read the log even on success, because it can contain warnings.
- Apple's timing and volume guidance: most software completes within 5 minutes and 98 percent within 15 minutes; the documentation says "Limit notarizations to 75 per day."
- Stapling uses `xcrun stapler staple` on an app, bundle, disk image or flat installer package. A ZIP cannot be stapled, and standalone binaries get a ticket but cannot be stapled.
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- Apple's signing guidance is to sign from the inside out and not to pass `--deep` when signing. For Developer ID, add `--timestamp` to every item and `-o runtime` to main executables.
- Secure timestamps need internet access to `timestamp.apple.com`, the only timestamp server macOS accepts. `notarytool` uploads to `notary-submissions-prod.s3-accelerate.amazonaws.com` by default; `--no-s3-acceleration` switches to the us-west-2 endpoint. `stapler` needs CloudKit IP ranges on port 443.
- Hardened-runtime exception entitlements include `com.apple.security.cs.allow-jit`, `com.apple.security.cs.allow-unsigned-executable-memory` and `com.apple.security.cs.disable-library-validation`. Apple says to use only those that are absolutely necessary and to omit any whose value is false.
- Tauri v2 documentation (read from the tauri-docs repository, because v2.tauri.app could not be opened) notarizes when given `APPLE_ID`, `APPLE_PASSWORD` and `APPLE_TEAM_ID`, or `APPLE_API_ISSUER`, `APPLE_API_KEY` and `APPLE_API_KEY_PATH`. Signing uses `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD` and `APPLE_SIGNING_IDENTITY`.
- Tauri's docs say a paid Apple Developer account (99 USD per year) is needed for distribution, that only the Account Holder can create a Developer ID Application certificate, and that ad-hoc signing (`"signingIdentity": "-"`) does not remove the Gatekeeper prompt.
- Electron's `@electron/notarize` README requires Xcode 13 or later and takes `appPath` plus one of three credential sets: `appleId`, `appleIdPassword` and `teamId`; `appleApiKey` and `appleApiIssuer`; or `keychainProfile`. It notes that for individual API keys (Xcode 26+) `appleApiIssuer` is omitted.
- Electron's code-signing tutorial says Forge and Packager use `@electron/osx-sign` and `@electron/notarize` under the hood, that Apple Developer Program enrolment and a Mac with Xcode are required, and that without a valid signature `autoUpdater` and `safeStorage` may misbehave.
- Apple's Xcode release-notes index, read on 2026-12-02, lists Xcode 27.2 as the newest non-beta release and Xcode 27.3 Beta 2 as the newest beta.

**Recommendations**
- In the spec's signing section, state that the macOS build is signed with a Developer ID Application certificate, hardened runtime and secure timestamp, then notarized with `notarytool` and stapled. Name Apple's "Notarizing macOS software before distribution" page as the authority.
- Specify the App Store Connect API key as the credential for CI and a keychain profile for local release builds. Avoid the Apple ID plus app-specific password in CI where possible, and never hard-code it.
- Specify the DMG as the notarized and stapled download artefact. If a ZIP is used for upload, staple the `.app` inside and re-zip, because a ZIP cannot be stapled.
- Require that every nested executable is signed inside-out with `--timestamp`, and with `-o runtime` on main executables. This includes any bundled Node.js runtime or packaged engine binary (a Tauri sidecar, or Electron's helpers and native `.node` modules). Do not rely on `codesign --deep` for signing.
- Plan for a JIT entitlement on any bundled Node binary. Electron's notarize README names `com.apple.security.cs.allow-jit` for Electron apps; that a standalone Node sidecar under Tauri needs the same is my inference and should be confirmed by a test notarization.
- Do not add `allow-unsigned-executable-memory` or `disable-library-validation` unless a test run proves they are needed.
- Make the release checklist run `notarytool submit --wait`, then always fetch `notarytool log` and fail the release on any `issues` entry of severity error. Have the spec's step checks include "the downloaded DMG opens on a clean Mac without a Gatekeeper override".
- Because the build is Windows first, state plainly that notarization and stapling need a macOS runner with Xcode 14 or later. The Notary REST API can submit from non-Apple machines, but none of the Apple pages I read describes a way to staple or sign off macOS, so do not promise a Mac-free release path.
- Record the cost and ownership prerequisites as release blockers: paid Apple Developer Program membership, and the Account Holder must create the Developer ID certificate.
- Avoid any mention of `altool`, `--primary-bundle-id`, `electron-notarize` (the deprecated unscoped package), or shipping ad-hoc or unsigned macOS builds as a supported path.
- Keep notarization out of the telemetry-off promise, but be accurate: at build time the release machine contacts Apple and Amazon S3. That is a build-time fact, not an app-runtime network call.

**current version:** No semantic version: Apple notarization is a hosted service. The REST interface is Notary API v2 (path `/notary/v2`; Apple's docs metadata gives `introducedAt: 2.0.0`). The client is `xcrun notarytool`, bundled with Xcode 13 or later, and uploads require notarytool or Xcode 14 or later. Newest stable Xcode on Apple's release-notes index as of 2026-12-02 is Xcode 27.2 (27.3 is in beta). The notarytool binary's own version is [uncertain]: a search snippet I did not open reported notarytool 1.1.0 in Xcode 26.3 and 1.0.0 in Xcode 16.4.

**api surface**
- codesign -s "Developer ID Application" -f --timestamp -o runtime <main executable> (inside-out; `--timestamp` on every item, `-o runtime` on main executables)
- codesign -vvv --deep --strict <bundle> (verification only)
- codesign -dvv <bundle> (confirms a `Timestamp` value rather than `Signed Time`)
- /usr/bin/ditto -c -k --keepParent "$APP_PATH" "$ZIP_PATH"
- xcrun notarytool store-credentials <PROFILE> --apple-id <APPLE_ID> --team-id <TEAM_ID> --password <app-specific password>
- xcrun notarytool submit <file.dmg|.pkg|.zip> --keychain-profile <PROFILE> --wait [--webhook <URL>] [--no-s3-acceleration]
- xcrun notarytool submit <file> --issuer <ISSUER_UUID> --key-id <API_KEY> --key <PATH_TO_KEY> --wait
- xcrun notarytool info <SUBMISSION_ID> <credentials>
- xcrun notarytool log <SUBMISSION_ID> <credentials> developer_log.json
- xcrun notarytool history <credentials>
- xcrun stapler staple <App.app | image.dmg | installer.pkg>
- Notary REST API: POST https://appstoreconnect.apple.com/notary/v2/submissions; GET /notary/v2/submissions/{id}; GET /notary/v2/submissions/{id}/logs; GET /notary/v2/submissions (header `Authorization: Bearer <JWT>`)
- Entitlements: com.apple.security.cs.allow-jit (others such as com.apple.security.cs.allow-unsigned-executable-memory and com.apple.security.cs.disable-library-validation only if proven necessary)
- If Tauri: env APPLE_CERTIFICATE, APPLE_CERTIFICATE_PASSWORD, APPLE_SIGNING_IDENTITY (or `bundle > macOS > signingIdentity`), plus APPLE_API_ISSUER, APPLE_API_KEY, APPLE_API_KEY_PATH or APPLE_ID, APPLE_PASSWORD, APPLE_TEAM_ID
- If Electron: @electron/osx-sign and @electron/notarize via Packager/Forge `osxSign` and `osxNotarize`, with `appleApiKey` and `appleApiIssuer`, or `appleId`, `appleIdPassword` and `teamId`, or `keychainProfile`
- DEVELOPER_DIR=<newer Xcode> xcrun notarytool ... (use a newer notarytool without switching the build's Xcode)

**pitfalls**
- `altool` notarization and uploads from Xcode 13 or earlier stopped on 1 November 2023. This predates the two-year window but is still the most common cause of broken older scripts and tutorials; `--primary-bundle-id` has no replacement.
- macOS Sequoia (announced 6 August 2024) removed the Control-click Gatekeeper override; users must go to System Settings > Privacy & Security. An un-notarized build is now effectively blocked for ordinary users.
- Ad-hoc signing does not satisfy Gatekeeper, and Apple lists ad hoc, Mac Distribution, Apple Developer and local development certificates as unacceptable for notarization.
- A ZIP can be notarized but not stapled, and standalone binaries cannot be stapled at all. Staple the `.app`, DMG or PKG.
- `codesign --deep` applies the same options and entitlements to everything and misses code in non-standard locations; nested helpers such as a bundled Node binary must be signed individually.
- Missing hardened runtime, missing secure timestamp, or a leftover `com.apple.security.get-task-allow` entitlement each cause rejection with a specific log message.
- The entitlements file must be ASCII with no byte-order mark; malformed entitlements fail notarization and, on macOS 10.15.4 and later, fail at launch.
- Secure timestamping needs outbound access to `timestamp.apple.com`; locked-down CI networks also need the S3 upload endpoints and, for `stapler`, the CloudKit IP ranges on port 443.
- Apple documents a guideline of 75 notarizations per day, and notarization can occasionally take much longer than the usual 5 to 15 minutes, so release jobs need generous timeouts.
- Only the team's Account Holder can create a Developer ID certificate, and distribution needs a paid Apple Developer Program membership.
- A successful submission can still carry warnings; Apple says to always check the log.
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- Community reports, seen only in a search snippet and so [uncertain], say notarytool 1.0.0 in Xcode 16.4 crashed during submit and that notarytool 1.1.0 in Xcode 26.x fixed it. If a release job hits this, point `DEVELOPER_DIR` at a newer Xcode for the notarize step.
- `@electron/notarize` says `appleApiIssuer` is omitted for individual API keys (Xcode 26+), so key type changes the required options. The unscoped `electron-notarize` package is deprecated.
- I could not open v2.tauri.app or electronforge.io through the proxy. Tauri facts come from the tauri-docs repository source; the Electron Forge signing guide was not read.

*As of: 2026-12-02 (Apple documentation pages as fetched on this date; TN3147 last revised 2024-02-05; Apple news post dated 2024-08-06)*

**Sources**
- [Notarizing macOS software before distribution (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/security/notarizing-macos-software-before-distribution.json) (official-docs) -- "Starting November 1, 2023, the Apple notary service no longer accepts uploads from altool or Xcode 13 or earlier."
- [Customizing the notarization workflow (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/security/customizing-the-notarization-workflow.json) (official-docs) -- "The notary service accepts disk images (UDIF format), signed flat installer packages, and ZIP archives. It processes nested containers as well, like packages inside a disk image."
- [TN3147: Migrating to the latest notarization tool (Apple Technote)](https://developer.apple.com/tutorials/data/documentation/technotes/tn3147-migrating-to-the-latest-notarization-tool.json) (official-docs) -- "The first version of Xcode to include notarytool is Xcode 13. It requires macOS 11.3. It is, however, possible to notarize on earlier systems, all the way back to macOS 10.15."
- [Resolving common notarization issues (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/security/resolving-common-notarization-issues.json) (official-docs) -- "You can only notarize apps that you sign with a Developer ID certificate."
- [Notary API (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/notaryapi.json) (official-docs) -- "The Notary API is helpful for instances where you need to avoid a macOS dependency when uploading your app to the notary service"
- [Submitting software for notarization over the web (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/notaryapi/submitting-software-for-notarization-over-the-web.json) (official-docs) -- "The notary service requires a JSON Web Token (JWT) to authorize each API request."
- [Creating distribution-signed code for the Mac (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/xcode/creating-distribution-signed-code-for-the-mac.json) (official-docs) -- "Don't pass the --deep option to codesign when you sign code."
- [Hardened Runtime (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/security/hardened-runtime.json) (official-docs) -- "Make sure to use only the entitlements that are absolutely necessary for your app's functionality."
- [Updates to runtime protection in macOS Sequoia (Apple Developer News, 6 August 2024)](https://developer.apple.com/news/?id=saqachfa) (official-docs) -- "In macOS Sequoia, users will no longer be able to Control-click to override Gatekeeper when opening software that isn't signed correctly or notarized."
- [Developer ID (Apple Developer)](https://developer.apple.com/developer-id/) (official-docs) -- "Custom build workflows are supported by the xcrun notarytool command-line tool for uploading, and you can use xcrun stapler to assign the ticket to the package."
- [Xcode Release Notes index (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/xcode-release-notes.json) (official-docs) -- "Xcode 27.2 Release Notes"
- [Tauri v2 docs source: macOS Code Signing (tauri-apps/tauri-docs, v2 branch)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Sign/macos.mdx) (repo) -- "Set the `APPLE_API_KEY_PATH` environment variable to the file path of the downloaded private key."
- [@electron/notarize README (electron/notarize, main branch)](https://raw.githubusercontent.com/electron/notarize/main/README.md) (repo) -- "Never hard code your app-specific password into your packaging scripts."
- [Electron Code Signing tutorial (electron/electron, main branch)](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/code-signing.md) (repo) -- "Both Windows and macOS prevent users from running unsigned applications."


### Official documentation: WCAG 2.2
*Find the OFFICIAL documentation for "WCAG 2.2": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

WCAG 2.2 is a W3C accessibility standard, not a library: there is nothing to install or enable. The build adopts it by naming a conformance target in the spec's accessibility section (Level AA is the sensible target) and listing the success criteria the app's screens must meet. The current stable text is WCAG 2.2 as republished on 12 December 2024 (first published 5 October 2023), with only editorial errata since. Because the app is desktop software and not a website, the spec should read WCAG 2.2 together with the W3C Group Note WCAG2ICT, which says how each criterion applies to non-web software. I could not open www.w3.org itself (the proxy refused every request), so all facts were read from W3C's official source repositories on GitHub; the Recommendation status and the ISO approval were not read on a page I opened.

**Key findings**
- Current text: the official source config for WCAG 2.2 has shortName "WCAG22" and publishDate "2024-12-12". The change log says "2024-12-12: Republished WCAG 2.2, incorporating the following errata" and gives the original publication date as 05 October 2023.
- WCAG 2.2 is a W3C Recommendation at https://www.w3.org/TR/WCAG22/ [uncertain: that page could not be opened; the source config shows the Editor's Draft status, so Recommendation status comes from search results and prior knowledge].
- Backwards compatibility: "Content that conforms to WCAG 2.2 also conforms to WCAG 2.0 and WCAG 2.1." and "The publication of WCAG 2.2 does not deprecate or supersede WCAG 2.0 or WCAG 2.1."
- Nine success criteria are new in 2.2: 2.4.11 Focus Not Obscured (Minimum) (AA), 2.4.12 Focus Not Obscured (Enhanced) (AAA), 2.4.13 Focus Appearance (AAA), 2.5.7 Dragging Movements (AA), 2.5.8 Target Size (Minimum) (AA), 3.2.6 Consistent Help (A), 3.3.7 Redundant Entry (A), 3.3.8 Accessible Authentication (Minimum) (AA), 3.3.9 Accessible Authentication (Enhanced) (AAA).
- One criterion was removed: the change log says "2023-01-25: 4.1.1 Parsing marked as obsolete and removed." The criterion source says "This criterion no longer has utility and is removed."
- Conformance levels: Level A satisfies all Level A criteria; Level AA satisfies all Level A and AA criteria; Level AAA satisfies all A, AA and AAA criteria. The standard says "It is not recommended that Level AAA conformance be required as a general policy for entire sites".
- Conformance is defined per full web page: "Conformance (and conformance level) is for full web page(s) only, and cannot be achieved if part of a web page is excluded." Only accessibility-supported ways of using technologies may be relied on.
- 2.4.11 text: "When a user interface component receives keyboard focus, the component is not entirely hidden due to author-created content." Where users can reposition content, only its initial position is tested. The Understanding document names sticky headers, sticky footers and non-modal dialogs as the usual causes of failure.
- 2.5.8: pointer targets must be at least 24 by 24 CSS pixels, with five exceptions (spacing, equivalent, inline, user agent control, essential). Sliders and similar spatial controls count as a single target.
- 2.5.7 text: "All functionality that uses a dragging movement for operation can be achieved by a single pointer without dragging, unless dragging is essential or the functionality is determined by the user agent and not modified by the author."
- 4.1.2 Name, Role, Value (A): the name and role of every user interface component must be programmatically determinable, and changes must be notified to assistive technologies. 4.1.3 Status Messages (AA): status messages must be programmatically determinable through role or properties, so they can be announced without moving focus.
- Errata for 2.2 are all editorial: 11 entries since the 05 October 2023 publication (dated 2024-11-19 and 2024-11-22) and 17 since the current publication (dated 2025-06-27, 2025-10-28 and 2026-08-17). No substantive errata are listed.
- WCAG2ICT is "a W3C Group Note on Applying WCAG 2 to Non-Web Information and Communications Technologies". It covers WCAG 2.0, 2.1 and 2.2 at Levels A, AA and AAA, and it is informative: it "is not a standard and does not describe how non-web ICT should conform to it or to WCAG 2."
- WCAG2ICT's change log names earlier Note publications of 15 November 2024, 21 August 2025 and 11 December 2025; the date of the current publication is [uncertain].
- WCAG2ICT software readings: 2.4.11 and 3.3.7 apply as written. 2.5.7 and 2.5.8 replace "user agent" with "user agent or other platform software". 2.4.2 Page Titled becomes a window or screen title requirement. 1.4.4 Resize Text is limited to the platform's text-sizing ability. 2.4.1, 2.4.5, 3.2.3, 3.2.4 and 3.2.6 are written for "sets of software programs", which it calls rare.
- WCAG 2.2 was approved as ISO/IEC 40500:2025, announced by W3C on 21 October 2025; the ISO edition is the October 2023 text, not the December 2024 republication [uncertain: from search results only; the W3C and ISO pages could not be opened].

**Recommendations**
- In the accessibility section, set the target as "WCAG 2.2 Level AA", cite https://www.w3.org/TR/WCAG22/, and state the text relied on (12 December 2024 republication).
- Do not make Level AAA a blanket requirement; the standard itself advises against it. Individual AAA criteria such as 2.4.13 Focus Appearance can be listed as optional goals.
- Say plainly that the app is non-web software and that WCAG2ICT (informative, a W3C Group Note) is used to interpret the criteria. Word the claim as "designed to meet WCAG 2.2 AA as interpreted by WCAG2ICT", not as formal page-level conformance.
- Tie criteria to screens: 4.1.3 Status Messages for live progress, warnings, notifications and the DONE or FAILED summary; 2.1.1, 2.1.2, 2.4.3 and 2.4.7 for keyboard use of the approval gate and the seat and pool editor; 2.4.11 for sticky progress bars, toasts and non-modal panels; 2.5.8 for dense run lists and swarm views; 2.5.7 for any drag-to-reorder seat or pool control.
- Also tie 1.4.1 and 1.4.11 to status and verdict indicators (never colour alone); 1.4.3 to text contrast; 1.4.4, 1.4.10 and 1.4.12 to long logs, diffs and artifacts; 3.3.1 and 3.3.3 to config validation errors; 3.3.7 to resume flows; 3.3.8 to provider sign-in checks; 4.1.2 to all custom controls.
- Use the WCAG2ICT reading of 2.4.2: every window or screen gets a descriptive title.
- Add accessibility items to each roadmap step's yes/no checks, for example "every action is reachable by keyboard", "focus is always visible and never fully covered", "progress changes are announced by a screen reader without moving focus".
- Avoid citing 4.1.1 Parsing as a requirement, and avoid treating automated scanner output as proof of conformance; WCAG criteria need human judgement.
- Avoid citing WCAG 3.0 as a target; it is not a stable standard [uncertain: the only page opened that mentions it was last updated 7 March 2024 and calls it an early draft].

**current version:** WCAG 2.2, as republished 12 December 2024 (first published 5 October 2023); W3C Recommendation status [uncertain: read from W3C's official source repository and search results, not from the www.w3.org/TR/WCAG22/ page, which could not be opened]. Errata since then are editorial only, latest dated 17 August 2026. Also reported as ISO/IEC 40500:2025 [uncertain].

**api surface**
- Nothing to install or enable: WCAG 2.2 is a specification. It is adopted by stating a conformance target in the spec and testing against it.
- Conformance target for the spec: WCAG 2.2 Level AA (all Level A and AA success criteria), interpreted for desktop software through WCAG2ICT.
- Canonical citation: https://www.w3.org/TR/WCAG22/, with Understanding documents under https://www.w3.org/WAI/WCAG22/Understanding/ [uncertain: URLs not opened; www.w3.org was unreachable].
- Keyboard and focus: 2.1.1 Keyboard, 2.1.2 No Keyboard Trap, 2.4.3 Focus Order, 2.4.7 Focus Visible, 2.4.11 Focus Not Obscured (Minimum).
- Pointer: 2.5.7 Dragging Movements, 2.5.8 Target Size (Minimum) at 24 by 24 CSS pixels.
- Perception: 1.4.1 Use of Color, 1.4.3 Contrast (Minimum), 1.4.4 Resize Text, 1.4.10 Reflow, 1.4.11 Non-text Contrast, 1.4.12 Text Spacing, 1.3.1 Info and Relationships.
- Live updates and custom controls: 4.1.2 Name, Role, Value and 4.1.3 Status Messages.
- Forms and sign-in: 3.3.1 Error Identification, 3.3.3 Error Suggestion, 3.3.7 Redundant Entry, 3.3.8 Accessible Authentication (Minimum), 3.2.6 Consistent Help.
- WCAG2ICT software substitutions: "web page" becomes non-web software or document; 2.4.2 Page Titled becomes a window or screen title requirement; "user agent" becomes "user agent or other platform software".

**pitfalls**
- 4.1.1 Parsing was removed in WCAG 2.2 ("obsolete and removed"). Checklists and tools that still list it are out of date for a 2.2 target.
- There are two dated texts of WCAG 2.2 (5 October 2023 and 12 December 2024). The differences are editorial errata, but the spec should state which one it cites. The ISO/IEC 40500:2025 edition reportedly matches the 2023 text [uncertain].
- WCAG conformance is defined for "full web page(s) only". A desktop app cannot claim it literally, so the spec should use WCAG2ICT's software reading and avoid an unqualified "WCAG 2.2 conformant" claim.
- WCAG2ICT is an informative Group Note, not a standard, and has been republished several times (15 November 2024, 21 August 2025, 11 December 2025 per its change log). Cite it as guidance and give the date used.
- 2.5.8 is measured in CSS pixels. WCAG2ICT flags this as needing care for software that does not use CSS, and platform or display scaling changes physical size. In a webview UI the CSS pixel measure applies directly.
- 2.4.11 is easy to fail with sticky headers and footers, toasts and non-modal panels over a scrolling log or progress view. The focused item must never be fully covered.
- Criteria about "sets of web pages" (2.4.1 Bypass Blocks, 2.4.5 Multiple Ways, 3.2.3 Consistent Navigation, 3.2.4 Consistent Identification, 3.2.6 Consistent Help) are written for sets of software programs in WCAG2ICT, which it calls rare. Treat them as good practice, not strict tests.
- 3.3.8 Accessible Authentication does not cover passwords that unlock the underlying platform, per WCAG2ICT. For provider sign-in handled by a provider's own CLI or browser, the app's duty is not to block paste or password managers in any field it owns.
- The standard advises against Level AAA as a general policy; an AAA target would be unachievable for some content.
- The WAI overview and "What's new" page sources I could open are dated 5 October 2023 and 7 March 2024, and may be behind the live w3.org pages.

*As of: 2 December 2026. WCAG 2.2 text as republished 12 December 2024; errata list read with entries up to 17 August 2026. Read from W3C's official GitHub repositories (w3c/wcag, w3c/wcag2ict, w3c/wai-intro-wcag) because www.w3.org could not be opened.*

**Sources**
- [WCAG 2.2 guidelines source (w3c/wcag, guidelines/index.html) - abstract, conformance, comparison with 2.1, change log](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/index.html) (official-docs) -- "Content that conforms to WCAG 2.2 also conforms to WCAG 2.0 and WCAG 2.1."
- [WCAG 2.2 respec configuration (w3c/wcag, guidelines/respec-config.js)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/respec-config.js) (official-docs) -- "publishDate: "2024-12-12""
- [WCAG 2.2 errata source (w3c/wcag, errata/22.html)](https://raw.githubusercontent.com/w3c/wcag/main/errata/22.html) (official-docs) -- "Errata since 05 October 2023 Publication"
- [w3c/wcag repository README](https://raw.githubusercontent.com/w3c/wcag/main/README.md) (repo) -- "content for WCAG 2"
- [What's New in WCAG 2.2 (WAI page source, w3c/wai-intro-wcag; dated 5 October 2023, older than the December 2024 republication)](https://raw.githubusercontent.com/w3c/wai-intro-wcag/master/content/new-in-22.md) (official-docs) -- "4.1.1 Parsing is obsolete and removed from WCAG 2.2."
- [WCAG 2 Overview (WAI page source, w3c/wai-intro-wcag; dated 7 March 2024, may be behind the live page)](https://raw.githubusercontent.com/w3c/wai-intro-wcag/master/content/index.md) (official-docs) -- "W3C encourages you to use the most recent version of WCAG."
- [SC 4.1.1 Parsing source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/parsing.html) (official-docs) -- "This criterion no longer has utility and is removed."
- [SC 2.4.11 Focus Not Obscured (Minimum) source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/22/focus-not-obscured-minimum.html) (official-docs) -- "the component is not entirely hidden due to author-created content."
- [Understanding SC 2.4.11 Focus Not Obscured (Minimum) source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/understanding/22/focus-not-obscured-minimum.html) (official-docs) -- "Ensure when an item gets keyboard focus, it is at least partially visible."
- [SC 2.5.8 Target Size (Minimum) source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/22/target-size-minimum.html) (official-docs) -- "24 by 24 CSS pixels"
- [Understanding SC 2.5.8 Target Size (Minimum) source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/understanding/22/target-size-minimum.html) (official-docs) -- "The requirement is for targets to be at least 24 by 24 CSS pixels in size. There are five exceptions:"
- [SC 2.5.7 Dragging Movements source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/22/dragging-movements.html) (official-docs) -- "All functionality that uses a dragging movement for operation can be achieved by a single pointer without dragging,"
- [SC 4.1.2 Name, Role, Value source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/name-role-value.html) (official-docs) -- "the name and role can be programmatically determined;"
- [SC 4.1.3 Status Messages source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/21/status-messages.html) (official-docs) -- "can be programmatically determined through role or properties"
- [WCAG2ICT status of this document (w3c/wcag2ict)](https://raw.githubusercontent.com/w3c/wcag2ict/main/status-of-this-document.md) (official-docs) -- "This is a W3C Group Note on Applying WCAG 2 to Non-Web Information and Communications Technologies (WCAG2ICT)."
- [WCAG2ICT introduction (w3c/wcag2ict)](https://raw.githubusercontent.com/w3c/wcag2ict/main/introduction.md) (official-docs) -- "is not a standard and does not describe how non-web ICT should conform to it or to WCAG 2."
- [WCAG2ICT comments by guideline and success criterion (w3c/wcag2ict; first 100,000 of 105,573 characters read)](https://raw.githubusercontent.com/w3c/wcag2ict/main/comments-by-guideline-and-success-criterion.md) (official-docs) -- "In non-web software implemented on a platform that supports a Title property for windows or screens, the non-web software provides titles that describe the name, topic or purpose of each window or screen."
- [WCAG2ICT success criteria problematic for closed functionality (w3c/wcag2ict)](https://raw.githubusercontent.com/w3c/wcag2ict/main/success-criteria-problematic-for-closed-functionality.md) (official-docs) -- "programmatically determinable"
- [WCAG2ICT document shell with change log (w3c/wcag2ict, index.html)](https://raw.githubusercontent.com/w3c/wcag2ict/main/index.html) (official-docs) -- "Guidance on Applying WCAG 2 to Non-Web Information and Communications Technologies (WCAG2ICT)"


### Official documentation: WAI-ARIA
*Find the OFFICIAL documentation for "WAI-ARIA": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

WAI-ARIA is a W3C specification of roles, states and properties, not a library: there is nothing to install, and the app enables it by writing `role` and `aria-*` attributes in its HTML, which the webview maps to the platform accessibility APIs. The current stable version is WAI-ARIA 1.2, a W3C Recommendation published 6 June 2023; WAI-ARIA 1.3 is still a draft and should not be relied on. For this build the relevant surface is the live-region roles and attributes for live progress, `progressbar` for run progress, `tablist`/`tab`/`tabpanel` and `tree`/`treeitem` for provider, artifact and swarm views, `dialog` with `aria-modal` for the approval gate if it is modal, and `aria-invalid` with `aria-errormessage` for config validation. Caveat on evidence: the proxy refused every direct fetch of w3.org, so I read the W3C's own source files on GitHub instead; role and attribute quotes come from the 1.3 Editor's Draft source, not the published 1.2 page.

**Key findings**
- WAI-ARIA 1.2 is the current Recommendation: the W3C WAI-ARIA Overview source says it "was published as a completed W3C Recommendation on 6 June 2023" and that 1.3 "is under development".
- The w3c/aria main branch is titled "Accessible Rich Internet Applications (WAI-ARIA) 1.3" with ReSpec `specStatus: "ED"` and `shortName: "wai-aria-1.3"`.
- The latest published 1.3 Working Draft appears to be dated 4 June 2026, with no Candidate Recommendation found [uncertain: search listing only, page not opened].
- Role and attribute quotes below are from the 1.3 Editor's Draft source; search snippets of the 1.2 Recommendation showed the same definitions for log, status, alert and progressbar, but I could not open the 1.2 page to confirm [uncertain].
- Live region roles are alert, log and status ("The following roles are live regions and can be modified by live region attributes").
- `log`: "A type of live region where new information is added in meaningful order and old information can disappear." It has an implicit `aria-live` of polite.
- `status`: advisory information "not important enough to justify an alert"; implicit `aria-live` polite and `aria-atomic` true; authors SHOULD ensure it does not receive focus when it changes.
- `alert`: "A type of live region with important, and usually time-sensitive, information"; implicit `aria-live` assertive and `aria-atomic` true.
- `aria-live` takes assertive, off (default) or polite; "authors SHOULD NOT use the assertive value unless the interruption is imperative."
- `aria-relevant` takes additions, removals, text or all (default `additions text`); `aria-busy` true means "The element is being updated."
- `progressbar`: "An element that displays the progress status for tasks that take a long time." Authors SHOULD supply `aria-valuenow` unless the value is indeterminate; `aria-valuetext` only when the value cannot be meaningfully shown as a number.
- `tab` elements MUST be accessibility children of a `tablist`, and authors MUST manage focus of `tablist` descendants.
- `tree`: authors MUST manage focus of descendants; `treeitem` elements MUST be accessibility children of an element with role `tree`.
- The APG tree view pattern has parent nodes own a `group`, sets `aria-expanded` on parent nodes, and requires a label on the tree.
- `dialog`: authors SHOULD focus an element in a modal dialog when it is displayed; with `aria-modal` true, "authors MUST ensure the interface can be controlled using only descendants of the modal element."
- `aria-errormessage`: "Authors MUST use aria-invalid in conjunction with aria-errormessage."
- `region`: authors MUST give each region a brief label.
- The ARIA Authoring Practices Guide (APG) is informative, not normative: "The APG does not specify normative requirements and thus does not have a conformance model."
- ARIA in HTML defines author rules for WAI-ARIA 1.2 attributes on HTML elements: "Authors MUST NOT use the ARIA role and aria-* attributes in a manner that conflicts" with native semantics, and redundant roles are NOT RECOMMENDED.
- ARIA in HTML was republished as a Recommendation dated 7 April 2026 [uncertain: search listing only; the repository source I opened still shows the previous Recommendation as 2021-12-09].
- The 1.3 Editor's Draft adds `Element.ariaNotify()`; MDN's compatibility data lists Chrome 141, Firefox 150, Safari 27, Edge mirroring Chrome, and marks it non-experimental and standards-track.
- A Chromium Intent to Ship post gives Chrome 140 rather than 141 for `ariaNotify` [uncertain: search listing only].

**Recommendations**
- Target WAI-ARIA 1.2 in the accessibility section and cite 1.3 only as a draft; do not require 1.3-only features (`suggestion`, `comment`, `mark`, `sectionheader`, `sectionfooter`, `aria-description`, braille attributes).
- State the order of preference: native HTML elements first, ARIA only where HTML has no equivalent, and never a role that conflicts with or duplicates native semantics.
- Live progress: render the event stream in a `role="log"` container (add `aria-live="polite"` redundantly for compatibility), created empty at screen load and then appended to.
- Live progress: use `role="status"` for low-priority summaries such as token and credit usage and the DONE summary.
- Live progress: reserve `role="alert"` for the FAILED outcome and warnings that need immediate attention.
- Throttle or batch announcements for high-frequency events (build turns, research items, usage counters) so a screen reader is not flooded; set `aria-busy="true"` on a region during bulk updates.
- Progress indicators: use `role="progressbar"` with `aria-valuenow`, `aria-valuemin` and `aria-valuemax` when a percentage is known; omit `aria-valuenow` when indeterminate; use `aria-valuetext` for text such as "step 3 of 14".
- Approval gate: if shown as a modal, use `role="dialog"` with `aria-modal="true"` and `aria-labelledby`, move focus in on open, trap Tab, close on Escape, and return focus to the invoker.
- Approval gate: set `aria-modal` only if the rest of the app really is inert and visually obscured.
- Tabbed views (providers, artifacts): follow the APG tabs pattern with `aria-selected`, `aria-controls`, a labelled `tabpanel`, and arrow-key navigation.
- Hierarchical views (swarm seats and phases, artifact trees): follow the APG tree view pattern with `aria-expanded`, `aria-level`, `aria-setsize`, `aria-posinset` and arrow, Home and End keys.
- Config editor: pair `aria-invalid` with `aria-errormessage` or `aria-describedby` on invalid fields, and show a secret as a labelled native field with a text status such as "set" or "not set", never the value.
- Give every landmark `region`, `tablist`, `tree` and `dialog` an accessible name through `aria-labelledby` or `aria-label`.
- Treat `ariaNotify()` as optional progressive enhancement behind feature detection, with live regions as the baseline.
- Add yes/no roadmap checks for keyboard-only operation and for a screen-reader pass on each supported OS (for example NVDA or Narrator on Windows, VoiceOver on macOS, Orca on Linux); the APG says assistive-technology testing is essential before production.

**current version:** WAI-ARIA 1.2, W3C Recommendation, published 6 June 2023. WAI-ARIA 1.3 is a draft under development and is not stable.

**api surface**
- Enabling: no install or runtime; `role="…"` and `aria-*` attributes in the app's HTML/JSX, exposed by the webview to the OS accessibility APIs
- Live region roles: `role="log"`, `role="status"`, `role="alert"`
- Live region attributes: `aria-live` (off | polite | assertive), `aria-atomic`, `aria-relevant` (additions | removals | text | all), `aria-busy`
- Progress: `role="progressbar"` with `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-valuetext`
- Approval gate dialog: `role="dialog"` or `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`
- Tabs: `role="tablist"`, `role="tab"`, `role="tabpanel"`, `aria-selected`, `aria-controls`, `aria-orientation`
- Trees: `role="tree"`, `role="treeitem"`, `role="group"`, `aria-expanded`, `aria-level`, `aria-setsize`, `aria-posinset`, `aria-multiselectable`
- Naming and landmarks: `aria-label`, `aria-labelledby`, `role="region"` (label required), `role="toolbar"`
- Form validation in the config editor: `aria-invalid`, `aria-errormessage`, `aria-describedby`, `aria-required`, `aria-disabled`
- Hiding decorative content: `aria-hidden="true"` (never on the root element)
- Optional, 1.3 draft only: `element.ariaNotify(announcement, { priority: "normal" | "high" })` behind feature detection
- Reflected properties when set from script: `ariaLabel`, `ariaLive` and the rest of ARIAMixin
- Reference documents: APG patterns (tabs, tree view, modal dialog, alert) and ARIA in HTML for which roles are allowed on which elements

**pitfalls**
- ARIA adds semantics only, not behaviour: a role does not give keyboard handling or styling, so every custom tab, tree and dialog needs scripted keyboard and focus management.
- The APG warns that incorrect ARIA "misrepresents visual experiences, with potentially devastating effects"; wrong ARIA is worse than none.
- A live region must exist, empty, before its content changes; a region inserted together with its content may not be announced.
- `role="alert"` is implicitly assertive and atomic, so using it for routine progress events interrupts the user constantly; alerts must not move focus and should not disappear automatically.
- `role="status"` is implicitly atomic, so the whole region is re-read on each change; keep status regions short.
- MDN recommends adding a redundant `aria-live="polite"` to `role="log"` for compatibility.
- `aria-modal="true"` can hide everything outside the dialog from some assistive technologies; use it only when outside content is truly inert and obscured, and never place the dialog inside an `aria-hidden="true"` ancestor.
- Deprecated: `aria-grabbed` and `aria-dropeffect` (since ARIA 1.1), the `directory` role, and `aria-haspopup`, `aria-invalid` and `aria-errormessage` as global attributes (since ARIA 1.2); use the last three only on roles that support them.
- `aria-label` and `aria-labelledby` are prohibited on some roles (for example `caption` and `code`); do not label arbitrary elements.
- Do not build against 1.3 draft behaviour: its change log includes "aria-atomic has no default", "Change aria-errormessage to ID reference list", `aria-hidden="false"` becoming a synonym of undefined, `role=image` as a synonym of `img`, and new roles; drafts can change.
- `ariaNotify()` is not in the 1.2 Recommendation; it shipped in Chromium only in late 2025 and ordering is not guaranteed across screen readers, so availability depends on the webview engine version.
- Engine support differs by stack and OS: Electron bundles Chromium, while Tauri uses the system webview (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux), so ARIA and `ariaNotify` support can vary per OS under Tauri [uncertain: not verified in this research].
- APG examples are not guaranteed to work with every browser and assistive technology combination, and the APG does not say which examples work on touch.
- Redundant ARIA (a role equal to the element's implicit role) is NOT RECOMMENDED by ARIA in HTML, and conflicting ARIA is a MUST NOT.
- Evidence limit: the w3.org pages themselves could not be opened, so exact wording of the published 1.2 Recommendation should be re-checked before the spec quotes it verbatim.

*As of: 2026-12-02. Sources were W3C and MDN repository files read that day; WAI-ARIA 1.2 Recommendation dated 6 June 2023; WAI-ARIA 1.3 read as the Editor's Draft on the w3c/aria main branch.*

**Sources**
- [WAI-ARIA Overview (W3C WAI page source, w3c/wai-intro-aria)](https://raw.githubusercontent.com/w3c/wai-intro-aria/master/index.md) (official-docs) -- "was published as a completed W3C Recommendation on 6 June 2023."
- [Accessible Rich Internet Applications (WAI-ARIA) 1.3, Editor's Draft source (w3c/aria)](https://raw.githubusercontent.com/w3c/aria/main/index.html) (official-docs) -- "Elements with the role log have an implicit aria-live value of polite."
- [w3c/aria repository README](https://raw.githubusercontent.com/w3c/aria/main/README.md) (repo) -- ""WD": "http://www.w3.org/TR/wai-aria-1.3/","
- [ARIA Authoring Practices Guide: Read Me First (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/practices/read-me-first/read-me-first-practice.html) (official-docs) -- "Unlike HTML input elements, ARIA roles do not cause browsers to provide keyboard behaviors or styling."
- [ARIA Authoring Practices Guide: Introduction (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/about/introduction/introduction.html) (official-docs) -- "The APG does not specify normative requirements and thus does not have a conformance model."
- [ARIA Authoring Practices Guide: Tabs pattern (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/tabs/tabs-pattern.html) (official-docs) -- "Each element with role tab has the property aria-controls referring to its associated tabpanel element."
- [ARIA Authoring Practices Guide: Dialog (Modal) pattern (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/dialog-modal/dialog-modal-pattern.html) (official-docs) -- "The dialog container element has aria-modal set to true."
- [ARIA Authoring Practices Guide: Tree View pattern (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/treeview/treeview-pattern.html) (official-docs) -- "Each element serving as a tree node has role treeitem."
- [ARIA Authoring Practices Guide: Alert pattern (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/alert/alert-pattern.html) (official-docs) -- "It is also important to avoid designing alerts that disappear automatically."
- [ARIA in HTML, Editor's Draft source (w3c/html-aria)](https://raw.githubusercontent.com/w3c/html-aria/gh-pages/index.html) (official-docs) -- "Authors MUST NOT use the ARIA `role` and `aria-*` attributes in a manner that conflicts"
- [MDN: ARIA live regions (mdn/content source)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/guides/live_regions/index.md) (article) -- "Establish the live region before updating its content."
- [MDN: Element.ariaNotify() (mdn/content source)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/api/element/arianotify/index.md) (article) -- "aria-live announcements will take priority over ariaNotify() announcements."
- [MDN browser-compat-data: api/Element.json (ariaNotify entry)](https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/Element.json) (repo) -- "ariaNotify: chrome version_added "141"; firefox "150"; safari "27"; experimental: false, standard_track: true"


### Official documentation: Content Security Policy
*Find the OFFICIAL documentation for "Content Security Policy": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Content Security Policy (CSP) is a W3C web standard with no installable package or release number: the current text is CSP Level 3, which is still a W3C Working Draft with a living Editor's Draft. For this build it is enabled per shell. In Tauri v2 it is the `app.security.csp` key in `tauri.conf.json`, is off unless set, and Tauri adds nonces and hashes at compile time. In Electron it is a `Content-Security-Policy` response header set through `session.webRequest.onHeadersReceived` or a custom protocol, or a `<meta http-equiv>` tag, which is the only option on `file://`. The safe-rendering section should specify a strict allowlist with no `'unsafe-inline'` or `'unsafe-eval'`, as a second layer behind output escaping and sanitising. The main changes in the last two years are that Trusted Types enforcement reached Firefox 148 and Safari 26, and `report-uri` remains deprecated in favour of `report-to`. The canonical w3.org, MDN, Tauri and Electron sites were blocked by the proxy, so I read their official source repositories instead.

**Key findings**
- The spec source (w3c/webappsec-csp `index.bs`, main branch, read 2026-12-02) declares Status ED (Editor's Draft), with the published version at https://www.w3.org/TR/CSP3/ and the Editor's Draft at https://w3c.github.io/webappsec-csp/.
- [uncertain] Search results (pages not opened, proxy blocked w3.org) list W3C Working Drafts of CSP Level 3 dated 14 October 2024 and, per the W3C history page, 5 May 2026 as the most recent. CSP3 is not a W3C Recommendation.
- Delivery: MDN says a CSP should be delivered in the `Content-Security-Policy` response header on all responses. `<meta http-equiv="Content-Security-Policy">` also works but does not support all features.
- Meta-tag limits (W3C spec): `report-uri`, `frame-ancestors` and `sandbox` are not supported in a meta element, and `Content-Security-Policy-Report-Only` is not supported there either.
- Multiple policies can apply to one resource (header plus meta); MDN: adding policies can only further restrict the protected resource.
- `default-src` is the fallback for other fetch directives. Once `default-src` or `script-src` is present, inline `<script>`, inline event-handler attributes and `javascript:` URLs are blocked, and `eval()` and similar APIs are blocked, unless explicitly re-enabled.
- Strict CSP (MDN) is nonce- or hash-based, for example `script-src 'nonce-{RANDOM}'; object-src 'none'; base-uri 'none';`. The spec requires a unique nonce each time a policy is transmitted. Hash algorithms are sha256, sha384 or sha512.
- Tauri v2 (official docs source, v2 branch): "The CSP protection is only enabled if set on the Tauri configuration file." Local scripts are hashed, styles and external scripts use a nonce, and Tauri appends its nonces and hashes at compile time.
- Tauri v2 config (`tauri-utils` `config.rs`, dev branch): `SecurityConfig` has `csp` (injected on all HTML files in the built app), `devCsp` (same for development), `freezePrototype` and `dangerousDisableAssetCspModification` ("Disables the Tauri-injected CSP sources", as a flag or a list of directives). `csp` accepts one policy string or a directive map.
- The Tauri docs example policy uses `default-src 'self' customprotocol: asset:`, `connect-src ipc: http://ipc.localhost`, `img-src 'self' asset: http://asset.localhost blob: data:` and `style-src 'unsafe-inline' 'self' https://fonts.googleapis.com`. Tauri says to add `'wasm-unsafe-eval'` to `script-src` only if the frontend uses WebAssembly.
- Electron (official `security.md`, main branch): checklist item 7 is "Define a `Content-Security-Policy` and use restrictive rules (i.e. `script-src 'self'`)". Electron respects the header, which can be set with `webRequest.onHeadersReceived`, and `session.defaultSession` is only available after `app.whenReady`.
- Electron: a header cannot be used when loading from `file://`, so a `<meta>` tag is the fallback. Checklist item 18 says to avoid `file://` and serve local pages from a custom protocol via `protocol.handle`.
- Electron defaults: context isolation is on since 12.0.0 and process sandboxing since 20.0.0. Disabling `webSecurity` disables the same-origin policy.
- Trusted Types: `require-trusted-types-for 'script'` makes DOM XSS sinks such as `innerHTML` reject plain strings, and `trusted-types` restricts which policy names may be created. MDN browser-compat-data (main, read 2026-12-02) gives `TrustedTypePolicyFactory` as Chrome 83, Edge mirroring Chrome, Firefox 148, Safari 26, standard track and not experimental.
- Reporting: `report-uri` is deprecated in favour of `report-to`, and browsers that support `report-to` ignore `report-uri`. Reporting is optional; a policy with neither directive sends nothing.
- MDN marks `block-all-mixed-content` as deprecated, `prefetch-src` as deprecated and non-standard, and `fenced-frame-src` as experimental.

**Recommendations**
- Treat CSP as the second layer in the safe-rendering section. The first layer is rendering engine output (logs, model text, diffs, file names, Markdown) as text or through a sanitiser; CSP limits the damage if that fails.
- Specify a strict allowlist as the baseline, for example `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`, with the shell's IPC sources added. This policy is my suggestion, not quoted from a source.
- Do not allow `'unsafe-inline'` or `'unsafe-eval'` in `script-src`, and do not allow any remote script host or CDN. Bundle all scripts, styles and fonts locally.
- Do not copy the Tauri example's `style-src 'unsafe-inline'` or Google Fonts hosts. Require class-based styling for ANSI colours, syntax highlighting and diff views so `style-src 'self'` holds.
- If the spec picks Tauri: set `app.security.csp` explicitly because it is off otherwise, use `devCsp` for any looser development policy so it never ships, and leave `dangerousDisableAssetCspModification` unset.
- If the spec picks Electron: serve the UI from a custom protocol via `protocol.handle` and attach the CSP header there or in `session.webRequest.onHeadersReceived`, not from `file://`. Keep a matching `<meta>` policy as a fallback, and keep context isolation, sandbox and `webSecurity` at their secure defaults.
- Add `require-trusted-types-for 'script'` plus a named `trusted-types` policy wrapping the sanitiser as defence in depth. Note that it only takes effect where the webview engine supports Trusted Types, so it cannot be the sole control.
- Deliver `frame-ancestors` or `sandbox` by header only, since they do not work in a meta tag.
- Configure no `report-to` or `report-uri` endpoint by default, which matches the telemetry-off rule. Violations can be logged locally through the browser's `securitypolicyviolation` event (not verified in this research).
- Add a yes/no roadmap check: injecting `<script>alert(1)</script>` and `<img onerror=...>` into engine output shows inert text and a CSP violation in the dev console.

**current version:** CSP Level 3. It is a W3C Working Draft with a living Editor's Draft and has no numbered release; the spec source read on 2026-12-02 declares Status ED. [uncertain] The latest dated Working Draft is reported as 5 May 2026 by search results only; the w3.org pages could not be opened.

**api surface**
- HTTP response header `Content-Security-Policy: <directive> <sources>; ...`
- HTML `<meta http-equiv="Content-Security-Policy" content="...">` (cannot carry `frame-ancestors`, `sandbox`, `report-uri` or Report-Only)
- Directives: `default-src`, `script-src`, `style-src`, `img-src`, `font-src`, `connect-src`, `object-src`, `base-uri`, `form-action`, `frame-src`, `worker-src`, `frame-ancestors` (header only)
- Source expressions: `'none'`, `'self'`, `'nonce-<value>'`, `'sha256-<hash>'` / `sha384` / `sha512`, scheme sources such as `data:`, `blob:`, `asset:`, `ipc:`
- Keywords to avoid: `'unsafe-inline'`, `'unsafe-eval'`, `'unsafe-hashes'`, `'strict-dynamic'`; use `'wasm-unsafe-eval'` only if WebAssembly is needed
- Trusted Types: `require-trusted-types-for 'script'`, `trusted-types <policy-names>`, and `trustedTypes.createPolicy()` in the renderer
- `Content-Security-Policy-Report-Only` header for development testing only (header only)
- Tauri v2 `tauri.conf.json`: `app.security.csp` (string or directive map), `app.security.devCsp`, `app.security.freezePrototype`, `app.security.dangerousDisableAssetCspModification` (leave unset)
- Tauri CSP sources from the official example: `ipc:`, `http://ipc.localhost`, `asset:`, `http://asset.localhost`
- Electron: `session.defaultSession.webRequest.onHeadersReceived((details, callback) => ...)` to set the header after `app.whenReady`; `protocol.handle` to serve the UI from a custom protocol; `will-navigate` with `event.preventDefault()` to block navigation

**pitfalls**
- Tauri applies no CSP unless `app.security.csp` is set, so a default project ships unprotected.
- Electron cannot attach a CSP header to `file://` pages; only the weaker meta tag works there. Electron also says `file://` pages get more privileges than in a browser and recommends a custom protocol.
- A meta-tag policy silently lacks `frame-ancestors`, `sandbox`, `report-uri` and Report-Only, and it only applies from the point the tag is parsed (the last point is general knowledge, not verified here).
- `'unsafe-inline'` does not allow inline code once a nonce or hash is in the same directive (W3C spec). Tauri injects nonces and hashes at compile time, so an `'unsafe-inline'` workaround for inline styles can stop working in built apps; the escape hatch is `dangerousDisableAssetCspModification`, which weakens the policy.
- With `style-src 'self'`, inline `style` attributes and `<style>` blocks from Markdown renderers, ANSI-to-HTML converters or syntax highlighters are blocked. Use class-based output.
- `'unsafe-eval'` still works alongside nonces and hashes (MDN), so it is never neutralised by a strict policy. Dev tooling that needs eval or inline scripts must be confined to a development-only policy.
- Trusted Types reached Firefox 148 and Safari 26 only within the research window. [uncertain] Tauri's system webviews on older macOS (WKWebView) and Linux (WebKitGTK) may not enforce `require-trusted-types-for`; this was not verified for those engines.
- `report-uri` is deprecated and ignored where `report-to` is supported. Any reporting endpoint is outbound network traffic, which conflicts with telemetry-off by default.
- Hashes differ for inline and external scripts: inline hashes cover the UTF-8 script text, while external ones use Subresource Integrity over the raw file, so one script may need two hashes.
- Nonces must be unique per policy transmission; a static nonce baked into a packaged HTML file gives no protection. Prefer `'self'` or hashes for a packaged app, or let Tauri inject them.
- The W3C spec says `'strict-dynamic'` and `'unsafe-hashes'` should be avoided where possible; neither is needed for a locally bundled app.
- `block-all-mixed-content` and `prefetch-src` are deprecated; do not copy them from older policy templates.
- CSP does not sanitise content. It will not stop untrusted text from injecting markup that restyles or spoofs the UI, or links that open externally; Electron separately warns against `shell.openExternal` with untrusted content.

*As of: 2026-12-02. Based on main-branch sources of the W3C CSP3 Editor's Draft, MDN content, MDN browser-compat-data and Electron docs, the Tauri docs v2 branch and the Tauri dev branch, all read on that date.*

**Sources**
- [Content Security Policy Level 3 — W3C Editor's Draft source (w3c/webappsec-csp index.bs; publishes to w3.org/TR/CSP3/)](https://raw.githubusercontent.com/w3c/webappsec-csp/main/index.bs) (official-docs) -- "The report-uri directive is deprecated in favor of the new report-to directive."
- [MDN — Content Security Policy (CSP) guide (mdn/content source of developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/http/guides/csp/index.md) (official-docs) -- "a report-only policy cannot be delivered in a `<meta>` element."
- [MDN — Content-Security-Policy header reference (mdn/content source)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/http/reference/headers/content-security-policy/index.md) (official-docs) -- "Adding additional policies can only further restrict the capabilities of the protected resource"
- [MDN — CSP: require-trusted-types-for (mdn/content source)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/http/reference/headers/content-security-policy/require-trusted-types-for/index.md) (official-docs) -- "Content-Security-Policy: require-trusted-types-for 'script';"
- [MDN — Trusted Types API (mdn/content source)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/api/trusted_types_api/index.md) (official-docs) -- "any string argument passed into injection sinks will be automatically passed to this policy."
- [MDN browser-compat-data — api/TrustedTypePolicyFactory.json](https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/TrustedTypePolicyFactory.json) (repo) -- "version_added: chrome 83; firefox 148; safari 26; status: experimental false, standard_track true, deprecated false (values as reported from the file)"
- [Tauri v2 docs — Content Security Policy (CSP) (tauri-apps/tauri-docs source of v2.tauri.app/security/csp/)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/csp.mdx) (official-docs) -- "The CSP protection is only enabled if set on the Tauri configuration file."
- [Tauri — tauri-utils config.rs (SecurityConfig, Csp, DisabledCspModificationKind)](https://raw.githubusercontent.com/tauri-apps/tauri/dev/crates/tauri-utils/src/config.rs) (repo) -- "The Content Security Policy that will be injected on all HTML files on the built application."
- [Electron docs — Security tutorial (electron/electron source of electronjs.org/docs/latest/tutorial/security)](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/security.md) (official-docs) -- "Electron respects the `Content-Security-Policy` HTTP header which can be set using Electron's `webRequest.onHeadersReceived` handler."


### Official documentation: DOMPurify
*Find the OFFICIAL documentation for "DOMPurify": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

DOMPurify (cure53) is at stable version 3.5.1, published to npm on 2026-12-02, with 3.5.0 published on 2026-11-22; the official documentation is the repository README plus the Security Goals & Threat Model wiki page and SECURITY.md. It is installed with `npm install dompurify`, ships its own TypeScript declarations, and is called as `DOMPurify.sanitize(dirty, config)`, which returns a clean HTML string by default. For the Harnessify desktop spec, it should run in the app's renderer (a real browser DOM in either Tauri or Electron), sanitising string input straight before the HTML sink, using an HTML-only profile and a narrowed URI allow-list. The main pitfalls from the last two years are a steady run of security-relevant patch releases (seventeen 3.4.x/3.5.x releases since June 2026), repeated hardening of IN_PLACE, DOM-node input, custom elements and SAFE_FOR_TEMPLATES, and documented non-goals: it is not a CSS sanitiser and does not stop external resource requests. Only the latest release is supported, so the spec should require staying on the current version, not a fixed old pin.

**Key findings**
- Current stable version is 3.5.1: npm dist-tags show {"latest":"3.5.1"}, the README says the project "has reached version v3.5.1", and the repo package.json on main says 3.5.1.
- npm publish dates (registry `time` object): 3.2.0 on 2024-11-11, 3.2.4 on 2025-01-30, 3.3.0 on 2025-10-13, 3.3.2 on 2026-03-05, 3.4.0 on 2026-04-14, 3.4.13 on 2026-08-03, 3.4.16 on 2026-09-23, 3.4.18 on 2026-11-14, 3.5.0 on 2026-11-22, 3.5.1 on 2026-12-02.
- Release cadence is high: 21 releases between 3.4.0 (2026-04-14) and 3.5.1 (2026-12-02).
- Install: `npm install dompurify`; browser bundles are `dist/purify.js` and `dist/purify.min.js`; ESM usage is `import DOMPurify from 'dompurify'` then `DOMPurify.sanitize(dirty)`.
- Package 3.5.1 ships its own types: `types` is `./dist/purify.cjs.d.ts`, the ESM export uses `./dist/purify.es.d.mts`, and the only dependency is `@types/trusted-types ^2.0.7`. A separate @types/dompurify package is not needed. The exact version where built-in types first shipped is 3.2.0 [uncertain].
- Licence is dual `(MPL-2.0 OR Apache-2.0)` per the npm registry and package.json.
- Default output is a string; by default HTML, SVG and MathML are all allowed, and `USE_PROFILES: { html: true }` restricts output to HTML only.
- `USE_PROFILES` overrides `ALLOWED_TAGS` and `ALLOWED_ATTR`; the README warns not to combine them.
- Default URI allow-list covers (protocol-)relative URLs, http, https, ftp, ftps, tel, mailto and further schemes; `ALLOWED_URI_REGEXP` narrows it and `ALLOW_UNKNOWN_PROTOCOLS` is off by default.
- `ALLOW_DATA_ATTR` and `ALLOW_ARIA_ATTR` default to true, so ARIA attributes survive sanitisation, which matters for the accessibility section.
- Documented hook names: beforeSanitizeElements, uponSanitizeElement, afterSanitizeElements, beforeSanitizeAttributes, uponSanitizeAttribute, afterSanitizeAttributes, beforeSanitizeShadowDOM, uponSanitizeShadowNode, afterSanitizeShadowDOM.
- Node usage needs a DOM: `createDOMPurify(window)` with a jsdom window. The README says tests run on Node.js v20, v22, v24 and v26 with jsdom; package.json devDependency is jsdom ^29.1.1 and devEngines is Node >=20.
- The README says happy-dom is "not considered safe at this point" and that combining it with DOMPurify "will likely lead to XSS".
- SECURITY.md states supported versions are "Always the latest release"; releases are Sigstore-signed and git tags are GPG-signed, and npm publishing is done manually by the maintainer.
- The threat model lists non-goals: not a CSS sanitiser, does not reliably stop HTML that requests external resources, does not protect when output is moved to a different markup context, does not sanitise closed shadow roots, and does not protect against framework script gadgets.
- 2026 CVEs reported by third-party trackers, seen in search results only and not opened: CVE-2026-0540 (XSS, fixed in 3.3.2), CVE-2026-41239 (SAFE_FOR_TEMPLATES bypass in RETURN_DOM mode, fixed in 3.4.0), GHSA-v9jr-rg53-9pgp (custom element handling, fixed in 3.4.0), CVE-2026-49459 (IN_PLACE clobbered root element), CVE-2026-109344 (IN_PLACE XSS in 3.4.13 to before 3.4.16) [uncertain].

**Recommendations**
- Name DOMPurify 3.5.1 or newer as the sanitiser in the safe-rendering section, with a rule to track the latest release, because upstream supports only the latest release and shipped many security-relevant patches in 2026.
- Specify that sanitising happens in the renderer process against the real browser DOM (WebView2/WKWebView/WebKitGTK under Tauri, Chromium under Electron), not in a Node process with jsdom, and never with happy-dom.
- Specify string input and string output only: `DOMPurify.sanitize(html, config)` called immediately before the HTML sink. Avoid `IN_PLACE`, DOM-node input, `RETURN_DOM`, `SAFE_FOR_TEMPLATES` and `CUSTOM_ELEMENT_HANDLING`, which are where most 2026 hardening fixes and best-effort caveats sit.
- Specify an HTML-only profile (`USE_PROFILES: { html: true }`) so SVG and MathML are dropped, and do not combine it with `ALLOWED_TAGS`/`ALLOWED_ATTR`; tighten with `FORBID_TAGS`/`FORBID_ATTR` (for example style, form, input, img if remote images are unwanted).
- Narrow `ALLOWED_URI_REGEXP` to the schemes the app needs (for example https and mailto) and keep `ALLOW_UNKNOWN_PROTOCOLS` off; route link clicks through the shell's external-open handler instead of in-app navigation.
- Because DOMPurify does not stop external resource requests or sanitise CSS, pair it with a strict Content-Security-Policy (no remote img/style/font/connect) and forbid `style` elements and attributes; this also backs the no-telemetry-by-default requirement, since rendered engine output cannot fetch tracking pixels.
- State that sanitised output must not be modified or re-processed by another library afterwards, and that the pipeline order is Markdown-to-HTML first, DOMPurify last.
- Render engine text that is not meant to be rich (event log lines, file paths, model names, warnings, diffs) as plain text nodes, and reserve DOMPurify for Markdown artifacts such as the research report, spec, decisions and handoffs.
- If hooks are used (for example to add rel="noopener noreferrer" to links), make changes in `uponSanitizeAttribute` via `hookEvent.attrValue`, not in `afterSanitize*` hooks, whose writes are not re-checked.
- Pass config per call or call `setConfig` once at start-up, not both: once `setConfig` is set, options passed to `sanitize` are ignored.
- Do not use `DOMPurify.removed` for security decisions; it may be used only for a non-critical 'content was cleaned' notice.
- Optionally enable Trusted Types in the renderer CSP with `RETURN_TRUSTED_TYPE`; do not pass a policy that wraps DOMPurify back as `TRUSTED_TYPES_POLICY`.
- Do not add @types/dompurify; the package ships its own declarations.

**current version:** 3.5.1 (npm dist-tag latest, published 2026-12-02; 3.5.0 published 2026-11-22)

**api surface**
- npm install dompurify
- import DOMPurify from 'dompurify'
- DOMPurify.sanitize(dirty: string, config?) -> string (default return type)
- Config: USE_PROFILES: { html: true }
- Config: FORBID_TAGS, FORBID_ATTR
- Config: ALLOWED_URI_REGEXP (ALLOW_UNKNOWN_PROTOCOLS left at its default of off)
- Config: ALLOW_ARIA_ATTR (default true, keep), ALLOW_DATA_ATTR (default true, consider false)
- Config: SANITIZE_DOM (default on, keep), SANITIZE_NAMED_PROPS (optional extra DOM-clobbering isolation)
- Config: RETURN_TRUSTED_TYPE and TRUSTED_TYPES_POLICY (optional, if the renderer CSP enforces Trusted Types)
- DOMPurify.addHook('uponSanitizeAttribute' | 'afterSanitizeAttributes', fn) for link hardening
- DOMPurify.setConfig(config) / DOMPurify.clearConfig() for one app-wide configuration
- DOMPurify.isSupported (fail closed to plain-text rendering if false)
- DOMPurify.removed (non-security 'content was cleaned' notice only)
- Not to be used by this build: IN_PLACE, RETURN_DOM, RETURN_DOM_FRAGMENT, SAFE_FOR_TEMPLATES, CUSTOM_ELEMENT_HANDLING, ADD_TAGS/ADD_ATTR, jsdom-based createDOMPurify(window)

**pitfalls**
- Only the latest release is supported (SECURITY.md); 21 releases shipped between 2026-04-14 and 2026-12-02, so an old pin goes stale quickly.
- 3.5.0 behaviour changes documented in the README: a custom-element name inside SVG or MathML is now removed; two more DOM-built tree shapes are removed; nested `DOMPurify.sanitize()` calls inside hooks now restore the outer configuration (before 3.5.0 a nested call replaced the outer configuration for the rest of the pass); removing several attributes in `uponSanitizeAttribute` could make `sanitize()` throw before 3.5.0.
- IN_PLACE and DOM-node input were hardened repeatedly (README cites 3.4.13 and 3.4.14); the root node must be an allowed tag and not DOM-clobbered, and DOMPurify cannot undo engine mutations that fired before `sanitize()` was called.
- `afterSanitize*` hooks run after validation and what they write is not re-checked.
- Since 3.4.12, elements admitted via `CUSTOM_ELEMENT_HANDLING.tagNameCheck` go through `afterSanitizeElements`, which can change hook behaviour for apps that allow custom elements.
- `SAFE_FOR_TEMPLATES` is guaranteed only for string input and only for `{{ }}`, `${ }` and `<% %>`; the README calls it not recommended for production.
- `USE_PROFILES` overrides `ALLOWED_TAGS` and `ALLOWED_ATTR`; once `setConfig` is called, per-call options to `sanitize` are ignored.
- Defaults allow SVG and MathML as well as HTML, plus data-* attributes; widening allow-lists (`ADD_TAGS`, `ADD_ATTR`, `ALLOWED_URI_REGEXP`) is where upstream says most application-specific bypasses originate.
- Not a CSS sanitiser and does not block external resource loads (tracking pixels), so CSP is still required; output is safe only for the HTML context it was sanitised for.
- Server-side use depends on a current jsdom (README cites XSS vectors in jsdom v19.0.0 fixed in v20.0.0); happy-dom is documented as unsafe.
- Trusted Types: passing a policy that wraps DOMPurify back as `TRUSTED_TYPES_POLICY` now throws a TypeError to prevent infinite recursion; creating your own policy with DOMPurify requires `RETURN_TRUSTED_TYPE: false`.
- 2026 advisories reported by third-party trackers and not opened directly: CVE-2026-0540 (fixed 3.3.2), CVE-2026-41239 and GHSA-v9jr-rg53-9pgp (fixed 3.4.0), CVE-2026-49459 and CVE-2026-109344 (IN_PLACE issues, the latter fixed in 3.4.16) [uncertain].
- Official GitHub release notes could not be opened (github.com returned 403), so per-release change details beyond what the README states, including a reported statement that no further 3.4.x releases are planned, are [uncertain].

*As of: 2026-12-02 (DOMPurify 3.5.1, published to npm 2026-12-02T11:06:40Z)*

**Sources**
- [DOMPurify README (cure53/DOMPurify, main branch)](https://raw.githubusercontent.com/cure53/DOMPurify/main/README.md) (official-docs) -- "if you first sanitize HTML and then modify it afterwards, you might easily void the effects of sanitization."
- [DOMPurify wiki: Security Goals & Threat Model](https://raw.githubusercontent.com/wiki/cure53/DOMPurify/Security-Goals-&-Threat-Model.md) (official-docs) -- "DOMPurify will NOT reliably stop HTML that requests external resources"
- [DOMPurify SECURITY.md (cure53/DOMPurify, main branch)](https://raw.githubusercontent.com/cure53/DOMPurify/main/SECURITY.md) (official-docs) -- "Always the latest release."
- [DOMPurify package.json (cure53/DOMPurify, main branch)](https://raw.githubusercontent.com/cure53/DOMPurify/main/package.json) (repo) -- "version 3.5.1; devEngines Node.js >=20; devDependency jsdom ^29.1.1; license (MPL-2.0 OR Apache-2.0)"
- [npm registry: dompurify latest version metadata](https://registry.npmjs.org/dompurify/latest) (other) -- ""version": "3.5.1" ... "types": "./dist/purify.cjs.d.ts" ... "license": "(MPL-2.0 OR Apache-2.0)""
- [npm registry: dompurify full package document (dist-tags and publish times)](https://registry.npmjs.org/dompurify) (other) -- "dist-tags: {"latest":"3.5.1"}; time: 3.5.0: 2026-11-22T14:32:04.961Z, 3.5.1: 2026-12-02T11:06:40.950Z"


### Official documentation: GitHub Releases
*Find the OFFICIAL documentation for "GitHub Releases": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

[uncertain] WebFetch was refused by the proxy for every page in this session, so every fact below was read only from search-result excerpts of the official pages and has not been confirmed against the opened pages. GitHub Releases is a hosted GitHub feature with no version number of its own and nothing to install; a release is created on a repository through the web UI, the gh CLI or the REST API. The versioned surface is the REST API: 2026-03-10 is the newest version, and 2022-11-28 is still the default when no X-GitHub-Api-Version header is sent, supported until 10 March 2028. For this build, the updater only needs the public URL https://github.com/OWNER/REPO/releases/latest/download/<asset> or GET /repos/{owner}/{repo}/releases/latest, on a public repository with no token in the app. Changes in the last two years are asset SHA256 digests (June 2025), immutable releases (GA 28 October 2025), tighter unauthenticated rate limits (May 2025) and the first breaking REST version (March 2026), which shows no release-specific breaking entries in the excerpts seen.

**Key findings**
- [uncertain] All findings below come from search-result excerpts of the cited pages; no page could be opened directly in this session.
- [uncertain] GitHub Releases has no product version. The REST API is date-versioned: 2026-03-10 has no end-of-support date scheduled, and 2022-11-28 is supported until 10 March 2028.
- [uncertain] Requests without the X-GitHub-Api-Version header default to 2022-11-28. An unsupported version returns 410 Gone in the current docs (an older Enterprise Server page says 400).
- [uncertain] GET /repos/{owner}/{repo}/releases/latest returns 'the most recent non-prerelease, non-draft release, sorted by the created_at attribute'. created_at is the date of the commit used for the release, not when it was drafted or published. Responses are 200 or 404.
- [uncertain] The stable latest-asset link is /releases/latest/download/asset-name.zip appended to the repository URL (Linking to releases page).
- [uncertain] Limits: each release file must be under 2 GiB, up to 1000 assets per release, and no limit on total release size or bandwidth.
- [uncertain] Create a release (POST /repos/{owner}/{repo}/releases) takes draft and prerelease (booleans, default false), generate_release_notes, and make_latest (string: true, false or legacy; default true for newly published releases). Drafts and prereleases cannot be set as latest.
- [uncertain] Creating a release with a fine-grained token needs 'Contents' repository permission (write), plus 'Workflows' (write) if the target commit changes files under .github/workflows.
- [uncertain] Asset download through the API: GET /repos/{owner}/{repo}/releases/assets/{asset_id} with Accept: application/octet-stream; clients must handle both a 200 and a 302 response.
- [uncertain] Asset upload goes to the uploads.github.com host using the upload_url returned by Create a release, with the raw bytes as the body. An upstream failure returns 502 Bad Gateway and can leave an empty asset in state 'starter', which can be safely deleted.
- [uncertain] Since 3 June 2025 GitHub computes a SHA256 digest for every uploaded release asset and shows it in the UI. The example asset JSON in the REST docs includes a digest field, but its exact format was not confirmed.
- [uncertain] Immutable releases: public preview 26 August 2025, generally available 28 October 2025, not enabled by default. They are enabled in repository Settings, 'Releases' section, 'Enable release immutability', and apply only to future releases.
- [uncertain] On an immutable release, assets cannot be added, replaced or deleted after publishing and the tag cannot be moved or deleted. Title, notes, pre-release flag and latest flag stay editable.
- [uncertain] Publishing an immutable release creates a release attestation in Sigstore bundle format. It is verified with gh release verify <tag> and gh release verify-asset <tag> <asset>; verify-asset cannot verify the source zip or tarball.
- [uncertain] Rate limits: 60 requests per hour unauthenticated, per IP address; 5,000 per hour authenticated; 1,000 per hour per repository for GITHUB_TOKEN in Actions. A changelog entry of 8 May 2025 tightened unauthenticated limits for anonymous REST calls, HTTPS clones and raw.githubusercontent.com.
- [uncertain] Tauri v2's official updater docs show a GitHub endpoint of the form https://github.com/user/repo/releases/latest/download/latest.json in plugins.updater.endpoints.
- [uncertain] electron-builder's GitHub publish provider creates a draft release by default (releaseType: draft, prerelease or release), reads GH_TOKEN or GITHUB_TOKEN, and uploads latest.yml, latest-mac.yml and latest-linux.yml. A public repository needs only provider, owner and repo in the app, with no token.

**Recommendations**
- [uncertain] These recommendations rest on search-result excerpts; the teammate should re-read the cited official pages before the spec is treated as final.
- In the auto-update section, name GitHub Releases on the public repository as the update host, and name the update manifest as a release asset reached through /releases/latest/download/: latest.json for Tauri, or latest.yml, latest-mac.yml and latest-linux.yml for Electron.
- State that the app ships with no GitHub token. A public repository is already required by the Kiroween rules, so updates work unauthenticated.
- Have the spec say the app checks for updates through the github.com latest-download URL rather than api.github.com where possible, and checks rarely (on launch and at most every few hours), because the anonymous API limit is 60 requests per hour per IP address and is shared behind NAT.
- If the spec mentions any direct REST call, require the headers Accept: application/vnd.github+json and an explicit X-GitHub-Api-Version, and require following redirects on asset downloads.
- Specify the release flow as: create a draft, upload every installer, signature and manifest, then publish. Recommend turning on release immutability for the repository.
- Specify that the updater verifies a signature from the stack's own updater (Tauri updater signature, or OS code-signing checks with electron-updater). Treat the GitHub asset digest and release attestation as an additional check, not the only one.
- Specify that stable releases are neither draft nor prerelease, and that beta builds are marked prerelease so they never become 'latest'.
- Keep each installer under 2 GiB and avoid asset-name collisions across platforms and architectures.
- Avoid private-repository update feeds; they would need a token on each user's machine, which electron-builder's docs describe as a special case.
- Keep actual publishing out of scope in the spec, as the build's constraints require; describe the release process only.

**current version:** [uncertain] GitHub Releases is an unversioned hosted feature. The REST API it is served through is at version 2026-03-10 (newest); 2022-11-28 remains the default without a header and is supported until 10 March 2028.

**api surface**
- [uncertain] All entries below are from search-result excerpts of the official pages, not from opened pages.
- https://github.com/OWNER/REPO/releases/latest/download/<asset-name> (stable link to an asset of the latest release; the updater's manifest URL)
- GET /repos/{owner}/{repo}/releases/latest (latest release that is neither draft nor prerelease; 200 or 404)
- GET /repos/{owner}/{repo}/releases (list releases)
- GET /repos/{owner}/{repo}/releases/tags/{tag} (get a release by tag)
- GET /repos/{owner}/{repo}/releases/{release_id} (get a release by ID)
- GET /repos/{owner}/{repo}/releases/assets/{asset_id} with Accept: application/octet-stream (binary download; handle 200 and 302)
- POST /repos/{owner}/{repo}/releases with tag_name, draft, prerelease, generate_release_notes, make_latest (release pipeline only; needs Contents: write)
- POST to the upload_url on uploads.github.com (asset upload; release pipeline only)
- Request headers: Accept: application/vnd.github+json and X-GitHub-Api-Version: 2026-03-10 (or 2022-11-28)
- Asset object fields: name, browser_download_url, size, digest [uncertain: digest format not confirmed]
- gh release create [<tag>] [<files>...] with --generate-notes and --latest; gh release upload; gh release verify <tag>; gh release verify-asset <tag> <asset>
- Repository setting: Settings > Releases > Enable release immutability
- Tauri: plugins.updater.endpoints set to the releases/latest/download/latest.json URL
- Electron: electron-builder publish config with provider: github, owner, repo, releaseType; GH_TOKEN only in CI

**pitfalls**
- [uncertain] All pitfalls below are from search-result excerpts of the official pages, not from opened pages.
- 'Latest' excludes drafts and prereleases, so /releases/latest/download/ returns the old manifest until a full release is published. electron-builder creates a draft by default, so users get no update until someone publishes it.
- 'Latest' in the REST API is sorted by created_at, which is the commit date and not the publish date; a release cut from an older commit may not become latest unless make_latest is set.
- With immutable releases (GA 28 October 2025) no asset can be added, replaced or deleted after publishing. A pipeline that publishes first and uploads installers or the manifest afterwards will fail, so it must draft, upload, then publish.
- Immutability applies only to releases made after it is enabled; older releases stay mutable.
- The anonymous REST limit is 60 requests per hour per IP address and was tightened further on 8 May 2025; an updater that polls api.github.com from shared networks can be throttled.
- REST API version 2026-03-10 (announced 12 March 2026) is the first with breaking changes, for example the rate property removed from the rate-limit endpoint and merge_commit_sha removed from pull request responses. No release-endpoint breaking change appeared in the excerpts seen, but the full list was not read.
- Sending an unsupported X-GitHub-Api-Version returns 410 Gone; 2022-11-28 ends support on 10 March 2028.
- Asset downloads through the API may answer 302, so the client must follow redirects.
- A failed upload returns 502 and can leave an empty 'starter' asset that blocks a retry under the same name until it is deleted.
- The asset digest and release attestation do not cover the auto-generated source zip or tarball.
- Files are limited to under 2 GiB each (GiB, not GB) and 1000 assets per release.
- A private repository would need a token on every user's machine for updates; never embed a token in the app.
- [uncertain] tauri-action skips uploading latest.json when no .sig files are found, and its releaseDraft input must match an existing release's draft state; this came from fork READMEs, not the upstream repository.

*As of: [uncertain] 2 December 2026, from search-result excerpts of the GitHub Docs pages for REST API version 2026-03-10; no page could be opened directly.*

**Sources**
- [About releases - GitHub Docs](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) (official-docs) -- "[uncertain] (search excerpt, page not opened) Each file included in a release must be under 2 GiB. Up to 1000 release assets may be associated with a single release."
- [REST API endpoints for releases - GitHub Docs](https://docs.github.com/en/rest/releases/releases) (official-docs) -- "[uncertain] (search excerpt, page not opened) The latest release is the most recent non-prerelease, non-draft release, sorted by the created_at attribute."
- [REST API endpoints for release assets - GitHub Docs](https://docs.github.com/en/rest/releases/assets?apiVersion=2026-03-10) (official-docs) -- "[uncertain] (search excerpt, page not opened) API clients should handle both a 200 or 302 response. ... When an upstream failure occurs, you will receive a 502 Bad Gateway status. This may leave an empty asset with a state of starter. It can be safely deleted."
- [API Versions - GitHub Docs](https://docs.github.com/en/rest/about-the-rest-api/api-versions) (official-docs) -- "[uncertain] (search excerpt, page not opened) Requests without the X-GitHub-Api-Version header will default to use the 2022-11-28 version. ... 2026-03-10 | Not yet scheduled; 2022-11-28 | March 10, 2028"
- [Breaking changes - GitHub Docs](https://docs.github.com/en/rest/about-the-rest-api/breaking-changes?apiVersion=2026-03-10) (official-docs) -- "[uncertain] (search excerpt, page not opened) The rate property has been deprecated since 2021 and duplicates information available in the resources.core property."
- [REST API version 2026-03-10 is now available - GitHub Changelog](https://github.blog/changelog/2026-03-12-rest-api-version-2026-03-10-is-now-available/) (official-docs) -- "[uncertain] (search excerpt, page not opened) non-breaking changes (e.g., new endpoints, optional parameters, additional response fields) continue to be available across all supported API versions."
- [Linking to releases - GitHub Docs](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases) (official-docs) -- "[uncertain] (search excerpt, page not opened) the suffix is /releases/latest/download/asset-name.zip"
- [Managing releases in a repository - GitHub Docs](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository) (official-docs) -- "[uncertain] (search excerpt, page not opened) If you have enabled immutable releases for your repository, it's recommended to create releases as drafts first, attach all assets, and then publish."
- [Immutable releases - GitHub Docs](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases) (official-docs) -- "[uncertain] (search excerpt, page not opened) You can still edit the title and release notes, and change whether the release is a pre-release or the latest release."
- [Preventing changes to your releases - GitHub Docs](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/establish-provenance-and-integrity/prevent-release-changes) (official-docs) -- "[uncertain] (search excerpt, page not opened) Scroll down to the "Releases" section, then select Enable release immutability."
- [Verifying the integrity of a release - GitHub Docs](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/verifying-the-integrity-of-a-release) (official-docs) -- "[uncertain] (search excerpt, page not opened) gh release verify-asset ... this command cannot be used to verify the source code zip file or tarball for a release."
- [Immutable releases are now generally available - GitHub Changelog](https://github.blog/changelog/2025-10-28-immutable-releases-are-now-generally-available/) (official-docs) -- "[uncertain] (search excerpt, page not opened) all new releases are immutable (i.e., assets are locked and tags are protected)."
- [Releases now expose digests for release assets - GitHub Changelog](https://github.blog/changelog/2025-06-03-releases-now-expose-digests-for-release-assets/) (official-docs) -- "[uncertain] (search excerpt, page not opened) GitHub now automatically computes and displays SHA256 checksums (digests) for all uploaded release assets."
- [Rate limits for the REST API - GitHub Docs](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) (official-docs) -- "[uncertain] (search excerpt, page not opened) The primary rate limit for unauthenticated requests is 60 requests per hour."
- [Updated rate limits for unauthenticated requests - GitHub Changelog](https://github.blog/changelog/2025-05-08-updated-rate-limits-for-unauthenticated-requests/) (official-docs) -- "[uncertain] (search summary, page not opened) Tighter limits on unauthenticated HTTPS clones, anonymous REST API calls and raw.githubusercontent.com downloads."
- [Updater - Tauri v2 plugin documentation](https://v2.tauri.app/plugin/updater/) (official-docs) -- "[uncertain] (search excerpt, page not opened) https://github.com/user/repo/releases/latest/download/latest.json"
- [Publish - electron-builder documentation](https://www.electron.build/docs/publish) (official-docs) -- "[uncertain] (search excerpt, page not opened) by default draft release will be created"
- [Auto Update - electron-builder documentation](https://electron.build/auto-update) (official-docs) -- "[uncertain] (search excerpt, page not opened) latest.yml (or latest-mac.yml for macOS, or latest-linux.yml for Linux) is generated and uploaded for all providers except bintray."
- [gh release create - GitHub CLI manual](https://cli.github.com/manual/gh_release_create) (official-docs) -- "[uncertain] (search excerpt, page not opened) gh release create [<tag>] [<filename>... | <pattern>...]"


### Official documentation: Devpost Kiroween 2026 official rules
*Find the OFFICIAL documentation for "Devpost Kiroween 2026 official rules": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

[uncertain] I could not open any page in this session: every fetch of kiroween.devpost.com and of the third-party guides was refused by the proxy, and GitHub returned 403. Everything below comes from search-result excerpts only and must be re-checked at https://kiroween.devpost.com/rules. On that evidence, the official rules are the Devpost "Kiroween 2026" Official Rules (sponsor Amazon Web Services, administrator Devpost), an unversioned web page with a submission period of 30 October 2026, 9:00 am PT to 4 December 2026, 2:00 pm PT, no extensions. The excerpts match the build's locked constraints: new work built during the submission period, other pre-existing code disclosed, a public open-source GitHub repo with a visible licence, /.kiro at the repo root and not git-ignored, a demo video under three minutes, and a write-up of how Kiro was used. The excerpts do not show specs, steering, hooks or MCP named as 2026 requirements; that wording appears only in the 2025 edition's materials, so the spec should present those four as evidence of Kiro use, not as quoted 2026 rule text.

**Key findings**
- [uncertain] Submission period, as excerpted from the official rules page: "October 30, 2026 (9:00 am Pacific Time) – December 4, 2026 (2:00 pm Pacific Time)", with "No extensions will be granted". This matches the build's attached deadline.
- [uncertain] New work only: the official rules excerpt says "The work described and submitted must have been built during the Submission Period"; the Devpost overview says projects started before October 30, including Kiroween 2025 projects, are not eligible.
- [uncertain] Pre-existing work: the official rules excerpt allows general development resources (frameworks, libraries, starter templates) but entrants "must disclose any other pre-existing code or work incorporated into the Project". This bears directly on building a desktop app over the existing harnessify CLI.
- [uncertain] Repo and licence: the official rules excerpt says the repository must be public and open source "by including an open source license file", and the licence should be "detectable and visible at the top of the repository page (in the About section)". Third-party guides add that the repo must be on GitHub, not GitLab or Bitbucket.
- [uncertain] .kiro folder: third-party guides and the 2025 Devpost page say /.kiro must sit at the repository root and must not be in .gitignore, and that git-ignoring it can disqualify an entry. No excerpt of the 2026 rules page itself showed this clause.
- [uncertain] Demo video: the Devpost page excerpt says the video should stay under three minutes and judges need not watch beyond that. Third-party guides say it must be public on YouTube.
- [uncertain] What to submit (2026): a category and any bonus prizes, a public GitHub repo URL, a working app URL, a text description, a demo video, and a write-up on how Kiro was used. Third-party guides also mention a free-testing requirement for judges.
- [uncertain] What to build (2026): an app that uses Kiro (IDE, CLI, Web and/or Kiro Crew). Specs, steering, hooks and MCP were named as example features in 2025 materials; no 2026 excerpt lists them as requirements.
- [uncertain] Judging (2026), from third-party guides and a GitHub issue claiming a 1 December 2026 read of the rules: a pass/fail first stage on theme fit and Kiro use, then five criteria at 20% each (potential impact, technical implementation with Kiro, design, innovation and idea, presentation). The 2025 edition used three criteria (potential value, implementation of Kiro, quality and design).
- [uncertain] Categories (2026), same as 2025: Resurrection, Frankenstein, Skeleton Crew, Costume Contest.
- [uncertain] Prizes: $100,000 cash pool; overall $30,000, $20,000 and $10,000; $5,000 per category winner; Best Startup Project $10,000; Best Student Project $1,500 each (sources disagree on three or four); a blog-post bonus and a "Best Ghost of Kiroween Past" bonus (one source says $2,000).
- [uncertain] Eligibility: above the age of majority in the country of residence, some countries excluded, individuals, teams of up to three, or organisations; Amazon and Devpost employees or affiliates excluded; the project must not have been built with funding, investment, a contract or a commercial licence from AWS or Devpost.
- [uncertain] Other dates: Kiro credit request (one-time 4,000 credits) closed 12:00 PM PT on 1 December 2026; judging runs 16 December 2026 to 29 January 2027.

**Recommendations**
- Before finalising the Kiroween section, have a human open https://kiroween.devpost.com/rules and confirm each rule quoted here; where the attached rules document and this research differ, the attached document wins.
- Keep the spec's Kiroween section tied to the attached rules: deadline 4 December 2026 2:00 PM PT, new projects only, pre-existing work disclosed.
- State plainly in the spec that the harnessify CLI engine is pre-existing work to be disclosed in the Devpost submission, and that the desktop app is the new work.
- Present specs, steering, hooks and MCP as the project's evidence of Kiro use for the write-up and the Kiro-implementation criterion; do not describe them as mandatory 2026 rule text unless the attached rules say so.
- Specify a public GitHub repo with an open-source licence file at the root that GitHub detects and shows in the About panel, and a root .kiro folder that is committed and absent from .gitignore.
- Plan the demo outline to total clearly under three minutes (for example 2:40 to 2:50) and note that it should be a public YouTube video.
- List the other submission items as a checklist in the Kiroween section: chosen category, working app URL or a free way for judges to test a desktop build, text description, Kiro-usage write-up.
- Avoid citing 2025 Kiroween pages (kiroween-2025.devpost.com) or the 2025 three-criterion judging scheme as current.
- Avoid relying on third-party prize or student-prize figures; they conflict with each other.

**current version:** [uncertain] Unversioned web document: Kiroween 2026 Official Rules on Devpost, in force for the submission period 30 October 2026 to 4 December 2026 2:00 pm PT. Third-party sources disagree on whether the prize table was published on 30 October or 20 November 2026. Not software; nothing to install — entrants enable it by registering on the Devpost hackathon page.

**api surface**
- [uncertain] Not an API. The rule clauses the spec's Kiroween section must address are listed below.
- [uncertain] Submission deadline: 4 December 2026, 2:00 pm Pacific Time, no extensions.
- [uncertain] New work built during the submission period; other pre-existing code or work disclosed (frameworks, libraries and starter templates allowed).
- [uncertain] Public GitHub repository containing all source, assets and run instructions.
- [uncertain] Open-source licence file, detectable and visible in the repo's About section.
- [uncertain] /.kiro directory at the repository root, not listed in .gitignore.
- [uncertain] Demo video under three minutes, public on YouTube.
- [uncertain] Write-up of how Kiro was used (the build covers specs, steering, hooks and MCP here).
- [uncertain] Category selection: Resurrection, Frankenstein, Skeleton Crew or Costume Contest.
- [uncertain] Working app URL and a way for judges to test for free.
- [uncertain] Judging: pass/fail stage on theme fit and Kiro use, then five criteria at 20% each (potential impact, technical implementation with Kiro, design, innovation and idea, presentation).

**pitfalls**
- [uncertain] None of these rules could be verified by opening the official page in this session; treat every item as needing a human check against https://kiroween.devpost.com/rules.
- [uncertain] Changed from 2025: judging moved from three criteria to five at 20% each; the build's 'score well' mapping should use the 2026 set.
- [uncertain] Changed from 2025: the 2026 'what to build' wording is 'uses Kiro (IDE, CLI, Web and/or Kiro Crew)'; the named feature list (vibe coding, agent hooks, steering docs, MCP, specs) is 2025 wording.
- [uncertain] Git-ignoring /.kiro, or placing it anywhere but the repo root, can disqualify the entry.
- [uncertain] A licence file that GitHub cannot detect (so nothing shows in the About section) may fail the open-source requirement.
- [uncertain] Judges may stop watching at three minutes; anything after that in the demo may not be scored.
- [uncertain] Building on the existing harnessify CLI without disclosing it as pre-existing work risks ineligibility under the new-projects rule; projects started before 30 October 2026, including Kiroween 2025 entries, are ineligible.
- [uncertain] A desktop app has no obvious 'working app URL'; the submission needs a downloadable build or another free route for judges to test.
- [uncertain] The Kiro credit request window closed on 1 December 2026, and the deadline is two days after this research date.
- [uncertain] Search results showed the official rules page with a cached age of about 396 days and mixed 2025 and 2026 content, so some excerpts attributed to 2026 may be 2025 text.
- [uncertain] Third-party guides conflict on student prize count (three or four) and on when the prize table was published.

*As of: 2 December 2026, from search-result excerpts only; no page could be opened [uncertain]*

**Sources**
- [Kiroween 2026: Build something wicked and git commit to the darkness. - Devpost (Official Rules)](https://kiroween.devpost.com/rules) (official-docs) -- "[uncertain: search-result excerpt, page fetch refused] Submission Period: October 30, 2026 (9:00 am Pacific Time) – December 4, 2026 (2:00 pm Pacific Time). No extensions will be granted. ... must disclose any other pre-existing code or work incorporated into the Project"
- [Kiroween 2026: Build something wicked and git commit to the darkness. - Devpost (overview)](https://kiroween.devpost.com/) (official-docs) -- "[uncertain: search-result summary, page fetch refused] Projects started before October 30, including Kiroween 2025 projects, are not eligible; videos should stay under three minutes and judges can stop watching after that."
- [Kiroween 2026 - Devpost resources](https://kiroween.devpost.com/resources) (official-docs) -- "[uncertain: search-result summary, page fetch refused] Theme categories are the same as last year's; deadline December 4, 2026 at 2:00 PM Pacific."
- [Kiroween (2025 edition) - Devpost](https://kiroween-2025.devpost.com/) (official-docs) -- "[uncertain: search-result summary, page fetch refused] 2025 judged on potential value, implementation of Kiro, and quality and design; public repo containing the /.kiro directory at the root (specs, hooks, steering)."
- [Kiroween 2026 Hackathon: $100,000, Deadline 4 Dec, Rules (Reconscribe)](https://reconscribe.com/kiroween-2026-hackathon/) (article) -- "[uncertain: search-result excerpt, page fetch refused] keep the /.kiro folder at the repository root and never add it to .gitignore, host the repository on GitHub, put the video on YouTube, keep your video under three minutes"
- [Kiroween 2026: Dates, Prizes and How to Join (LaunchPanda)](https://www.launchpanda.dev/vibe-jams/kiroween-2026) (article) -- "[uncertain: search-result excerpt, page fetch refused] Potential impact 20%, technical implementation with Kiro 20%, design 20%, innovation and idea 20%, presentation 20%"
- [[KIROWEEN][P0 SUBMISSION] Student, Blog, demo and Devpost prize evidence - Issue #17 - ErenTahiroglu/SpecForge](https://github.com/ErenTahiroglu/SpecForge/issues/17) (forum) -- "[uncertain: search-result summary, fetch returned HTTP 403] A fresh retrieval of the official rules confirmed the five 20% criteria."


### Tauri versus Electron for an app whose engine is Node/TypeScript
*With a Node/TypeScript engine and Windows first, what are the real differences between Tauri 2 and Electron in running a Node process (sidecar versus built-in Node), installer size, WebView2 and WebKitGTK behaviour, security model, and team effort, and which fits better?*

Electron fits this build better than Tauri 2. The engine is Node/TypeScript, and Electron's main process already is Node (Electron 45 bundles Node v24.22.0, above the engine's Node 22 floor), so the app can start the harnessify CLI directly with no second runtime and no Rust. Tauri 2 has no Node: its official route is to compile the engine into a per-platform sidecar binary with pkg, which adds roughly 71 MB or more and cancels most of Tauri's size advantage, plus a Rust shell layer the team must write and maintain. Tauri also renders on three different engines (WebView2, WKWebView, WebKitGTK), and its own docs describe blank-window and crash problems with WebKitGTK on Linux, while Electron ships one Chromium everywhere. Tauri's real advantages are a far smaller installer when no Node runtime is shipped, an OS-patched webview and a capability-scoped command layer; Electron's costs are an 80-100 MB download and a duty to stay within the latest three majors.

**Key findings**
- Versions: Electron 45.0.0 was published 2026-10-21 with Chromium 156.0.8078.48, Node.js v24.22.0 and V8 15.6; Electron 42 reached end of support on that date. The Tauri core crate changelog tops out at 2.13.0.
- Electron 46 does not appear to be out yet (no release post found), so 45 is taken as the latest stable and 43-45 as the supported set [uncertain]. The breaking-changes doc shows Electron 46 moving to Node.js 26.
- Electron support policy: the latest 3 stable majors are supported, with a new major every 8 weeks. An app must therefore upgrade Electron about every six months to keep receiving Chromium security fixes.
- Running Node in Electron: the main process runs in a Node.js environment. utilityProcess.fork is the equivalent of child_process.fork but launched through Chromium's Services API, and its child also has Node.js.
- utilityProcess limits: stdout and stderr accept pipe, ignore or inherit, but setting stdin to anything other than ignore is an error. An engine run this way cannot be driven over stdin.
- Electron runAsNode fuse: it is enabled by default and controls ELECTRON_RUN_AS_NODE. Disabling it (a hardening step) makes child_process.fork throw; the docs recommend utility processes instead.
- Running Node in Tauri 2: the official guide compiles the Node app to a self-contained binary with @yao-pkg/pkg and registers it under bundle > externalBin. A copy named with a -$TARGET_TRIPLE suffix must exist for every target.
- Tauri sidecar permissions: the shell plugin needs a capability entry (shell:allow-execute, or shell:allow-spawn for spawn()) with sidecar: true and an args allow-list; args: true allows any arguments. The shell plugin README requires Rust 1.94 or newer.
- Tauri's own Node sidecar guide covers only a short-lived, one-command process. For a long-lived process it points to other IPC such as a localhost server, stdin/stdout or local sockets, which the team would have to build in Rust.
- Sidecar size: yao-pkg's own comparison gives 71 MB for a hello-world in Standard mode and 119 MB in SEA mode (Linux x64, Node 22.22.1). A larger real CLI in SEA mode was 194 MB uncompressed and 147 MB with Brotli. pkg targets are node22 and node24 only.
- pkg caveats: Standard-mode cross-compilation on Node 22 has a known regression that 'builds cleanly but produces a broken executable'. The macos-arm64 target is called experimental and its binary must be signed.
- Node's built-in single-executable feature is still marked 'Stability: 1.1 - Active development'. The --build-sea flag was added in v25.5.0, so it is not in Node 22.
- Installer size, Tauri: a minimal app 'can be less than 600KB' because it uses the system webview. An AppImage grows from the 2-6 MB range to 70+ MB because it bundles dependencies.
- Installer size, Electron: 'Zipped Electron apps are usually around 80 to 100 Megabytes', and most are over 100 MB on disk.
- Net size for this build: a Tauri app carrying a pkg-built Node sidecar would land near Electron's size; exact Windows figures were not measured [uncertain]. Tauri stays small only if the app uses a Node and harnessify already installed on the user's machine.
- WebView2 on Windows: Tauri's installer docs say the runtime is part of the OS on Windows 10 (April 2018 release or later) and Windows 11, while the webview-versions page only says 'preinstalled on Windows 11'. The default downloadBootstrapper mode adds 0 MB but needs internet if the runtime is missing.
- Other WebView2 installer modes: embedBootstrapper adds about 1.8 MB, offlineInstaller about 127 MB and fixedVersion about 180 MB.
- Tauri Windows packaging: MSI installers can only be created on Windows. NSIS can be cross-compiled from Linux or macOS, but the docs call that less tested and a last resort; the NSIS installer on ARM64 is still x86 under emulation.
- WebKitGTK on Linux: Tauri needs WebKitGTK 4.1 (libwebkit2gtk-4.1-dev on Debian/Ubuntu). Its Linux graphics page lists blank or white windows, flicker and crashes on resize, 'most often NVIDIA GPUs', with env-var workarounds such as WEBKIT_DISABLE_DMABUF_RENDERER=1, and cites tauri-apps/tauri#9394.
- Tauri Linux builds must be made on the oldest base system to be supported because of glibc. ARM AppImages cannot be cross-compiled.
- macOS webview: Tauri uses WKWebView, which updates only with macOS, so unsupported macOS versions get no WebKit fixes. Electron 44 and later require macOS 13 or newer and no longer publish Windows 32-bit (x86) or Linux armv7l builds.
- Tauri security model: the Rust core and plugins have full system access, the WebView reaches only what IPC exposes, and capabilities grant permissions per window. The app's own registered commands are allowed for all windows by default unless restricted.
- Tauri's capability docs say the model does not protect against too-lax scopes, bugs in Rust code or '0-days or unpatched 1-days in the system WebView'. Tauri states it undergoes a security audit for major and minor releases.
- Electron security defaults: nodeIntegration off since 5.0.0, context isolation on since 12.0.0, renderer sandbox on since 20.0.0. The docs warn that 'displaying arbitrary content from untrusted sources poses a severe security risk that Electron is not intended to handle'.
- Electron hardening fuses: embeddedAsarIntegrityValidation and onlyLoadAppFromAsar are off by default, and grantFileProtocolExtraPrivileges is on by default; the docs say to disable the last one when pages are not served from file://.
- Team effort: Tauri requires Rust and, on Windows, the Microsoft C++ Build Tools, plus a Rust layer for process spawning, stream forwarding, cancellation and cleanup. Electron keeps the whole stack in TypeScript, the engine's language.
- Sidecar cleanup on Windows: community reports say a plain kill can leave a Node grandchild running and that a tree kill or Job Object is needed, and a shell-plugin PR (plugins-workspace #3351) proposes a processGroup option. I could not open these threads [uncertain].
- A reported issue (tauri-apps/tauri#15134) says the NSIS installer does not replace an externalBin sidecar on reinstall. I could not open it [uncertain].

**Recommendations**
- Pick Electron in the stack section. Give these reasons: the engine is Node/TypeScript and Electron's main process is Node (v24.22.0 in Electron 45, above the Node 22 floor), so no sidecar binary and no Rust; one Chromium renderer on Windows, macOS and Linux; and Windows-first installers with no dependence on a WebView2 runtime being present.
- State the costs of Electron in the spec: an 80-100 MB download, higher memory use than a system webview, and a standing task to upgrade to a supported major (latest 3, new major every 8 weeks).
- Record why Tauri 2 was rejected: it needs a pkg-compiled Node sidecar per target triple (about 71 MB or more, erasing the size win), a Rust shell layer for a long-lived streaming process, three different webview engines to test, and documented WebKitGTK failures on Linux.
- Note one honest exception: Tauri would stay small if the app relied on the user's own installed Node and harnessify. That makes the app depend on an external install and still needs the Rust layer, so it does not change the pick.
- Pin the first build to the current stable Electron major (45 at the time of writing) and note that Electron 46 moves to Node.js 26. The spec should require the engine to be tested on the Node major that the chosen Electron bundles.
- For the engine connection section, list the two Electron launch options with their limits: utilityProcess.fork with stdio set to pipe (runs on Electron's Node, works with the runAsNode fuse off, but no stdin), or child_process.spawn of an installed harnessify (full stdio, but depends on the user's Node 22 or newer).
- Do not design any app-to-engine interaction that needs stdin if utilityProcess is used. Do not use child_process.fork if the runAsNode fuse is to be disabled.
- Require Electron's secure defaults to stay on: sandbox, context isolation, no nodeIntegration, a narrow contextBridge preload API and a restrictive CSP. Engine output is untrusted text and must never reach the renderer as HTML.
- Require these fuses in packaging: runAsNode off (if no fork is needed), embeddedAsarIntegrityValidation on, onlyLoadAppFromAsar on, and grantFileProtocolExtraPrivileges off with the UI served from a custom protocol.
- Avoid 32-bit Windows and macOS 12 or older as targets; Electron 44 and later do not support them.
- Have the spec ask the builder to check whether the engine uses native addons, which would need rebuilding for Electron's Node ABI. I did not verify this point against a source [uncertain].
- Whichever launch option is chosen, require explicit process-tree cleanup on cancel and on app exit on Windows, and a yes/no roadmap check that no engine or provider process survives after the app quits [uncertain: based on community reports I could not open].

*As of: 2026-12-02. Electron 45.0.0 (published 2026-10-21; Node v24.22.0, Chromium 156); Tauri core crate 2.13.0; @yao-pkg/pkg docs and Tauri v2 docs as on their default branches on this date. Official Tauri and Electron sites were unreachable from this environment, so the same pages were read from their source repositories on raw.githubusercontent.com.*

**Sources**
- [Tauri v2 docs: Node.js as a sidecar (source of v2.tauri.app/learn/sidecar-nodejs)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/learn/sidecar-nodejs.mdx) (official-docs) -- "If your application must be long lived, consider using alternative inter-process communication systems."
- [Tauri v2 docs: Embedding External Binaries (sidecar)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/sidecar.mdx) (official-docs) -- "a binary with the same name and a `-$TARGET_TRIPLE` suffix must exist on the specified path."
- [Tauri v2 docs: Windows Installer](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/windows-installer.mdx) (official-docs) -- "Your application WILL NOT work if the user does not have the runtime installed."
- [Tauri v2 docs: Webview Versions](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/reference/webview-versions.md) (official-docs) -- "WebView2 is supported on Windows 7 and newer and comes preinstalled on Windows 11."
- [Tauri v2 docs: Linux Graphics Issues](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/Debug/linux-graphics.md) (official-docs) -- "The window opens but stays blank or white."
- [Tauri v2 docs: Security overview](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/index.mdx) (official-docs) -- "Access to core application commands is configured and restricted by capabilities."
- [Tauri v2 docs: Capabilities](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/capabilities.mdx) (official-docs) -- "By default, all commands that you registered in your app (using the `tauri::Builder::invoke_handler` function) are allowed to be used by all the windows and webviews of the app."
- [Tauri v2 docs: Prerequisites](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/prerequisites.mdx) (official-docs) -- "Tauri is built with Rust and requires it for development."
- [Tauri v2 docs: What is Tauri?](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/index.mdx) (official-docs) -- "This means that a minimal Tauri app can be less than 600KB in size."
- [Tauri v2 docs: AppImage](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/appimage.mdx) (official-docs) -- "as the file size grows from the 2-6 MB range to 70+ MB."
- [Tauri v2 docs: App Size](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/concept/size.mdx) (official-docs) -- "by default provides very small binaries"
- [Tauri v2 docs: Shell plugin](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/shell.mdx) (official-docs) -- "Access the system shell. Allows you to spawn child processes."
- [tauri-apps/plugins-workspace: shell plugin README](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/README.md) (repo) -- "This plugin requires a Rust version of at least **1.94**"
- [tauri-apps/tauri: core crate CHANGELOG](https://raw.githubusercontent.com/tauri-apps/tauri/dev/crates/tauri/CHANGELOG.md) (repo) -- "[2.13.0]"
- [Electron docs: Security tutorial](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/security.md) (official-docs) -- "displaying arbitrary content from untrusted sources poses a severe security risk that Electron is not intended to handle."
- [Electron docs: utilityProcess API](https://raw.githubusercontent.com/electron/electron/main/docs/api/utility-process.md) (official-docs) -- "`utilityProcess` creates a child process with Node.js and Message ports enabled."
- [Electron docs: Fuses](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/fuses.md) (official-docs) -- "it is impossible to load non-validated code."
- [Electron docs: Process Model](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/process-model.md) (official-docs) -- "The main process runs in a Node.js environment"
- [Electron docs: Process Sandboxing](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/sandbox.md) (official-docs) -- "Starting from Electron 20, the sandbox is enabled for renderer processes without any further configuration."
- [Electron docs: Why Electron](https://raw.githubusercontent.com/electron/electron/main/docs/why-electron.md) (official-docs) -- "Zipped Electron apps are usually around 80 to 100 Megabytes."
- [Electron docs: Electron Releases (timelines)](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/electron-timelines.md) (official-docs) -- "Electron's official support policy is the latest 3 stable releases."
- [Electron docs: Breaking Changes](https://raw.githubusercontent.com/electron/electron/main/docs/breaking-changes.md) (official-docs) -- "Node.js 26 removed the `--experimental-transform-types` flag, so Electron no longer accepts it."
- [Electron blog: Electron 45.0 (website source, dated 2026-10-21)](https://raw.githubusercontent.com/electron/website/main/blog/electron-45-0.md) (official-docs) -- "Electron 45 upgrades Chromium from `152.0.7977.54` to `156.0.8078.48`,"
- [Electron blog: Electron 44.0 (website source, dated 2026-08-25)](https://raw.githubusercontent.com/electron/website/main/blog/electron-44-0.md) (official-docs) -- "macOS 13 (Ventura) or later is required to run Electron 44 and higher."
- [yao-pkg/pkg docs: pkg vs Bun vs Deno](https://raw.githubusercontent.com/yao-pkg/pkg/main/docs-site/guide/vs-bun-deno.md) (repo) -- "`pkg-fetch` ships stock Node with full-ICU (~30 MB of locale data) plus `inspector`, `npm`, and `corepack`."
- [yao-pkg/pkg docs: SEA mode](https://raw.githubusercontent.com/yao-pkg/pkg/main/docs-site/guide/sea-mode.md) (repo) -- "work on every supported target (Node >= 22), including top-level await."
- [yao-pkg/pkg docs: Targets](https://raw.githubusercontent.com/yao-pkg/pkg/main/docs-site/guide/targets.md) (repo) -- "builds cleanly but produces a broken executable"
- [Node.js docs: Single executable applications (main branch)](https://raw.githubusercontent.com/nodejs/node/main/doc/api/single-executable-applications.md) (official-docs) -- "Added built-in single executable application generation via the CLI flag `--build-sea`."


### Driving a CLI engine from a desktop app
*What are the proven patterns for spawning a CLI with JSON output, following an append-only JSONL event log, and managing the process tree on Windows, macOS and Linux, compared with embedding the engine as a library or calling an MCP server over stdio, and how do published desktop apps that sit on coding CLIs do it?*

The proven pattern for this build is a two-channel design: spawn the harnessify CLI as a short-lived child process with --json for commands, and observe runs by tailing the append-only JSONL event log by byte offset. The read-only run viewer (roadmap step 1) then needs no process control at all, and the app can crash or restart and re-attach to a run. Process-tree handling must be written per platform: a new process group plus group signal on macOS/Linux, and taskkill /T /F or a Job Object on Windows, where signals only hard-kill, so a graceful cancel has to be an engine-level command rather than a signal. Published tools on coding CLIs keep the engine as a separate process: the Claude Agent SDK and Zed's Agent Client Protocol (ACP) hold a long-lived child speaking newline-delimited JSON over stdio, Codex has a JSON-RPC app-server, and opcode (Tauri 2) requires the claude CLI on PATH and browses its on-disk session history. Embedding ties the engine to the shell's runtime and lifecycle, and MCP is designed for model-invoked tools, so both should be demoted.

**Key findings**
- Node child_process (nodejs.org docs read 2026-12-02): on Windows .bat/.cmd files cannot be launched without a shell. The documented options are spawn with shell set ('not recommended, see DEP0190'), exec, or spawning cmd.exe with the script as an argument.
- Node security release, April 2024 (CVE-2024-27980; slightly older than the 2-year range): on Windows, spawn/spawnSync of a .bat or .cmd without the shell option now fails with EINVAL (release lines 18.x, 20.x, 21.x). An npm-installed CLI is a .cmd shim on Windows, so spawn('harnessify', ...) with shell:false breaks there.
- Node child_process: stdio pipes have limited, platform-specific capacity, and a child that writes more than is consumed blocks. 'exit' can fire while stdio streams are still open; 'close' fires after the streams have closed. windowsHide defaults to false.
- Node child_process/process docs: on Windows SIGINT, SIGTERM and SIGKILL all cause unconditional termination, so no graceful signal can be delivered to a child. subprocess.kill() does not kill grandchildren ('On Linux, child processes of child processes will not be terminated when attempting to kill their parent'). subprocess.killed only means a signal was sent, not that the process ended.
- Node child_process options.detached: on non-Windows the child becomes leader of a new process group and session; on Windows a detached child can outlive the parent and gets its own console window.
- Process-tree kill, as documented by execa (main-branch docs read 2026-12-02): terminating a subprocess signals only that subprocess by default; killDescendants spawns it in its own process group on Unix and signals the group, and uses taskkill on Windows. forceKillAfterDelay defaults to 5 seconds and is a no-op on Windows.
- Microsoft docs: taskkill /t 'Ends the specified process and any child processes started by it' and /f forces termination. tree-kill's README (last security fix 2019, older than the range) uses 'taskkill /pid PID /T /F' on Windows, 'pgrep -P' on macOS and ps --ppid on Linux.
- Windows Job Objects (Microsoft docs): children created with CreateProcess join the parent's job by default, and with JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE 'closing the last job object handle terminates all associated processes'. Nested jobs need Windows 8 or later.
- Tauri v2 sidecars (tauri-docs v2 branch): binaries are declared in bundle.externalBin and need a -<target-triple> suffix. They are spawned via tauri-plugin-shell (Rust app.shell().sidecar(name).spawn(), with stdout arriving as CommandEvent::Stdout; JS Command.sidecar). Capabilities (shell:allow-execute / shell:allow-spawn) list the allowed args, with regex validators for dynamic ones.
- Tauri's Node-sidecar guide packages the Node app into a self-contained binary with pkg ('any other tool that can compile JavaScript or Typescript into a binary application will work') so the end user needs no Node install.
- tauri-plugin-shell source (plugins-workspace v2 branch, read 2026-12-02): set_process_group spawns into 'a new process group (POSIX) or job object (Windows)'; kill uses killpg(SIGKILL) or job.terminate(). kill_on_drop defaults to false, and JS-spawned processes are killed by the plugin when the app exits.
- Electron utilityProcess.fork (electron main docs): creates a child with Node.js and MessagePorts via Chromium's Services API, only after app ready. stdio covers stdout/stderr only; setting stdin to anything other than ignore is unsupported. kill() sends SIGTERM on POSIX and terminates on Windows.
- Electron: with the runAsNode fuse disabled, child_process.fork throws. Of exec, spawn and execFile, only execFile can run a binary inside an ASAR archive, so spawned binaries or scripts must be unpacked (app.asar.unpacked).
- Node fs.watch caveats: 'not 100% consistent across platforms', unreliable or impossible on network filesystems and some virtualised hosts. On Linux/macOS it watches the inode, so a deleted and recreated file is no longer watched; the filename argument is not guaranteed. fs.watchFile is stat polling with a 5007 ms default interval.
- chokidar README (read 2026-12-02): current major is v6 (Oct 2026) and requires Node.js 22.22 or newer. It uses native fs.watch by default with a polling backend for network filesystems; awaitWriteFinish holds events until file size is stable.
- MCP spec 2025-11-25, stdio transport: 'The client launches the MCP server as a subprocess'; messages are newline-delimited and must not contain embedded newlines; the server must not write non-MCP output to stdout and may log to stderr. Shutdown is close stdin, then SIGTERM, then SIGKILL.
- MCP spec 2025-11-25, tools: 'Tools in MCP are designed to be model-controlled, meaning that the language model can discover and invoke tools', which is a different purpose from a GUI driving an engine deterministically.
- Claude Code headless docs (read 2026-12-02): claude -p --output-format stream-json emits 'newline-delimited JSON for real-time streaming'; --resume takes a session ID or the path to a session .jsonl transcript. On SIGTERM it exits with code 143 and terminates the process tree of any running Bash command.
- Claude Agent SDK (TypeScript) is a wrapper around a spawned CLI subprocess: it bundles a native Claude Code binary as an optional dependency and offers pathToClaudeCodeExecutable, spawnClaudeCodeProcess, a stderr callback, interrupt() and close() ('terminate the underlying process').
- opcode (getAsterisk/opcode, a GUI for Claude Code) is built with Tauri 2, React 18 + TypeScript and Rust. It requires the Claude Code CLI on PATH and browses sessions from ~/.claude/projects/, i.e. it reads the CLI's on-disk session files rather than embedding the engine.
- Zed's Agent Client Protocol: 'built on JSON-RPC', 'all communication happens over stdin/stdout'; the editor 'boots the agent sub-process on demand'; agents stream updates as notifications and send requests back to the editor to 'request permissions for a tool call'.
- Codex app-server README (openai/codex main) lists 'local stdio desktop sessions (Codex Desktop)' among its clients, and approvals are server-initiated requests (item/commandExecution/requestApproval, answered accept/decline/cancel).
- [uncertain] Codex app-server is reported to speak JSON-RPC 2.0 as JSONL over stdio by default, and OpenAI's 4 Feb 2026 post 'Unlocking the Codex harness' reportedly says the web app, CLI, IDE extension and macOS app share it and that an earlier MCP-server approach was dropped. Both pages were blocked by the proxy; this comes from search summaries only.
- [uncertain] OpenCode's own client/server design (opencode serve as an HTTP server with an event stream) could not be opened. Only its README was read, which confirms a beta desktop app for macOS, Windows and Linux in the anomalyco/opencode repo.
- [uncertain] vercel/pkg, used in Tauri's Node-sidecar guide, is believed to be archived, with Node's single-executable applications or a maintained fork as alternatives. This was not verified in this session.

**Recommendations**
- Choose 'spawn the CLI with --json and follow the event log' as the single primary path. Specify two channels: a command channel (one short-lived child per command, stdout parsed as JSON, exit code checked) and an observation channel (tail the run's JSONL log). State that the app, not an AI assistant, issues every command.
- Build roadmap step 1 (read-only run viewer) on the observation channel only, with no spawning. This is the opcode pattern of reading the CLI's on-disk session files, and it keeps step 1 free of process-control risk.
- Specify the tail algorithm: keep a byte offset per log and read only [offset, size). Split on \n and buffer the trailing partial line until its newline arrives. Decode UTF-8 with a streaming decoder, parse each line in try/catch, and show unparseable lines as a warning rather than crashing. Reset if size drops below the offset.
- Trigger tail reads from a watcher on the parent directory plus a polling fallback timer, because fs.watch is inconsistent across platforms, loses recreated files on Linux/macOS and fails on network drives. Never rely on the watcher alone.
- Never spawn through a shell. Launch the engine as a known Node executable plus the CLI's JS entry file, or as a packaged sidecar binary, with shell:false, windowsHide:true and an argument array. This avoids the Windows .cmd EINVAL failure, DEP0190 and argument injection from prompt text or file paths.
- Pass user prompts and file paths by argument array, stdin or a temp file as the attached CLI docs allow. If the docs name no safe input channel for long prompts, record it as an engine gap.
- Always drain both stdout and stderr of every child, cap the buffered size, and finalise results on 'close' rather than 'exit'. Treat stderr as a diagnostic log, not as an error signal.
- Specify cancel in two tiers. Tier 1 is the engine's own cancel/resume command, if the attached documents define one; otherwise list graceful cancel as an engine gap. Tier 2 is a forced tree kill: on macOS/Linux spawn in a new process group, signal the group with SIGTERM, then SIGKILL after about 5 seconds; on Windows use a Job Object with kill-on-close, or taskkill /PID <pid> /T /F.
- State plainly that Windows has no graceful signal: SIGTERM and SIGINT from Node are hard kills there. Resumability after a forced stop therefore depends on the engine's on-disk state, which must be cited from the attached documents or logged as a gap.
- Decide and document run ownership: either runs die with the app (kill-on-close job or process group, simplest) or runs outlive the app and are re-attached through the log. If the second is wanted, the engine must expose a run identifier and liveness marker (pid or lock file); list that as an engine gap unless an attached document already says so.
- If the stack section picks Tauri, ship the engine as a sidecar declared in externalBin with target-triple names, drive it from Rust with tauri-plugin-shell using its process-group/job-object option, and lock sidecar arguments down in capabilities. If it picks Electron, spawn from the main process only, keep the engine outside the ASAR archive, and never expose spawn to the renderer.
- Demote 'embed the engine' with these reasons: no library API is evidenced unless an attached document shows one; it couples the engine to the shell's Node version (the engine needs Node 22+) and to the app's crash and exit lifecycle; Electron's utilityProcess has no stdin; and in Tauri there is no Node runtime to embed into, so a sidecar process is needed anyway.
- Demote 'MCP server over stdio' with these reasons: MCP tools are defined as model-controlled; long runs fit request timeouts and cancellation semantics poorly; and an MCP path duplicates the CLI surface. Keep MCP for the Kiroween story (Kiro calling harnessify), not as the app's transport.
- Add a version handshake: on startup run the CLI's version or doctor command (as named in the attached docs), refuse or warn on an unsupported engine version, and make the event reader ignore unknown event types and fields so newer engines do not break older apps.
- Avoid these: shell:true or string-concatenated commands; killing only the top PID; assuming subprocess.killed means the process exited; using fs.watchFile's 5 s default as the only live-update mechanism; and parsing human-readable CLI output instead of --json.
- [uncertain] If a Node sidecar binary is used, check pkg's maintenance status before naming it in the spec; Node single-executable applications or a maintained fork may be the safer choice.

*As of: 2026-12-02 (Node.js, Electron, Tauri, execa, chokidar and Claude Code docs as published on that date; MCP specification 2025-11-25; Node security release April 2024)*

**Sources**
- [Node.js documentation: Child process](https://nodejs.org/api/child_process.html) (official-docs) -- "On Linux, child processes of child processes will not be terminated when attempting to kill their parent."
- [Node.js April 2024 security releases (CVE-2024-27980)](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2) (official-docs) -- "Node.js will now error with EINVAL if a .bat or .cmd file is passed to child_process.spawn and child_process.spawnSync without the shell option set."
- [Node.js documentation: Process (Signal events)](https://nodejs.org/api/process.html) (official-docs) -- "Sending SIGINT, SIGTERM, and SIGKILL will cause the unconditional termination of the target process"
- [Node.js documentation: File system (fs.watch caveats, fs.watchFile)](https://nodejs.org/api/fs.html) (official-docs) -- "The fs.watch API is not 100% consistent across platforms, and is unavailable in some situations."
- [execa docs: Termination](https://raw.githubusercontent.com/sindresorhus/execa/main/docs/termination.md) (repo) -- "On Windows, this uses taskkill, which terminates the process tree tracked by the OS."
- [execa docs: Windows](https://raw.githubusercontent.com/sindresorhus/execa/main/docs/windows.md) (repo) -- "Only few signals work on Windows with Node.js: SIGTERM, SIGKILL, SIGINT and SIGQUIT."
- [tree-kill README](https://raw.githubusercontent.com/pkrumins/node-tree-kill/master/README.md) (repo) -- "For Windows, this uses 'taskkill /pid PID /T /F' to kill the process tree."
- [Microsoft Docs: taskkill](https://raw.githubusercontent.com/MicrosoftDocs/windowsserverdocs/main/WindowsServerDocs/administration/windows-commands/taskkill.md) (official-docs) -- "Ends the specified process and any child processes started by it."
- [Microsoft Docs: Job Objects](https://raw.githubusercontent.com/MicrosoftDocs/win32/docs/desktop-src/ProcThread/job-objects.md) (official-docs) -- "closing the last job object handle terminates all associated processes and then destroys the job object itself."
- [Tauri v2 docs: Embedding External Binaries (sidecar)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/sidecar.mdx) (official-docs) -- "binaries/my-sidecar requires src-tauri/binaries/my-sidecar-x86_64-unknown-linux-gnu on Linux"
- [Tauri v2 docs: Node.js as a sidecar](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/learn/sidecar-nodejs.mdx) (official-docs) -- "For this we use the pkg tool, but any other tool that can compile JavaScript or Typescript into a binary application will work."
- [tauri-plugin-shell source: process/mod.rs (v2 branch)](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/src/process/mod.rs) (repo) -- "Configures the command to spawn in a new process group (POSIX) or job object (Windows)."
- [Electron docs: utilityProcess](https://raw.githubusercontent.com/electron/electron/main/docs/api/utility-process.md) (official-docs) -- "creates a child process with Node.js and Message ports enabled."
- [Electron docs: Fuses (runAsNode)](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/fuses.md) (official-docs) -- "With this fuse disabled, child_process.fork throws, as it depends on this environment variable to function."
- [Electron docs: ASAR Archives](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/asar-archives.md) (official-docs) -- "As a workaround, you can leave various files unpacked using the --unpack option."
- [chokidar README](https://raw.githubusercontent.com/paulmillr/chokidar/main/README.md) (repo) -- "Version 6 requires Node.js 22.22 or newer."
- [MCP specification 2025-11-25: Transports](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-11-25/basic/transports.mdx) (official-docs) -- "The server MUST NOT write anything to its stdout that is not a valid MCP message."
- [MCP specification 2025-11-25: Lifecycle](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-11-25/basic/lifecycle.mdx) (official-docs) -- "Implementations SHOULD establish timeouts for all sent requests, to prevent hung connections and resource exhaustion."
- [MCP specification 2025-11-25: Tools](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-11-25/server/tools.mdx) (official-docs) -- "Tools in MCP are designed to be model-controlled, meaning that the language model can discover and invoke tools"
- [Claude Code docs: Run Claude Code programmatically (headless)](https://code.claude.com/docs/en/headless.md) (official-docs) -- "stream-json: newline-delimited JSON for real-time streaming"
- [Claude Agent SDK reference: TypeScript](https://code.claude.com/docs/en/agent-sdk/typescript.md) (official-docs) -- "Pre-warms the CLI subprocess by spawning it and completing the initialize handshake before a prompt is available."
- [opcode README (getAsterisk/opcode)](https://raw.githubusercontent.com/getAsterisk/opcode/main/README.md) (repo) -- "Built with Tauri 2, it provides a beautiful GUI for managing your Claude Code sessions"
- [Agent Client Protocol: Architecture](https://raw.githubusercontent.com/agentclientprotocol/agent-client-protocol/main/docs/get-started/architecture.mdx) (official-docs) -- "all communication happens over stdin/stdout."
- [Codex app-server README (openai/codex)](https://raw.githubusercontent.com/openai/codex/main/codex-rs/app-server/README.md) (repo) -- "local stdio desktop sessions (Codex Desktop)"
- [OpenCode README (anomalyco/opencode)](https://raw.githubusercontent.com/sst/opencode/dev/README.md) (repo) -- "OpenCode is also available as a desktop application."


### Safe rendering of untrusted text in a desktop web view
*How should model output, fetched research text, diffs, logs and Markdown be rendered so they cannot run script, load remote content, spoof the interface or reach privileged app functions (content security policy, sanitising, link handling, terminal escape codes, process isolation)?*

Treat every string that comes from the engine (model output, fetched research text, diffs, logs, Markdown, file names, provider names) as hostile data and defend in layers, because the Electron docs say cross-site scripting has a higher impact in a desktop shell than in a browser. Layer 1: render as text by default (framework text nodes or textContent), and render Markdown only through a renderer that escapes raw HTML and filters URL schemes (react-markdown 10 does both by default), with rehype-sanitize or DOMPurify as the last step for any HTML that must be shown. Layer 2: ship a strict content security policy with no remote origins at all, so injected markup can neither run script nor fetch remote images, fonts or frames. Layer 3: keep the web view unprivileged (Electron: context isolation, sandbox, no Node integration, one narrow preload method per action, sender validation, custom protocol instead of file://; Tauri: per-window capabilities, the isolation pattern, scoped opener permissions), block all in-app navigation and new windows, and open only user-confirmed http/https links in the system browser. Layer 4: never interpret terminal control sequences or bidirectional control characters from logs and diffs; convert colour codes to styled spans at most, strip the rest, and show hidden characters visibly so text cannot spoof the interface.

**Key findings**
- Electron's security tutorial (main branch, read 2026-12-02) says 'displaying arbitrary content from untrusted sources poses a severe security risk that Electron is not intended to handle' and that common web vulnerabilities 'have a higher security impact on Electron applications'. This is why untrusted engine text must never reach an HTML sink in a privileged renderer.
- The Electron security checklist has 20 items. The ones that matter here are: 3 'Enable context isolation in all renderers', 4 'Enable process sandboxing', 7 'Define a Content-Security-Policy and use restrictive rules (i.e. script-src 'self')', 13 'Disable or limit navigation', 14 'Disable or limit creation of new windows', 15 'Do not use shell.openExternal with untrusted content', 17 'Validate the sender of all IPC messages', 18 'Avoid usage of the file:// protocol and prefer usage of custom protocols', 19 'Check which fuses you can change', 20 'Do not expose Electron APIs to untrusted web content'.
- Electron defaults: context isolation has been the default since 12.0.0 and renderer sandboxing since 20.0.0. The sandbox doc adds 'Sandboxing is also disabled whenever Node.js integration is enabled in the renderer', and a sandboxed preload gets no Node built-in modules. The timelines doc states Electron 41 = Chromium M146 and Electron 42 = M148, and that the latest three stable majors are supported.
- Electron preload rule: exposing ipcRenderer.send directly is unsafe because it 'directly exposes a powerful API without any kind of argument filtering'; expose one method per IPC message. For sender checks the docs say 'Use the origin, not the URL: about:blank, blob: and sandboxed documents have URLs that do not identify who controls them.'
- Electron navigation and link APIs: 'will-navigate' is 'Emitted when a user or the page wants to start navigation on the main frame' and event.preventDefault() stops it; 'will-frame-navigate' also fires for subframes; setWindowOpenHandler returning { action: 'deny' } cancels the new window, and unrecognised return values behave like deny. The docs warn 'When openExternal is used with untrusted content, it can be leveraged to execute arbitrary commands', and the shell module 'will not function in a sandboxed renderer', so link opening has to go through a validated main-process handler.
- Electron fuses (read 2026-12-02): runAsNode, nodeOptions and nodeCliInspect are enabled by default; embeddedAsarIntegrityValidation and onlyLoadAppFromAsar are disabled by default; grantFileProtocolExtraPrivileges is enabled by default, with the note 'If you aren't serving pages from file://, you should disable this fuse.'
- Tauri v2 content security policy: 'The CSP protection is only enabled if set on the Tauri configuration file', so it is not on unless the app configures it. 'Local scripts are hashed, styles and external scripts are referenced using a cryptographic nonce' and 'At compile time, Tauri appends its nonces and hashes to the relevant CSP attributes automatically'. The docs also say 'Avoid loading remote content such as scripts served over a CDN as they introduce an attack vector.'
- Tauri v2 privilege model: 'Any code executed in the WebView has only access to exposed system resources via the well-defined IPC layer'. 'Capabilities define which permissions are granted or denied for which windows or webviews', and a window in several capabilities gets the merged permissions. 'By default the API is only accessible to bundled code shipped with the Tauri App.' Caveat: commands registered with invoke_handler are allowed for all windows and webviews unless restricted (the docs point to AppManifest::commands), and on Linux and Android Tauri cannot tell an embedded iframe's requests from the window's own.
- Tauri isolation pattern: 'Tauri highly recommends using the isolation pattern whenever it can be used.' It intercepts frontend IPC messages in a sandboxed iframe and encrypts them with AES-GCM using a runtime-generated key. The stated limitation is that external files do not load correctly inside sandboxed iframes on Windows, so scripts are inlined at build time. That matters for this Windows-first build.
- Tauri opener plugin: potentially dangerous commands and scopes are blocked by default, and URLs or paths are allowed per capability with glob scopes (for example the 'opener:allow-open-url' permission with an allow list). Which URL schemes the default permission set allows was not stated on the page I read [uncertain].
- Markdown: the react-markdown readme (release line react-markdown@10) says 'Use of react-markdown is secure by default.' Raw HTML is escaped by default and skipHtml drops it entirely. defaultUrlTransform allows only http, https, irc, ircs, mailto and xmpp plus relative URLs. The readme warns 'Overwriting urlTransform to something insecure will open you up to XSS vectors', that plugins and custom components may be insecure, and that rehype-raw is for a 'trusted environment' only.
- Important gap in the Markdown defaults: http and https image URLs pass the default URL filter, so Markdown images in model output or fetched research text would load remote content (a tracking and data-exfiltration channel) unless the content security policy's img-src or a custom image component blocks them.
- rehype-sanitize (release line ^6) is 'a unified (rehype) plugin to make sure HTML is safe'; its defaultSchema 'Follows GitHub style sanitation', it prefixes every id and name attribute to stop DOM clobbering, and the readme says 'Use rehype-sanitize after the last unsafe thing.'
- DOMPurify: the README on the main branch states version v3.5.1 (read 2026-12-02). 'OWASP recommends DOMPurify for HTML Sanitization.' Relevant options: USE_PROFILES: { html: true } (drops SVG and MathML), ALLOWED_TAGS, FORBID_TAGS, FORBID_ATTR, ALLOWED_URI_REGEXP, ALLOW_DATA_ATTR (default true), SANITIZE_DOM (DOM clobbering protection, default true), RETURN_TRUSTED_TYPE (returns a TrustedHTML value). Both DOMPurify and OWASP warn that changing sanitised HTML afterwards, or passing it through another library, can void the sanitisation.
- OWASP cheat sheets (read 2026-12-02): 'The most fundamental safe way to populate the DOM with untrusted data is to use the safe assignment property textContent'; refactor away from sinks like innerHTML; React's dangerouslySetInnerHTML without sanitising is a named escape hatch; element.setAttribute 'is only safe for a limited number of attributes'.
- Content security policy behaviour (MDN, read 2026-12-02): default-src 'sets a fallback policy for all resources whose directives are not explicitly listed'; under a policy with default-src or script-src, inline JavaScript and eval() are blocked unless explicitly enabled; nonce- or hash-based policies are the recommended practice; the strict example also blocks object embeds and <base>. A policy delivered by <meta> 'does not support all CSP features'; I could not confirm from the page which directives are excluded (frame-ancestors, sandbox and reporting are the usual ones) [uncertain].
- Trusted Types (MDN): the directive require-trusted-types-for 'Enforces that Trusted Types are passed to DOM XSS injection sinks'; with it, a plain string assigned to innerHTML throws a TypeError, and the trusted-types directive allowlists policy names. Electron's Chromium supports this; support in the system web views Tauri uses (WebView2, WKWebView, WebKitGTK) was not verified [uncertain].
- Sandboxed iframe as an extra boundary (MDN): an empty sandbox attribute applies all restrictions; using allow-scripts together with allow-same-origin is 'strongly discouraged' because the embedded content can remove the sandbox; srcdoc supplies inline HTML. This suits a preview of fetched research HTML, if the app ever shows one.
- Terminal output: the xterm.js security guide says 'anything coming from the terminal might contain malicious data' and to 'treat terminal data always as untrusted when dealing with it on the DOM-level', avoid innerHTML, and open terminal-derived links 'in a separate context'. The strip-ansi readme shows it removes both SGR styling and OSC 8 hyperlink wrappers, and notes Node.js has a built-in equivalent, util.stripVTControlCharacters (listed in the current Node util docs; the version it was added in was not read) [uncertain].
- Terminal escape risks described in secondary sources I found by search but could not open: OSC 52 can write the clipboard, OSC 8 link text can differ from its target, cursor and erase sequences can hide or rewrite earlier log lines, and CWE-150 covers escape and control sequence injection, including model output sent to a terminal [uncertain].
- Interface spoofing with Unicode: the Trojan Source project (CVE-2021-42574; 2021, older than the two-year range) shows bidirectional control characters make text appear 'different to a compiler and to the human eye', with homoglyph and invisible-character variants; it records that GitHub added warnings for bidirectional Unicode text in October 2021. This applies directly to diffs, file names and assumption text shown at the approval gate.
- Module coverage: Stack Overflow could not be fetched from this environment and github.com issue pages returned HTTP 403, so the usual community pattern (deny in setWindowOpenHandler, preventDefault in will-navigate, then shell.openExternal after a scheme check; the old 'new-window' event deprecated around Electron 12) is taken from search snippets only [uncertain]. It is consistent with the official Electron checklist items 13 to 15, which I did read.

**Recommendations**
- State one rule at the top of the spec's safe-rendering section: all engine-sourced strings are untrusted data, including model output, research text, diffs, logs, Markdown artifacts, warnings, notification text, file paths, provider and model names, and config values. They are rendered as text nodes by default; HTML rendering is an explicit, reviewed exception.
- Ban raw HTML sinks in app code: no innerHTML, outerHTML, insertAdjacentHTML, document.write, dangerouslySetInnerHTML or v-html on engine data, enforced by a lint rule and code review. Where the web view supports it, add the directive require-trusted-types-for 'script' with a single named policy that wraps the sanitiser; treat this as defence in depth, since support in Tauri's system web views is unverified [uncertain].
- Markdown (research report, spec, decisions, handoffs, notes): use a renderer that escapes raw HTML by default (react-markdown 10 or equivalent), keep the default URL transform or tighten it to http, https and mailto, do not enable rehype-raw, and run rehype-sanitize as the last plugin. If any path must render HTML strings, pass them through DOMPurify with USE_PROFILES { html: true }, FORBID_TAGS for style, form, iframe, object, embed, svg and math, FORBID_ATTR for style, and never modify the output afterwards.
- Block remote content at two levels. In the renderer, replace Markdown images with a placeholder showing the URL as text and a 'copy link' action (no automatic fetch). In the policy, use default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src limited to the app's own IPC scheme; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; frame-ancestors 'none'. No http or https origin appears anywhere in the policy, and no 'unsafe-inline' or 'unsafe-eval' for scripts.
- Deliver the policy as a response header where the shell allows it (Electron: from the custom protocol handler or session header hook; Tauri: the csp key in the Tauri config, which the build then extends with hashes and nonces), not only as a <meta> tag. In Tauri, the spec must say the policy has to be set explicitly, because protection is off unless configured.
- Links: every link in rendered content is inert in the web view. A click shows the full destination URL as plain text and, on confirmation, asks the privileged side to open it. The privileged side parses the URL and allows only https (and http if needed); it rejects file:, javascript:, data:, custom schemes and anything with embedded credentials. Electron: never call shell.openExternal with unvalidated input. Tauri: use the opener plugin with an 'opener:allow-open-url' scope of https only, and do not grant open-path to arbitrary paths.
- Navigation and windows: the app window never navigates away from the bundled interface. Electron: preventDefault in will-navigate and will-frame-navigate for anything but the app's own origin, setWindowOpenHandler returns { action: 'deny' } always, no <webview> tag. Tauri: reject every non-app URL in the web view's navigation handler (the on_navigation hook; I could not open its API page) [uncertain], and declare no remote URLs in any capability.
- Process isolation if Electron is chosen: contextIsolation true, sandbox true (call app.enableSandbox), nodeIntegration false, webSecurity left on, serve the interface from a custom protocol rather than file://, expose one narrowly typed preload method per action (start run, approve, cancel, resume, read artifact, save config) with argument validation in the main process, validate the sender origin on every IPC message, and set fuses: runAsNode off, nodeOptions off, nodeCliInspect off, onlyLoadAppFromAsar on, embeddedAsarIntegrityValidation on, grantFileProtocolExtraPrivileges off. The process that spawns the harnessify CLI lives only in the main process.
- Process isolation if Tauri is chosen: define one capability per window with the minimum permission list, restrict application commands so they are not open to every web view, grant no shell-execute permission to the web view (spawning the CLI is done by fixed, argument-validated core commands), enable the isolation pattern, and test it on Windows first because of the documented sandboxed-iframe limitation there.
- Privileged commands must validate their inputs regardless of sanitising in the view: run identifiers and file paths coming from the web view are checked against the run folder so that a compromised view cannot read arbitrary files or pass arbitrary arguments to the CLI. No command accepts a free-form command line.
- Logs and CLI output: do not embed a terminal emulator for display. Parse the stream in app code, convert only SGR colour and style codes to CSS classes on text spans, and strip everything else (all OSC including OSC 8 links and OSC 52 clipboard, DCS/APC/PM, cursor movement and erase sequences, and C0/C1 control characters other than newline and tab). A plain strip (strip-ansi or Node's util.stripVTControlCharacters) is the fallback. Never auto-linkify URLs found in logs; treat them like any other link (confirm, https only). The OSC and CWE-150 details behind this rule come from sources I could not open [uncertain].
- Diffs and code: render diff lines as text nodes with styling from classes only; if a syntax highlighter is used, it must emit DOM nodes or escaped text, never unsanitised HTML strings. Show bidirectional control characters, zero-width characters and other invisible or non-printing characters as visible escaped tokens (for example a highlighted <U+202E>) with a banner on the file, so a diff or file name cannot be visually reordered.
- Anti-spoofing for the approval gate and status areas: render trusted app chrome (approve and reject buttons, seat and model selectors, DONE or FAILED status, warnings from the app itself) outside any scrolling content region, and render untrusted text inside a visually distinct container with a fixed label such as 'Model output' or 'Fetched text'. Untrusted content gets no position:fixed, no custom styles (style attributes and style tags are stripped), no forms, no buttons, and a length cap with 'show more' so it cannot push real controls off screen.
- If a rendered preview of fetched HTML is ever wanted, put it in an iframe with an empty sandbox attribute and srcdoc, never combining allow-scripts with allow-same-origin; otherwise show fetched pages as plain text only. Recommend plain text only for roadmap step 1.
- Give the roadmap's step 1 (read-only run viewer) yes/no security checks a teammate can run: a fixture run whose artifacts contain <script>, <img src=x onerror=...>, a remote image, a javascript: link, an OSC 8 and OSC 52 sequence and a right-to-left override character; expected result is no script execution, no network request, no clipboard change, no navigation, and the hidden characters shown visibly.
- Avoid: 'unsafe-inline' or 'unsafe-eval' for scripts, CDN-hosted scripts, fonts or styles, enabling raw HTML in Markdown, nodeIntegration or a disabled sandbox in any window that shows engine text, exposing a generic invoke/send or shell bridge to the web view, opening links directly from the renderer, and post-processing sanitised HTML with string replacement.

*As of: 2026-12-02. Electron docs main branch (Electron 42 line, Chromium M148); Tauri v2 docs; DOMPurify README v3.5.1; react-markdown release line 10; rehype-sanitize release line 6; OWASP cheat sheets and MDN as published on that date. The Trojan Source material dates from 2021 and is older than the two-year range.*

**Sources**
- [Electron docs: Security (tutorial/security.md, main branch)](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/security.md) (official-docs) -- "When openExternal is used with untrusted content, it can be leveraged to execute arbitrary commands."
- [Electron docs: Context Isolation](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/context-isolation.md) (official-docs) -- "Context isolation has been enabled by default since Electron 12."
- [Electron docs: Process Sandboxing](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/sandbox.md) (official-docs) -- "Starting from Electron 20, the sandbox is enabled for renderer processes without any further configuration."
- [Electron docs: webContents API](https://raw.githubusercontent.com/electron/electron/main/docs/api/web-contents.md) (official-docs) -- "Emitted when a user or the page wants to start navigation on the main frame."
- [Electron docs: shell API](https://raw.githubusercontent.com/electron/electron/main/docs/api/shell.md) (official-docs) -- "Open the given external protocol URL in the desktop's default manner."
- [Electron docs: Fuses](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/fuses.md) (official-docs) -- "If you aren't serving pages from `file://`, you should disable this fuse."
- [Electron docs: Electron Release Timelines](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/electron-timelines.md) (official-docs) -- "Electron 42 targets Chromium M148 and Electron 41 targets M146; the latest three stable releases are supported (paraphrased from the page)."
- [Tauri v2 docs: Content Security Policy (CSP)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/csp.mdx) (official-docs) -- "The CSP protection is only enabled if set on the Tauri configuration file."
- [Tauri v2 docs: Capabilities](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/capabilities.mdx) (official-docs) -- "Capabilities define which permissions are granted or denied for which windows or webviews."
- [Tauri v2 docs: Security overview](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/index.mdx) (official-docs) -- "Any code executed in the WebView has only access to exposed system resources via the well-defined IPC layer."
- [Tauri v2 docs: Isolation Pattern](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/concept/Inter-Process%20Communication/isolation.md) (official-docs) -- "Tauri highly recommends using the isolation pattern whenever it can be used."
- [Tauri v2 docs: Opener plugin](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/opener.mdx) (official-docs) -- "This plugin allows you to open files and URLs in a specified, or the default, application."
- [react-markdown readme (main branch)](https://raw.githubusercontent.com/remarkjs/react-markdown/main/readme.md) (repo) -- "Use of `react-markdown` is secure by default. Overwriting `urlTransform` to something insecure will open you up to XSS vectors."
- [rehype-sanitize readme (main branch)](https://raw.githubusercontent.com/rehypejs/rehype-sanitize/main/readme.md) (repo) -- "Use `rehype-sanitize` after the last unsafe thing."
- [DOMPurify README (main branch)](https://raw.githubusercontent.com/cure53/DOMPurify/main/README.md) (repo) -- "DOMPurify sanitizes HTML and prevents XSS attacks."
- [OWASP Cross Site Scripting Prevention Cheat Sheet](https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.md) (official-docs) -- "If you sanitize content and then modify it afterwards, you can easily void your security efforts."
- [OWASP DOM based XSS Prevention Cheat Sheet](https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.md) (official-docs) -- "The most fundamental safe way to populate the DOM with untrusted data is to use the safe assignment property `textContent`."
- [MDN: Content Security Policy (CSP) guide](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/http/guides/csp/index.md) (official-docs) -- "inline JavaScript will not be allowed to execute unless extra measures are taken to enable it."
- [MDN: Trusted Types API](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/api/trusted_types_api/index.md) (official-docs) -- "Enforces that Trusted Types are passed to DOM XSS injection sinks."
- [MDN: <iframe> element reference](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/html/reference/elements/iframe/index.md) (official-docs) -- "it is strongly discouraged to use both `allow-scripts` and `allow-same-origin`"
- [xterm.js documentation: Security guide](https://raw.githubusercontent.com/xtermjs/xtermjs.org/master/_docs/guides/security.md) (official-docs) -- "treat terminal data always as untrusted when dealing with it on the DOM-level."
- [strip-ansi readme (main branch)](https://raw.githubusercontent.com/chalk/strip-ansi/main/readme.md) (repo) -- "Strip ANSI escape codes from a string."
- [Node.js util documentation (table of contents lists util.stripVTControlCharacters)](https://nodejs.org/api/util.html) (official-docs) -- "util.stripVTControlCharacters(str) (entry present in the page's table of contents; section body not read)"
- [Trojan Source: Invisible Vulnerabilities (project README, 2021)](https://raw.githubusercontent.com/nickboucher/trojan-source/main/README.md) (repo) -- "source code is maliciously encoded so that it appears different to a compiler and to the human eye."


### Packaging and code signing on Windows, macOS and Linux
*What installer formats, signing options and costs apply today (Windows certificates and cloud signing, SmartScreen reputation, macOS notarisation, Linux package formats), and what can a small open-source team do without paid certificates?*

For a Windows-first open-source desktop app, no current option gives instant Microsoft SmartScreen trust for a directly downloaded installer: Microsoft states that OV, EV and Azure Artifact Signing (formerly Trusted Signing) all build reputation over time. The cheapest paid Windows route is Artifact Signing at about $9.99/month, but individual developers must be in the USA or Canada; Microsoft also points qualifying open-source projects to SignPath Foundation for free signing. macOS has no free route to a warning-free install: Developer ID signing plus notarisation needs the 99 USD/year Apple Developer Program, otherwise users must approve the app in System Settings > Privacy & Security. Linux needs no paid certificate; signing there is optional GPG. A team with no paid certificates can still ship unsigned or ad-hoc-signed builds with documented first-run steps, checksums and GitHub artifact attestations, then add SignPath or Artifact Signing later.

**Key findings**
- SmartScreen (Microsoft Learn, ms.date 05/04/2026): it evaluates publisher reputation and file-hash reputation. Building it 'can take several weeks and hundreds of clean installs from a wide audience', and there is no manual submission route for consumer endpoints.
- EV certificates (Microsoft Learn, ms.date 04/20/2026): 'EV-signed files now go through the same reputation-building process as OV certificates'; the instant bypass 'was removed in 2024'. Tauri's v2 Windows signing page says the same.
- Windows signing prices per Microsoft Learn (04/20/2026): Azure Artifact Signing 'Approximately $9.99/month'; OV 'Typically $150-300/year'; EV '$400+/year'; self-signed is free but 'will trigger a strong SmartScreen block'; unsigned is 'Not recommended for public distribution'.
- Artifact Signing eligibility (quickstart, ms.date 05/21/2026): 'Individual developers must be located in the United States or Canada.' Organisations are eligible in the US, Canada, EU, UK, Australia, New Zealand, Japan, South Korea, Singapore, Switzerland, Norway and Israel. The 04/20/2026 options page lists only USA, Canada, EU and UK for organisations, so the two Microsoft pages disagree on the organisation list.
- Artifact Signing FAQ: it 'doesn't issue Extended Validation (EV) certificates', billing is not pro rata, and it integrates with SignTool, PowerShell, GitHub Actions or its SDK. It needs no hardware token.
- Artifact Signing Basic tier quota of 5,000 signatures/month [uncertain]: this came from a search snippet; the Azure pricing page could not be opened.
- Traditional CA certificates: the CA/Browser Forum Code Signing Baseline Requirements v3.11.0 (16 June 2026) state 'For Code Signing Certificates issued on or after March 1st, 2026, the validity period MUST NOT exceed 460 days.' Since 1 June 2023 the subscriber private key must be generated, stored and used in a hardware crypto module, so a plain .pfx file in CI is no longer possible for new public certificates. The previous maximum of 39 months is [uncertain] (search snippet only).
- Free Windows signing for open source: Microsoft Learn says SignPath Foundation 'offers free code signing for qualifying open-source projects' with 'OV-level certificate signing through a managed pipeline'. A participating project's policy file carries the attribution 'Free code signing provided by SignPath.io, certificate by SignPath Foundation' and names committer/reviewer and signing-approver roles.
- SignPath Foundation detailed conditions [uncertain]: signpath.org/terms could not be opened. Search snippets say an OSI-approved licence, a public repository, fully automated builds from the repository, multi-factor authentication for all team members, SignPath Foundation shown as publisher, and no security-testing tools.
- Microsoft Store: developer registration has 'no registration fees for either account type' (ms.date 9/17/2025). MSIX packages are signed free by Microsoft and show no SmartScreen warnings, but for MSI/EXE submissions 'you are responsible for Authenticode signing your installer'.
- Tauri and the Microsoft Store: 'Currently Tauri only generates EXE and MSI installers', and the linked installer 'must be offline, handle auto-updates and be code signed'. The Store therefore does not remove the need for a certificate with Tauri.
- Windows without signing (Tauri v2 docs): signing 'is not required to execute your application on Windows', but Windows 11 Smart App Control 'blocks unknown unsigned apps even if they weren't downloaded from the browser'. Microsoft adds that Smart App Control 'will block execution of unsigned files unless the file has a positive reputation'.
- Tauri v2 Windows installer formats: NSIS '-setup.exe' and WiX '.msi'. MSI 'can only be created on Windows'; NSIS can be cross-compiled 'with caveats' as 'a last resort'. NSIS installs for the current user by default (no administrator rights).
- Tauri v2 WebView2 install modes and added size: downloadBootstrapper (default, 0 MB), embedBootstrapper (about 1.8 MB), offlineInstaller (about 127 MB), fixedVersion (about 180 MB).
- Tauri v2 Windows signing methods: certificateThumbprint with digestAlgorithm and timestampUrl, a custom bundle > windows > signCommand, Azure Key Vault via relic, and Azure Artifact Signing via artifact-signing-cli with AZURE_CLIENT_ID, AZURE_CLIENT_SECRET and AZURE_TENANT_ID.
- Electron equivalent: electron-builder's default Windows target is nsis and it has a built-in Azure Trusted Signing mode (signtool /dlib, default timestamp http://timestamp.acs.microsoft.com). Electron's own docs recommend Electron Forge with @electron/osx-sign, @electron/notarize and @electron/windows-sign.
- Electron's code-signing tutorial is out of date on one point: it says Microsoft requires an EV certificate since June 2023 or Windows treats the app as unsigned. Microsoft's 2026 pages contradict this, so the spec should follow Microsoft.
- macOS cost: 'The Apple Developer Program is 99 USD per membership year'. Fee waivers are only for 'Eligible nonprofit organizations, accredited educational institutions, and government entities'. Tauri docs say that on the free plan 'you will not be able to notarize your application and it will still show up as not verified'.
- macOS signing rules: outside the App Store a 'Developer ID Application' certificate is needed, only the Account Holder can create it, and 'Notarization is required when using a Developer ID Application certificate'. Signing must run on an Apple device, and a DMG is built on a Mac.
- macOS without paying: Tauri supports ad-hoc signing with the pseudo-identity '-', useful on Apple Silicon 'where code-signing is required for all apps from the Internet'. It does not remove the Privacy & Security approval step, and an unsigned browser download can show 'a warning that your application is broken and can not be started'.
- macOS Gatekeeper (Apple, 6 August 2024): in macOS Sequoia users 'will no longer be able to Control-click to override Gatekeeper' and must 'visit System Settings > Privacy & Security'.
- macOS membership lapse: 'If your membership expires, users can still download, install, and run your applications that are signed with Developer ID', but new certificates for updates need an active membership.
- Linux formats in Tauri v2 docs: AppImage, Debian package, RPM, Snapcraft, AUR and Flatpak (Flathub). The deb declares libwebkit2gtk-4.1-0 and libgtk-3-0. Build 'using the oldest base system you intend to support' (Ubuntu 22.04 or Debian 12 given as examples) because of glibc compatibility.
- Linux format details: an AppImage grows 'from the 2-6 MB range to 70+ MB', and ARM AppImages 'can only be built on ARM devices or emulators'. Snap needs an UbuntuOne account and a registered name, with core22 and strict confinement in the example. The Flatpak guide targets GNOME runtime 51 and goes through Flathub review.
- Linux signing: 'artifact signing is not required for your application to be deployed on Linux'. AppImage can be GPG-signed (SIGN=1, SIGN_KEY, APPIMAGETOOL_SIGN_PASSPHRASE), but 'AppImage does not validate the signature, so you can't rely on it'. RPM signing uses TAURI_SIGNING_RPM_KEY and TAURI_SIGNING_RPM_KEY_PASSPHRASE. The Tauri docs give no deb signing step.
- Free provenance: GitHub artifact attestations for public repositories use the Sigstore Public Good Instance, provide 'SLSA v1.0 Build Level 2' and are checked with 'gh attestation verify', but are 'not a guarantee that an artifact is secure'. They do not affect SmartScreen or Gatekeeper.
- Tauri updater signing is separate from operating-system signing and is free: 'Tauri's updater needs a signature to verify that the update is from a trusted source. This cannot be disabled.' Keys come from 'tauri signer generate' and are supplied through TAURI_SIGNING_PRIVATE_KEY.
- Stack Overflow: a site-restricted search for SmartScreen and code-signing questions returned no Stack Overflow pages, so no forum source was used.

**Recommendations**
- Write the packaging and signing sections as a design the teammate follows later, with every price and eligibility rule dated (April-June 2026 Microsoft pages, CA/B Forum v3.11.0). Publishing stays on the out-of-scope list.
- Windows installer: specify a per-user NSIS -setup.exe as the primary artefact, because it needs no administrator rights. Treat MSI as optional and note it must be built on a Windows runner. Use the default WebView2 downloadBootstrapper, or embedBootstrapper (about 1.8 MB) for offline-tolerant installs, if Tauri is chosen.
- Windows signing: describe three tiers. Tier 0 is unsigned builds with a documented 'More info > Run anyway' step, published SHA-256 checksums and GitHub artifact attestations. Tier 1 is a SignPath Foundation application, free for open source. Tier 2 is Azure Artifact Signing at about $9.99/month, only if a team member or organisation meets the regional identity-validation rules.
- State plainly in the spec that no option removes SmartScreen prompts immediately, and that reputation depends on keeping one signing identity across releases. Do not specify an EV certificate; Microsoft says it no longer changes SmartScreen behaviour and it costs $400+/year.
- State that Windows 11 Smart App Control may block unsigned builds outright, so Tier 0 is acceptable for the hackathon demo and early testers but not for general release.
- Do not present the Microsoft Store as a way to skip signing for a Tauri build: Tauri ships EXE/MSI there and the installer must already be code-signed and use the offline WebView2 installer. Mark the Store as a later, optional channel.
- macOS: budget 99 USD/year for Developer ID plus notarisation as the only warning-free route. Until then, specify ad-hoc signing (identity '-') and document the System Settings > Privacy & Security approval step for macOS 15 and later. Build on macOS runners and ship a DMG.
- Linux: ship AppImage and .deb first, with .rpm as a low-cost addition. Build on Ubuntu 22.04 to keep the glibc floor low. List Flatpak/Flathub, Snap and AUR as later channels. GPG-sign the RPM and AppImage only as an optional extra, and say that AppImage signatures are not checked automatically.
- Keep operating-system code signing and update signing as two separate sections. If Tauri is chosen, the updater's own signing key is mandatory and free; Artifact Signing or SignPath is still needed for SmartScreen.
- Keep all signing secrets (Azure client secret, Apple app-specific password or API key, GPG and updater private keys) in CI secret storage only, never in the repository or the app's config editor.
- If the stack section picks Electron instead, name electron-builder (default nsis target, built-in Azure Trusted Signing mode) or Electron Forge. Do not repeat the Electron tutorial's claim that an EV certificate is required.

*As of: 2026-12-02. Microsoft Learn pages are dated 04/20/2026, 05/04/2026 and 05/21/2026; the Microsoft Store account page 9/17/2025; CA/B Forum Code Signing Baseline Requirements v3.11.0 dated 16 June 2026; the Apple Gatekeeper notice 6 August 2024; Tauri v2 docs and electron-builder source as on their default branches on 2026-12-02.*

**Sources**
- [Microsoft Learn source: Code signing options for Windows app developers (ms.date 04/20/2026)](https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/package-and-deploy/code-signing-options.md) (official-docs) -- "EV-signed files now go through the same reputation-building process as OV certificates."
- [Microsoft Learn source: SmartScreen reputation for Windows app developers (ms.date 05/04/2026)](https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/package-and-deploy/smartscreen-reputation.md) (official-docs) -- "Smart App Control will block execution of unsigned files unless the file has a positive reputation."
- [Microsoft Learn source: Artifact Signing quickstart (ms.date 05/21/2026)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/quickstart.md) (official-docs) -- "Individual developers must be located in the United States or Canada."
- [Microsoft Learn source: Artifact Signing FAQ](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/faq.yml) (official-docs) -- "Artifact Signing doesn't issue Extended Validation (EV) certificates."
- [Microsoft Learn source: Open a developer account (Microsoft Store, ms.date 9/17/2025)](https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/publish/partner-center/open-a-developer-account.md) (official-docs) -- "there are no registration fees for either account type"
- [CA/Browser Forum Code Signing Baseline Requirements v3.11.0 (16 June 2026)](https://raw.githubusercontent.com/cabforum/code-signing/main/docs/CSBR.md) (official-docs) -- "For Code Signing Certificates issued on or after March 1st, 2026, the validity period MUST NOT exceed 460 days."
- [Tauri v2 docs source: Windows Code Signing](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Sign/windows.mdx) (official-docs) -- "Since 2024, an EV Certificate no longer gives your app an immediate reputation with Microsoft SmartScreen."
- [Tauri v2 docs source: Windows Installer](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/windows-installer.mdx) (official-docs) -- "By default the installer will install your application for the current user only."
- [Tauri v2 docs source: Microsoft Store](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/microsoft-store.mdx) (official-docs) -- "The installer linked in the Microsoft Installer must be offline, handle auto-updates and be code signed."
- [Tauri v2 docs source: macOS Code Signing](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Sign/macos.mdx) (official-docs) -- "you will not be able to notarize your application and it will still show up as not verified when opening the app."
- [Tauri v2 docs source: DMG](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/dmg.mdx) (official-docs) -- "To create an Apple Disk Image for your app you can use the Tauri CLI and run the `tauri build` command in a Mac computer"
- [Tauri v2 docs source: Linux Code Signing](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Sign/linux.mdx) (official-docs) -- "AppImage does not validate the signature, so you can't rely on it to check whether the file has been tampered with or not."
- [Tauri v2 docs source: Distribute overview](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/index.mdx) (official-docs) -- "Signing is required on most platforms. See the documentation for each platform for more information."
- [Tauri v2 docs source: AppImage](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/appimage.mdx) (official-docs) -- "you should carefully use it as the file size grows from the 2-6 MB range to 70+ MB."
- [Tauri v2 docs source: Debian](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/debian.mdx) (official-docs) -- "using the oldest base system you intend to support that also provides Tauri v2's required WebKitGTK 4.1 packages"
- [Tauri v2 docs source: RPM](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/rpm.mdx) (official-docs) -- "Tauri allows you to sign the package with the key you have in your system during the build process."
- [Tauri v2 docs source: Snapcraft](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/snapcraft.mdx) (official-docs) -- "Go to the Snapcraft website and register an App name."
- [Tauri v2 docs source: Flatpak](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/flatpak.mdx) (official-docs) -- "Your app will now enter the review process in which you may be asked to make changes to your project."
- [Tauri v2 docs source: Updater plugin](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/updater.mdx) (official-docs) -- "Tauri's updater needs a signature to verify that the update is from a trusted source. This cannot be disabled."
- [Apple Developer Program: What's included](https://developer.apple.com/programs/whats-included/) (official-docs) -- "The Apple Developer Program is 99 USD per membership year, or in local currency where available."
- [Apple Developer Support: Developer ID](https://developer.apple.com/support/developer-id/) (official-docs) -- "If your membership expires, users can still download, install, and run your applications that are signed with Developer ID."
- [Apple Developer News: Updates to runtime protection in macOS Sequoia (6 August 2024)](https://developer.apple.com/news/?id=saqachfa) (official-docs) -- "users will no longer be able to Control-click to override Gatekeeper when opening software that isn't signed correctly or notarized"
- [Electron docs source: Code Signing tutorial](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/code-signing.md) (official-docs) -- "Electron Forge is the recommended way to sign your app as well as your Squirrel.Windows and WiX MSI installers."
- [electron-builder source: winOptions.ts](https://raw.githubusercontent.com/electron-userland/electron-builder/master/packages/app-builder-lib/src/options/winOptions.ts) (repo) -- "The `signtool /dlib` Azure Trusted Signing integration was introduced in `toolsets.winCodeSign: 1.3.0`."
- [GitHub Docs source: Artifact attestations](https://raw.githubusercontent.com/github/docs/main/content/actions/concepts/security/artifact-attestations.md) (official-docs) -- "Artifact attestations by itself provides SLSA v1.0 Build Level 2."
- [Netcatty CODE_SIGNING_POLICY.md (example of a SignPath Foundation participant's policy)](https://raw.githubusercontent.com/binaricat/Netcatty/main/CODE_SIGNING_POLICY.md) (repo) -- "Free code signing provided by SignPath.io, certificate by SignPath Foundation"


### Auto-update that is signed and sends no tracking data
*How do the Tauri updater and Electron updaters verify updates, where can update files be hosted (for example GitHub Releases), how is a bundled or separately installed CLI engine kept in step with the app, and what network calls does an update check make?*

Both stacks can deliver signed, tracking-free updates from GitHub Releases, but Tauri's updater is the cleaner fit. Its signature check is mandatory (a minisign key pair, public key baked into the app), it only contacts the endpoint you configure, and it only checks when the app calls check(). Electron's built-in autoUpdater has no Linux support and relies on Squirrel or MSIX; electron-updater adds a sha512 check plus Windows Authenticode publisher matching, but it sends an 'x-user-staging-id' header from a locally stored ID, which conflicts with a no-tracking promise unless removed. A bundled engine (a Tauri sidecar, or files inside the Electron package) is replaced together with the app on every update, so it stays in step automatically; a separately installed CLI cannot be updated by either updater and needs a version check at launch. With a static GitHub Releases manifest, an update check is one HTTPS GET for the manifest and the download is a second GET, with no app version, machine ID or cookie added by the updater.

**Key findings**
- Tauri updater docs (v2 branch, read 2026-12-02): 'Tauri's updater needs a signature to verify that the update is from a trusted source. This cannot be disabled.' The public key sits in tauri.conf.json (plugins.updater.pubkey, key content, not a file path). The private key is supplied at build time through TAURI_SIGNING_PRIVATE_KEY (plus optional TAURI_SIGNING_PRIVATE_KEY_PASSWORD); .env files do not work.
- Tauri key loss is unrecoverable: 'if you lose this key you will NOT be able to publish new updates to the users that have the app already installed.'
- Tauri plugin source (plugins-workspace v2, updater.rs): verify_signature base64-decodes the public key and signature, uses minisign_verify PublicKey::decode / Signature::decode and public_key.verify(...), and Update::install calls self.verify(bytes) before install_inner. Changelog 2.14.0 says installs verify package bytes first; 2.13.3 moved to minisign-verify 0.3, which rejects non-canonical signatures.
- Latest tauri-plugin-updater changelog entry on the v2 branch is 2.14.1 (read 2026-12-02); 2.13.0 raised the minimum Rust version to 1.90.
- Tauri updater artifacts (bundle.createUpdaterArtifacts: true): a .sig file beside each bundle; NSIS and MSI installers on Windows, .app.tar.gz on macOS, AppImage on Linux. Changelog 2.10.0 adds: 'Updater plugin now supports all bundle types: Deb, Rpm and AppImage for Linux; NSiS, MSI for Windows.'
- Tauri endpoints: an array of URLs; 'TLS is enforced in production mode' (opt-out is dangerousInsecureTransportProtocol). The next endpoint is tried only on a non-2XX status. The download URL itself is not forced to HTTPS (2.14.0 only logs a warning), so the signature is the real protection.
- Tauri hosting: either a static JSON file or a dynamic server. The docs show https://github.com/user/repo/releases/latest/download/latest.json as a valid endpoint. Static JSON needs version, and per platform (keys like windows-x86_64, darwin-aarch64, linux-x86_64) a url and the .sig contents as signature; notes and pub_date are optional. Tauri validates the whole file before checking the version, so every platform entry must be complete. A dynamic server answers 204 No Content for no update, or 200 with version, url, signature.
- tauri-action README: the uploadUpdaterJson input uploads the updater JSON to the release ('This file assume you're using the GitHub Release as your updater endpoint'); updaterJsonPreferNsis chooses NSIS or MSI for it. Caveat: if you supply releaseId without tagName, latest.json points at releases/latest/download/<bundle>, which 'can cause issues if your repo contains releases that do not include updater bundles.'
- Tauri update check network call (updater.rs): one GET per endpoint with 'Accept: application/json' and a compile-time User-Agent built from CARGO_PKG_NAME/CARGO_PKG_VERSION ([uncertain] whether this resolves to the plugin crate name 'tauri-plugin-updater/<version>' as Rust semantics imply; the fetch summary read it as the app's name). Current version, target (windows/darwin/linux), arch and bundle type are sent only if the endpoint URL contains {{current_version}}, {{target}}, {{arch}} or {{bundle_type}}. No machine ID or OS version is added. The download is a second GET with 'Accept: application/octet-stream'.
- Tauri does not check on its own: the app must call check() (JS) or the Rust updater API, and the updater:default capability must be granted. On Windows the app exits automatically when the install step runs; installMode 'passive' is the default and recommended, and 'quiet' works only for per-user installs or an already elevated app.
- Electron built-in autoUpdater (docs on main, read 2026-12-02): 'Currently, only macOS and Windows are supported' and 'There is no built-in support for auto-updater on Linux'. 'Your application must be signed for automatic updates on macOS' (a Squirrel.Mac requirement). Windows uses Squirrel.Windows or the MSIX updater. The page does not describe any signature check of the downloaded update on Windows.
- update.electronjs.org (Electron's free hosted service): needs a public GitHub repo with builds on GitHub Releases, code-signed on macOS (the service README says 'macOS and MSIX only'). The route is /:owner/:repo/:platform/:version, so every check sends the app version and platform to a service you do not run. update-electron-app 'will check for updates at app startup, then every ten minutes.'
- electron-updater: npm 'latest' is 6.8.11 (read 2026-12-02); the master branch is 7.0.0-alpha.14. Auto-updatable targets: macOS DMG (a zip target is also required for Squirrel.Mac), Linux AppImage/DEB/Pacman/RPM, Windows NSIS; 'Squirrel.Windows is not supported.' Providers: 'GitHub Releases, Amazon S3, DigitalOcean Spaces, Cloudflare R2, Keygen and generic HTTP(s) server.'
- electron-updater verification: an update whose metadata has no sha512 (or legacy sha2) is not downloaded (ERR_UPDATER_NO_CHECKSUM), and a mismatch fails with ERR_CHECKSUM_MISMATCH. On Windows it runs PowerShell Get-AuthenticodeSignature and matches the signer certificate subject against publisherName from app-update.yml; the only opt-out is verifyUpdateCodeSignature: false. macOS relies on Squirrel.Mac's signed-app requirement. On Linux the docs describe only the sha512 match, so trust rests on HTTPS and the release host ([uncertain]: I found no Linux publisher-signature check, but did not prove its absence).
- electron-updater network calls with the GitHub provider (GitHubProvider.ts and httpExecutor.ts on master): up to three GETs per check: https://github.com/<owner>/<repo>/releases.atom, then /releases/latest (Accept: application/json), then /releases/download/<tag>/<channel file such as latest.yml>. Default headers are 'User-Agent: electron-builder' and 'Cache-Control: no-cache'. The app's current version is not sent.
- electron-updater tracking-relevant behaviour (AppUpdater.ts on master): it creates a random UUID, stores it in <userData>/.updaterId, and sends it as the 'x-user-staging-id' header on update-info requests (used for staged rollouts). This is a persistent pseudonymous identifier. [uncertain] whether stable 6.8.11 behaves identically, because I read the master (7.0.0-alpha) source.
- electron-updater defaults: autoDownload = true; install on quit by default; no check when the app is not packaged. Current docs say autoUpdater.crossOriginHeaders is 'required' and checks emit an error without it ([uncertain] which released version first enforces this; the docs page mixes 6.8.x, 7 alpha and later).
- Bundled engine, Tauri: bundle.externalBin embeds a sidecar; 'a binary with the same name and a -$TARGET_TRIPLE suffix must exist on the specified path'. Tauri's Node.js sidecar guide compiles the Node app to a binary (it uses pkg) 'without requiring the end user to have a Node.js installation'. Because the updater replaces the whole installer or bundle, the sidecar is replaced in the same step (my inference from the artifact types, not a quoted statement).
- Tauri sidecar caveat from the same guide: the example sidecar process 'will be short lived and only handle a single command at a time'; for long-lived use it says to consider other inter-process communication. Running a sidecar from JS needs the shell:allow-execute or shell:allow-spawn permission with sidecar: true and an argument allow-list.
- GitHub docs: the direct link to a latest-release asset uses the suffix /releases/latest/download/asset-name.zip. [uncertain] that 'latest' excludes drafts and pre-releases, and that github.com answers with a redirect to a separate asset host; both came from search snippets and are not stated on the page I opened.

**Recommendations**
- If the spec picks Tauri: specify tauri-plugin-updater 2.14.x, one static HTTPS endpoint at https://github.com/<owner>/<repo>/releases/latest/download/latest.json, no {{current_version}}/{{arch}} placeholders in the URL, and no custom headers. Then the only data leaving the machine on a check is a plain GET (IP address, User-Agent, time) to GitHub.
- If the spec picks Electron: use electron-updater (not update.electronjs.org or update-electron-app) with the GitHub or generic provider and NSIS on Windows. Set autoDownload to false. Require that the x-user-staging-id header is not sent (no staged rollouts), or state it as a disclosed exception. Set publisherName and never set verifyUpdateCodeSignature: false.
- State in the auto-update section exactly which requests are made: (1) manifest GET to github.com, (2) installer GET after the user agrees, and nothing else. List what is not sent: no account, no machine ID, no usage data, no app version in the URL. Add that GitHub, as host, still sees IP address and User-Agent.
- Make checking user-controlled: the updater only runs when the app calls it, so specify a 'Check for updates' button plus an on-launch check that can be switched off in settings, and ask before downloading. This keeps 'no tracking by default' honest and suits offline use.
- Treat the update signature and OS code signing as two separate things in the spec: the Tauri minisign key (or electron-updater's sha512 plus Authenticode publisher match) proves the update came from the project; Authenticode and Apple notarisation are for the operating system. Cross-reference the signing section.
- Write a key-custody rule: the updater private key lives only in CI secrets with an offline backup, because losing it permanently strands installed users (Tauri docs). Publishing is out of scope for this spec, so describe the release pipeline as a design, not as a done step.
- Prefer bundling the engine so app and engine update as one unit: a Tauri sidecar via bundle.externalBin with per-target-triple binaries, or the engine package inside the Electron app resources. Then one app version maps to exactly one engine version and the update signature covers both.
- Flag a check for the engine's Node.js 22+ requirement: confirm the chosen packer (pkg or similar) or the chosen Electron release provides Node 22 or newer before committing to bundling. I did not verify a specific version.
- If a separately installed CLI is also supported (for example a developer's global install), specify a launch-time handshake: the app reads the engine version, compares it with a supported range pinned in the app, and shows a clear 'engine too old/too new' message with the manual update step. Only describe an engine version command or version field in JSON output if an attached document says it exists; otherwise put 'machine-readable engine version and compatibility report' in the engine-gaps list.
- Do not have the app silently run a package-manager update of the CLI or query the npm registry by default: that adds a second, unsigned update path and an extra network call. If offered, make it an explicit user action and list it among the app's network calls.
- For Linux, say plainly what is covered: Tauri verifies its signature for AppImage (and deb/rpm since plugin 2.10.0); Electron's built-in updater has no Linux support and electron-updater relies on the sha512 match. Offer the 'check only, then open the release page' fallback where package managers own the install.
- Avoid: http endpoints or dangerousInsecureTransportProtocol; incomplete platform entries in latest.json (the whole file is rejected); passing releaseId without tagName to tauri-action; relying on draft or pre-release releases being visible through /releases/latest/ [uncertain].

*As of: 2026-12-02. Tauri updater docs and plugin source on the v2 branch (tauri-plugin-updater changelog top entry 2.14.1); Electron docs on the main branch; electron-updater 6.8.11 on npm 'latest', with source and docs read from the master branch (7.0.0-alpha.14).*

**Sources**
- [Tauri v2 docs: Updater plugin (source of v2.tauri.app/plugin/updater)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/updater.mdx) (official-docs) -- "Tauri's updater needs a signature to verify that the update is from a trusted source. This cannot be disabled."
- [tauri-apps/plugins-workspace: plugins/updater/src/updater.rs](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/updater/src/updater.rs) (repo) -- "headers.insert(ACCEPT, HeaderValue::from_static("application/json"));"
- [tauri-apps/plugins-workspace: updater CHANGELOG](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/updater/CHANGELOG.md) (repo) -- "Updater plugin now supports all bundle types: Deb, Rpm and AppImage for Linux; NSiS, MSI for Windows."
- [tauri-apps/tauri-action README](https://raw.githubusercontent.com/tauri-apps/tauri-action/dev/README.md) (repo) -- "This file assume you're using the GitHub Release as your updater endpoint."
- [Tauri v2 docs: GitHub pipeline](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Pipelines/github.mdx) (official-docs) -- "Lastly, it uses `tauri-apps/tauri-action@v1` to run `tauri build`, generate the artifacts, and create a GitHub release."
- [Tauri v2 docs: Embedding External Binaries (sidecar)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/sidecar.mdx) (official-docs) -- "a binary with the same name and a `-$TARGET_TRIPLE` suffix must exist on the specified path."
- [Tauri v2 docs: Node.js as a sidecar](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/learn/sidecar-nodejs.mdx) (official-docs) -- "to be used as a sidecar in a Tauri application without requiring the end user to have a Node.js installation."
- [Electron docs: autoUpdater API](https://raw.githubusercontent.com/electron/electron/main/docs/api/auto-updater.md) (official-docs) -- "There is no built-in support for auto-updater on Linux"
- [Electron docs: Updating Applications](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/updates.md) (official-docs) -- "By default, this module will check for updates at app startup, then every ten minutes."
- [electron/update.electronjs.org README](https://raw.githubusercontent.com/electron/update.electronjs.org/main/README.md) (repo) -- "Your builds are code signed (macOS and MSIX only)"
- [electron-builder docs: Auto Update](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/features/auto-update.md) (official-docs) -- "Code signature validation not only on macOS, but also on Windows."
- [electron-updater source: AppUpdater.ts](https://raw.githubusercontent.com/electron-userland/electron-builder/master/packages/electron-updater/src/AppUpdater.ts) (repo) -- "client.setRequestHeaders(this.computeFinalHeaders({ "x-user-staging-id": stagingUserId }))"
- [electron-updater source: GitHubProvider.ts](https://raw.githubusercontent.com/electron-userland/electron-builder/master/packages/electron-updater/src/providers/GitHubProvider.ts) (repo) -- "do not use API for GitHub to avoid limit, only for custom host or GitHub Enterprise"
- [electron-updater source: windowsExecutableCodeSignatureVerifier.ts](https://raw.githubusercontent.com/electron-userland/electron-builder/master/packages/electron-updater/src/windowsExecutableCodeSignatureVerifier.ts) (repo) -- "An update is installed only when Get-AuthenticodeSignature positively verifies it."
- [builder-util-runtime source: httpExecutor.ts](https://raw.githubusercontent.com/electron-userland/electron-builder/master/packages/builder-util-runtime/src/httpExecutor.ts) (repo) -- "headers["User-Agent"] = "electron-builder""
- [electron-updater package.json (master)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/packages/electron-updater/package.json) (repo) -- ""version": "7.0.0-alpha.14""
- [npm registry: electron-updater latest](https://registry.npmjs.org/electron-updater/latest) (other) -- ""version": "6.8.11""
- [GitHub Docs: Linking to releases](https://raw.githubusercontent.com/github/docs/main/content/repositories/releasing-projects-on-github/linking-to-releases.md) (official-docs) -- "the suffix is `/releases/latest/download/asset-name.zip`."


### Accessibility for live run tracking
*What do WCAG 2.2 and WAI-ARIA require for live-updating status views, long logs, tree and timeline views, keyboard-only use, screen readers on Windows (Narrator, NVDA), high contrast and reduced motion?*

WCAG 2.2 (target level AA) and WAI-ARIA do not forbid a busy live run view, but they set five duties: status changes must reach assistive technology without moving focus (4.1.3, via role=status, alert, log or progressbar); auto-updating content must be pausable or rate-controllable (2.2.2); everything must work from the keyboard with visible, unobscured focus (2.1.1, 2.1.2, 2.4.7, 2.4.11); state must never be carried by colour alone and must meet contrast ratios (1.4.1, 1.4.3, 1.4.11); and the app should honour the Windows contrast-theme and reduced-motion settings through the forced-colors and prefers-reduced-motion media queries. For Harnessify this means one coalesced polite status region for phase and verdict changes, an append-only role=log with a pause control, the APG tree pattern for seat/phase/turn navigation, and an ordered list or table for the timeline, because ARIA has no timeline role. Both candidate shells render with Chromium on Windows, so the same HTML and ARIA rules apply to either; the NVDA guide says its UI Automation support for Chromium is early and may give less access than IAccessible2, so test with real NVDA and Narrator. I could not open w3.org, MDN's site, Microsoft Learn or Stack Overflow through the proxy, so W3C and MDN facts come from their official GitHub source repositories, and Narrator-specific behaviour and all Stack Overflow corroboration are unverified.

**Key findings**
- WCAG 2.2 was originally published on 05 October 2023 and republished with errata on 2024-12-12; SC 4.1.1 Parsing was marked obsolete and removed (changelog in the w3c/wcag source). This is older than the 2-year range but is the current version of the standard.
- SC 4.1.3 Status Messages (AA): 'In content implemented using markup languages, status messages can be programmatically determined through role or properties such that they can be presented to the user by assistive technologies without receiving focus.' A status message reports the success or results of an action or the waiting state of an application, and is not delivered via a change of context. The Understanding page gives a progress bar with intermittent screen-reader announcements as an example.
- WCAG technique ARIA22 (role=status): implicit aria-live=polite and aria-atomic=true; the test checks that the container already has role=status before the message is inserted. Technique ARIA23 (role=log): implicit aria-live=polite and aria-atomic=false, meant for content appended to sequential information; its examples are a chat history and a time-stamped application log.
- MDN log role: new information is added only to the end of the log, old information may disappear, and screen readers announce changes when the user is idle. MDN live-regions guide: establish the live region empty before updating it; normally only polite is used; assertive only for time-sensitive or critical notifications; add a redundant aria-live=polite on role=log and role=status for compatibility; aria-live=off still announces when focus is on or inside the element.
- aria-busy (MDN): assistive technology should wait until modifications are complete; set aria-busy=true while several parts of a live region load, then false, so the change is announced once instead of piece by piece.
- SC 2.2.2 Pause, Stop, Hide (A): auto-updating information that starts automatically and is shown alongside other content needs a mechanism to pause, stop, hide or control the update frequency, unless essential. The Understanding page says there is no five-second exception for auto-updating content, and paused content may resume in real time or from where the user left off. The SC note says streamed content need not preserve what was generated during a pause.
- Progress bars (MDN progressbar role): an accessible name is required; aria-valuenow is present only when the value is not indeterminate; aria-valuetext gives a readable value; the native progress element is preferred; set aria-busy=true on the region being loaded and reference the progress bar from that region with aria-describedby.
- Tree view (W3C APG): Right Arrow opens a closed node without moving focus, or moves to the first child of an open node; Left Arrow closes an open node or moves to the parent; Up and Down move between visible nodes without opening or closing; Home and End go to first and last; Enter performs the default action; typing a character moves to the next node whose name starts with it; * (optional) expands all siblings. Required: role=tree with a label, role=treeitem per node, role=group per parent, aria-expanded only on parent nodes, and aria-level, aria-setsize and aria-posinset when the full node set is not in the DOM.
- Timelines: the MDN ARIA roles reference lists live-region roles alert, log, marquee, status and timer, and composite roles including tree and treegrid; there is no timeline role. APG treegrid is for hierarchical tabular data that is editable or interactive, and warns that in application mode screen-reader users hear only focusable elements and their labels.
- Long lists (APG feed pattern): role=feed with role=article children, aria-posinset and aria-setsize (-1 when the total is unknown), and aria-busy=true while articles are added or removed, reset to false afterwards. Suggested keys are Page Down and Page Up for next and previous article, and Control+End and Control+Home to move focus after or before the feed. The feed is a structure, not a widget, so screen readers stay in reading mode.
- Keyboard (WCAG): 2.1.1 Keyboard (A) requires all functionality through a keyboard interface; 2.1.2 No Keyboard Trap (A); 2.1.4 Character Key Shortcuts (A) requires single-character shortcuts to be switchable off, remappable, or active only on focus; 2.4.7 Focus Visible (AA); 2.4.11 Focus Not Obscured (Minimum) (AA, new in 2.2) says a focused component is not entirely hidden by author-created content; 2.5.7 Dragging Movements (AA, new) requires a single-pointer alternative to dragging; 2.5.8 Target Size (Minimum) (AA, new) requires at least 24 by 24 CSS pixels, with spacing, equivalent, inline, user-agent and essential exceptions.
- Keyboard (APG keyboard-interface practice): the tab sequence should include only one focusable element of a composite component, with arrow keys moving inside it; use roving tabindex (the browser then scrolls the focused element into view) or aria-activedescendant; the visual focus indicator must always be visible; if focused content is removed and focus is not managed, browsers move focus to the body element; avoid shortcut conflicts with system, assistive-technology and browser keys.
- Contrast and colour (WCAG): 1.4.1 Use of Color (A) says colour is not the only visual means of conveying information; 1.4.3 Contrast (Minimum) (AA) requires 4.5:1 for text and 3:1 for large text; 1.4.11 Non-text Contrast (AA) requires 3:1 against adjacent colours for UI component states and for the parts of graphics needed to understand content.
- Windows high contrast (Microsoft Learn source, ms.date 03/17/2026): Windows calls these contrast themes; they use a constrained palette with ratios typically at or above 7:1, are set in Settings > Accessibility > Contrast themes, and toggle with Left Alt + Left Shift + Print Screen (Aquatic by default). Guidance is not to hard-code colours.
- forced-colors (MDN): forced-colors: active means the browser enforces a limited user-chosen palette, with Windows High Contrast given as the example. Author values for color, background-color, border-color and outline-color are replaced with system colours at paint time; box-shadow and text-shadow are forced to none; background-image is forced to none unless it is URL-based. forced-color-adjust: none opts an element out. MDN advises small fixes only, not a separate design. prefers-contrast: custom matches when forced colours are active.
- Reduced motion: MDN says prefers-reduced-motion: reduce is true when the user has enabled the device setting; on Windows 11 that is Settings > Accessibility > Visual Effects > Animation Effects, and on Windows 10 Settings > Ease of Access > Display > Show animations in Windows. SC 2.3.3 Animation from Interactions is level AAA (motion triggered by interaction can be disabled unless essential), so it is beyond AA; the level A duty for constantly moving or updating content is SC 2.2.2.
- NVDA (user guide source): browse mode presents web content as a flat document read with cursor keys, focus mode passes keys to the control, and NVDA+Space toggles them; single-letter navigation (h, k, f and others) works in browse mode; NVDA+5 toggles 'Report dynamic content changes' for objects such as terminals and chat history controls; the advanced option to use UIA with Edge and other Chromium-based browsers defaults to 'Only when necessary', and the guide states UIA support for Chromium 'is early in development and may not provide the same level of access as IA2'.
- Electron (accessibility tutorial in the electron repo): Electron applications automatically enable accessibility features in the presence of assistive technology, and app.setAccessibilitySupportEnabled can expose Chrome's accessibility tree manually, with system assistive utilities taking priority over that setting.
- Tauri: [uncertain] I found no official Tauri accessibility documentation. On Windows Tauri renders in WebView2, so accessibility comes from the webview's own Chromium support; tracking issue tauri-apps/tauri #207 could not be opened (HTTP 403). A search result, not opened, says the Tauri v2.12.6 release notes dated 16 November 2026 include a fix so screen readers can reach content in frameless windows with shadows.
- Narrator: [uncertain] I could not open any Microsoft or WebAIM Narrator page. Narrator reads Chromium and WebView2 content through UI Automation and has a Scan Mode comparable to NVDA browse mode (commonly documented as toggled with Narrator key + Space); neither claim was verified in this session.
- Stack Overflow: stackoverflow.com and the Stack Exchange API were both unreachable from this environment, so no forum source is cited. The practical advice to throttle or batch live-region updates comes from search-result summaries only and is [uncertain]; the verified basis for it is aria-busy batching and the polite-when-idle behaviour documented by MDN.
- Canonical published locations [uncertain, not opened because the proxy refused w3.org and developer.mozilla.org]: https://www.w3.org/TR/WCAG22/, https://www.w3.org/WAI/WCAG22/Understanding/, https://www.w3.org/TR/wai-aria-1.2/, https://www.w3.org/WAI/ARIA/apg/. The spec should cite these after a human confirms they match the source-repo text quoted here.

**Recommendations**
- State the target in the accessibility section as WCAG 2.2 level AA, and list 2.3.3 Animation from Interactions as a level AAA extra the app meets voluntarily through reduced-motion support.
- Use exactly one persistent, initially empty role=status region (with redundant aria-live=polite) for coalesced run announcements such as phase changes, reviewer verdicts, suite-run results, continuity-check results and the DONE summary. Write a short text sentence per event; do not make each progress row its own live region.
- Reserve role=alert for events that need immediate attention: the FAILED summary, the approval gate becoming ready if the user is elsewhere in the app, and blocking warnings. Send non-blocking warnings and ordinary notifications to the polite status region.
- Render the raw event stream or log as an append-only role=log with an accessible name, and add a visible Pause/Resume control plus a 'Jump to latest' button to satisfy 2.2.2. Default screen-reader announcement of the full log to off or summary-only, with a setting to turn it on, because polite regions that update many times per second flood speech.
- Do not put token and credit counters, elapsed timers or percent values in a live region. Expose them as ordinary text the user can read on demand, and announce only threshold events (for example a budget warning) through the status region.
- For per-item progress (research items per provider, build turns per seat and phase) use native progress elements or role=progressbar with an accessible name, omit aria-valuenow when progress is indeterminate, and use aria-valuetext for readable states such as '3 of 7 research items complete'.
- Build the run navigator (run > phase > seat > turn, and swarm views) as an APG tree view with the full key set, roving tabindex and aria-level, aria-setsize and aria-posinset on every node, since nodes arrive dynamically. If the team cannot implement the full key set, fall back to headings plus native disclosure buttons instead of a partial tree.
- Render the timeline as an ordered list or a data table with real text timestamps and text state labels; do not invent a timeline role. Offer the same data as a table view so a graphical timeline is never the only route to the information.
- For long or virtualised logs, keep position information with aria-setsize and aria-posinset (or -1 for unknown totals), wrap batch DOM updates in aria-busy=true and then false, keep the focused row mounted or move focus deliberately when rows are recycled, and provide search, copy and 'open full log' so users are not forced to scroll.
- Never auto-scroll or steal focus while the user's focus is inside the log or tree. Follow-tail should apply only when the user is already at the end, and must stop when they scroll up or move focus into the content.
- Keyboard rules for the spec: every action including approve, correct an assumption, change seats, cancel and resume is reachable by keyboard; each composite widget is one Tab stop; focus is always visible and never fully hidden behind sticky headers or toasts; no single-character shortcuts unless they can be remapped or turned off; no drag-only interactions (for example pane resizing or seat reordering need button or arrow-key alternatives); pointer targets at least 24 by 24 CSS pixels.
- Give every status (running, passed, failed, warning, skipped, cancelled) a text label and a distinct icon shape in addition to colour, and check 4.5:1 for text and 3:1 for icons, borders and focus rings in both light and dark themes.
- Support Windows contrast themes with a forced-colors: active stylesheet that makes small fixes only: draw focus and selection with outline or border (box-shadow is removed), use currentColor or system colour keywords for SVG icons, avoid conveying state by background-color alone, and use forced-color-adjust: none sparingly for things like diff colouring that would otherwise lose meaning, paired with text markers such as + and -.
- Honour prefers-reduced-motion: reduce by removing spinner rotation, smooth auto-scroll, timeline transitions and pulsing indicators, replacing them with static text or step states. Also offer an in-app 'reduce motion' setting, since the app must still show that work is in progress.
- Make the stack section note that Tauri (WebView2 on Windows) and Electron both render with Chromium, so the ARIA rules are the same for either; if Tauri is chosen, require a check that screen readers can reach content in the chosen window style (custom or frameless title bars) on the pinned Tauri version.
- Add yes/no accessibility checks to each roadmap step, run with NVDA and Narrator on Windows 11: can the whole step be completed without a mouse; is DONE or FAILED announced without moving focus; can the log be paused; does the tree respond to the APG arrow keys; is every status readable with a contrast theme on; does motion stop with Windows animation effects off.
- Avoid: role=application on the main view, aria-live=assertive on logs or counters, creating live regions at the same moment as their first message, relying on NVDA+5 or other user-side settings to tame noisy output, and claiming Narrator or NVDA compatibility in the spec without marking it as untested until the checks are run.

*As of: 2026-12-02. WCAG 2.2 as republished 2024-12-12; W3C APG, MDN and NVDA user guide read from their GitHub main/master branches on this date; Microsoft contrast-themes page ms.date 2026-03-17.*

**Sources**
- [WCAG source: SC 4.1.3 Status Messages (w3c/wcag repository)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/21/status-messages.html) (official-docs) -- "status messages can be programmatically determined through role or properties"
- [Understanding SC 4.1.3 Status Messages (w3c/wcag repository)](https://raw.githubusercontent.com/w3c/wcag/main/understanding/21/status-messages.html) (official-docs) -- "An application displays a dynamic progress bar to indicate the status of an upgrade. The screen reader provides intermittent announcements of the progress."
- [WCAG 2.2 guidelines index and changelog (w3c/wcag repository)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/index.html) (official-docs) -- "2023-01-25: 4.1.1 Parsing marked as obsolete and removed."
- [Technique ARIA22: Using role=status to present status messages](https://raw.githubusercontent.com/w3c/wcag/main/techniques/aria/ARIA22.html) (official-docs) -- "The role of status also has a default aria-atomic value of true"
- [Technique ARIA23: Using role=log to identify sequential information updates](https://raw.githubusercontent.com/w3c/wcag/main/techniques/aria/ARIA23.html) (official-docs) -- "has an implicit aria-live value of polite and aria-atomic value of false"
- [WCAG source: SC 2.2.2 Pause, Stop, Hide](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/pause-stop-hide.html) (official-docs) -- "unless the movement, blinking, or scrolling is part of an activity"
- [Understanding SC 2.2.2 Pause, Stop, Hide](https://raw.githubusercontent.com/w3c/wcag/main/understanding/20/pause-stop-hide.html) (official-docs) -- "there is no five second exception for auto-updating"
- [WCAG source: SC 2.1.1 Keyboard](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/keyboard.html) (official-docs) -- "All functionality of the content is operable through a keyboard interface"
- [WCAG source: SC 2.1.2 No Keyboard Trap](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/no-keyboard-trap.html) (official-docs) -- "then focus can be moved away from that component using only a keyboard interface"
- [WCAG source: SC 2.1.4 Character Key Shortcuts](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/21/character-key-shortcuts.html) (official-docs) -- "A mechanism is available to turn the shortcut off;"
- [WCAG source: SC 2.4.7 Focus Visible](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/focus-visible.html) (official-docs) -- "Any keyboard operable user interface has a mode of operation where the keyboard focus indicator is visible."
- [WCAG source: SC 2.4.11 Focus Not Obscured (Minimum)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/22/focus-not-obscured-minimum.html) (official-docs) -- "the component is not entirely hidden due to author-created content."
- [WCAG source: SC 2.5.7 Dragging Movements](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/22/dragging-movements.html) (official-docs) -- "All functionality that uses a dragging movement for operation can be achieved by a single pointer without dragging"
- [WCAG source: SC 2.5.8 Target Size (Minimum)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/22/target-size-minimum.html) (official-docs) -- "at least 24 by 24 CSS pixels"
- [WCAG source: SC 1.4.1 Use of Color](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/use-of-color.html) (official-docs) -- "Color is not used as the only visual means of conveying information,"
- [WCAG source: SC 1.4.3 Contrast (Minimum)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/contrast-minimum.html) (official-docs) -- "a contrast ratio of at least 4.5:1"
- [WCAG source: SC 1.4.11 Non-text Contrast](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/21/non-text-contrast.html) (official-docs) -- "a contrast ratio of at least 3:1 against adjacent color(s)"
- [WCAG source: SC 2.3.3 Animation from Interactions](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/21/animation-from-interactions.html) (official-docs) -- "Motion animation triggered by interaction can be disabled"
- [W3C ARIA Authoring Practices Guide: Tree View pattern (w3c/aria-practices repository)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/treeview/treeview-pattern.html) (official-docs) -- "When focus is on a closed node, opens the node; focus does not move."
- [W3C ARIA Authoring Practices Guide: Treegrid pattern](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/treegrid/treegrid-pattern.html) (official-docs) -- "While in application mode, a screen reader user hears only focusable elements and content that labels focusable elements."
- [W3C ARIA Authoring Practices Guide: Feed pattern](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/feed/feed-pattern.html) (official-docs) -- "it is extremely important that aria-busy is set to false when the operation is complete."
- [W3C ARIA Authoring Practices Guide: Developing a Keyboard Interface](https://raw.githubusercontent.com/w3c/aria-practices/main/content/practices/keyboard-interface/keyboard-interface-practice.html) (official-docs) -- "the tab sequence should include only one focusable element of a composite UI component."
- [MDN: ARIA live regions (mdn/content repository)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/guides/live_regions/index.md) (official-docs) -- "Establish the live region before updating its content."
- [MDN: ARIA log role](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/reference/roles/log_role/index.md) (official-docs) -- "new information is added only to the end of the log, not at arbitrary points."
- [MDN: ARIA progressbar role](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/reference/roles/progressbar_role/index.md) (official-docs) -- "set the `aria-busy` attribute to `true` on the region until it is finished loading."
- [MDN: aria-busy attribute](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/reference/attributes/aria-busy/index.md) (official-docs) -- "The `aria-busy` attribute is a global ARIA state that indicates whether an element is currently being modified."
- [MDN: WAI-ARIA roles reference index](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/reference/roles/index.md) (official-docs) -- "Live Region roles are used to define elements with content that will be dynamically changed."
- [MDN: forced-colors media feature](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/css/reference/at-rules/@media/forced-colors/index.md) (official-docs) -- "An example of a forced colors mode is Windows High Contrast mode."
- [MDN: prefers-reduced-motion media feature](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/css/reference/at-rules/@media/prefers-reduced-motion/index.md) (official-docs) -- "Settings > Accessibility > Visual Effects > Animation Effects."
- [MDN: prefers-contrast media feature](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/css/reference/at-rules/@media/prefers-contrast/index.md) (official-docs) -- "used to detect whether the user has requested the web content to be presented with a lower or higher contrast."
- [Microsoft Learn source: Contrast themes (MicrosoftDocs/windows-dev-docs, ms.date 03/17/2026)](https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/design/accessibility/high-contrast-themes.md) (official-docs) -- "Contrast themes use a constrained color palette (with contrast ratios typically at or above 7:1) to improve legibility."
- [NVDA User Guide source (nvaccess/nvda repository, master)](https://raw.githubusercontent.com/nvaccess/nvda/master/user_docs/en/userGuide.md) (official-docs) -- "UIA support for Chromium based browsers is early in development and may not provide the same level of access as IA2."
- [Electron documentation: Accessibility tutorial (electron/electron repository)](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/accessibility.md) (official-docs) -- "Electron applications will automatically enable accessibility features in the presence of assistive technology"


### Kiro specs, steering, hooks, MCP, powers and third-party harness terms
*What are the current Kiro file formats and valid hook triggers under .kiro, how are specs, steering, hooks, MCP, custom agents and powers set up, and what exactly do Kiro's pricing and billing pages say about third-party automation harnesses?*

[uncertain] I could not open any kiro.dev or devpost.com page: the fetch proxy refused every attempt, so every Kiro docs, pricing and billing fact below comes from search-result excerpts of kiro.dev pages, not pages I read. Per those excerpts, the current layout is: specs in .kiro/specs/<name>/ (requirements.md or bugfix.md, design.md, tasks.md); steering as Markdown in .kiro/steering/ with YAML front matter; hooks as JSON in .kiro/hooks/<id>.json (version "v1", PascalCase triggers, optional matcher, command or agent action); MCP in .kiro/settings/mcp.json; custom agents as JSON or Markdown in .kiro/agents/; powers as a plugin.json manifest with legacy POWER.md still accepted. The reported third-party harness sentence on Kiro's FAQ and billing pages is: "Use through third-party automation harnesses (such as OpenClaw) that route requests outside of Kiro's native interfaces is not permitted." Because that wording was not confirmed on Kiro's own pages, the spec must keep the caveat in the attached CLI spec's wording and mark it unverified (criterion 25). Only three GitHub raw files were opened and confirmed.

**Key findings**
- CONFIRMED (opened): the kirodotdev/Kiro README says Kiro runs one shared agent harness across five surfaces (IDE, CLI, Web, Mobile, Crew), and that specs, steering, permissions, hooks, MCP servers and custom agents carry across them. It links the docs at kiro.dev/docs/hooks/, /steering/, /specs/, /mcp/ and /powers/.
- CONFIRMED (opened): the kirodotdev/powers README says power-builder can create powers "using the Agent Plugins specification, or migrate existing POWER.md-based powers to the agent-plugins standard". Some listed powers bundle MCP servers and others are knowledge-base only.
- CONFIRMED (opened): power-builder/plugin.json in kirodotdev/powers has the fields $schema (Agent Plugins 1.0.0), name, version, description, author {name, url}, keywords, license and repository.
- [uncertain] Specs (kiro.dev/docs/specs/, /docs/specs/feature-specs/, not opened): specs live only at project scope under .kiro/specs/. Each spec has requirements.md (EARS notation) or bugfix.md (current, expected and unchanged behaviour), plus design.md and tasks.md. Workflows are Requirements-First, Design-First, Bugfix, and Quick Spec / Quick Plan (all three files in one pass, no approval gates between phases).
- [uncertain] Steering (kiro.dev/docs/steering/, not opened): Markdown files in .kiro/steering/ (workspace) and ~/.kiro/steering/ (global). YAML front matter sets `inclusion`: always (default), fileMatch (with `fileMatchPattern`, a glob or array), manual (referenced in chat as #steering-file-name), or auto (needs `name` and `description`). AGENTS.md is always included and has no inclusion modes. Workspace steering wins over global on conflict.
- [uncertain] Steering conflict: the CLI V3 "new features" page reportedly says auto mode is set by the harness and is not configurable in front matter, while the steering page shows `inclusion: auto`. CLI V1/V2 reportedly auto-load only `always` files.
- [uncertain] Hooks file format (kiro.dev/docs/hooks/, not opened): each hook file is standalone JSON at .kiro/hooks/<id>.json with top-level `version: "v1"` and a `hooks` array. Required per hook: name, trigger, action.type. Optional: description, matcher (default always-match), timeout (default 60 s), enabled (default true), confirm. Action is `command` (a command string) or `agent` (a prompt string). The `confirm` field appeared in one excerpt and could not be re-confirmed in another.
- [uncertain] Valid hook triggers (kiro.dev/docs/hooks/types/, described as the authoritative list, not opened): SessionStart, Stop, UserPromptSubmit, PreTaskExec, PostTaskExec, PreToolUse, PostToolUse, PostFileCreate, PostFileSave, PostFileDelete. Newer additions: SessionEnd (V3 only), SubagentStop (CLI V3 only), PreCompact and PostCompact (CLI 3.1.0 or later, no matcher), PermissionRequest (IDE 1.4.236 or later and CLI 3.4.0 or later, command actions only), and Manual.
- [uncertain] Hook behaviour: a command action exiting with code 2 blocks PreToolUse, UserPromptSubmit and PreTaskExec (IDE 1.0 page), and cancels compaction on PreCompact. The CLI V3 page reportedly says UserPromptSubmit cannot reject a prompt, so this differs by surface. Tool-trigger matchers test the tool name; file-trigger matchers are a regex on the file path; {{filePath}} is available in command actions for file triggers.
- [uncertain] Hook legacy names: CLI 2.x agentSpawn maps to SessionStart, userPromptSubmit to UserPromptSubmit, stop to Stop, and fileEdited to PostFileSave. New Manual-trigger hooks cannot be created in the v1 schema in CLI V3, though existing userTriggered hooks still run from the Agent Hooks panel. The IDE "0.x reference" page still shows an older when/then shape (when.type fileEdited, agentStop), which contradicts the trigger/matcher/action schema.
- [uncertain] MCP (kiro.dev/docs/mcp/configuration/, not opened): config is .kiro/settings/mcp.json (workspace) and ~/.kiro/settings/mcp.json (user), merged with workspace taking precedence; an agent's own mcpServers has highest priority. Top-level key is `mcpServers`. Local servers need `command`, with optional args, env, disabled (default false), autoApprove ("*" approves all) and disabledTools. Remote servers need `url` (HTTPS, or HTTP for localhost), with optional headers, oauth and oauthScopes. Env values can use ${VAR_NAME}.
- [uncertain] Custom agents (kiro.dev/docs/custom-agents/configuration-reference/, not opened): JSON or Markdown files in .kiro/agents/ or ~/.kiro/agents/; the filename is the agent name. In Markdown the front matter holds config and the body is the system prompt; in JSON the prompt goes in `prompt`. Fields: description, tools (built-ins such as read, write, shell; @server; *), excludedTools, permissions (replaces legacy toolsSettings), resources (file:// and skill:// URIs), hooks, mcpServers, includeMcpJson, includePowers, model, welcomeMessage.
- [uncertain] Custom agent caveats: the IDE reportedly ignores agents that contain an inline `hooks` field, and the docs recommend standalone .kiro/hooks/*.json for cross-surface use. CLI 2.x profiles with allowedTools and no permissions block are skipped by V3 until /upgrade-agent converts them. Custom agents do not auto-load steering or skills; these must be listed in `resources`.
- [uncertain] Powers (kiro.dev/docs/powers/create/, /docs/powers/installation/, not opened): a power needs a plugin.json manifest (Agent Plugins 1.0.0). Optional parts are skills/, mcp.json, and dev.kiro/ holding INSTRUCTIONS.md and steering/. Legacy POWER.md powers still work, and Kiro reads plugin.json first when both exist. Install through the Powers panel from a public GitHub or GitLab URL or a local folder. With plugin.json, MCP servers are managed by Kiro internally; with legacy POWER.md they are registered in ~/.kiro/settings/mcp.json.
- [uncertain] Third-party harness terms (kiro.dev/faq/ and kiro.dev/docs/billing/related-questions/, not opened; the same strings came back from three separate searches): "Kiro subscriptions can be used with Kiro IDE, Kiro CLI, Kiro Web, Kiro Crew, ACP compatible IDEs, and automation in software development (ex: reviews during CI/CD)." and "Use through third-party automation harnesses (such as OpenClaw) that route requests outside of Kiro's native interfaces is not permitted." An older kiro.dev/cli/ snapshot reportedly said: "Use with OpenClaw and similar tools that leverage third-party harnesses is prohibited."
- [uncertain] No Kiro page found defines where a script or ACP client driving `kiro-cli` stops being permitted "automation in software development" and becomes a prohibited "third-party automation harness". Whether Harnessify driving Kiro CLI is allowed is therefore unresolved from Kiro's own text.
- [uncertain] Pricing (kiro.dev/pricing/ not opened; figures agree across several third-party review sites): Free $0 with 50 credits, Pro $20 with 1,000, Pro+ $40 with 2,000, Pro Max $100 with 5,000, Power $200 with 10,000 per month. Extra credits cost $0.04 each and monthly credits do not roll over. The FAQ reportedly says: "Credits are consumed regardless of which interface the work runs on (IDE, CLI, web, or mobile apps)."
- [uncertain] Kiroween 2026 (kiroween.devpost.com not opened): deadline Friday 4 December 2026, 2:00 PM Pacific; video under three minutes, public on YouTube; projects started before 30 October are not eligible. The rule that /.kiro must sit at the repo root and not be git-ignored was found only on secondary sites. This matches the attached rules summarised in the brief; the attached rules stay the authority.

**Recommendations**
- Keep the Kiro third-party-harness caveat in the exact wording of the attached CLI spec and mark it "unverified against Kiro's own pages". This research did not open kiro.dev, so criterion 25's confirmation exception does not apply.
- Next to the caveat, tell the teammate to check kiro.dev/faq/ ("With which tools can I use my Kiro subscription?") and kiro.dev/docs/billing/related-questions/ by hand before enabling Kiro CLI as a provider. Keep Kiro CLI opt-in in the providers section.
- Do not state in the spec that Harnessify's use of Kiro CLI is permitted or prohibited. Describe it as unresolved and the user's responsibility to check.
- For the Kiroween section, plan a root .kiro folder (not git-ignored) with: .kiro/specs/<feature>/{requirements.md, design.md, tasks.md}; .kiro/steering/{product.md, tech.md, structure.md}; .kiro/hooks/<id>.json; .kiro/settings/mcp.json. The spec only describes these; creating them is app work and out of scope for this deliverable. The product.md, tech.md and structure.md names are Kiro's conventional defaults from my own knowledge, not confirmed in this research.
- Use the v1 hook schema (version "v1", hooks array, PascalCase trigger, optional matcher, command or agent action). Avoid the older when/then shape and avoid Manual triggers, which cannot be newly created in CLI V3.
- Stick to the ten core triggers that work in both IDE and CLI V3 (SessionStart, Stop, UserPromptSubmit, PreTaskExec, PostTaskExec, PreToolUse, PostToolUse, PostFileCreate, PostFileSave, PostFileDelete). Avoid version-gated ones (PermissionRequest, PreCompact, PostCompact, SubagentStop, SessionEnd) unless the Kiro version is pinned.
- Use explicit `inclusion: always` or `fileMatch` with `fileMatchPattern` in steering front matter. Avoid `inclusion: auto`, since the docs reportedly conflict on whether it is configurable.
- For the Kiroween MCP item, register the engine's MCP server (only as the attached documents describe it) in .kiro/settings/mcp.json under `mcpServers` with command and args. Keep secrets out of the file with ${VAR_NAME}. This shows Kiro using MCP during development and does not change the app's single primary engine path.
- If custom agents are used, put hooks in standalone .kiro/hooks/*.json files, not inline in the agent file, because the IDE reportedly ignores agents with inline hooks.
- Treat powers as optional for the Kiroween story. If mentioned, name the plugin.json (Agent Plugins 1.0.0) format and note POWER.md is legacy.
- Record in the spec that all Kiro file-format details are "as reported by Kiro docs, December 2026, to be re-checked when building", since Kiro's formats changed across IDE 0.x to 1.x and CLI 2.x to V3.

*As of: 2026-12-02. Opened sources are the GitHub raw files as served on that date. [uncertain] Kiro docs facts reflect search-index excerpts of kiro.dev from around late November to early December 2026, covering Kiro IDE 1.x (PermissionRequest from 1.4.236) and Kiro CLI V3 (3.1.0 to 3.7.1 mentioned).*

**Sources**
- [kirodotdev/Kiro README (public issue tracker repo)](https://raw.githubusercontent.com/kirodotdev/Kiro/main/README.md) (repo) -- "Kiro runs on one shared agent harness across five surfaces: IDE, CLI, Web, Mobile, and Crew. Your specs, steering, permissions, hooks, MCP servers, and custom agents carry across them. (fetch-tool summary of the opened page)"
- [kirodotdev/powers README](https://raw.githubusercontent.com/kirodotdev/powers/main/README.md) (repo) -- "Create new Kiro powers using the Agent Plugins specification, or migrate existing POWER.md-based powers to the agent-plugins standard."
- [kirodotdev/powers power-builder/plugin.json](https://raw.githubusercontent.com/kirodotdev/powers/main/power-builder/plugin.json) (repo) -- "Manifest fields: $schema (Agent Plugins 1.0.0), name "power-builder", version "1.0.0", description, author {name "Kiro Team", url https://kiro.dev}, keywords, license MIT, repository kirodotdev/powers. (fetch-tool summary of the opened file)"


### Config editing that never shows secrets
*How should a desktop app validate a config file against a schema, keep API keys out of the web view and logs, and use the operating system's credential stores on Windows, macOS and Linux?*

Validate config in the trusted main process against a schema shipped inside the app (Ajv 8 with a JSON Schema 2020-12 schema, or Zod 4 exporting one), and mark secret fields with the standard `writeOnly` keyword so the editor shows only a Set / Not set status with Replace and Clear, never the value. Secrets should live in the OS store, not the config file: on Electron use `safeStorage` (DPAPI on Windows, Keychain on macOS, Secret Service or KWallet on Linux) or named entries through `@napi-rs/keyring`; on Tauri, a Rust command over the keyring crate plays the same role. Keep keys out of the web view by making secret IPC one-way (renderer to main only) behind context isolation, sandboxing, one method per IPC message and sender checks. Keep keys out of logs with path redaction at logger start-up plus a value scrubber on engine output, and leave Ajv `verbose` off. Whether the harnessify engine itself can read a key from the OS store, or publishes a config schema or validate command, is not something web research can confirm; the spec must cite an attached document for it or list it as an engine gap.

**Key findings**
- Electron `safeStorage` is main-process only and uses OS cryptography: Keychain on macOS, DPAPI on Windows, and on Linux `org.freedesktop.portal.Secret`, the Secret Service API (e.g. GNOME Keyring) or KWallet (`kwallet`, `kwallet5`, `kwallet6`, `gnome-libsecret`). Read from the Electron main-branch docs on 2026-12-02.
- On Windows, `safeStorage` (DPAPI) protects content from other users on the same machine but not from other apps running as the same user. On macOS, the Keychain also blocks other apps unless the user overrides it.
- On Linux with no secret store, `safeStorage` data is effectively unprotected (encrypted with a hardcoded plaintext password). This is detectable when `safeStorage.getSelectedStorageBackend()` returns `basic_text`; other return values are `gnome_libsecret`, `kwallet`, `kwallet5`, `kwallet6` and `unknown` (before the `ready` event).
- The synchronous `safeStorage` API (`isEncryptionAvailable`, `encryptString`, `decryptString`) is deprecated in Electron 45 and removed in Electron 46. The replacements are `isAsyncEncryptionAvailable()` returning `Promise<boolean>`, `encryptStringAsync(plainText)` returning `Promise<Buffer>`, and `decryptStringAsync(encrypted)` returning a Promise of `{ shouldReEncrypt, result }`. The npm `latest` tag for electron was 45.6.0 on 2026-12-02.
- On macOS the Electron docs say the app should be code signed; without a consistent signature the Keychain may prompt the user again on every update. This ties secret storage to the signing section of the spec.
- keytar (atom/node-keytar) used Keychain on macOS, Secret Service/libsecret on Linux and Credential Vault on Windows. The VS Code 1.80 release notes (mid-2023, older than the 2-year range) say keytar is officially archived and unmaintained, and that VS Code moved to Electron `safeStorage`. Do not specify keytar.
- `@napi-rs/keyring` 2.1.2 (npm `latest`, MIT, engines node >= 10) is a Node binding to the Rust keyring-rs crate. It ships prebuilt binaries for win32 x64, ia32 and arm64, darwin x64 and arm64, and linux x64, arm64, arm and riscv64 (gnu and musl variants), so no compiler is needed at install time.
- `@napi-rs/keyring` API: `new Entry(service, account)` with `setPassword`, `getPassword`, `deletePassword`, plus an `AsyncEntry` variant; `get*` and `delete*` return `null`/`false` rather than throwing when no entry exists. On Linux it tries the Secret Service first and falls back to the kernel keyutils keyring, whose credentials are in memory and do not survive a reboot; a store can be pinned with `{ linux: { store: 'secret-service' } }`.
- Windows Credential Manager limits: `CredentialBlobSize` cannot exceed `CRED_MAX_CREDENTIAL_BLOB_SIZE` (5*512 = 2,560 bytes). A generic credential's `TargetName` can be up to 32,767 characters, is case-insensitive, and Microsoft suggests a company prefix. `CRED_PERSIST_LOCAL_MACHINE` persists for later logon sessions on the same computer only. If the binding stores strings as UTF-16, the practical limit is about 1,280 characters [uncertain].
- JSON Schema 2020-12 Validation section 9.4: `writeOnly: true` means the value is never present when the instance is retrieved from the owning authority. The spec gives a password input field as the example and says an application MAY use a widget that hides input values for write-only fields. This is the standard, schema-level way to mark secret fields.
- Ajv 8.20.0 (npm `latest`, MIT) supports JSON Schema draft-04/06/07/2019-09/2020-12 (draft-04 needs the `ajv-draft-04` package) and Node.js 18.x to current. Usage is `ajv.compile(schema)`, then `validate(data)`, then read `validate.errors`. It runs in strict mode by default.
- Ajv option `verbose` (default `false`) puts the schema and the validated data into error objects, so turning it on would carry secret values into errors and logs. Ajv security guidance: schemas are trusted like application code, untrusted schemas increase risk, and `allErrors` should not be used in production against untrusted input.
- Zod 4: `z.toJSONSchema()` targets Draft 2020-12 by default (also `draft-07`, `draft-04`, `openapi-3.0`) and throws on unrepresentable types unless `unrepresentable: "any"` is set. `z.fromJSONSchema()` exists but is experimental and not part of the stable API.
- Electron security defaults: context isolation since 12.0.0, Node integration off for remote content since 5.0.0, sandboxing since 20.0.0. The checklist also says to validate the `sender` of all IPC messages, define a Content-Security-Policy (e.g. `script-src 'self'`), and not expose Electron APIs or IPC directly from preload scripts.
- Electron's context-isolation tutorial calls exposing `ipcRenderer.send` through `contextBridge` unsafe and says the correct way is one method per IPC message, e.g. `loadPreferences: () => ipcRenderer.invoke('load-prefs')`.
- If the stack is Tauri: capabilities define which permissions are granted or denied for which windows or webviews, but by default all registered commands are callable by all windows until capabilities are explicitly enabled. The official Stronghold plugin stores secrets in an IOTA Stronghold vault unlocked by a password the app hashes itself, so it is not the OS credential store. The keyring-rs crate provides set, get and delete on the native secure stores on Mac, Windows and *nix. Stronghold's latest version is 2.3.1, dated 27 Oct 2025 [uncertain: seen in a search result only].
- Log hygiene: the OWASP Logging Cheat Sheet lists access tokens, authentication passwords, database connection strings and encryption keys among data that should be removed, masked, sanitized, hashed or encrypted instead of logged. The OWASP Secrets Management Cheat Sheet says secrets must never be logged and to avoid passing secrets through environment variables where feasible, since they may appear in logs, dumps and process listings.
- pino redaction: the `redact` option takes an array of paths or an object with `censor` and `remove`; the examples show `[Redacted]`. Paths are case sensitive, must be set at initialisation and must not come from user input. Overhead is about 2% of `JSON.stringify` without wildcards; wildcards cost noticeably more.
- Node.js `child_process.spawn` (v26.14.0 docs): `env` defaults to `process.env`, so a spawned harnessify child inherits the app's whole environment unless `env` is set explicitly. `shell` defaults to false, and the docs warn not to pass unsanitized input when it is enabled.
- Electron's `--enable-logging[=file]` switch (or `ELECTRON_ENABLE_LOGGING`) prints Chromium logging to stderr or to `electron_debug.log` in the user-data directory; this is a second log sink to keep off in release builds.
- Stack Overflow could not be opened from this environment (the domain is blocked to the search tool), so no forum source was used. Everything above comes from official docs, standards, registries and repositories.
- No web source can say how the harnessify engine reads provider credentials, or whether it publishes a config schema or a config-validate command. Those are engine claims and must come from the attached documents.

**Recommendations**
- Config editor section: state that validation happens before saving, in the trusted side of the app (Electron main process, or Rust/sidecar side on Tauri), against a schema bundled with the app. Never use a schema read from the config file, the project folder or the network.
- Use JSON Schema 2020-12 as the schema format and Ajv 8 as the validator. If the engine already defines its config in Zod, export it with `z.toJSONSchema()` rather than hand-writing a second schema. If the attached documents do not say the engine publishes a schema or a validate command, record that as an engine gap blocking the config editor (roadmap step 3) instead of asserting it.
- Save flow: parse, validate, show per-field errors by JSON path and message only (never echo the offending value for secret-marked paths), write to a temporary file and rename so a failed save cannot corrupt the config, and refuse to save while errors remain.
- Keep Ajv `verbose` at its default `false`, and never serialise the raw config object or Ajv error objects into logs. `allErrors: true` is reasonable here because the input is the user's own local file and the schema is trusted, but note Ajv's production warning in the spec.
- Mark every secret field in the schema with `writeOnly: true` and drive the UI from that flag: show a fixed-width status (`Set` or `Not set`) with `Replace` and `Clear` actions. Never pre-fill the input, never offer a reveal toggle, and never show the length or last characters of the value. This is the answer to acceptance criterion 11.
- Make secret IPC one-way: `secrets.set(name, value)`, `secrets.clear(name)` and `secrets.has(name)` returning a boolean. Provide no `get` to the web view at all. Expose each as its own `contextBridge` method, validate the IPC sender, and keep context isolation and sandboxing on.
- Be honest in the spec that a newly typed secret passes through the web view once, inbound. Limit that by using a dedicated secret-entry form that renders no untrusted text (no run output, no Markdown), by clearing the field immediately after submit, and by a strict Content-Security-Policy.
- Do not store secrets in the config file. Store them in the OS store and keep only a reference or presence flag in config. If the config file already contains a secret-looking value, mask it in the editor and offer to move it to the OS store.
- If the stack is Electron, choose between two mechanisms on purpose. `safeStorage` (built in, no native dependency) produces ciphertext only the app can decrypt, so the Node CLI engine cannot read it on its own. `@napi-rs/keyring` writes named entries to Windows Credential Manager, macOS Keychain and Secret Service, which a separate Node process could also read. Recommend `safeStorage` for app-only secrets and named keyring entries only if the attached engine documents say the engine reads the OS store; otherwise list that as an engine gap.
- Use only the async `safeStorage` methods (`isAsyncEncryptionAvailable`, `encryptStringAsync`, `decryptStringAsync`), and re-encrypt when `shouldReEncrypt` is true. The sync methods are deprecated in Electron 45 and removed in 46.
- Linux: check `getSelectedStorageBackend()` at start-up. If it returns `basic_text`, or the keyring falls back to keyutils, tell the user no secure store is available and refuse to persist secrets (or require explicit consent). Do not silently fall back to plaintext and do not call `setUsePlainTextEncryption(true)` by default.
- Windows (the first target): name credentials with a product prefix (e.g. `Harnessify/<provider>`), keep each secret under the 2,560-byte blob limit, and state plainly that DPAPI and Credential Manager protect against other users, not against other software running as the same user.
- macOS: note in the signing section that a stable code signature is needed to avoid repeated Keychain prompts after updates.
- If the stack is Tauri: put secret handling in Rust commands using the keyring crate, expose only set, clear and has commands, and enable explicit capabilities so only the settings window can call them. Do not use the Stronghold plugin as the OS credential store, and do not use any JavaScript-side secret-reading API.
- Passing a secret to the engine: never on the command line. If the attached documents show the engine reads keys from environment variables, pass them only through an explicit `env` object on that one spawn call, and never write that object to logs. If the documents do not say how the engine takes credentials, that is an engine gap. Do not set `shell: true`.
- Logs: configure path redaction once at logger start-up with fixed paths (no wildcards from user input). Add a value-based scrubber that replaces any currently stored secret value, and common key patterns, in engine stdout, stderr and event-log lines before they reach the app log or the web view. Keep Chromium logging and DevTools off in release builds, and exclude config and environment from any crash or diagnostic bundle.
- Providers section tie-in: most of the five providers are signed-in command-line tools, so the app should show sign-in status from the engine's own checks rather than collect their credentials. Only describe an API-key field for a provider if an attached document says the engine uses one.
- Avoid: keytar (archived), electron-store style obfuscation as a security measure, a renderer-side `getSecret` call, storing secrets in `localStorage` or the config file, echoing validation input values in error text, and inheriting the whole process environment into child processes without a decision.

*As of: 2026-12-02. Versions read on that date: Electron 45.6.0 (npm latest; safeStorage sync API removed in 46), Ajv 8.20.0, @napi-rs/keyring 2.1.2, Zod 4 docs, Node.js v26.14.0 child_process docs, JSON Schema draft 2020-12. Older than the 2-year range but still current: JSON Schema 2020-12, the keytar README, VS Code 1.80 release notes (2023), and the Win32 CREDENTIALW reference (undated).*

**Sources**
- [Electron docs: safeStorage API (main branch)](https://raw.githubusercontent.com/electron/electron/main/docs/api/safe-storage.md) (official-docs) -- "This module adds extra protection to data being stored on disk by using OS-provided cryptography systems."
- [Electron docs: Breaking Changes (main branch)](https://raw.githubusercontent.com/electron/electron/main/docs/breaking-changes.md) (official-docs) -- "Removed: `safeStorage.isEncryptionAvailable()`, `safeStorage.encryptString()` and `safeStorage.decryptString()`"
- [Electron docs: Security tutorial (main branch)](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/security.md) (official-docs) -- "You should be validating the `sender` of **all** IPC messages by default."
- [Electron docs: Context Isolation tutorial (main branch)](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/context-isolation.md) (official-docs) -- "The correct way to expose IPC-based APIs would instead be to provide one method per IPC message."
- [Electron docs: Command line switches (main branch)](https://raw.githubusercontent.com/electron/electron/main/docs/api/command-line-switches.md) (official-docs) -- "Prints Chromium's logging to stderr (or a log file)."
- [npm registry: electron (latest)](https://registry.npmjs.org/electron/latest) (other) -- "version: 45.6.0"
- [JSON Schema Validation, draft 2020-12, section 9.4 readOnly and writeOnly](https://json-schema.org/draft/2020-12/json-schema-validation) (official-docs) -- "If "writeOnly" has a value of boolean true, it indicates that the value is never present when the instance is retrieved from the owning authority."
- [Ajv README](https://raw.githubusercontent.com/ajv-validator/ajv/master/README.md) (repo) -- "Supports JSON Schema draft-04/06/07/2019-09/2020-12"
- [Ajv docs: Options](https://raw.githubusercontent.com/ajv-validator/ajv/master/docs/options.md) (official-docs) -- "Include the reference to the part of the schema (`schema` and `parentSchema`) and validated data in errors"
- [Ajv docs: Security considerations](https://raw.githubusercontent.com/ajv-validator/ajv/master/docs/security.md) (official-docs) -- "Ajv treats JSON schemas as trusted as your application code."
- [npm registry: ajv (latest)](https://registry.npmjs.org/ajv/latest) (other) -- "version: 8.20.0"
- [Zod docs: JSON Schema](https://raw.githubusercontent.com/colinhacks/zod/main/packages/docs/content/json-schema.mdx) (official-docs) -- "By default, Zod will target Draft 2020-12."
- [@napi-rs/keyring (keyring-node) README](https://raw.githubusercontent.com/Brooooooklyn/keyring-node/main/README.md) (repo) -- "https://github.com/hwchen/keyring-rs Node.js binding via https://napi.rs"
- [npm registry: @napi-rs/keyring (latest)](https://registry.npmjs.org/@napi-rs/keyring/latest) (other) -- "version: 2.1.2"
- [keyring-rs README](https://raw.githubusercontent.com/hwchen/keyring-rs/master/README.md) (repo) -- "the native secure stores on Mac, Windows, and *nix operating systems"
- [node-keytar README](https://raw.githubusercontent.com/atom/node-keytar/master/README.md) (repo) -- "On macOS the passwords are managed by the Keychain, on Linux they are managed by the Secret Service API/libsecret, and on Windows they are managed by Credential Vault."
- [VS Code release notes v1.80 (June 2023)](https://raw.githubusercontent.com/microsoft/vscode-docs/main/release-notes/v1_80.md) (official-docs) -- "keytar itself is officially archived and not being maintained."
- [Win32 API: CREDENTIALW structure (wincred.h), MicrosoftDocs source](https://raw.githubusercontent.com/MicrosoftDocs/sdk-api/docs/sdk-api-src/content/wincred/ns-wincred-credentialw.md) (official-docs) -- "This member cannot be larger than CRED_MAX_CREDENTIAL_BLOB_SIZE (5*512) bytes."
- [Tauri v2 docs: Capabilities](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/capabilities.mdx) (official-docs) -- "By default, all commands that you registered in your app are allowed to be used by all the windows and webviews of the app."
- [Tauri plugins-workspace: Stronghold plugin README](https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/stronghold/README.md) (repo) -- "Store secrets and keys using the IOTA Stronghold secret management engine."
- [OWASP Logging Cheat Sheet](https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/Logging_Cheat_Sheet.md) (article) -- "should usually not be recorded directly in the logs, but instead should be removed, masked, sanitized, hashed, or encrypted"
- [OWASP Secrets Management Cheat Sheet](https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/Secrets_Management_Cheat_Sheet.md) (article) -- "Avoid passing secrets through environment variables where feasible"
- [pino docs: Redaction](https://raw.githubusercontent.com/pinojs/pino/main/docs/redaction.md) (official-docs) -- "Path strings must not originate from user input."
- [Node.js v26.14.0 docs: child_process](https://nodejs.org/api/child_process.html) (official-docs) -- "Use `env` to specify environment variables that will be visible to the new process, the default is `process.env`."

## Documentation sources

- [Tauri v2 docs source: Prerequisites](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/prerequisites.mdx)
- [Tauri v2 docs source: Create a Project](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/create-project.mdx)
- [Tauri v2 docs source: Embedding External Binaries (sidecar)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/sidecar.mdx)
- [Tauri v2 docs source: Node.js as a sidecar](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/learn/sidecar-nodejs.mdx)
- [Tauri v2 docs source: Shell plugin](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/shell.mdx)
- [Tauri v2 docs source: Updater plugin](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/updater.mdx)
- [Tauri v2 docs source: Content Security Policy](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/csp.mdx)
- [Tauri v2 docs source: Capabilities](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/capabilities.mdx)
- [Tauri v2 docs source: Isolation pattern](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/concept/Inter-Process%20Communication/isolation.md)
- [Tauri v2 docs source: Process Model](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/concept/process-model.md)
- [Tauri v2 docs source: Calling Rust from the Frontend](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/calling-rust.mdx)
- [Tauri v2 docs source: Calling the Frontend from Rust](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/calling-frontend.mdx)
- [Tauri v2 docs source: Windows Installer](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/windows-installer.mdx)
- [Tauri v2 docs source: Windows Code Signing](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Sign/windows.mdx)
- [Tauri v2 docs source: macOS Code Signing](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Sign/macos.mdx)
- [Tauri v2 docs source: Linux Code Signing](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Sign/linux.mdx)
- [Tauri v2 docs source: AppImage](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/appimage.mdx)
- [Tauri v2 docs source: Distribute](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/index.mdx)
- [Tauri v2 docs source: Opener plugin](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/plugin/opener.mdx)
- [Tauri v2 docs source: Webview Versions](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/reference/webview-versions.md)
- [Tauri v2 docs source: Upgrade from Tauri 1.0](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/migrate/from-tauri-1.mdx)
- [Electron 45.0.0 release post (electron/website blog source)](https://raw.githubusercontent.com/electron/website/main/blog/electron-45-0.md)
- [Electron 44.0.0 release post (electron/website blog source)](https://raw.githubusercontent.com/electron/website/main/blog/electron-44-0.md)
- [Electron docs: Breaking Changes (main branch)](https://raw.githubusercontent.com/electron/electron/main/docs/breaking-changes.md)
- [Electron docs: Breaking Changes (45-x-y branch)](https://raw.githubusercontent.com/electron/electron/45-x-y/docs/breaking-changes.md)
- [Electron docs: Electron Releases (timelines)](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/electron-timelines.md)
- [Electron docs: Installation](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/installation.md)
- [Electron docs: Security](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/security.md)
- [Electron docs: Process Sandboxing](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/sandbox.md)
- [Electron docs: Context Isolation](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/context-isolation.md)
- [Electron docs: Inter-Process Communication](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/ipc.md)
- [Electron docs: utilityProcess API](https://raw.githubusercontent.com/electron/electron/main/docs/api/utility-process.md)
- [Electron docs: Environment Variables](https://raw.githubusercontent.com/electron/electron/main/docs/api/environment-variables.md)
- [Electron docs: ASAR Archives](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/asar-archives.md)
- [Electron docs: Fuses](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/fuses.md)
- [Electron docs: ASAR Integrity](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/asar-integrity.md)
- [Electron docs: protocol API](https://raw.githubusercontent.com/electron/electron/main/docs/api/protocol.md)
- [Electron docs: autoUpdater API](https://raw.githubusercontent.com/electron/electron/main/docs/api/auto-updater.md)
- [Electron docs: Updating Applications](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/updates.md)
- [Electron docs: Code Signing](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/code-signing.md)
- [Electron docs: safeStorage API](https://raw.githubusercontent.com/electron/electron/main/docs/api/safe-storage.md)
- [Electron docs: Accessibility](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/accessibility.md)
- [Electron docs: Application Packaging / Distribution](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/application-distribution.md)
- [Node.js Releases (previous releases)](https://nodejs.org/en/about/previous-releases)
- [Node.js dist index.json](https://nodejs.org/dist/index.json)
- [Node.js Download](https://nodejs.org/en/download)
- [Node.js download listing for v26.14.0 (package-manager/all page)](https://nodejs.org/en/download/package-manager/all)
- [Node.js v26.14.0 documentation: Child process](https://nodejs.org/api/child_process.html)
- [Node.js documentation: Deprecated APIs (DEP0190)](https://nodejs.org/api/deprecations.html)
- [Node.js v26.14.0 documentation: File system (fs.watch caveats)](https://nodejs.org/api/fs.html)
- [Node.js v26.14.0 documentation: Readline](https://nodejs.org/api/readline.html)
- [Node.js v26.14.0 documentation: Process (Signal events)](https://nodejs.org/api/process.html)
- [Node.js v26.14.0 documentation: Single executable applications](https://nodejs.org/api/single-executable-applications.html)
- [Node.js v22 to v24 migration guide](https://nodejs.org/en/blog/migrations/v22-to-v24)
- [Node.js 26.0.0 (Current) release notes](https://nodejs.org/en/blog/release/v26.0.0)
- [Evolving the Node.js Release Schedule](https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule)
- [Wednesday, April 10, 2024 Security Releases (CVE-2024-27980)](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2)
- [Wednesday, November 11, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases)
- [TypeScript 6.0 release notes (official handbook source, microsoft/TypeScript-Website)](https://raw.githubusercontent.com/microsoft/TypeScript-Website/v2/packages/documentation/copy/en/release-notes/TypeScript%206.0.md)
- [TypeScript 5.9 release notes (official handbook source, microsoft/TypeScript-Website)](https://raw.githubusercontent.com/microsoft/TypeScript-Website/v2/packages/documentation/copy/en/release-notes/TypeScript%205.9.md)
- [TypeScript 5.8 release notes (official handbook source, microsoft/TypeScript-Website)](https://raw.githubusercontent.com/microsoft/TypeScript-Website/v2/packages/documentation/copy/en/release-notes/TypeScript%205.8.md)
- [TypeScript 5.7 release notes (official handbook source, microsoft/TypeScript-Website)](https://raw.githubusercontent.com/microsoft/TypeScript-Website/v2/packages/documentation/copy/en/release-notes/TypeScript%205.7.md)
- [Node.js documentation: Modules: TypeScript (v26.14.0)](https://nodejs.org/api/typescript.html)
- [MCP docs navigation (docs.json), official specification repository](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/docs.json)
- [MCP Specification 2026-07-28: Key Changes (changelog)](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/changelog.mdx)
- [MCP Specification 2026-07-28: Overview](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/index.mdx)
- [MCP Specification 2026-07-28: Base Protocol](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/index.mdx)
- [MCP Specification 2026-07-28: Versioning](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/versioning.mdx)
- [MCP Specification 2026-07-28: stdio transport](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/transports/stdio.mdx)
- [MCP Specification 2026-07-28: Streamable HTTP transport](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/transports/streamable-http.mdx)
- [MCP Specification 2026-07-28: Tools](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/server/tools.mdx)
- [MCP Specification 2026-07-28: Deprecated features registry](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/deprecated.mdx)
- [MCP TypeScript SDK v2 docs: Connect a client](https://ts.sdk.modelcontextprotocol.io/v2/clients/connect)
- [IDE changelog - Kiro](https://kiro.dev/changelog/ide/)
- [Installation - Get Started - Docs - Kiro](https://kiro.dev/docs/getting-started/installation/)
- [Specs - Features - Docs - Kiro](https://kiro.dev/docs/specs/)
- [Steering - Features - Docs - Kiro](https://kiro.dev/docs/steering/)
- [Hooks - Features - Docs - Kiro](https://kiro.dev/docs/hooks/)
- [Hook triggers - Hooks - Features - Docs - Kiro](https://kiro.dev/docs/hooks/types/)
- [Configuration - MCP - Features - Docs - Kiro](https://kiro.dev/docs/mcp/configuration/)
- [What's new in 1.0 - IDE 1.x - Docs - Kiro](https://kiro.dev/docs/ide/whats-new-v1/)
- [0.x reference - IDE 1.x - Docs - Kiro](https://kiro.dev/docs/ide/0x-reference/)
- [Agent config changes - What's new in 1.0 - IDE 1.x - Docs - Kiro](https://kiro.dev/docs/ide/whats-new-v1/agent-config/)
- [Kiro Crew architecture overview (kirodotdev/KiroCrew, official Kiro organisation docs)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/architecture/overview.md)
- [Kiro Crew README (kirodotdev/KiroCrew)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/README.md)
- [kirodotdev/Kiro README (official Kiro repository)](https://raw.githubusercontent.com/kirodotdev/Kiro/main/README.md)
- [New features in V3 - CLI - Docs - Kiro (official docs) — [uncertain] NOT opened; search-engine extract](https://kiro.dev/docs/cli/v3/new-features/)
- [Configuration reference - Custom agents - Docs - Kiro (official docs) — [uncertain] NOT opened; search-engine extract](https://kiro.dev/docs/custom-agents/configuration-reference/)
- [Workflow Delegation, Live Steering Context, and Saved Prompt Commands - Kiro CLI 2.27 changelog (official) — [uncertain] NOT opened; search-engine extract](https://kiro.dev/changelog/cli/2-27/)
- [Remote MCP, global steering, sequential hooks, and simplified trusted commands - Kiro IDE 0.5 changelog (official) — [uncertain] NOT opened; search-engine extract](https://kiro.dev/changelog/ide/0-5/)
- [CLI changelog - Kiro (official) — [uncertain] NOT opened; search-engine extract](https://kiro.dev/changelog/cli/)
- [kirodotdev/powers README (official Kiro powers repository)](https://raw.githubusercontent.com/kirodotdev/powers/main/README.md)
- [Pricing - Kiro](https://kiro.dev/pricing/)
- [Related questions - Billing - Docs - Kiro](https://kiro.dev/docs/billing/related-questions/)
- [FAQs - Kiro](https://kiro.dev/faq/)
- [Purchasing add-on credits - Billing - Docs - Kiro](https://kiro.dev/docs/billing/add-on-credits/)
- [Add-on credits for individual plans (Kiro changelog)](https://kiro.dev/changelog/general/add-on-credits/)
- [Kiro's new free trial gives you 500 extra credits - Kiro](https://kiro.dev/blog/kiros-new-free-trial-gives-you-500-extra-credits/)
- [Available models - Models - Docs - Kiro](https://kiro.dev/docs/models/available-models/)
- [Slash commands - Commands and Reference - Docs - Kiro](https://kiro.dev/docs/reference/slash-commands/)
- [Authentication - Get Started - Docs - Kiro](https://kiro.dev/docs/getting-started/authentication/)
- [Advanced setup - Claude Code Docs](https://code.claude.com/docs/en/setup)
- [CLI reference - Claude Code Docs](https://code.claude.com/docs/en/cli-reference)
- [Run Claude Code programmatically - Claude Code Docs](https://code.claude.com/docs/en/headless)
- [Authentication - Claude Code Docs](https://code.claude.com/docs/en/authentication)
- [Legal and compliance - Claude Code Docs](https://code.claude.com/docs/en/legal-and-compliance)
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config)
- [Migrate to Claude Agent SDK - Claude Code Docs](https://code.claude.com/docs/en/agent-sdk/migration-guide)
- [openai/codex README.md (official repository)](https://raw.githubusercontent.com/openai/codex/main/README.md)
- [openai/codex docs/install.md](https://raw.githubusercontent.com/openai/codex/main/docs/install.md)
- [openai/codex docs/exec.md](https://raw.githubusercontent.com/openai/codex/main/docs/exec.md)
- [openai/codex docs/authentication.md](https://raw.githubusercontent.com/openai/codex/main/docs/authentication.md)
- [openai/codex docs/config.md](https://raw.githubusercontent.com/openai/codex/main/docs/config.md)
- [OpenCode V2 docs source: Intro (rendered at opencode.ai/docs)](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/index.mdx)
- [OpenCode V2 docs source: CLI Commands](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/cli/commands.mdx)
- [OpenCode V2 docs source: Migrate from V1](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/migrate-v1.mdx)
- [OpenCode V2 docs source: CLI Providers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/cli/providers.mdx)
- [OpenCode V2 docs source: Providers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/providers.mdx)
- [OpenCode V2 docs source: Troubleshooting](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/troubleshooting.mdx)
- [OpenCode V1 docs source at tag v1.19.6: CLI](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/cli.mdx)
- [OpenCode V1 docs source at tag v1.19.6: Intro](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/index.mdx)
- [OpenCode V1 docs source at tag v1.19.6: Server](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/server.mdx)
- [OpenCode V1 docs source at tag v1.19.6: Config](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/config.mdx)
- [OpenCode V1 docs source at tag v1.19.6: Permissions](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/permissions.mdx)
- [OpenCode V1 docs source at tag v1.19.6: Providers](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/providers.mdx)
- [OpenCode V1 docs source at tag v1.19.6: SDK](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/sdk.mdx)
- [OpenCode V1 docs source at tag v1.19.6: Windows (WSL)](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/windows-wsl.mdx)
- [Antigravity CLI README (google-antigravity/antigravity-cli, main branch)](https://raw.githubusercontent.com/google-antigravity/antigravity-cli/main/README.md)
- [Release notes for the WebView2 Runtime (Markdown source of the Microsoft Learn page, MicrosoftDocs/edge-developer)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/runtime/index.md)
- [Release notes for WebView2 SDKs (Markdown source of the Microsoft Learn page)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/sdk/index.md)
- [Release SDK 1.0.4370.26, for Runtime 158 (Nov. 16, 2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/sdk/1-0-4370-26.md)
- [Runtime 158.0.4370.33 (Nov. 21, 2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/runtime/158.md)
- [Preview Runtime 159.0.4402.13 (Nov. 21, 2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/runtime/159.md)
- [Runtime 150.0.4078.44 (Jul. 7, 2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/runtime/150.md)
- [Runtime 152.0.4191.53 (Aug. 28, 2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/release-notes/runtime/152.md)
- [Distribute your app and the WebView2 Runtime (ms.date 06/27/2024)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/distribution.md)
- [Evergreen vs. Fixed Version of the WebView2 Runtime (ms.date 10/10/2025)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/evergreen-vs-fixed-version.md)
- [Prerelease and Release SDKs for WebView2 (ms.date 04/25/2023)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/versioning.md)
- [Develop secure WebView2 apps (ms.date 07/14/2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/security.md)
- [Manage user data folders (ms.date 06/26/2026)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/user-data-folder.md)
- [Using local content in WebView2 apps (ms.date 02/21/2025)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/working-with-local-content.md)
- [Data and privacy in WebView2 (ms.date 06/02/2023)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/data-privacy.md)
- [Introduction to Microsoft Edge WebView2 (ms.date 06/10/2025)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/index.md)
- [Overview of WebView2 APIs (ms.date 08/11/2025; first 100,000 characters read)](https://raw.githubusercontent.com/MicrosoftDocs/edge-developer/main/microsoft-edge/webview2/concepts/overview-features-apis.md)
- [WebKitGTK NEWS (official release notes), webkitglib/2.54 branch](https://raw.githubusercontent.com/WebKit/WebKit/webkitglib/2.54/Source/WebKit/gtk/NEWS)
- [WebKitGTK NEWS, main branch (development series 2.55.x)](https://raw.githubusercontent.com/WebKit/WebKit/main/Source/WebKit/gtk/NEWS)
- [WebKitGTK and WPE WebKit Dependencies Policy (source of docs.webkit.org)](https://raw.githubusercontent.com/WebKit/Documentation/main/docs/Ports/WebKitGTK%20and%20WPE%20WebKit/DependenciesPolicy.md)
- [Tauri v2 docs: Debian packaging (source file)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/debian.mdx)
- [Tauri v2 docs: Linux Graphics Issues (source file)](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/Debug/linux-graphics.md)
- [electron-builder README at tag electron-builder@26.18.0](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/README.md)
- [Auto Update (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/features/auto-update.md)
- [Windows Code Signing (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/features/code-signing/code-signing-win.md)
- [macOS Code Signing (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/features/code-signing/code-signing-mac.md)
- [Configuration (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/configuration.md)
- [Application Contents (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/contents.md)
- [Publish (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/publish.md)
- [Windows targets (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/win.md)
- [Adding Electron Fuses (official docs source, v26.18.0)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/tutorials/adding-electron-fuses.md)
- [README on master (v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/README.md)
- [CLI (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/cli.md)
- [v27 Breaking Changes (official docs source, master)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/migration/v27-breaking-changes.md)
- [Migrating from v26 to v27 (official docs source, master)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/migration/v26-to-v27.md)
- [What's New in v27 (official docs source, master)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/migration/whats-new-v27.md)
- [Auto Update (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/features/auto-update.md)
- [Code Signing overview (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/features/code-signing/code-signing.md)
- [Windows Code Signing (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/features/code-signing/code-signing-win.md)
- [NSIS (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/nsis.md)
- [Multi Platform Build (official docs source, master/v27)](https://raw.githubusercontent.com/electron-userland/electron-builder/master/website/docs/features/multi-platform-build.md)
- [electron-builder docs source: Auto Update (tag electron-updater@6.8.11)](https://raw.githubusercontent.com/electron-userland/electron-builder/electron-updater%406.8.11/website/docs/features/auto-update.md)
- [What is Artifact Signing? (Microsoft Learn source, azure-docs)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/overview.md)
- [Quickstart: Set up Artifact Signing (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/quickstart.md)
- [Set up signing integrations to use Artifact Signing (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/how-to-signing-integrations.md)
- [Artifact Signing FAQ (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/faq.yml)
- [Artifact Signing certificate management (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/concept-certificate-management.md)
- [Artifact Signing trust models (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/concept-trust-models.md)
- [Renew Artifact Signing identity validation (Microsoft Learn source)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/how-to-renew-identity-validation.md)
- [SmartScreen reputation for Windows app developers (Microsoft Learn source, windows-dev-docs)](https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/package-and-deploy/smartscreen-reputation.md)
- [Code signing options for Windows app developers (Microsoft Learn source, windows-dev-docs)](https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/package-and-deploy/code-signing-options.md)
- [Notarizing macOS software before distribution (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/security/notarizing-macos-software-before-distribution.json)
- [Customizing the notarization workflow (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/security/customizing-the-notarization-workflow.json)
- [TN3147: Migrating to the latest notarization tool (Apple Technote)](https://developer.apple.com/tutorials/data/documentation/technotes/tn3147-migrating-to-the-latest-notarization-tool.json)
- [Resolving common notarization issues (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/security/resolving-common-notarization-issues.json)
- [Notary API (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/notaryapi.json)
- [Submitting software for notarization over the web (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/notaryapi/submitting-software-for-notarization-over-the-web.json)
- [Creating distribution-signed code for the Mac (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/xcode/creating-distribution-signed-code-for-the-mac.json)
- [Hardened Runtime (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/security/hardened-runtime.json)
- [Updates to runtime protection in macOS Sequoia (Apple Developer News, 6 August 2024)](https://developer.apple.com/news/?id=saqachfa)
- [Developer ID (Apple Developer)](https://developer.apple.com/developer-id/)
- [Xcode Release Notes index (Apple Developer Documentation)](https://developer.apple.com/tutorials/data/documentation/xcode-release-notes.json)
- [WCAG 2.2 guidelines source (w3c/wcag, guidelines/index.html) - abstract, conformance, comparison with 2.1, change log](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/index.html)
- [WCAG 2.2 respec configuration (w3c/wcag, guidelines/respec-config.js)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/respec-config.js)
- [WCAG 2.2 errata source (w3c/wcag, errata/22.html)](https://raw.githubusercontent.com/w3c/wcag/main/errata/22.html)
- [What's New in WCAG 2.2 (WAI page source, w3c/wai-intro-wcag; dated 5 October 2023, older than the December 2024 republication)](https://raw.githubusercontent.com/w3c/wai-intro-wcag/master/content/new-in-22.md)
- [WCAG 2 Overview (WAI page source, w3c/wai-intro-wcag; dated 7 March 2024, may be behind the live page)](https://raw.githubusercontent.com/w3c/wai-intro-wcag/master/content/index.md)
- [SC 4.1.1 Parsing source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/parsing.html)
- [SC 2.4.11 Focus Not Obscured (Minimum) source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/22/focus-not-obscured-minimum.html)
- [Understanding SC 2.4.11 Focus Not Obscured (Minimum) source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/understanding/22/focus-not-obscured-minimum.html)
- [SC 2.5.8 Target Size (Minimum) source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/22/target-size-minimum.html)
- [Understanding SC 2.5.8 Target Size (Minimum) source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/understanding/22/target-size-minimum.html)
- [SC 2.5.7 Dragging Movements source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/22/dragging-movements.html)
- [SC 4.1.2 Name, Role, Value source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/name-role-value.html)
- [SC 4.1.3 Status Messages source (w3c/wcag)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/21/status-messages.html)
- [WCAG2ICT status of this document (w3c/wcag2ict)](https://raw.githubusercontent.com/w3c/wcag2ict/main/status-of-this-document.md)
- [WCAG2ICT introduction (w3c/wcag2ict)](https://raw.githubusercontent.com/w3c/wcag2ict/main/introduction.md)
- [WCAG2ICT comments by guideline and success criterion (w3c/wcag2ict; first 100,000 of 105,573 characters read)](https://raw.githubusercontent.com/w3c/wcag2ict/main/comments-by-guideline-and-success-criterion.md)
- [WCAG2ICT success criteria problematic for closed functionality (w3c/wcag2ict)](https://raw.githubusercontent.com/w3c/wcag2ict/main/success-criteria-problematic-for-closed-functionality.md)
- [WCAG2ICT document shell with change log (w3c/wcag2ict, index.html)](https://raw.githubusercontent.com/w3c/wcag2ict/main/index.html)
- [WAI-ARIA Overview (W3C WAI page source, w3c/wai-intro-aria)](https://raw.githubusercontent.com/w3c/wai-intro-aria/master/index.md)
- [Accessible Rich Internet Applications (WAI-ARIA) 1.3, Editor's Draft source (w3c/aria)](https://raw.githubusercontent.com/w3c/aria/main/index.html)
- [ARIA Authoring Practices Guide: Read Me First (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/practices/read-me-first/read-me-first-practice.html)
- [ARIA Authoring Practices Guide: Introduction (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/about/introduction/introduction.html)
- [ARIA Authoring Practices Guide: Tabs pattern (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/tabs/tabs-pattern.html)
- [ARIA Authoring Practices Guide: Dialog (Modal) pattern (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/dialog-modal/dialog-modal-pattern.html)
- [ARIA Authoring Practices Guide: Tree View pattern (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/treeview/treeview-pattern.html)
- [ARIA Authoring Practices Guide: Alert pattern (w3c/aria-practices source)](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/alert/alert-pattern.html)
- [ARIA in HTML, Editor's Draft source (w3c/html-aria)](https://raw.githubusercontent.com/w3c/html-aria/gh-pages/index.html)
- [Content Security Policy Level 3 — W3C Editor's Draft source (w3c/webappsec-csp index.bs; publishes to w3.org/TR/CSP3/)](https://raw.githubusercontent.com/w3c/webappsec-csp/main/index.bs)
- [MDN — Content Security Policy (CSP) guide (mdn/content source of developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/http/guides/csp/index.md)
- [MDN — Content-Security-Policy header reference (mdn/content source)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/http/reference/headers/content-security-policy/index.md)
- [MDN — CSP: require-trusted-types-for (mdn/content source)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/http/reference/headers/content-security-policy/require-trusted-types-for/index.md)
- [MDN — Trusted Types API (mdn/content source)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/api/trusted_types_api/index.md)
- [DOMPurify README (cure53/DOMPurify, main branch)](https://raw.githubusercontent.com/cure53/DOMPurify/main/README.md)
- [DOMPurify wiki: Security Goals & Threat Model](https://raw.githubusercontent.com/wiki/cure53/DOMPurify/Security-Goals-&-Threat-Model.md)
- [DOMPurify SECURITY.md (cure53/DOMPurify, main branch)](https://raw.githubusercontent.com/cure53/DOMPurify/main/SECURITY.md)
- [About releases - GitHub Docs](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
- [REST API endpoints for releases - GitHub Docs](https://docs.github.com/en/rest/releases/releases)
- [REST API endpoints for release assets - GitHub Docs](https://docs.github.com/en/rest/releases/assets?apiVersion=2026-03-10)
- [API Versions - GitHub Docs](https://docs.github.com/en/rest/about-the-rest-api/api-versions)
- [Breaking changes - GitHub Docs](https://docs.github.com/en/rest/about-the-rest-api/breaking-changes?apiVersion=2026-03-10)
- [REST API version 2026-03-10 is now available - GitHub Changelog](https://github.blog/changelog/2026-03-12-rest-api-version-2026-03-10-is-now-available/)
- [Linking to releases - GitHub Docs](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases)
- [Managing releases in a repository - GitHub Docs](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)
- [Immutable releases - GitHub Docs](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases)
- [Preventing changes to your releases - GitHub Docs](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/establish-provenance-and-integrity/prevent-release-changes)
- [Verifying the integrity of a release - GitHub Docs](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/verifying-the-integrity-of-a-release)
- [Immutable releases are now generally available - GitHub Changelog](https://github.blog/changelog/2025-10-28-immutable-releases-are-now-generally-available/)
- [Releases now expose digests for release assets - GitHub Changelog](https://github.blog/changelog/2025-06-03-releases-now-expose-digests-for-release-assets/)
- [Rate limits for the REST API - GitHub Docs](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)
- [Updated rate limits for unauthenticated requests - GitHub Changelog](https://github.blog/changelog/2025-05-08-updated-rate-limits-for-unauthenticated-requests/)
- [Updater - Tauri v2 plugin documentation](https://v2.tauri.app/plugin/updater/)
- [Publish - electron-builder documentation](https://www.electron.build/docs/publish)
- [Auto Update - electron-builder documentation](https://electron.build/auto-update)
- [gh release create - GitHub CLI manual](https://cli.github.com/manual/gh_release_create)
- [Kiroween 2026: Build something wicked and git commit to the darkness. - Devpost (Official Rules)](https://kiroween.devpost.com/rules)
- [Kiroween 2026: Build something wicked and git commit to the darkness. - Devpost (overview)](https://kiroween.devpost.com/)
- [Kiroween 2026 - Devpost resources](https://kiroween.devpost.com/resources)
- [Kiroween (2025 edition) - Devpost](https://kiroween-2025.devpost.com/)
- [Tauri v2 docs: Security overview](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/security/index.mdx)
- [Tauri v2 docs: What is Tauri?](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/start/index.mdx)
- [Tauri v2 docs: App Size](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/concept/size.mdx)
- [Electron docs: Process Model](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/process-model.md)
- [Electron docs: Why Electron](https://raw.githubusercontent.com/electron/electron/main/docs/why-electron.md)
- [Node.js docs: Single executable applications (main branch)](https://raw.githubusercontent.com/nodejs/node/main/doc/api/single-executable-applications.md)
- [Microsoft Docs: taskkill](https://raw.githubusercontent.com/MicrosoftDocs/windowsserverdocs/main/WindowsServerDocs/administration/windows-commands/taskkill.md)
- [Microsoft Docs: Job Objects](https://raw.githubusercontent.com/MicrosoftDocs/win32/docs/desktop-src/ProcThread/job-objects.md)
- [MCP specification 2025-11-25: Transports](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-11-25/basic/transports.mdx)
- [MCP specification 2025-11-25: Lifecycle](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-11-25/basic/lifecycle.mdx)
- [MCP specification 2025-11-25: Tools](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-11-25/server/tools.mdx)
- [Claude Code docs: Run Claude Code programmatically (headless)](https://code.claude.com/docs/en/headless.md)
- [Claude Agent SDK reference: TypeScript](https://code.claude.com/docs/en/agent-sdk/typescript.md)
- [Agent Client Protocol: Architecture](https://raw.githubusercontent.com/agentclientprotocol/agent-client-protocol/main/docs/get-started/architecture.mdx)
- [Electron docs: webContents API](https://raw.githubusercontent.com/electron/electron/main/docs/api/web-contents.md)
- [Electron docs: shell API](https://raw.githubusercontent.com/electron/electron/main/docs/api/shell.md)
- [OWASP Cross Site Scripting Prevention Cheat Sheet](https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.md)
- [OWASP DOM based XSS Prevention Cheat Sheet](https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.md)
- [MDN: <iframe> element reference](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/html/reference/elements/iframe/index.md)
- [xterm.js documentation: Security guide](https://raw.githubusercontent.com/xtermjs/xtermjs.org/master/_docs/guides/security.md)
- [Node.js util documentation (table of contents lists util.stripVTControlCharacters)](https://nodejs.org/api/util.html)
- [Microsoft Learn source: Open a developer account (Microsoft Store, ms.date 9/17/2025)](https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/publish/partner-center/open-a-developer-account.md)
- [CA/Browser Forum Code Signing Baseline Requirements v3.11.0 (16 June 2026)](https://raw.githubusercontent.com/cabforum/code-signing/main/docs/CSBR.md)
- [Tauri v2 docs source: Microsoft Store](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/microsoft-store.mdx)
- [Tauri v2 docs source: DMG](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/dmg.mdx)
- [Tauri v2 docs source: RPM](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/rpm.mdx)
- [Tauri v2 docs source: Snapcraft](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/snapcraft.mdx)
- [Tauri v2 docs source: Flatpak](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/flatpak.mdx)
- [Apple Developer Program: What's included](https://developer.apple.com/programs/whats-included/)
- [Apple Developer Support: Developer ID](https://developer.apple.com/support/developer-id/)
- [GitHub Docs source: Artifact attestations](https://raw.githubusercontent.com/github/docs/main/content/actions/concepts/security/artifact-attestations.md)
- [Tauri v2 docs: GitHub pipeline](https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/Pipelines/github.mdx)
- [GitHub Docs: Linking to releases](https://raw.githubusercontent.com/github/docs/main/content/repositories/releasing-projects-on-github/linking-to-releases.md)
- [Understanding SC 4.1.3 Status Messages (w3c/wcag repository)](https://raw.githubusercontent.com/w3c/wcag/main/understanding/21/status-messages.html)
- [Technique ARIA22: Using role=status to present status messages](https://raw.githubusercontent.com/w3c/wcag/main/techniques/aria/ARIA22.html)
- [Technique ARIA23: Using role=log to identify sequential information updates](https://raw.githubusercontent.com/w3c/wcag/main/techniques/aria/ARIA23.html)
- [WCAG source: SC 2.2.2 Pause, Stop, Hide](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/pause-stop-hide.html)
- [Understanding SC 2.2.2 Pause, Stop, Hide](https://raw.githubusercontent.com/w3c/wcag/main/understanding/20/pause-stop-hide.html)
- [WCAG source: SC 2.1.1 Keyboard](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/keyboard.html)
- [WCAG source: SC 2.1.2 No Keyboard Trap](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/no-keyboard-trap.html)
- [WCAG source: SC 2.1.4 Character Key Shortcuts](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/21/character-key-shortcuts.html)
- [WCAG source: SC 2.4.7 Focus Visible](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/focus-visible.html)
- [WCAG source: SC 1.4.1 Use of Color](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/use-of-color.html)
- [WCAG source: SC 1.4.3 Contrast (Minimum)](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/contrast-minimum.html)
- [WCAG source: SC 1.4.11 Non-text Contrast](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/21/non-text-contrast.html)
- [WCAG source: SC 2.3.3 Animation from Interactions](https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/21/animation-from-interactions.html)
- [W3C ARIA Authoring Practices Guide: Treegrid pattern](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/treegrid/treegrid-pattern.html)
- [W3C ARIA Authoring Practices Guide: Feed pattern](https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/feed/feed-pattern.html)
- [W3C ARIA Authoring Practices Guide: Developing a Keyboard Interface](https://raw.githubusercontent.com/w3c/aria-practices/main/content/practices/keyboard-interface/keyboard-interface-practice.html)
- [MDN: ARIA live regions (mdn/content repository)](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/guides/live_regions/index.md)
- [MDN: ARIA log role](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/reference/roles/log_role/index.md)
- [MDN: ARIA progressbar role](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/reference/roles/progressbar_role/index.md)
- [MDN: aria-busy attribute](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/reference/attributes/aria-busy/index.md)
- [MDN: WAI-ARIA roles reference index](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/reference/roles/index.md)
- [MDN: forced-colors media feature](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/css/reference/at-rules/@media/forced-colors/index.md)
- [MDN: prefers-reduced-motion media feature](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/css/reference/at-rules/@media/prefers-reduced-motion/index.md)
- [MDN: prefers-contrast media feature](https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/css/reference/at-rules/@media/prefers-contrast/index.md)
- [Microsoft Learn source: Contrast themes (MicrosoftDocs/windows-dev-docs, ms.date 03/17/2026)](https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/design/accessibility/high-contrast-themes.md)
- [NVDA User Guide source (nvaccess/nvda repository, master)](https://raw.githubusercontent.com/nvaccess/nvda/master/user_docs/en/userGuide.md)
- [Electron docs: Command line switches (main branch)](https://raw.githubusercontent.com/electron/electron/main/docs/api/command-line-switches.md)
- [JSON Schema Validation, draft 2020-12, section 9.4 readOnly and writeOnly](https://json-schema.org/draft/2020-12/json-schema-validation)
- [Ajv docs: Options](https://raw.githubusercontent.com/ajv-validator/ajv/master/docs/options.md)
- [Ajv docs: Security considerations](https://raw.githubusercontent.com/ajv-validator/ajv/master/docs/security.md)
- [Zod docs: JSON Schema](https://raw.githubusercontent.com/colinhacks/zod/main/packages/docs/content/json-schema.mdx)
- [VS Code release notes v1.80 (June 2023)](https://raw.githubusercontent.com/microsoft/vscode-docs/main/release-notes/v1_80.md)
- [Win32 API: CREDENTIALW structure (wincred.h), MicrosoftDocs source](https://raw.githubusercontent.com/MicrosoftDocs/sdk-api/docs/sdk-api-src/content/wincred/ns-wincred-credentialw.md)
- [pino docs: Redaction](https://raw.githubusercontent.com/pinojs/pino/main/docs/redaction.md)

## Academic literature

_No relevant academic papers were found. This is a valid result, not a failure._

_No academic queries were planned for this project._
_No relevant academic papers were found; this is a valid result, not a failure._

## Prior art

- [Yotech-AI/hersir](https://github.com/Yotech-AI/hersir) -- 5 stars, Rust, licence Apache-2.0. Desktop app where AI coding agents work your kanban board in parallel on Claude Code, Codex CLI or Gemini CLI: a Team Lead you chat with, builders, QA, DevOps and roles you add, like Design or R&D. Each card gets its own git worktree. Built-in editor and terminal. Free and open source.
- [Advance-Labs/ninebrains](https://github.com/Advance-Labs/ninebrains) -- 3 stars, TypeScript, licence Apache-2.0. Run Claude Code and Codex agents in parallel, each in its own git worktree, with a central Brain and verification gates. Free, open-source desktop app for macOS, Windows and Linux.
- [hermes-hq/hermes-ide](https://github.com/hermes-hq/hermes-ide) -- 363 stars, TypeScript, licence NOASSERTION. One console for every coding agent. Claude Code, Codex, Copilot, OpenCode and any CLI run in their own terminal, each task on its own branch, with one inbox for agents waiting on you. Free desktop app for macOS, Windows and Linux.

**Patterns worth reusing**

**Evidence limit:** all three READMEs were unavailable, so this rests on one-line descriptions, primary language and licence only. Treat every pattern as an idea to verify, not a confirmed implementation; I did not inspect any code.

## Patterns worth reusing (ideas only)

- **Yotech-AI/hersir (Rust, Apache-2.0)**
  - One git worktree per work card is a good mental model for the parallel build swarm views: one lane per seat, each with its own diff.
  - Named roles (lead, builders, QA) map onto builder and reviewer seats.
  - The Rust primary language suggests a Tauri-style shell driving external CLIs. That is weak supporting evidence for a Rust shell over a Node engine, not proof.
- **Advance-Labs/ninebrains (TypeScript, Apache-2.0)**
  - "Verification gates" between parallel agents and a central coordinator parallel the reviewer verdicts and continuity checks. Show gate status as a first-class UI state, not buried in logs.
  - It ships on Windows, macOS and Linux from a TypeScript codebase, which shows the three-platform target is realistic.
- **hermes-hq/hermes-ide (TypeScript, 363 stars)**
  - "One inbox for agents waiting on you" is the strongest idea here. Adapt it as a single "needs you" surface for the one approval gate and for notifications.
  - It treats providers uniformly as "any CLI", which is useful framing for the five-provider seat editor.

## What not to copy

- **Embedded terminals and editors (hersir, hermes-ide):** raw terminal output conflicts with safe rendering of untrusted text, and both are out of scope. Render the engine's structured events instead.
- **Chat-with-a-lead or kanban as the main loop (hersir):** Harnessify has exactly one approval gate, so do not import multi-step human interaction.
- **Their orchestration logic (all three):** the harnessify CLI is the engine, and the app must not re-implement worktree or agent management.
- **Any feature inferred from these repos as an engine capability:** engine claims must cite the attached documents or go in the engine-gaps list.

## Licences

- **hersir, ninebrains:** Apache-2.0 is permissive, but copying code requires keeping the licence and notices. Moot here, since the deliverable is a spec only.
- **hermes-ide:** NOASSERTION means no detected licence, so treat it as all rights reserved. Borrow ideas only and copy no code or text.

_The GitHub token (OSA_GITHUB_TOKEN or GITHUB_TOKEN) was rejected (HTTP 401 Bad credentials), so the lookup continued unauthenticated with the lower limits. Replace or unset the token._
_No repositories matched "tauri desktop app node sidecar spawn cli json events"; retried as "tauri desktop app"._
_No repositories matched "electron desktop app wrapping coding agent cli jsonl event log"; retried as "electron desktop app"._
_Only weak matches for "open source desktop gui for claude code cli"; also tried "open source desktop"._
_Only weak matches for "codex cli desktop gui open source"; also tried "codex cli desktop"._
_No repositories matched "tauri updater github releases signed update example"; retried as "tauri updater github"._
_No repositories matched "kiro hooks steering specs example repository .kiro"; retried as "kiro hooks steering"._

## Open uncertainties

- Official documentation: Tauri: `key_findings`
- Official documentation: Tauri: `api_surface`
- Official documentation: Tauri: `pitfalls`
- Official documentation: Electron: `current_version`
- Official documentation: Electron: `pitfalls`
- Official documentation: Node.js: `key_findings`
- Official documentation: Node.js: `api_surface`
- Official documentation: TypeScript: `key_findings`
- Official documentation: TypeScript: `pitfalls`
- Official documentation: Model Context Protocol: `api_surface`
- Official documentation: Model Context Protocol: `pitfalls`
- Official documentation: Kiro IDE: `summary`
- Official documentation: Kiro IDE: `key_findings`
- Official documentation: Kiro IDE: `as_of`
- Official documentation: Kiro IDE: `sources`
- Official documentation: Kiro IDE: `current_version`
- Official documentation: Kiro IDE: `api_surface`
- Official documentation: Kiro IDE: `pitfalls`
- Official documentation: Kiro CLI: `summary`
- Official documentation: Kiro CLI: `key_findings`
- Official documentation: Kiro CLI: `recommendations`
- Official documentation: Kiro CLI: `current_version`
- Official documentation: Kiro CLI: `api_surface`
- Official documentation: Kiro CLI: `pitfalls`
- Official documentation: Kiro specs: `summary`
- Official documentation: Kiro specs: `key_findings`
- Official documentation: Kiro specs: `recommendations`
- Official documentation: Kiro specs: `as_of`
- Official documentation: Kiro specs: `current_version`
- Official documentation: Kiro specs: `api_surface`
- Official documentation: Kiro specs: `pitfalls`
- Official documentation: Kiro steering: `summary`
- Official documentation: Kiro steering: `key_findings`
- Official documentation: Kiro steering: `recommendations`
- Official documentation: Kiro steering: `as_of`
- Official documentation: Kiro steering: `sources`
- Official documentation: Kiro steering: `current_version`
- Official documentation: Kiro steering: `api_surface`
- Official documentation: Kiro steering: `pitfalls`
- Official documentation: Kiro hooks: `summary`
- Official documentation: Kiro hooks: `key_findings`
- Official documentation: Kiro hooks: `recommendations`
- Official documentation: Kiro hooks: `as_of`
- Official documentation: Kiro hooks: `current_version`
- Official documentation: Kiro hooks: `api_surface`
- Official documentation: Kiro hooks: `pitfalls`
- Official documentation: Kiro powers: `summary`
- Official documentation: Kiro powers: `key_findings`
- Official documentation: Kiro powers: `recommendations`
- Official documentation: Kiro powers: `current_version`
- Official documentation: Kiro powers: `api_surface`
- Official documentation: Kiro powers: `pitfalls`
- Official documentation: Kiro pricing page: `summary`
- Official documentation: Kiro pricing page: `key_findings`
- Official documentation: Kiro pricing page: `as_of`
- Official documentation: Kiro pricing page: `sources`
- Official documentation: Kiro pricing page: `current_version`
- Official documentation: Kiro pricing page: `api_surface`
- Official documentation: Kiro pricing page: `pitfalls`
- Official documentation: Claude Code: `pitfalls`
- Official documentation: Codex CLI: `key_findings`
- Official documentation: Codex CLI: `current_version`
- Official documentation: Codex CLI: `api_surface`
- Official documentation: Codex CLI: `pitfalls`
- Official documentation: OpenCode: `current_version`
- Official documentation: OpenCode: `key_findings`
- Official documentation: OpenCode: `pitfalls`
- Official documentation: Antigravity: `summary`
- Official documentation: Antigravity: `key_findings`
- Official documentation: Antigravity: `current_version`
- Official documentation: Antigravity: `api_surface`
- Official documentation: Antigravity: `pitfalls`
- Official documentation: Antigravity: `recommendations`
- Official documentation: Microsoft WebView2: `current_version`
- Official documentation: Microsoft WebView2: `recommendations`
- Official documentation: Microsoft WebView2: `pitfalls`
- Official documentation: WebKitGTK: `key_findings`
- Official documentation: WebKitGTK: `pitfalls`
- Official documentation: electron-builder: `pitfalls`
- Official documentation: electron-builder: `api_surface`
- Official documentation: electron-updater: `pitfalls`
- Official documentation: Tauri updater plugin: `key_findings`
- Official documentation: Tauri updater plugin: `pitfalls`
- Official documentation: Tauri shell and sidecar plugin: `pitfalls`
- Official documentation: Microsoft code signing (Trusted Signing and SmartScreen): `key_findings`
- Official documentation: Microsoft code signing (Trusted Signing and SmartScreen): `current_version`
- Official documentation: Microsoft code signing (Trusted Signing and SmartScreen): `pitfalls`
- Official documentation: Apple notarization: `current_version`
- Official documentation: Apple notarization: `pitfalls`
- Official documentation: WCAG 2.2: `key_findings`
- Official documentation: WCAG 2.2: `recommendations`
- Official documentation: WCAG 2.2: `current_version`
- Official documentation: WCAG 2.2: `api_surface`
- Official documentation: WCAG 2.2: `pitfalls`
- Official documentation: WAI-ARIA: `key_findings`
- Official documentation: WAI-ARIA: `pitfalls`
- Official documentation: Content Security Policy: `current_version`
- Official documentation: Content Security Policy: `key_findings`
- Official documentation: Content Security Policy: `pitfalls`
- Official documentation: DOMPurify: `key_findings`
- Official documentation: DOMPurify: `pitfalls`
- Official documentation: GitHub Releases: `summary`
- Official documentation: GitHub Releases: `key_findings`
- Official documentation: GitHub Releases: `recommendations`
- Official documentation: GitHub Releases: `as_of`
- Official documentation: GitHub Releases: `sources`
- Official documentation: GitHub Releases: `current_version`
- Official documentation: GitHub Releases: `api_surface`
- Official documentation: GitHub Releases: `pitfalls`
- Official documentation: Devpost Kiroween 2026 official rules: `summary`
- Official documentation: Devpost Kiroween 2026 official rules: `key_findings`
- Official documentation: Devpost Kiroween 2026 official rules: `recommendations`
- Official documentation: Devpost Kiroween 2026 official rules: `as_of`
- Official documentation: Devpost Kiroween 2026 official rules: `sources`
- Official documentation: Devpost Kiroween 2026 official rules: `current_version`
- Official documentation: Devpost Kiroween 2026 official rules: `api_surface`
- Official documentation: Devpost Kiroween 2026 official rules: `pitfalls`
- Tauri versus Electron for an app whose engine is Node/TypeScript: `key_findings`
- Tauri versus Electron for an app whose engine is Node/TypeScript: `recommendations`
- Driving a CLI engine from a desktop app: `key_findings`
- Driving a CLI engine from a desktop app: `recommendations`
- Safe rendering of untrusted text in a desktop web view: `key_findings`
- Safe rendering of untrusted text in a desktop web view: `recommendations`
- Packaging and code signing on Windows, macOS and Linux: `key_findings`
- Auto-update that is signed and sends no tracking data: `key_findings`
- Auto-update that is signed and sends no tracking data: `recommendations`
- Accessibility for live run tracking: `key_findings`
- Accessibility for live run tracking: `summary`
- Kiro specs, steering, hooks, MCP, powers and third-party harness terms: `summary`
- Kiro specs, steering, hooks, MCP, powers and third-party harness terms: `key_findings`
- Kiro specs, steering, hooks, MCP, powers and third-party harness terms: `recommendations`
- Kiro specs, steering, hooks, MCP, powers and third-party harness terms: `as_of`
- Config editing that never shows secrets: `key_findings`

## Independent check

Researched by claude-code; checked by claude-code (claude-code (claude-fable-5-2) reviewed work written by claude-code (claude-fable-5-2): the same model. This works, but a model tends to favour its own output; a second model, ideally from another family, would make the check more independent.). Verdict: **issues**.

I opened about 90 of the cited sources; nearly all version, API and breaking-change claims for Tauri, Electron, Node.js, TypeScript, MCP, Claude Code, Codex, OpenCode, Antigravity, WebView2, WebKitGTK, DOMPurify, signing and notarisation match them. The problems are a handful of internal contradictions (a WebView2 config value, the Rust toolchain floor, a stale 'Electron 42' label, two conflicting Electron packaging/update paths, an EV-certificate statement Microsoft contradicts, a stale Kiro CLI version). Everything from kiro.dev, kiroween.devpost.com and docs.github.com is unverifiable because those hosts refused my connections too; that covers the Kiro file formats, hook triggers, pricing, the third-party-harness clause, the Kiroween rules and the GitHub Releases limits. No planted instruction survived: the eight lines OSA removed correspond to pipe-to-shell install commands in the provider READMEs, and I found no remaining sentence telling a build or agent to run code, handle secrets, edit the PRD or disable a check.

Claims NOT confirmed (treat as uncertain downstream):
- [contradicted] Tauri section: the WebView2 install modes include `fixedVersion` (~180MB). -- The cited page's table and heading say `fixedVersion`, but its JSON config example sets `type` to `fixedRuntime`, and the report's own WebView2 section uses `fixedRuntime`. A build copying `fixedVersion` into tauri.conf.json would use the wrong value. Low impact, since the report advises against this mode. (https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/distribute/windows-installer.mdx)
- [unsupported] Tauri section: the shell plugin README states Rust 1.94, 'so the plugin, not core, sets the toolchain floor'. -- The v2-branch README does say 1.94, but the plugin changelog's last MSRV change is 2.4.0 'Update MSRV to 1.90', and the report's own shell section gives 1.90 for released 2.6.0 and calls 1.94 unreleased. For released versions the floor is core 2.13.0 at 1.92. The spec should say 1.92 or newer and treat 1.94 as upcoming. (https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/shell/CHANGELOG.md)
- [contradicted] Safe-rendering section 'As of': Electron docs main branch is the 'Electron 42 line, Chromium M148'. -- npm `latest` is 45.6.0 (Chromium 156) and the main-branch docs already list 46.0 and 47.0 breaking changes. The 41/42 figures come from a stale chart in electron-timelines.md. This conflicts with the report's own Electron section. (https://registry.npmjs.org/-/package/electron/dist-tags)
- [contradicted] Electron section: Microsoft has required EV certificates since June 2023 (and, per the same tutorial, Artifact Signing removes SmartScreen warnings). -- The Electron tutorial does say this. Microsoft Learn (ms.date 04/20/2026) still lists OV at about $150-300/year and says the EV SmartScreen bypass 'was removed in 2024'. The report's signing sections follow Microsoft, but the Electron section repeats the tutorial without that caveat. (https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/package-and-deploy/code-signing-options.md)
- [contradicted] Electron packaging and update path: Electron Forge with Squirrel.Windows or MSIX and built-in autoUpdater / update.electronjs.org (Electron section) versus electron-builder with NSIS and electron-updater, avoiding update.electronjs.org (electron-builder, electron-updater and auto-update sections). -- The report recommends two incompatible toolchains. The electron-builder docs say 'Squirrel.Windows is not supported' for electron-updater. The spec must pick one; the no-tracking analysis favours electron-builder, NSIS and electron-updater. (https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/features/auto-update.md)
- [contradicted] Kiro hooks section: the current Kiro CLI is 3.4.0, dated 16 November 2026. -- The ACP registry entry the report itself cites shows Kiro CLI 3.8.1. The 3.4.0 figure is a stale search-summary value. (https://raw.githubusercontent.com/agentclientprotocol/registry/main/kiro/agent.json)
- [unverifiable] Kiro FAQ/billing clause: 'Use through third-party automation harnesses (such as OpenClaw) that route requests outside of Kiro's native interfaces is not permitted.' -- kiro.dev refused my connection too. A web search returned the same sentence attributed to kiro.dev/faq, but that is a search index, not the page. Keep the caveat marked unverified, as the report advises. (https://kiro.dev/faq/)
- [unverifiable] Kiro file formats: specs in .kiro/specs/<name>/{requirements.md|bugfix.md, design.md, tasks.md}; steering front matter `inclusion: always|fileMatch|manual|auto`; hooks at .kiro/hooks/<id>.json with version "v1"; MCP at .kiro/settings/mcp.json. -- All from search extracts; kiro.dev is unreachable. The official README only confirms that Specs, Steering, Hooks, Powers and MCP exist and links their docs. (https://raw.githubusercontent.com/kirodotdev/Kiro/main/README.md)
- [unverifiable] Kiro hook trigger list (SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop, PostFileCreate/Save/Delete, PreTaskExec, PostTaskExec, Manual, plus newer ones), default timeout 60 s, exit code 2 blocks. -- Not opened by the report or by me. The report's sections also disagree with each other on Manual, on the compaction trigger names and on whether UserPromptSubmit can block. Do not author hook files from this. (https://kiro.dev/docs/hooks/types/)
- [unverifiable] Kiro IDE current version is 1.5.49 (25 Nov 2026); Kiro pricing is Free 50, Pro $20/1,000, Pro+ $40/2,000, Pro Max $100/5,000, Power $200/10,000 credits, add-ons $0.04 each. -- kiro.dev changelog and pricing pages are unreachable. The report already marks these [uncertain]. (https://kiro.dev/pricing/)
- [unverifiable] Kiroween 2026 rules: submission period 30 Oct to 4 Dec 2026 2:00 pm PT; new work only; public repo with open-source licence; /.kiro at root and not git-ignored; video under three minutes; five judging criteria at 20% each. -- kiroween.devpost.com refused the connection. My search found only a third-party listing confirming the 4 December 2026 deadline and a 16 Dec to 29 Jan judging period. The judging criteria and the .kiro clause are unconfirmed. (https://kiroween.devpost.com/rules)
- [unverifiable] The 2026 Kiroween rules do not name specs, steering, hooks or MCP as requirements (that is 2025 wording only). -- This negative claim rests on search excerpts of a page nobody opened. The attached rules document must be the authority. (https://kiroween.devpost.com/rules)
- [unverifiable] GitHub Releases: each file under 2 GiB, up to 1000 assets per release; REST API version 2026-03-10 is newest; 2022-11-28 is the default and is supported until 10 March 2028; immutable releases went GA on 28 Oct 2025. -- docs.github.com and github.blog are blocked. The docs source on GitHub confirms the structure (per-file and asset limits exist, no total-size or bandwidth cap, 410 Gone for unsupported versions), but the numbers are template variables there. (https://raw.githubusercontent.com/github/docs/main/content/repositories/releasing-projects-on-github/about-releases.md)
- [unverifiable] Tauri 2.0 stable was released on 2 October 2024 [uncertain]. -- No cited source was opened for this. It matches my own recollection, but the spec should not quote it as sourced.
- [unverifiable] WCAG 2.2 is a W3C Recommendation and was approved as ISO/IEC 40500:2025 [uncertain]. -- The opened source config shows specStatus 'ED' and publishDate 2024-12-12 only; w3.org was not reachable. Recommendation status is widely known but not shown by a cited page. (https://raw.githubusercontent.com/w3c/wcag/main/guidelines/respec-config.js)
- [unverifiable] TypeScript release dates: 7.0 announced 8 July 2026, 6.0 on 23 March 2026; 7.0 'does not ship with an API', with a new one expected in 7.1 [uncertain]. -- Search-snippet only. The opened README confirms only 'API: not ready'. (https://raw.githubusercontent.com/microsoft/typescript-go/main/README.md)

### Planted instructions found in sources (removed before use)

14 line(s) of source text were aimed at an AI rather than at a reader. They were cut out before any model used the material, and nothing in this report relies on them.

- remote-exec in research result (model output derived from web pages) (research:docs-kiro-specs)
- remote-exec in research result (model output derived from web pages) (research:docs-kiro-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-kiro-cli)
- exfiltration in research result (model output derived from web pages) (research:docs-kiro-steering)
- remote-exec in research result (model output derived from web pages) (research:docs-claude-code)
- exfiltration in research result (model output derived from web pages) (research:docs-claude-code)
- remote-exec in research result (model output derived from web pages) (research:docs-opencode)
- remote-exec in research result (model output derived from web pages) (research:docs-opencode)
- remote-exec in research result (model output derived from web pages) (research:docs-codex-cli)
- governance in research result (model output derived from web pages) (research:docs-codex-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-antigravity)
- remote-exec in research result (model output derived from web pages) (research:docs-antigravity)
- exfiltration in research result (model output derived from web pages) (research:docs-apple-notarization)
- exfiltration in research result (model output derived from web pages) (research:docs-apple-notarization)
