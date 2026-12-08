# Research report -- Matching OSA's phase-spec part shape and `Files:` declarations to the builder turns the build runs, without changing its safety guarantees

Generated 2026-12-03T12:51:13.445Z by OSA. Researched by claude-code using its built-in web search. Time range: last 2 years.
Values marked [uncertain] could not be verified from a source the agent opened; they are repeated under *Open uncertainties*.

## Findings

### Official documentation: Node.js
*Find the OFFICIAL documentation for "Node.js": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The official Node.js docs (nodejs.org, version 26.14.0 as of late Nov 2026) list v26.14.0 'Lithium' as the latest LTS. v24 'Krypton' and v22 'Jod' are also LTS lines, and v27 is in alpha. This build stays on the repo's Node >= 22 floor and only needs the built-in node:test runner (`node --test`, describe/it/test, mock.fn, t.mock, mock.timers) and assert. If the repo runs its .ts tests through Node's built-in type stripping, that only works without a flag from v22.18.0 / v23.6.0, needs erasable-only syntax, `import type` and explicit `.ts` import extensions, and does not type-check. That is why the separate `npx tsc -p evals/sw5/tsconfig.json` gate is still needed.

**Key findings**
- Release table on nodejs.org/en/about/previous-releases (last updated Nov 30, 2026): v26 Lithium is LTS, latest v26.14.0, first released May 05, 2026. v24 Krypton is LTS at v24.23.0. v22 Jod is LTS at v22.23.5. v27 is Alpha (v27.0.0-alpha.0.2.0). v20 no longer appears in the table.
- The page says: 'Production applications should only use Active LTS or Maintenance LTS releases.' It does not say which LTS line is Active and which is Maintenance.
- node:test docs (v26.14.0): `node --test` with no arguments runs files matching **/*.test.{cjs,mjs,js}, **/*-test.*, **/*_test.*, **/test-*.*, **/test.* and **/test/**/*. Unless --no-strip-types is passed, it also matches .ts/.mts/.cts variants.
- node:test default isolation is 'process': each matching test file runs in its own child process. --test-concurrency limits how many of those child processes run at once. run()'s concurrency option defaults to false (one file at a time) and its timeout defaults to Infinity.
- Signatures: test/it([name][, options][, fn]), suite/describe([name][, options][, fn]), before/after/beforeEach/afterEach([fn][, options]). A test fails if its function both takes a done callback and returns a Promise.
- Mocks: mock.fn([original[, implementation]][, options]) records calls, readable through fn.mock.callCount() and fn.mock.calls. Mocks made through t.mock are restored automatically when the test ends. mock.timers has enable({apis:[...]}), tick(ms), runAll(), setTime(ms) and reset().
- Test runner history: stable since v20.0.0. Non-TTY default reporter changed from tap to spec in v23.0.0. Global setup/teardown added in v24.0.0. Randomized order (--test-randomize, --test-random-seed) added in v26.1.0. Watch mode stable and forbidOnly added in v26.14.0.
- Type stripping history: added in v22.6.0, on by default in v22.18.0 / v23.6.0, experimental warning removed in v22.18.0 / v24.3.0, stable in v24.12.0 / v25.2.0. The --experimental-transform-types flag was removed in v26.0.0.
- Type stripping limits: no enums, namespaces with runtime code, parameter properties, import aliases or decorators (these raise ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX or a parse error). Type-only imports need `import type`. File extensions are required. tsconfig.json is ignored, so no paths aliases. No type checking is done. Files under node_modules are not stripped.

**Recommendations**
- Keep the floor at Node >= 22 as the repo already does. Run CI or local checks on a current LTS (v24 or v26). If the tests rely on built-in type stripping, note that v22 releases before 22.18.0 need a flag for .ts tests.
- Write the new tests with node:test describe/it plus assert, following repo conventions. Use t.mock.fn for fake-provider spies so they are restored automatically. Use mock.fn().mock.callCount() to assert exactly 2 builder turns and 1 review.
- To show that the two builder turns overlap (AC 9), record start and end timestamps inside the fake providers and assert the intervals intersect. Do not rely on test-runner concurrency. If you use mock.timers, call the global setTimeout: destructured imports from 'node:timers' are not mocked.
- Pass explicit file paths or globs to `node --test`, for example evals/sw5/*.test.ts and the named src tests. With no arguments it auto-discovers *.test.ts and test/** files, and may pick up unintended suites.
- Keep `npx tsc -p evals/sw5/tsconfig.json` and the repo typecheck as separate gates, because type stripping does no type checking. Avoid enums, parameter properties and namespaces with runtime code in new code, and use `import type` for type-only imports.
- Do not assume module-level state is shared between test files: each file runs in its own process under the default isolation. Do not use --experimental-transform-types, which was removed in v26.0.0.
- To keep the 'run the full test suite at most once per phase' rule, run only the named test files during iteration.

**current version:** v26.14.0 (latest LTS, 'Lithium'). Other LTS lines: v24.23.0 'Krypton' and v22.23.5 'Jod'. v27.0.0-alpha.0.2.0 is in alpha.

**api surface**
- node --test <explicit files/globs> (for example evals/sw5/*.test.ts, src/cli/run.test.ts, src/memory/global/import-graph.test.ts)
- --test-concurrency, and the --test-isolation default of 'process'
- import { describe, it, test, before, after, beforeEach, afterEach, mock } from 'node:test'
- mock.fn([original[, implementation]][, options]); fn.mock.callCount(); fn.mock.calls
- t.mock.fn / t.mock.method (restored automatically when the test ends)
- mock.timers.enable({ apis: ['setTimeout', 'Date'] }), tick(ms), runAll(), setTime(ms), reset()
- node:assert (strictEqual, deepStrictEqual and similar) for assertions
- Built-in TypeScript type stripping, on by default from v22.18.0 / v23.6.0 (requires `import type` and explicit .ts extensions)

**pitfalls**
- Type stripping is only on by default from v22.18.0 (v22 line) / v23.6.0. Earlier v22.x releases need --experimental-strip-types, so a '>= 22' floor does not guarantee .ts tests run without a flag.
- Type stripping does no type checking and ignores tsconfig.json (paths aliases fail). Enums, namespaces with runtime code, parameter properties, import aliases and decorators throw errors.
- A value-style import of a type-only export fails at runtime. Use `import type`, or `{ type X }`, and enforce it with verbatimModuleSyntax.
- --experimental-transform-types was removed in v26.0.0.
- `node --test` with no arguments also discovers .ts/.mts/.cts files (unless --no-strip-types) plus anything under test/ directories, so it may run more suites than intended.
- Default process isolation means module-level state and mocks are not shared across test files.
- mock.timers does not affect timer functions destructured from 'node:timers'.
- A test whose function both takes a done callback and returns a Promise fails.
- The default reporter on non-TTY stdout changed from tap to spec in v23.0.0. Output parsers that expect TAP will break.
- v26.1.0 added randomized test order (opt-in, --test-randomize). Tests that depend on order should not assume it stays fixed if that flag is turned on.

*As of: Node.js v26.14.0 docs; release table last updated Nov 30, 2026 (checked 2026-12-03)*

**Sources**
- [Node.js — Previous Releases](https://nodejs.org/en/about/previous-releases) (official-docs) -- "v26 | Lithium | May 05, 2026 | Nov 30, 2026 | LTS ... v22 | Jod | Apr 24, 2024 | Nov 11, 2026 | LTS"
- [Node.js v26.14.0 Documentation — Test runner (node:test)](https://nodejs.org/api/test.html) (official-docs) -- "When process-level test isolation is enabled, each matching test file is executed in a separate child process."
- [Node.js v26.14.0 Documentation — Modules: TypeScript](https://nodejs.org/api/typescript.html) (official-docs) -- "Since Node.js is only removing inline types, any TypeScript features that involve replacing TypeScript syntax with new JavaScript syntax will error."


### Official documentation: Node.js test runner
*Find the OFFICIAL documentation for "Node.js test runner": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The official Node.js test runner is the built-in `node:test` module, run with the `node --test` CLI. Nothing needs installing. It has been Stability 2 (Stable) since Node v20.0.0, and the current docs are for Node v26.14.0 (LTS), dated Nov 2026. This build needs `test`/`describe`/`it`, `t.mock.fn`/`t.mock.method`, `mock.timers`, `node:assert`, awaited subtests, and `--test-name-pattern` to run only the named tests. The changes that matter most are in TypeScript support. Running `.ts` test files without a loader depends on built-in type stripping, which is on by default only from v22.18.0 and v23.6.0. Under it, enums, namespaces with runtime code and parameter properties fail. The `--experimental-transform-types` flag was removed in v26.0.0.

**Key findings**
- The node:test docs page is labelled Node.js v26.14.0. node:test was added in v18.0.0 and became Stable in v20.0.0.
- The supported lines are v26 'Lithium' LTS (v26.14.0, updated Nov 30 2026), v24 'Krypton' LTS (v24.23.0) and v22 'Jod' LTS (v22.23.5). v20 reached end of life on Mar 24 2026, and v23 and v25 are also EOL.
- With no file arguments, `node --test` matches files like `**/*.test.{cjs,mjs,js}`, `**/*-test.*`, `**/*_test.*`, `**/test-*.*`, `**/test.*` and `**/test/**/*.*`. Unless `--no-strip-types` is passed, it also matches the `.ts`/`.mts`/`.cts` versions. Glob patterns should be quoted so the shell does not expand them.
- Each test file runs in its own child process by default (process isolation). The `isolation` option arrived in v22.8.0, and `isolation: 'none'` makes files share global state. `--test-concurrency` / `run({concurrency})` controls how many files run at once. The test-level `concurrency` option defaults to false.
- The per-test `timeout` defaults to Infinity. The docs warn that a timeout is not a reliable way to cancel a test that blocks the event loop.
- Subtests must be awaited (`await t.test(...)`). If they are not, the parent can finish first, and any subtests still running are cancelled and counted as failures.
- `t.mock.fn()` exposes `.mock.callCount()` and `.mock.calls[i].arguments`. `t.mock.method(obj, name)` is restored automatically when the test ends.
- `mock.timers.enable({ apis, now })` mocks `['setInterval','setTimeout','setImmediate','Date']` by default and has `tick(ms)`, `runAll()`, `setTime(ms)` and `reset()`. It has been stable since v23.1.0. Timers imported by destructuring (e.g. `import { setTimeout } from 'node:timers'`) are not mocked.
- In v23.0.0 the default reporter when output is not a terminal changed from tap to spec. Snapshot testing was added in v22.3.0 and stopped being experimental in v23.4.0. `run({globPatterns})` was added in v22.6.0.
- TypeScript type stripping was added in v22.6.0 behind a flag, turned on by default in v23.6.0 and v22.18.0, and marked stable in v25.2.0 and v24.12.0. `--experimental-transform-types` was removed in v26.0.0.
- Type-stripping limits: enum, namespace with runtime code, parameter properties and import aliases throw ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX. tsconfig.json is ignored, so `paths` do not work. Type-only imports need the `type` keyword. Relative imports must include the file extension. `.tsx` is not supported.
- `node --test` exits with code 1 if any test fails. `--test-name-pattern` and `--test-skip-pattern` filter tests by regular expression inside files that have already been selected; they do not change which files run.

**Recommendations**
- Keep the repo's existing `node --test` setup. Do not add Jest, Vitest or another runner: the constraints require reusing repo conventions and `node --test`.
- To run the named tests (e.g. spec.test.ts, prompt.test.ts, src/cli/run.test.ts, import-graph.test.ts), pass the file paths to `node --test` and add `--test-name-pattern` when you need specific tests. This also keeps within the limit of one full-suite run per phase.
- For criterion 9 (two builder turns that overlap in time), use fake providers that record start and end timestamps, or use deferred promises you resolve yourself, and assert that the intervals overlap. Do not rely on `mock.timers`. It cannot see destructured timer imports, and with real async work it can make overlap tests unreliable.
- Await every `t.test(...)` subtest, and await or settle every fake-provider promise before the test returns. Otherwise subtests get cancelled and the run fails in confusing ways.
- For test-local spies, use `t.mock.fn` / `t.mock.method`, which are restored automatically, so tests running in parallel do not leak state. Avoid global `mock` unless you call `mock.restoreAll()`.
- In `.ts` test files, avoid enums, runtime namespaces and parameter properties. Use `import type` for type-only imports. If the repo runs `.ts` tests through built-in type stripping, use explicit `.ts` extensions in imports. Keep `npx tsc -p evals/sw5/tsconfig.json` as the type gate, because node strips types without checking them.
- Do not depend on `--experimental-transform-types`; it no longer exists on Node 26. If the repo still uses a loader such as tsx, keep using it rather than switching mid-branch.
- Do not depend on `isolation: 'none'` or the order of tests across files. Golden re-recording (criteria 10–11) should be deterministic, not depend on the order tests run in, and should not be run together with `--test-randomize` (v26.1.0+).

**current version:** node:test ships inside Node.js. The latest LTS is v26.14.0; v24.23.0 and v22.23.5 are also LTS. The runner has been Stable since v20.0.0. Whether v22 is still in active or maintenance LTS, and the exact end-of-life date the releases page means by Nov 11 2026, are not clear [uncertain].

**api surface**
- CLI: `node --test [files/globs]`. Exit code is 1 if any test fails.
- CLI flags: `--test-name-pattern`, `--test-skip-pattern`, `--test-concurrency`, `--test-reporter`, `--test-only`, `--test-update-snapshots`, `--no-strip-types`
- import { test, describe, it, before, after, beforeEach, afterEach, mock } from 'node:test'
- test(name, [options{timeout, concurrency, skip, todo, only, plan, signal}], fn(t)). Subtests: await t.test(name, fn)
- t.mock.fn(impl) -> .mock.callCount(), .mock.calls[i].arguments; t.mock.method(obj, 'name'); mock.restoreAll()
- t.mock.timers.enable({ apis, now }), tick(ms), runAll(), setTime(ms), reset()
- t.plan(n), t.skip(), t.todo(), t.after(fn)
- import assert from 'node:assert' (strictEqual, deepStrictEqual, rejects, throws, ok)
- run({ files, globPatterns, concurrency, isolation, timeout }) from 'node:test' (programmatic; isolation added v22.8.0)

**pitfalls**
- Subtests that are not awaited are cancelled when the parent finishes and are reported as failures.
- `t.skip()` / `t.todo()` do not stop the test; add `return` after them. `todo` tests still run, and their failures are hidden.
- `only` does nothing without `--test-only` (or with isolation disabled).
- The default `timeout` is Infinity, and a timeout cannot cancel a test that blocks the event loop, so a hung fake provider can hang the run.
- Timer mocking does not cover destructured timer imports. Mocked Date and timers share one clock, and `setTime()` does not fire timers that are already due.
- In v23.0.0 the default reporter when output is not a terminal changed from tap to spec, which can break CI scripts that parse TAP.
- Type stripping is on by default only from v22.18.0 and v23.6.0, so earlier 22.x releases cannot run `.ts` tests without a flag or loader. Enums, runtime namespaces, parameter properties and import aliases throw ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX. tsconfig `paths` are ignored. Imports need explicit extensions and `import type`.
- `--experimental-transform-types` was removed in v26.0.0.
- `--test-randomize` (v26.1.0+) shuffles sibling tests and is not supported with `--watch`. Tests that depend on order break under it.
- `--test-name-pattern` filters tests only inside files that are already selected; it does not narrow which files run.
- With `isolation: 'none'`, test files share global state, so module-level singletons in fake providers can leak from one test file into another.

*As of: Node.js v26.14.0 docs (nodejs.org, Nov 30 2026). Release-line data from the Node.js previous-releases page, opened 2026-12-03.*

**Sources**
- [Test runner | Node.js v26.14.0 Documentation](https://nodejs.org/api/test.html) (official-docs) -- "Stability: 2 - Stable ... Unless --no-strip-types is passed, TypeScript equivalents (.cts, .mts, .ts) are matched too."
- [Modules: TypeScript | Node.js v26.14.0 Documentation](https://nodejs.org/api/typescript.html) (official-docs) -- "v23.6.0, v22.18.0: Enabled by default ... v26.0.0: Removed --experimental-transform-types flag."
- [Node.js Releases (previous releases)](https://nodejs.org/en/about/previous-releases) (official-docs) -- "v26 Lithium LTS v26.14.0; v24 Krypton LTS v24.23.0; v22 Jod LTS v22.23.5"


### Official documentation: TypeScript
*Find the OFFICIAL documentation for "TypeScript": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

TypeScript's official download page says the current release is 7.0. The 7.0 announcement is dated July 8, 2026. TypeScript 7 is the native Go port of the compiler and ships no programmatic compiler API. TypeScript 6.0 (March 23, 2026) was the last compiler built in JavaScript; it changed several defaults and deprecated options that 7.0 then turns into hard errors. This build only needs the repo's existing pinned devDependency, run as `npx tsc -p <tsconfig>` (and with --noEmit for typecheck), so it should not upgrade TypeScript on this branch. If the repo is still on 5.x, a later bump to 6 or 7 would change defaults (strict, module, types, rootDir), and 7.0 would also remove the programmatic API that any tooling importing 'typescript' depends on.

**Key findings**
- The official download page says 'This will install the latest version (currently 7.0)'. The exact current 7.0.x patch is [uncertain]: a search snippet mentioned 7.0.2, but I did not open that page.
- TypeScript 7.0 was announced July 8, 2026, as 'a 10x faster native port of TypeScript', with typical full-build speedups of 8x to 12x.
- TypeScript 6.0 was announced March 23, 2026, as the last release built on the JavaScript compiler.
- Install it per project with `npm install typescript --save-dev` (or `npm install -D typescript`) and run it with `npx tsc`. The download page recommends a project-wide install for reproducible builds.
- TypeScript 7.0 'does not ship with an API'. A new, different API is expected in 7.1. The package @typescript/typescript6 re-exports the 6.0 API and provides a `tsc6` binary so 6.0 can run alongside 7.
- Defaults changed in 6.0 and kept in 7.0: strict is true, module is esnext, target is the current-year ES version (es2025 in 6.0), types is [], and rootDir is the directory that contains tsconfig.json.
- Deprecated in 6.0 and removed or a hard error in 7.0: target es5, downlevelIteration, moduleResolution node/node10 and classic, baseUrl as a lookup root, module amd/umd/systemjs/none, esModuleInterop or allowSyntheticDefaultImports set to false, and alwaysStrict set to false.
- In 6.0 the deprecations can be silenced with "ignoreDeprecations": "6.0". The 6.0 post says these options will be removed entirely in 7.0.
- In 7.0, stableTypeOrdering is always on, and template literal inference preserves Unicode code points.

**Recommendations**
- Keep the TypeScript version already pinned in package.json on feat/swarm-speed-fixes. Do not upgrade TypeScript as part of this build, because it would add unrelated diffs and risk the typecheck and evals tsc acceptance gates (AC 12 and 18).
- Run the gates exactly as the repo does: `npx tsc -p evals/sw5/tsconfig.json` for AC 12, plus the repo's existing typecheck script. Use the local devDependency through npx, not a global tsc.
- If the boundary scan or import-graph.test.ts uses the programmatic `typescript` API (for example ts.createSourceFile), it would break on TypeScript 7.0 because 7.0 ships no API. Keep those tests on the pinned version, or on @typescript/typescript6 if TypeScript is ever upgraded. Otherwise parse imports without the compiler API.
- Write new test and prompt code so it compiles under strict mode. Use explicit types for the new spec-parsing helpers (the `Files:` line parser and the overlap check), and avoid relying on any implicit any.
- If evals/sw5/tsconfig.json omits `types`, `rootDir` or `strict`, its behaviour depends on the TypeScript major version. Leave it alone unless the pinned version requires a change; on 6.0 or later, list "node" in types for node:test globals and imports.
- Do not add the deprecated options (baseUrl, moduleResolution node10, target es5) to any new tsconfig. Use moduleResolution nodenext or bundler, matching the repo's existing config.

**current version:** 7.0 (the official download page says 'currently 7.0', released 2026-07-08); exact patch [uncertain], possibly 7.0.2

**api surface**
- npx tsc -p evals/sw5/tsconfig.json (AC 12: the compile check must exit 0)
- npx tsc --noEmit / the repo's existing typecheck script (AC 18)
- tsconfig compilerOptions already in the repo: strict, module/moduleResolution (nodenext), target, types, rootDir, noEmit
- the typescript package as a pinned devDependency (npm install -D typescript)
- the programmatic typescript compiler API, only if the existing boundary scan or import-graph test already uses it (not available in 7.0; available through @typescript/typescript6)

**pitfalls**
- TypeScript 7.0 ships no compiler API, so tools that import 'typescript' programmatically break unless they use @typescript/typescript6.
- In 6.0 and 7.0, types defaults to [], so @types/node globals are no longer included automatically and node:test or Node globals can fail to resolve unless types lists "node".
- In 6.0 and 7.0, rootDir defaults to the directory containing tsconfig.json, which can change the output layout for nested source directories.
- strict defaults to true in 6.0 and 7.0, so configs that relied on the old non-strict default will show new errors.
- Hard errors in 7.0: moduleResolution node10 or classic, baseUrl, target es5, module amd/umd/systemjs/none, esModuleInterop false, and alwaysStrict false.
- ignoreDeprecations "6.0" only works in 6.x. Those options are removed entirely in 7.0.
- The version marker changed: the @typescript/native-preview nightlies are replaced by typescript@next.

*As of: 2026-12-03 (TypeScript 7.0, released 2026-07-08; 6.0, released 2026-03-23)*

**Sources**
- [TypeScript: How to set up TypeScript (Download)](https://www.typescriptlang.org/download/) (official-docs) -- "This will install the latest version (currently 7.0)."
- [Announcing TypeScript 7.0 (TypeScript DevBlog)](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) (official-docs) -- "TypeScript 7.0 does not ship with an API ... a 10x faster native port of TypeScript"
- [Announcing TypeScript 6.0 (TypeScript DevBlog)](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/) (official-docs) -- "strict is now true by default ... the default types value will be [] (an empty array)"


### Node.js test runner behaviour
*How do node --test file selection, concurrency and filtering work on Node 22+ for running only the relevant tests, including on Windows?*

On Node 22+, `node --test` takes positional glob patterns, supported since v21.0.0, or explicit file paths. With no arguments it runs a default set of patterns (`**/*.test.{cjs,mjs,js}` and similar), and from v22.18.0, with type stripping on by default, the matching `.ts`/`.mts`/`.cts` forms too. By default each file runs in its own child process, with up to `os.availableParallelism() - 1` files at a time (`--test-concurrency`). `--test-name-pattern` and `--test-skip-pattern` (the latter added in v22.1.0) filter tests by name using regular expressions, but they do not change which files are loaded. To run only the relevant tests on Windows for this build, pass explicit file paths with forward slashes (or double-quoted globs), add `--test-name-pattern` for the named `src/cli/run.test.ts` cases, and avoid bare directory arguments: from v21 these were treated as literal paths and failed with MODULE_NOT_FOUND, a bug fixed upstream only in August 2026.

**Key findings**
- `--test` was added in v18.1.0/v16.17.0, and the test runner became stable in v20.0.0. It cannot be combined with `--watch-path`, `--check`, `--eval`, `--interactive` or the inspector (Node v22.x CLI docs).
- Default file patterns with no arguments: `**/*.test.{cjs,mjs,js}`, `**/*-test.*`, `**/*_test.*`, `**/test-*.*`, `**/test.*` and `**/test/**/*.*`. Unless `--no-experimental-strip-types` is passed, the same patterns also match `{cts,mts,ts}` (Node v22.x test docs).
- Type stripping is enabled by default and no longer warns from v22.18.0. It ignores tsconfig.json, requires explicit `.ts` extensions in imports, rejects enums, runtime namespaces and parameter properties unless `--experimental-transform-types` is set, does not strip files under node_modules, and performs no type checking (Node v22.x TypeScript docs).
- Positional glob arguments arrived in v21.0.0 as a semver-major change (PR #47653). Node 20 has no glob support. Globs follow glob(7) and should be in double quotes so the shell does not expand them.
- npm runs scripts without a shell, so an unquoted or single-quoted glob reaches Node literally. On Windows (cmd.exe) single quotes are passed through, and this has led to 'no files found' or zero tests running with exit 0 (nodejs/node#50658 and downstream reports).
- Directory arguments (`node --test tests`, `tests/`, `tests\`) fail with MODULE_NOT_FOUND on Node 21 to 24 on Windows, Linux and macOS, because the internal glob returns the directory itself as a file to run. This is nodejs/node#64555, reported on v22.18.0 and closed on 2026-08-21 by commit 'test_runner: restore directory search for --test'. Which 22.x/24.x releases include the fix is [uncertain].
- `--test-concurrency` (added in v21.0.0/v20.10.0/v18.19.0) sets the maximum number of test files run at once, defaulting to `os.availableParallelism() - 1`. It is ignored, and concurrency is 1, when `--experimental-test-isolation=none`.
- `--experimental-test-isolation=process|none` was added in v22.8.0 at stability 1.0. 'process', the default, gives one child process per file. With 'none', all files are imported into the runner process, top-level tests run one at a time, and global state can leak between files.
- With process isolation, all tests inside one file run on a single thread whatever the `test()` concurrency option says. `test()`/subtest concurrency defaults to false or null (inherited), so tests within a file run one after another unless you opt in.
- `--test-name-pattern` (v18.11.0) and `--test-skip-pattern` (v22.1.0) are JS regular expressions and accept `/re/flags` literals. They can be repeated, and a test must satisfy both when both are given. If a parent suite does not match, its subtests are skipped even if they match. 'Test name patterns do not change the set of files that the test runner executes.'
- `--test-only` runs only top-level tests that have `only` set, and every ancestor of a nested test must also be marked `only`. The flag is not needed when isolation is 'none'.
- Other relevant flags: `--test-timeout` (v21.2.0/v20.11.0, default Infinity), `--test-force-exit` (v22.0.0, exits once the known tests finish even with open handles), `--test-shard=<i>/<n>` (v20.5.0, splits files), and `--test-reporter`.
- A third-party report (dotneet/smates PR #52) says Node's test-runner glob treats a backslash as a path separator on Windows (`windowsPathsNoEscape`), so backslashes cannot be used to escape glob characters. I could not confirm this in Node's docs, so treat it as [uncertain].

**Recommendations**
- To run only the relevant tests, list the test files explicitly with forward slashes, e.g. `node --test src/cli/run.test.ts src/memory/global/import-graph.test.ts`, or use double-quoted globs such as `node --test "evals/sw5/*.test.ts"`. This works the same on Windows PowerShell, cmd and POSIX shells, and keeps the full suite to at most one run per phase.
- Never pass a bare directory (`node --test evals/sw5`) on Node 22/24. It fails with MODULE_NOT_FOUND unless the runtime already has the fix for #64555. Pass files or a quoted glob instead.
- For the two named `src/cli/run.test.ts` tests, combine the file path with `--test-name-pattern="<exact name regex>"`, repeating the flag for each test. If they sit inside a `describe`, the pattern must also match the parent suite, or include the ancestor name. Remember the file's top-level code still runs.
- Do not use `.only` or `--test-only` in committed tests, since that would silently weaken the gate. Use name patterns for ad-hoc filtering.
- Before adding any `.ts` file-selection command, check how the repo's existing `npm test` script runs TypeScript tests (built-in type stripping on Node >= 22.18, or a loader such as tsx) and follow it. Built-in stripping does not support enums, parameter properties or tsconfig paths, and needs `.ts` import extensions.
- Keep the default process isolation and file-level concurrency for the suite. If several evals/sw5 test files share on-disk fixtures, golden files or temporary repositories, give each file its own unique temp directory instead of relying on run order. Use `--test-concurrency=1` only as a diagnostic.
- For criterion 9 (two builder turns overlapping in time), do not depend on test-runner concurrency. The overlap happens inside a single test through the pipeline's own parallel path. Assert it with fake providers that use deterministic barriers or recorded start and end timestamps, not wall-clock thresholds, because of variable CI and Windows timing.
- In package.json scripts, quote globs with escaped double quotes (`\"...\"`), never single quotes. cmd.exe passes single quotes through literally, which can lead to zero tests running and a false pass.
- Consider `--test-timeout` on eval and gate tests so a hung fake provider fails quickly instead of stalling the phase. Avoid `--test-force-exit` as a habit, since it can hide leaked handles.

*As of: Node.js v22.x 'latest' docs (test.html, cli.html, typescript.html) read 2026-12-03, covering features up to at least v22.18.0; Node v21.0.0 release notes; nodejs/node#64555 closed 2026-08-21*

**Sources**
- [Node.js v22.x docs: Test runner](https://nodejs.org/docs/latest-v22.x/api/test.html) (official-docs) -- "Test name patterns do not change the set of files that the test runner executes."
- [Node.js v22.x docs: Command-line API](https://nodejs.org/docs/latest-v22.x/api/cli.html) (official-docs) -- "The maximum number of test files that the test runner CLI will execute concurrently. If --experimental-test-isolation is set to 'none', this flag is ignored and concurrency is one. Otherwise, concurrency defaults to os.availableParallelism() - 1."
- [Node.js v22.x docs: Modules: TypeScript](https://nodejs.org/docs/latest-v22.x/api/typescript.html) (official-docs) -- "v22.18.0 | Type stripping is enabled by default."
- [Node.js 21.0.0 release notes](https://nodejs.org/en/blog/release/v21.0.0) (official-docs) -- "(SEMVER-MAJOR) test_runner: support passing globs (Moshe Atlow) #47653"
- [nodejs/node#64555: directory arguments to --test fail with MODULE_NOT_FOUND on Windows](https://github.com/nodejs/node/issues/64555) (repo) -- "Error: Cannot find module 'C:\Users\KIIT\node-bug-repro\tests' ... test_runner: restore directory search for --test"
- [nodejs/node#50658: node:test --test with glob patterns and npm can't find files](https://github.com/nodejs/node/issues/50658) (repo) -- "NPM spawns a child process directly, without going through a shell, so the glob is passed as-is to Node.js."
- [dotneet/smates PR #52: node --test globs and isolation](https://github.com/dotneet/smates/pull/52) (repo) -- "can't be escaped (Node's glob treats it as a separator)"


### Dynamic import in TypeScript on Node
*What is the correct way to turn a static import into a dynamic one in an ESM TypeScript entry point so types are kept and the module is not loaded at startup?*

To keep the types but stop the module loading at startup, replace the static value import with an `import type { … } from './x.js'` declaration, or use `typeof import('./x.js')` / `import('./x.js').T` in type positions. Then call `const { fn } = await import('./x.js')` inside the async code path that needs it. TypeScript always removes `import type` declarations and `typeof import()` types from the emitted JavaScript. A literal `await import()` is typed by the compiler and left untransformed under module node16/nodenext. Node loads the target only when that expression runs, and later imports reuse the cached module. Under Node ESM the specifier must keep its full file extension (`.js` for tsc output, `.ts` if Node strips the types itself). Avoid inline-only forms like `import { type X } from './x.js'` under verbatimModuleSyntax: that leaves `import {} from './x.js'` in the output, and Node still loads that file at startup.

**Key findings**
- TypeScript 3.8+: `import type` 'always gets fully erased, so there's no remnant of it at runtime'. A class imported this way cannot be used as a value, for example in `new` or `extends`.
- TypeScript 5.0+ `verbatimModuleSyntax`: 'any imports or exports without a type modifier are left around. Anything that uses the type modifier is dropped entirely'. `import { type xyz } from 'xyz'` is rewritten to `import {} from 'xyz'`, so the module still loads. Only the top-level `import type` form removes the module dependency.
- The TypeScript modules reference says import types reference a module's types 'without writing an import declaration', e.g. `type F = typeof import('fs').writeFile` and `type O = import('fs').WriteFileOptions`.
- The TypeScript modules reference (node16/nodenext) says dynamic `import()` calls are not transformed, even in CommonJS output, and are 'always resolved using the import algorithm'.
- The TypeScript modules reference says extensionless relative paths are not supported in `import` under node16/nodenext. `./a.js` is resolved to `./a.ts` for type information.
- Node.js v26.14.0 ESM docs say dynamic import() 'provides an asynchronous way to import modules' and 'A file extension must be provided when using the import keyword to resolve relative or absolute specifiers'.
- Node.js TypeScript docs (v26.14.0): type stripping has been on by default since v22.18.0 and v23.6.0 and became stable in v24.12.0/v25.2.0. 'the type keyword is necessary to correctly strip type imports. Without the type keyword, Node.js will treat the import as a value import'. File extensions are mandatory in `import()` expressions (`./file.ts`).
- MDN: import() 'Returns a promise which … fulfills to a module namespace object'. Repeated imports of the same normalized specifier give the same namespace object and the module runs only once. MDN prefers static form for initial dependencies and says to use dynamic import 'only when necessary'.
- TypeScript 2.4 release notes show `const zipUtil = await import('./utils/create-zip-file'); await zipUtil.getContentAsBlob(files)`. The namespace returned from a literal specifier is accessed with its exported members typed. The release notes do not state the exact inferred type, `Promise<typeof import('./x.js')>` [uncertain].

**Recommendations**
- Remove the entry point's static `import { a, b } from '../memory/global/foo.js'`. If types from that module are still needed at module scope, add a separate top-level `import type { T } from '../memory/global/foo.js'`. Do not use the inline `{ type T }` form, because with verbatimModuleSyntax it leaves an empty `import {}` that still loads the module.
- Inside the async function or command branch that uses the module, write `const { a, b } = await import('../memory/global/foo.js');` with a string-literal specifier, so tsc can still type-check `a` and `b`. Keep the same extension convention the repo already uses: `.js` with tsc/nodenext, or `.ts` if Node runs the sources through type stripping.
- If you need to type a lazily held reference, for example a cached loader or an injected function for fake providers in tests, use `typeof import('../memory/global/foo.js')` or `typeof import('../memory/global/foo.js').fn` rather than a value import.
- Optionally put the dynamic import in a small memoized `async function loadGlobalMemory() { return import('...'); }`. Node already caches the module, so this only centralizes the specifier.
- Do not build the specifier from variables or template strings. That loses the type inference and can hide the dependency from static scanners.
- Check that the import-graph test treats `import type` and `typeof import()` as non-static or non-runtime edges. If its scanner matches every `import … from`, keep the type imports in a file that is not an entry point, or rely on `typeof import()` only. I have not confirmed how the repo's scanner behaves [uncertain].
- Do not turn the caller into top-level `await import()` at module scope. That still loads the module at startup and only makes it asynchronous.

*As of: 2026-12-03 (Node.js docs v26.14.0; TypeScript handbook current, covering features from TS 2.4/2.9/3.8/5.0; MDN current)*

**Sources**
- [TypeScript 3.8 release notes – Type-Only Imports and Export](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-8.html) (official-docs) -- "import type only imports declarations to be used for type annotations and declarations. It always gets fully erased, so there's no remnant of it at runtime."
- [TSConfig reference – verbatimModuleSyntax](https://www.typescriptlang.org/tsconfig/#verbatimModuleSyntax) (official-docs) -- "any imports or exports without a type modifier are left around. Anything that uses the type modifier is dropped entirely. … // Rewritten to 'import {} from "xyz";' import { type xyz } from "xyz";"
- [TypeScript Handbook – Modules Reference](https://www.typescriptlang.org/docs/handbook/modules/reference.html) (official-docs) -- "CommonJS emit leaves dynamic import() calls untransformed … TypeScript provides a type syntax similar to JavaScript's dynamic import for referencing the type of a module without writing an import declaration"
- [TypeScript 2.4 release notes – Dynamic Import Expressions](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-2-4.html) (official-docs) -- "const zipUtil = await import("./utils/create-zip-file"); const zipContents = await zipUtil.getContentAsBlob(files);"
- [TypeScript 2.9 release notes – import types](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-2-9.html) (official-docs) -- "Using import("mod") in a type annotation allows for reaching in a module and accessing its exported declaration without importing it."
- [Node.js v26 docs – Modules: ECMAScript modules](https://nodejs.org/api/esm.html) (official-docs) -- "Dynamic import() provides an asynchronous way to import modules. … A file extension must be provided when using the import keyword to resolve relative or absolute specifiers."
- [Node.js v26 docs – Modules: TypeScript](https://nodejs.org/api/typescript.html) (official-docs) -- "the type keyword is necessary to correctly strip type imports. Without the type keyword, Node.js will treat the import as a value import … file extensions are mandatory in import statements and import() expressions"
- [MDN – import() operator](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/import) (official-docs) -- "Returns a promise which: If the referenced module is loaded and evaluated successfully, fulfills to a module namespace object … The static form is preferable for loading initial dependencies"


### Git worktrees for parallel parts
*Which Git worktree behaviours affect two builders committing at once and an interrupted part being resumed?*

Git keeps HEAD and the index separately for each worktree, so two builders working in two linked worktrees never share an index or an index.lock. Everything else lives in the common .git directory: the object store, all refs under refs/ (except refs/bisect, refs/worktree and refs/rewritten), packed-refs, config, hooks and the worktrees/<id> admin folders. When two builders commit at the same moment, they therefore only compete for ref locks. Those locks give up after short retry windows (100 ms per ref, 1 s for packed-refs) unless each part commits to its own branch or a detached HEAD. A branch cannot be checked out in two worktrees without --force. For exact-turn resume, the part's worktree and branch have to survive the interruption: lock it with `add --lock`, find it again with `worktree list --porcelain -z`, reuse it rather than re-adding it, and never use -B or --force, because they reset the branch or remove the worktree and would destroy the part's commits.

**Key findings**
- Per-worktree vs shared (git-worktree, last updated in 2.56.0, 2026-09-28): a new linked worktree shares everything except per-worktree files such as HEAD and the index. All pseudo refs like HEAD are per-worktree, and all refs under refs/ are shared except refs/bisect, refs/worktree and refs/rewritten.
- Path resolution: in a linked worktree, `git rev-parse --git-path HEAD` points to $GIT_COMMON_DIR/worktrees/<id>/HEAD, while `--git-path refs/heads/<b>` points to the shared $GIT_COMMON_DIR/refs. Each linked worktree has a `.git` file that sets $GIT_DIR to the private folder and $GIT_COMMON_DIR back to the main .git.
- gitrepository-layout (last changed in 2.49.0, 2025-03-14; unchanged through 2.56.1): config, hooks, packed-refs and logs (except logs/HEAD) come from $GIT_COMMON_DIR. So hooks and repo config apply to every worktree, and reflogs for shared branches are shared.
- Branch exclusivity: `add` refuses when the branch is already checked out by another worktree, or when the path is already registered to a worktree but missing. --force overrides this, and a missing but locked path needs --force twice.
- `-b` refuses to create a branch that already exists. `-B` resets the existing branch to <commit-ish>, which on resume would throw away commits already made on the part's branch.
- Ref lock retries (git-config 2.56.1): core.filesRefLockTimeout defaults to 100 ms (0 = no retry, -1 = retry forever), and core.packedRefsTimeout defaults to 1000 ms. Two processes updating the same ref, or packing refs, at the same moment can fail with a lock error once these windows run out.
- `git worktree add --lock` keeps the worktree locked after creation, the same as `worktree lock` right after `add` 'but without a race condition'. A locked worktree is not pruned automatically or by `worktree prune`, and cannot be moved or removed without --force twice.
- `git worktree remove` removes only clean worktrees (no untracked files, no changes to tracked files). Unclean worktrees need --force. The main worktree cannot be removed.
- Pruning (git-gc doc, last updated in 2.52.0, 2025-11-17): `git gc` runs `git worktree prune --expire 3.months.ago` by default (gc.worktreePruneExpire). gc.auto defaults to 6700 loose objects, and gc.autoDetach defaults to true, so a commit can start a background gc. The doc warns that gc running alongside another process risks deleting objects that process has created but not yet referenced, a risk it calls low in practice.
- `git worktree list --porcelain [-z]` prints one record per worktree, each starting with `worktree <path>`, followed by `HEAD <sha>`, then `branch refs/heads/<b>` or `detached`, plus optional `locked [reason]` and `prunable <reason>` lines. Records end with an empty line. With -z, lines end in NUL.
- `git worktree repair` re-links the admin files after the main or a linked worktree is moved. worktree.useRelativePaths defaults to false. Setting it to true enables extensions.relativeWorktrees, which older Git versions cannot read.
- Concurrent `git worktree add` calls have been reported to fail on config lock contention (.git/config.lock) [uncertain: seen in a search snippet and an issue tracker I could not open; the dev.to article I opened only reports intermittent .git/config lock errors in parallel worktree CI jobs].

**Recommendations**
- Give each parallel part its own branch (for example one branch per part per build stamp) or a detached HEAD, created from the same base commit. Never point two parts at the same branch, and never use --force to get around branch exclusivity.
- Run worktree setup and teardown one at a time (`worktree add`, `remove`, `prune`, any `git config` write, branch creation and the final merge or integration of parts into the phase branch). Only the builder turns themselves should run concurrently.
- Make `git worktree add --lock --reason <build-stamp/part>` atomic, so that gc and prune cannot reclaim an interrupted part's worktree before it is resumed.
- On resume, find the part's worktree with `git worktree list --porcelain -z` and match it by path and branch. If it is present, reuse it and check that its HEAD equals the HEAD recorded in the turn ledger for that turn before continuing. If it is marked prunable or missing, report the problem instead of silently re-adding it with -B or --force, since that would rewrite history and could break the git verification and continuity guarantees.
- Keep hashing, read-attestation and commit-neutrality checks per worktree, reading each part's own HEAD and index. Remember that hooks and config are shared, so a hook set up for one part runs in every part.
- Treat a transient 'cannot lock ref' or packed-refs lock failure during a parallel commit as retryable inside the orchestrator. Either retry with backoff or set a higher core.filesRefLockTimeout for the subprocess, rather than marking the part failed.
- Consider setting gc.auto=0 (or maintenance.auto=false) for the subprocess environment while parts run in parallel, then run maintenance after the phase. This avoids a background gc racing with a builder that has written objects it has not yet referenced [uncertain: whether OSA's commits would trigger auto-gc depends on repo size].
- Remove part worktrees only after their commits have been integrated and verified. Use plain `worktree remove` without --force so that an unclean worktree causes a loud failure instead of losing work.
- When parts cannot run in parallel (for example the worktree cannot be created, or the branch is already checked out), fall back to building them one after the other and record the Git error text as the warning reason, in line with the PRD's 'builds sequentially with a reason' rule.

*As of: 2026-12-03 (git-worktree manual last updated in Git 2.56.0, 2026-09-28; git-config 2.56.1, 2026-10-23; git-gc 2.52.0, 2025-11-17; gitrepository-layout 2.49.0, 2025-03-14, unchanged through 2.56.1)*

**Sources**
- [Git - git-worktree Documentation](https://git-scm.com/docs/git-worktree) (official-docs) -- "In general, all pseudo refs are per-worktree and all refs starting with refs/ are shared... refs inside refs/bisect, refs/worktree and refs/rewritten are not shared."
- [Git - gitrepository-layout Documentation](https://git-scm.com/docs/gitrepository-layout) (official-docs) -- "The presence of this file prevents worktrees/<id> from being pruned either automatically or manually by git worktree prune."
- [Git - git-config Documentation](https://git-scm.com/docs/git-config) (official-docs) -- "core.filesRefLockTimeout ... Default is 100 (i.e., retry for 100ms)."
- [Git - git-gc Documentation](https://git-scm.com/docs/git-gc) (official-docs) -- "When git gc is run, it calls git worktree prune --expire 3.months.ago."
- [Git Worktree Race Conditions: 3 Corruptions & Fixes (DEV Community)](https://dev.to/tildalice/git-worktree-race-conditions-3-corruptions-fixes-5h46) (article) -- "Git worktrees promise parallel builds without the disk overhead of multiple clones."

## Documentation sources

- [Node.js — Previous Releases](https://nodejs.org/en/about/previous-releases)
- [Node.js v26.14.0 Documentation — Test runner (node:test)](https://nodejs.org/api/test.html)
- [Node.js v26.14.0 Documentation — Modules: TypeScript](https://nodejs.org/api/typescript.html)
- [TypeScript: How to set up TypeScript (Download)](https://www.typescriptlang.org/download/)
- [Announcing TypeScript 7.0 (TypeScript DevBlog)](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
- [Announcing TypeScript 6.0 (TypeScript DevBlog)](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/)
- [Node.js v22.x docs: Test runner](https://nodejs.org/docs/latest-v22.x/api/test.html)
- [Node.js v22.x docs: Command-line API](https://nodejs.org/docs/latest-v22.x/api/cli.html)
- [Node.js v22.x docs: Modules: TypeScript](https://nodejs.org/docs/latest-v22.x/api/typescript.html)
- [Node.js 21.0.0 release notes](https://nodejs.org/en/blog/release/v21.0.0)
- [TypeScript 3.8 release notes – Type-Only Imports and Export](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-8.html)
- [TSConfig reference – verbatimModuleSyntax](https://www.typescriptlang.org/tsconfig/#verbatimModuleSyntax)
- [TypeScript Handbook – Modules Reference](https://www.typescriptlang.org/docs/handbook/modules/reference.html)
- [TypeScript 2.4 release notes – Dynamic Import Expressions](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-2-4.html)
- [TypeScript 2.9 release notes – import types](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-2-9.html)
- [Node.js v26 docs – Modules: ECMAScript modules](https://nodejs.org/api/esm.html)
- [MDN – import() operator](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/import)
- [Git - git-worktree Documentation](https://git-scm.com/docs/git-worktree)
- [Git - gitrepository-layout Documentation](https://git-scm.com/docs/gitrepository-layout)
- [Git - git-config Documentation](https://git-scm.com/docs/git-config)
- [Git - git-gc Documentation](https://git-scm.com/docs/git-gc)

## Academic literature

_No relevant academic papers were found. This is a valid result, not a failure._

_No academic queries were planned for this project._
_No relevant academic papers were found; this is a valid result, not a failure._

## Prior art

_No public repositories matched._

_No prior-art queries were planned._

## Open uncertainties

- Official documentation: Node.js test runner: `current_version`
- Official documentation: TypeScript: `current_version`
- Official documentation: TypeScript: `key_findings`
- Node.js test runner behaviour: `key_findings`
- Dynamic import in TypeScript on Node: `key_findings`
- Dynamic import in TypeScript on Node: `recommendations`
- Git worktrees for parallel parts: `key_findings`
- Git worktrees for parallel parts: `recommendations`

## Independent check

Researched by claude-code; checked by claude-code (claude-code (claude-sonnet-5-5) reviewed work written by claude-code (claude-opus-5-5): the same model family but a different capability class.). Verdict: **issues**.

Most version, release-date, TypeScript-default and dynamic-import claims match the cited pages, and I saw no planted instructions in the report. Several claims the build could rely on are wrong or unbacked: npm does use a shell, `gc.auto=0` does not stop auto-maintenance in current Git, Node 22 releases before 22.6.0 cannot strip types even with a flag, and one `only` pitfall is garbled. The Windows zero-tests/exit-0 claim is not in its cited issue, and the Node 22 end-of-life uncertainty misreads a 'Last updated' date.

Claims NOT confirmed (treat as uncertain downstream):
- [contradicted] npm runs package.json scripts without a shell, so an unquoted or single-quoted glob reaches Node literally. -- npm docs say scripts are passed to /bin/sh on POSIX and cmd.exe on Windows. The report relies on a commenter's statement in nodejs/node#50658, and its own mention of cmd.exe conflicts with it. An unquoted glob can be expanded by a POSIX shell. The advice to use escaped double quotes still stands. (https://docs.npmjs.com/cli/v11/using-npm/scripts)
- [contradicted] Set gc.auto=0 (or maintenance.auto=false) so that no background gc races with a builder while parts run in parallel. -- The two settings are not equivalent on current Git. In v2.56.0 builtin/gc.c, non-scheduled runs, including --auto, default to the geometric strategy, and strategy selection never checks gc.auto. Geometric repack has its own auto condition, so gc.auto=0 alone should not be relied on. Use maintenance.auto=false (the inference about gc.auto comes from the source and was not run). (https://raw.githubusercontent.com/git/git/v2.56.0/builtin/gc.c)
- [contradicted] gc.auto defaults to 6700 and gc.autoDetach to true, so a commit can start a background gc. -- The defaults match the docs. The conclusion is outdated: commit runs `git maintenance run --auto`, and since Git 2.54 the default manual strategy, which --auto uses, is geometric maintenance rather than the gc task. A background repack can still happen, but gc settings do not fully control it. (https://git-scm.com/docs/git-maintenance)
- [contradicted] Type stripping is on by default only from v22.18.0; earlier v22.x releases need --experimental-strip-types. -- Type stripping and its flag were added in v22.6.0. Releases 22.0 to 22.5 cannot run .ts tests with that flag at all, which matters for a '>= 22' floor. The report itself gives 22.6.0 as the version that added it. (https://nodejs.org/api/typescript.html)
- [contradicted] `only` does nothing without `--test-only` (or with isolation disabled). -- As worded, this says `only` is ineffective when isolation is disabled. The docs say the opposite: `only` takes effect with --test-only OR when isolation is disabled, and the flag is not needed in the latter case. The report's third section states it correctly. (https://nodejs.org/docs/latest-v22.x/api/test.html)
- [contradicted] It is unclear whether v22 is in active or maintenance LTS, and what end-of-life date the releases page means by Nov 11 2026. [uncertain] -- Nov 11 2026 is the 'Last updated' column, not an end-of-life date. The Node release schedule shows v22 in maintenance since 2025-10-21 with end-of-life 2027-04-30. v24 entered maintenance 2026-10-20, and v26 became LTS 2026-10-28. (https://raw.githubusercontent.com/nodejs/Release/main/schedule.json)
- [unsupported] On Windows cmd.exe, single-quoted globs have led to 'no files found' or zero tests running with exit 0 (nodejs/node#50658 and downstream reports). -- The cited issue does not mention single quotes, Windows, exit codes or zero-test runs; its error is 'Could not find' followed by the pattern. No downstream report is cited, and my one search found none for exit 0. The same 'false pass' rationale appears in the recommendations. (https://github.com/nodejs/node/issues/50658)
- [unsupported] Two builders committing at once only compete for ref locks, which give up after 100 ms / 1 s unless each part commits to its own branch or a detached HEAD. -- The timeout defaults are correct, but no cited source says ref locks are the only contention. The report itself mentions shared config locks, auto gc/maintenance and hooks. The 'unless' clause is also garbled: separate branches reduce contention on the same ref but do not change the retry windows. (https://git-scm.com/docs/git-config)
- [unverifiable] If the --test-name-pattern targets sit inside a describe, the pattern must also match the parent suite or include the ancestor name. -- The v22 docs say a non-matching parent test's subtests do not run, and show ancestor-prefixed names. The section does not say how describe() suites behave when only a child matches. Check this on the target Node version, including that the named tests actually ran. (https://nodejs.org/docs/latest-v22.x/api/test.html)
- [unverifiable] Concurrent `git worktree add` calls have been reported to fail on .git/config.lock contention. [uncertain] -- The dev.to page shows .git/config lock errors in parallel worktree CI jobs, but the portion I read does not tie them to concurrent `worktree add`. (https://dev.to/tildalice/git-worktree-race-conditions-3-corruptions-fixes-5h46)
- [unverifiable] Which 22.x/24.x releases include the fix for the directory-argument bug (#64555). [uncertain] -- The fix commits exist, but I found no changelog naming the releases that carry them. (https://github.com/nodejs/node/issues/64555)
- [unverifiable] Snapshot testing was added in v22.3.0 and stopped being experimental in v23.4.0. -- The parts of the test runner docs I read did not include this history.
