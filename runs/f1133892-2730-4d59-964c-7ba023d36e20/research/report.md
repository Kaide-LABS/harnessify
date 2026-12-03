# Research report -- Making OSA's parallel part build faster than its sequential build while keeping resume, verification and gate guarantees

Generated 2026-12-03T05:32:16.147Z by OSA. Researched by claude-code using its built-in web search. Time range: last 2 years.
Values marked [uncertain] could not be verified from a source the agent opened; they are repeated under *Open uncertainties*.

## Findings

### Official documentation: Node.js
*Find the OFFICIAL documentation for "Node.js": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The current stable Node.js line is v26.x ("Lithium"). It is the Active LTS line, and its latest release is v26.14.0 (Nov 30, 2026). v24.x (Krypton, latest v24.23.0) and v22.x (Jod, latest v22.23.5) are still supported as Maintenance LTS. v27 is only in a new 'Alpha' phase. v20 reached EOL in Mar 2026 and v18 in Mar 2025. This build only needs the built-in node:test runner: test/describe/it, the mock.timers clock for checks on blocked and second-slot behaviour, t.assert.snapshot for the golden test, and run()/--test-concurrency to control how many test files run at once. All of these are Stable in v26. Node.js comes from the official downloads or a version manager, and the node:* modules are built in, so nothing needs to be enabled. If the repo already uses another test runner, follow that convention instead.

**Key findings**
- Release lines as of 2026-12-03: 26.x Lithium is Active LTS (released 2026-05-05, Active LTS since 2026-10-28, Maintenance from 2027-10-20, EOL 2029-04-30). 24.x Krypton is Maintenance LTS (EOL 2028-04-30). 22.x Jod is Maintenance LTS (EOL 2027-04-30).
- Latest versions listed: v26.14.0 ('Latest LTS', Nov 30, 2026), v24.23.0, v22.23.5, and v27.0.0-alpha ('Latest Alpha', first released Oct 29, 2026).
- EOL lines: v25 (Mar 31, 2026), v20 (Mar 24, 2026), v18 (Mar 27, 2025).
- Release model change: 'Starting with Node.js 27, every release line goes through the Alpha phase before its first Current release.' A new major line now ships once a year (October). Every line from 27 on becomes LTS for 30 months with no Maintenance phase. 27.x moves to Current on 2027-04-22.
- node:test is 'Stability: 2 - Stable' (stable since v20.0.0). It provides test(), suite()/describe(), it(), and the .skip/.todo/.only modifiers. A parent test must await its subtests, or the outstanding subtests are cancelled and count as failures.
- run({ concurrency }): 'If a number is provided, then that many test processes would run in parallel, where each process corresponds to one test file. If true, it would run os.availableParallelism() - 1 test files in parallel. If false, it would only run one test file at a time. Default: false.' The --test-concurrency flag sets the maximum number of child processes.
- Each test file runs as a regular script, so all tests in one file run in a single thread whatever the test() concurrency option says.
- Snapshot testing (t.assert.snapshot) was added in v22.3.0 and stopped being experimental in v23.4.0. Running with --test-update-snapshots writes a <testfile>.snapshot file. Keys are the full test name plus a counter. snapshot.setResolveSnapshotPath(fn) changes where the file is stored.
- mock.timers.enable({ apis: ['setTimeout'] }) mocks setTimeout in node:timers, node:timers/promises and the global scope. The available methods are tick(ms), runAll(), setTime(ms) and reset(). A mocked Date shares the same clock. Mocks made through context.mock are restored automatically when the test ends.

**Recommendations**
- Target Node.js 26.x (Active LTS, v26.14.0) for development and CI, and keep 22.x/24.x as the minimum supported floor if the repo's engines field already allows them. Do not use Node 20 or 18, which are EOL. Do not use the v27 alpha in CI because its API and ABI may change.
- Write the tests for the three fixes with the repo's existing test runner and fake providers. If that runner is node:test, use test/describe and t.mock, which restores mocks automatically after each test.
- For the 'both parts start within 2 s' check (AC6), record start timestamps from the fake providers and compare them. Do not rely on mock.timers for this, because a mocked clock hides real concurrency. Use mock.timers only to make blocked or delayed fake turns run deterministically.
- Before enabling mock.timers, check that the scheduler code calls setTimeout through the global or as a module member. Destructured imports such as `import { setTimeout } from 'node:timers'` are not mocked.
- For the golden test (AC13), reuse the repo's existing golden mechanism. If it is node:test snapshots, re-record exactly once with --test-update-snapshots and review the .snapshot diff so it contains only the spec-prompt text change.
- Do not raise --test-concurrency or run({ concurrency }) to speed up the suite as part of this change. The guarantee of running the full suite at most once per phase (AC24) should be enforced by OSA's own orchestration, not by test-runner settings.
- In the turn and slot arithmetic for parallel parts, compute free slots from the scheduler limits and the per-part seat assignment (AC8). Do not use os.availableParallelism(), which only estimates CPU parallelism and says nothing about provider seats.

**current version:** Node.js v26.14.0 (26.x 'Lithium', Active LTS, released 2026-11-30). Also supported: v24.23.0 and v22.23.5 (Maintenance LTS).

**api surface**
- node:test — test(name, options, fn), suite()/describe(), it(), t.test() subtests (must be awaited), .skip/.todo/.only
- node:test context mocks — t.mock.fn(), t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now }), tick(ms), runAll(), setTime(ms), reset()
- node:test snapshots — t.assert.snapshot(value), CLI flag --test-update-snapshots, snapshot.setResolveSnapshotPath(fn)
- node:test run({ files, concurrency, isolation, timeout, testNamePatterns }) and the CLI flag --test-concurrency
- node:timers / node:timers/promises setTimeout (mockable only through the global or a module member, not a destructured import)

**pitfalls**
- Node 20 reached EOL on 2026-03-24 and Node 18 on 2025-03-27. A CI matrix or engines field that still lists them is out of support.
- The release model changed from Node 27: an Alpha phase, one major line per year, and every line LTS with no Maintenance phase. v27 alpha builds are not for production or stable CI.
- 22.x moved to Maintenance LTS on 2025-10-21 and 24.x on 2026-10-20, so only 26.x is Active LTS.
- mock.timers does not mock destructured imports such as `import { setTimeout } from 'node:timers'`, so tests may silently use real timers.
- Tests inside one file run in a single thread whatever the test() concurrency option says. Only parallelism across files (run({concurrency}) / --test-concurrency) uses multiple processes. Do not read in-file concurrency as real parallelism.
- Subtests that are not awaited are cancelled and counted as failures.
- Snapshot testing was experimental until v23.4.0, so on 22.x it is still experimental. Snapshot keys include a per-test counter, so reordering assertions changes the golden output.
- Newer node:test features (tags in v26.2.0, randomize in v26.1.0) are at 'Stability: 1.0 - Early development'. Avoid them so the code keeps working on 22/24.

*As of: 2026-12-03 (Node.js docs for v26.14.0; release schedule as shown on nodejs/release on this date)*

**Sources**
- [Node.js — Node.js Releases (previous releases)](https://nodejs.org/en/about/previous-releases) (official-docs) -- "v26 Lithium ... LTS ... Latest LTS v26.14.0; Production applications should only use Active LTS or Maintenance LTS releases."
- [Node.js v26.14.0 documentation — Test runner (node:test)](https://nodejs.org/api/test.html) (official-docs) -- "If true, it would run os.availableParallelism() - 1 test files in parallel. If false, it would only run one test file at a time. Default: false."
- [nodejs/release — Release schedule](https://github.com/nodejs/release) (repo) -- "Starting with Node.js 27, every release line goes through the 'Alpha' phase before its first 'Current' release."


### Official documentation: Node.js test runner
*Find the OFFICIAL documentation for "Node.js test runner": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The Node.js test runner is the built-in `node:test` module. It ships with Node, so there is nothing to install: you import it with the `node:` prefix and run it with `node --test`. It has been Stability 2 (Stable) since v20.0.0, and the official docs I read are for Node v26.14.0. For this build, the useful parts are `test`/`describe`/`it`, `t.mock` (including `mock.fn` and `mock.timers`, which suit fake providers and the 2 s start-time check), `t.assert.snapshot` with `--test-update-snapshots` for the golden re-record, and `--test-name-pattern`, which runs only the named tests so the full suite runs at most once per phase. The main pitfalls in the last 2 years are renamed flags (`--test-isolation`, `--no-strip-types`), the default reporter switching from tap to spec when output is not a terminal (v23.0.0), CLI file concurrency defaulting to `os.availableParallelism() - 1` while `run()` defaults to `false`, and several features still marked experimental or early development.

**Key findings**
- The docs page I read is for Node.js v26.14.0. The `node:test` header says 'Stability: 2 - Stable'. The runner was added in v18.0.0/v16.17.0 and became stable in v20.0.0.
- `node:test` can only be imported with the `node:` prefix: `import test from 'node:test'` or `require('node:test')`.
- Running `node --test` with no arguments uses default globs including `**/*.test.{cjs,mjs,js}`, `**/*-test.*`, `**/*_test.*`, `**/test-*.*`, `**/test.*` and `**/test/**/*.*`. The `.ts`/`.mts`/`.cts` versions are also matched unless `--no-strip-types` is given.
- CLI `--test-concurrency` (added v21.0.0/v20.10.0/v18.19.0) sets the maximum number of test files run at once. It defaults to `os.availableParallelism() - 1` and is ignored (concurrency 1) when `--test-isolation=none`.
- The `run()` API option `concurrency` defaults to `false`; `true` means `os.availableParallelism() - 1`. `isolation` defaults to `'process'`, so each file runs in its own child process.
- `--test-isolation=mode` was added in v22.8.0 and renamed from `--experimental-test-isolation` in v23.6.0.
- `--test-timeout` defaults to `Infinity`, and subtests inherit it from their parent.
- `--test-name-pattern` takes a regex and can be repeated. If `--test-skip-pattern` is also given, a test must satisfy both.
- Snapshot testing was added in v22.3.0 and has not been experimental since v23.4.0/v22.13.0. Snapshots are written with `--test-update-snapshots` and stored by default in `<testfile>.snapshot`, keyed as `suite > test N`.
- Mocking: `mock.fn`, `mock.method`, `mock.getter`/`setter`/`property`, `mock.module` (needs `--experimental-test-module-mocks`, Stability 1.0) and `mock.timers` (`enable({apis, now})`, `tick`, `runAll`, `setTime`, `reset`). Mocks created through `t.mock` are restored automatically when the test ends.
- TypeScript type stripping has been on by default since v23.6.0/v22.18.0. It became stable in v25.2.0/v24.12.0, when `--no-experimental-strip-types` was renamed to `--no-strip-types`.
- When output is not a terminal, the default reporter changed from `tap` to `spec` in v23.0.0. Reporters can be imported from `node:test/reporters`.
- Recent additions: `expectFailure` (v25.5.0/v24.14.0), the `run()` `env` option (v25.6.0/v24.14.0), randomized order (v26.1.0), test tags (v26.2.0, Stability 1.0), and in v26.14.0 watch mode marked stable plus the `forbidOnly` option.

**Recommendations**
- Use whatever test runner OSA already uses. I could not see the repository, so check that it really uses `node:test` before applying anything here, and use its existing test scripts and helpers.
- Use `t.mock.fn()` / `t.mock.method()` for the fake providers so they are restored automatically between tests. For the 'both parts start within 2 s' criterion, record start timestamps from a fake clock (`t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })`) or a fake that resolves instantly, rather than real sleeps, so the test is not flaky.
- For the golden test, do one deliberate re-record with `--test-update-snapshots` (or the repository's existing golden mechanism), then confirm the snapshot diff contains only the intended spec-prompt text change.
- Run the named tests on their own with `--test-name-pattern` or by listing the files, so the full suite runs no more than once per phase.
- Do not rely on test files running sequentially. The CLI runs files concurrently by default (`availableParallelism() - 1`), so tests that touch git repositories, temp directories or ledgers must use their own temp directories, or the run must use `--test-concurrency=1` / `--test-isolation=none` if the repository already does.
- Prefer `t.assert`/`node:assert` and `t.mock` over adding test dependencies. Avoid `mock.module` unless the repository already enables `--experimental-test-module-mocks`, because it is early-development.
- If tests depend on default reporter output, pin `--test-reporter` explicitly, since the non-TTY default changed in v23.0.0.
- If a fake-provider test hangs, consider `--test-force-exit` or a `--test-timeout`, because the default timeout is `Infinity` and the run otherwise waits indefinitely.

**current version:** node:test is built into Node.js and has been stable since v20.0.0. The official docs read are for v26.14.0. The newest Node 24 LTS release I could find was 24.19.0 (2026-08-03), seen only in search results; a newer 24.x patch may exist [uncertain]

**api surface**
- import { test, describe, it, before, after, beforeEach, afterEach, mock } from 'node:test'
- test(name[, options], fn) with t.test, t.plan, t.skip, t.todo, and options such as timeout/skip/only
- t.mock.fn([original[, impl]]), t.mock.method(obj, name[, impl]), fn.mock.callCount(), fn.mock.calls[i].arguments
- t.mock.timers.enable({ apis, now }), t.mock.timers.tick(ms), t.mock.timers.runAll(), t.mock.timers.reset()
- t.assert.snapshot(value[, options]) and snapshot.setResolveSnapshotPath(fn), for the golden test
- node --test [files/globs]
- --test-name-pattern=<regex>, --test-skip-pattern
- --test-update-snapshots (golden re-record)
- --test-concurrency=<n>, --test-isolation=process|none
- --test-timeout=<ms>, --test-force-exit
- --test-reporter / --test-reporter-destination
- run({ files, concurrency, isolation, testNamePatterns, timeout }) from 'node:test', for programmatic runs

**pitfalls**
- The CLI runs test files concurrently by default (`os.availableParallelism() - 1`), but `run()` defaults to `concurrency: false`. Tests that share temp git repositories or state files can conflict.
- `--experimental-test-isolation` was renamed `--test-isolation` in v23.6.0. `--no-experimental-strip-types` was renamed `--no-strip-types` in v25.2.0/v24.12.0. Scripts still using the old names may break.
- With `--test-isolation=none`, `--test-concurrency` is ignored, files are imported into one process, and global state can leak between files.
- Since v23.6.0/v22.18.0, `.ts` files are type-stripped and matched by the default globs. Running `node --test` with no arguments may pick up `.ts` test files that tsc or a loader used to handle.
- When output is not a terminal, the default reporter changed from `tap` to `spec` in v23.0.0. Anything that parses test output should set `--test-reporter`.
- Subtests are only waited for if they are awaited. Forgetting to `await t.test(...)` silently drops or cancels them.
- Returning a Promise while also taking a `done` callback fails the test.
- `only` only takes effect with `--test-only` or when isolation is disabled. Use `--test-forbid-only` (or the `forbidOnly` option, added v26.14.0) to stop a stray `.only` from shrinking coverage.
- Mock timers share one clock between `Date` and the timer APIs, and `setTime()` does not fire timers that are already in the past. Use `tick()`/`runAll()` to advance the clock.
- `mock.module` needs `--experimental-test-module-mocks`, which is Stability 1.0 (early development), and code coverage is still experimental. Neither should be relied on for gate checks.
- The default `--test-timeout` is `Infinity`, so a fake provider that never resolves hangs the run unless a timeout is set.

*As of: Node.js v26.14.0 docs (nodejs.org/api, read 2026-12-03)*

**Sources**
- [Node.js v26.14.0 Documentation: Test runner (node:test)](https://nodejs.org/api/test.html) (official-docs) -- "Stability: 2 - Stable ... v20.0.0 The test runner is now stable ... v23.4.0 Snapshot testing is no longer experimental"
- [Node.js Documentation: Command-line API](https://nodejs.org/api/cli.html) (official-docs) -- "--test-concurrency ... Otherwise, concurrency defaults to os.availableParallelism() - 1. ... v23.6.0: This flag was renamed from --experimental-test-isolation to --test-isolation."


### Official documentation: TypeScript
*Find the OFFICIAL documentation for "TypeScript": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The latest stable TypeScript is 7.0.2, listed as "Latest" on the official GitHub releases page. 7.0 is the native (Go) port of the compiler, and 7.1 is currently in beta. This build only needs the `tsc` CLI for its typecheck and for `npx tsc -p evals/sw5/tsconfig.json`. It should keep whichever TypeScript version the OSA repo already pins and should not upgrade it. 6.0 changed several defaults and turned many options into deprecations, and 7.0 makes those deprecations hard errors and ships with no compiler API. Upgrading in this branch could therefore break the typecheck, the evals tsconfig, or any repo tool that imports the `typescript` package, and it is outside this build's scope.

**Key findings**
- TypeScript 7.0.2 is marked "Latest" on github.com/microsoft/TypeScript/releases. The releases list shows 7.1 Beta, 7.0.2, 6.0.3, 6.0.2 and 5.9.3.
- Release dates: 7.0 was announced on 8 July 2026, after a 7.0 Beta on 21 April 2026 and an RC on 18 June 2026. The GitHub releases page shows 7.0.2 on 20 Aug (no year shown), and 7.1 Beta on 20 Oct.
- Installing 7.0: `npm install -D typescript` gives the new `tsc` executable, run as `npx tsc`. There is no separate `tsgo` name in the stable release. Nightlies are moving back to `typescript@next` from `@typescript/native-preview`.
- TypeScript 7.0 "does not ship with an API". A new, different API is expected in 7.1. The `@typescript/typescript6` package provides a `tsc6` executable and re-exports the 6.0 API so 6.0 and 7.0 can be used side by side.
- Default changes in 6.0, carried into 7.0: `strict` is true, `module` is `esnext`, `target` is the current-year ES version (es2025), `types` is `[]`, `rootDir` is the folder containing tsconfig.json, `noUncheckedSideEffectImports` is true, and `libReplacement` is false.
- Deprecated in 6.0 and hard errors in 7.0: `target: es5`, `downlevelIteration`, `baseUrl`, `moduleResolution` node/node10/classic, `module` amd/umd/systemjs/none, `outFile`, `esModuleInterop: false`, `allowSyntheticDefaultImports: false`, `alwaysStrict: false`, the `module` keyword for namespaces, and `asserts` on imports. In 6.0 only, `"ignoreDeprecations": "6.0"` silences these warnings.
- Since 6.0, running `tsc foo.ts` in a folder that has a tsconfig.json fails with error TS5112 unless `--ignoreConfig` is passed. Project-based use such as `tsc -p <tsconfig>` is how this build calls the compiler.
- TypeScript 7.0 type-checks in parallel by default. `--checkers` defaults to 4 workers, `--builders` sets how many project references build in parallel under `--build`, and `--singleThreaded` turns parallelism off. The flags are marked experimental.

**Recommendations**
- Use the TypeScript version already pinned in the OSA repo's package.json and lockfile. Do not upgrade TypeScript on feat/swarm-speed-fixes. A version change could break the typecheck, the golden test's byte-identical guarantee, and repo conventions, and it is not part of the locked scope.
- Run both type checks through the project-local compiler, `npx tsc --noEmit -p <tsconfig>` (or the repo's existing typecheck script) and `npx tsc -p evals/sw5/tsconfig.json`. Never pass bare file paths, because since 6.0 that fails with TS5112 when a tsconfig exists.
- New code such as the parallel decision, the free-slot calculation, `Files:` parsing and seat assignment should compile under `strict`. Use explicit types rather than relying on implicit any, so the code stays valid if the repo later moves to 6.x or 7.x defaults.
- Do not add new imports of the `typescript` compiler API, for example in the boundary scan or for `Files:` parsing. 7.0 has no API, so use plain string or regex parsing instead.
- Do not add deprecated tsconfig options (`baseUrl`, `moduleResolution: node`, `outFile`, `esModuleInterop: false`) to any new or edited tsconfig, including under evals/.
- If the repo is on 7.x and the typecheck shows memory or timing flakiness on CI or Windows, `--checkers` or `--singleThreaded` can lower the compiler's parallelism. This does not change the type-check results.

**current version:** 7.0.2 (stable). 7.1 is in beta, and 6.0.3 is the last JavaScript-based release line.

**api surface**
- `npx tsc -p evals/sw5/tsconfig.json` (required by acceptance criterion 22)
- `npx tsc --noEmit -p tsconfig.json`, or the repo's existing typecheck npm script (acceptance criterion 20)
- tsconfig.json compilerOptions already in the repo: strict, module/moduleResolution, target, types, rootDir. Read them, do not change them.
- Language features only, such as discriminated unions for the parallel or sequential decision and its reason, plus readonly types and `satisfies`. No `typescript` compiler-API imports.

**pitfalls**
- 7.0 has no compiler API, so any tool that does `import ts from 'typescript'` breaks if the repo moves to 7.x unless it uses the `@typescript/typescript6` alias.
- 6.0 changed defaults (`strict` true, `types: []`, `rootDir` set to the tsconfig folder, `module` esnext, `noUncheckedSideEffectImports` true). A tsconfig that relies on the old defaults can fail to typecheck or emit to different paths after an upgrade.
- `types` now defaults to `[]`, so Node globals such as `process` and `Buffer` go unresolved unless `"types": ["node"]` is set. This matters for a separate tsconfig like evals/sw5/tsconfig.json.
- `tsc <file>` with a tsconfig present fails with TS5112 since 6.0. Always use `-p`.
- Options deprecated in 6.0 (`baseUrl`, `moduleResolution` node/node10/classic, `outFile`, `esModuleInterop: false`, `target: es5`, `downlevelIteration`) are hard errors in 7.0. `ignoreDeprecations: "6.0"` only works in 6.x.
- In 7.0, template literal inference treats surrogate-pair characters such as emoji as one unit, and JSDoc `@enum` and Closure-style function types no longer get special handling in JavaScript checking.
- 7.0's parallel type checking (`--checkers` default 4, `--builders`) is experimental and uses more memory. It does not change diagnostics.

*As of: 2026-12-03. Latest stable is TypeScript 7.0.2, with 7.1 Beta published 20 Oct 2026.*

**Sources**
- [Releases · microsoft/TypeScript (GitHub)](https://github.com/microsoft/TypeScript/releases) (repo) -- "TypeScript 7.0.2 — Latest; TypeScript 7.1 Beta — Pre-release; TypeScript 6.0.3; TypeScript 5.9.3"
- [Announcing TypeScript 7.0 (TypeScript team blog, 8 July 2026)](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) (official-docs) -- "TypeScript 7.0 does not ship with an API ... The default number of type-checking workers is 4."
- [TypeScript 6.0 Release Notes (typescriptlang.org Handbook)](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html) (official-docs) -- "TypeScript 7.0 will not support any of these deprecated options."


### Deciding whether parallel work can really overlap
*How should per-provider slot limits and a fixed task-to-seat assignment be checked so that a run is called parallel only when all parts can hold a slot at once, including when provider fallback is on?*

Treat the parallel decision as an all-or-nothing admission check over concurrency buckets, the same idea as Kueue's default quota reservation, where a workload is unsuspended only when the quota for all of its pod sets can be reserved at once. First map each part to its seat by letter index (A→seat 0, B→seat 1). Then turn each seat into the provider-limit key it actually draws from, count how many parts need each key, and call the run parallel only if every key's demand fits within that key's scheduler limit minus the slots already in use. Never use the total number of pool seats. Fallback should not add capacity to the decision. The decision uses the primary seat assignment, and a part that falls back at runtime must take a slot from the fallback provider's own limiter. If that makes the parts queue, the run records it instead of overrunning the limit.

**Key findings**
- Kueue (All-or-nothing Scheduling page, main branch, last modified 2026-09-19): by default a Workload is unsuspended only when quota for all of its pod sets can be reserved at once, and partial admission happens only when explicitly enabled. This is the gang-admission pattern that fits 'parallel only if all parts can hold a slot at once'.
- The same Kueue page warns that aggregate quota does not prove every pod can actually be placed (example: 8 free GPUs split across two 4-GPU nodes cannot run one 8-GPU pod). For OSA, adding up free seats across a pool can say 'parallel' when the per-part seat assignment would really make the parts queue. This is why the free-slot figure must be worked out per part and per seat (AC8).
- Kueue's waitForPodsReady is only a timeout heuristic. It does not prevent partial scheduling, and Partial Admission can shrink pod sets. A check made after starting is therefore weaker than reserving slots before starting.
- Anthropic rate limits (platform.claude.com, read 2026-12-03): limits are set per organization, per model class, as RPM/ITPM/OTPM, enforced with a token bucket, and 'all limits ... represent maximum allowed usage, not guaranteed minimums'. They count requests over time, not concurrent requests, so they cannot serve as the slot figure for the parallel decision.
- Anthropic ramp limits: 'A burst of requests within a few seconds can also count as a sharp increase' and can return a 429 (error_code ramp_limit_exceeded) even below ITPM/OTPM. Two parts starting within 2 s on the same org and model share one pool and can trigger this. The retry-after header gives the seconds to wait, and the spend-cap 429 never carries it.
- LiteLLM Router configuration reference (© 2026): max_parallel_requests is a per-deployment concurrency cap, and default_max_parallel_requests (default None) applies only when a deployment sets none; per-deployment overrides 'win over the router-wide value'. rpm/tpm are listed as usage and pre-call limits, not as concurrency.
- LiteLLM reliability docs (© 2026): retries stay in the same model group, and 'A fallback moves the request to a different model group'. A 429 becomes a fallback case only when no healthy deployment is left, and cooldowns default to 5 s or follow the provider's Retry-After. max_fallbacks defaults to 5. In this widely used router, fallback is a runtime failure path, not extra admission capacity.
- p-limit (sindresorhus/p-limit README): pLimit(concurrency) exposes activeCount ('currently running'), pendingCount ('waiting to run'), and a concurrency getter/setter. These are the counters a per-provider limiter needs to compute free = concurrency − activeCount, with pendingCount > 0 meaning the work would queue. I could not confirm the current version number from the pages I opened.

**Recommendations**
- Seat assignment: seatIndex = partLetterIndex % seats.length (A=0, B=1), fixed before the decision and stored in the run record, so resume and fallback never re-shuffle seats (AC5).
- Concurrency key: turn each seat into the identity of the limiter it actually takes a slot from (provider id, plus model or account if the scheduler keys limits that way). Two seats on the same provider must resolve to the same key, so they compete for one limit.
- Decision: demand[key] = number of parts assigned to key. free[key] = min(perProviderLimit[key], globalLimit − totalActive) − active[key], taken from the scheduler's limits. Decide parallel only if free[key] ≥ demand[key] for every key and the global check also passes. Never use Σ(pool seats) (AC8).
- Reserve before starting: acquire all parts' slots in one step, or release everything and go sequential. Do not start A and then find that B queues. This avoids a check-then-start race and is what makes 'both parts start within 2 s' (AC6) honest.
- Recorded reason: give a structured, deterministic reason, e.g. {mode:'sequential', reason:'parts-would-queue', key:'<provider>', limit:1, demand:2}. For the same provider on both seats with no pool, this yields sequential with a 'would queue' reason (AC7). Keep the wording stable so golden and fake tests can assert it.
- Fallback (recommended policy): base the decision only on primary seats, and do not count fallback providers as extra free slots. At runtime, a part that falls back must acquire a slot from the fallback provider's limiter through the same scheduler, never bypass it. If that provider is the other part's provider and is full, the part waits, and the ledger records a 'fallback-queued' or degraded-parallel event. Overlap can be lost, but limits are never exceeded and the turn ledger and exact-turn resume stay intact.
- Optional stricter mode, if the spec wants a guarantee even when fallback fires: with fallback on, treat each part's demand as covering every key in its fallback chain, and require free ≥ demand on the union. This often turns two-seat setups sequential, so keep it as a documented choice rather than the default.
- Do not use provider RPM/ITPM headers or tier tables as slot counts. Those are rate limits (a token bucket with no guaranteed minimums), not concurrency. Handle a 429 or ramp-limit 429 with retry-after inside the part's own turn, and do not count it as a new builder turn, so the 2-builder-turn/1-review count (AC1) holds.
- In tests, inject the limits, seats and active counts through fake providers and a fake scheduler, so the decision function is pure and deterministic. Cover AC6–AC8 with unit tests that make no real provider calls (AC21).

*As of: 2026-12-03 (Kueue docs last modified 2026-09-19; Anthropic rate-limits page read 2026-12-03; LiteLLM docs © 2026; p-limit README current main, version not stated)*

**Sources**
- [Kueue – All-or-nothing Scheduling](https://kueue.sigs.k8s.io/docs/concepts/all_or_nothing/) (official-docs) -- "by default, a Workload is only unsuspended when the quota for all of its pod sets can be reserved at once."
- [Claude API – Rate limits](https://platform.claude.com/docs/en/api/rate-limits) (official-docs) -- "A burst of requests within a few seconds can also count as a sharp increase."
- [LiteLLM Router – Configuration and defaults](https://docs.litellm.ai/docs/router/api_reference/configuration) (official-docs) -- "default_max_parallel_requests ... per-deployment concurrency cap when a deployment sets none"
- [LiteLLM Router – Reliability (retries, fallbacks, cooldowns)](https://docs.litellm.ai/docs/router/learn/reliability) (official-docs) -- "A fallback moves the request to a different model group."
- [sindresorhus/p-limit README](https://github.com/sindresorhus/p-limit) (repo) -- "pendingCount: The number of promises that are waiting to run (i.e. their internal fn was not called yet)."


### Prompting for independent parts with declared files
*What prompt wording and output format reliably make a planning model produce non-overlapping, independent file sets, or state that the work cannot be split?*

None of the sources I found shows that any prompt wording alone reliably makes a planning model produce non-overlapping file sets. In STORM (May 2026), a manager model was explicitly told to give each part its own files, yet 21.7% of tasks still overlapped in the first round with 4 agents, and 35.1% with 8. For OSA, the spec prompt should therefore do three things. It should define 'independent' in concrete terms. It should ask for a strict line-oriented format with exactly one `Files:` line per part. It should also give an explicit 'not independent' statement and tell the model to use it whenever it is unsure. OSA's code must then check the reply itself: one line per part, normalised paths, disjoint sets, and no directory or glob overlap. Anything that fails the check builds sequentially with a warning. Constrained JSON output only guarantees the shape of the reply, not that the file sets are disjoint, so it would not remove the need for that check.

**Key findings**
- Claude Code agent-teams docs (current Dec 2026): 'Two teammates editing the same file leads to overwrites. Break the work so each teammate owns a different set of files.' They also say 'For sequential tasks, same-file edits, or work with many dependencies, a single session or subagents are more effective.' Vendor guidance therefore treats separate file ownership as the requirement for parallel work and treats a single session as the fallback.
- STORM (arXiv:2605.20563v1, 19 May 2026): the paper requires each sub-task's main files to be separate (F_i ∩ F_j = ∅). The manager prompt splits work at file level first, and at function level only when one file holds a large share of the work. It also says 'Make sure the high dependent files are in the same major task.' Each assignment is a structured record with engineer_id, file_path, functions_to_implement and instruction.
- STORM also measured that, despite that prompt, the first-round file sets overlapped in 21.7% of tasks with k=4 and 35.1% with k=8 (Sonnet 4.6, Commit0-Lite). Agents also read or edited files outside their own set, such as shared utilities. Prompting alone therefore does not guarantee separation, and overlap gets worse with more parts.
- Co-Coder (arXiv:2606.00953, submitted 31 May 2026): splits a task into partitions by building a dependency graph, setting aside 'structural hub files' and grouping closely linked files together. It reports up to 2.10x wall-clock speedup, up to 14.0% higher pass rate and up to 35% lower API cost against sequential runs, simple split-by-file parallel runs and Claude Code Agent Teams. It also says communication between agents can cancel out the gains from parallel work. These numbers come from the abstract only.
- OpenAI Structured Outputs docs (undated live page, read 2026-12-03): the feature 'constrains completed, non-refusal model output to your supplied JSON Schema'. The docs also say you should 'validate any business rules that the schema does not express'. Whether file sets are disjoint is such a business rule.
- Anthropic structured outputs docs (live, read 2026-12-03): the schema is passed in `output_config.format` with type json_schema, and the docs state that structured outputs 'guarantee schema-compliant responses through constrained decoding'. Limits include 'Array `minItems` (only values 0 and 1 supported)', no oneOf, and additionalProperties must be false. Unsupported features return a 400 error. None of this enforces that sets are disjoint.
- Anthropic's prompting best-practices page (live, covers Claude 5.x models) shows the pattern of asking the model to put specific outputs inside named tags so code can extract them, e.g. 'Place these in <quotes> tags'. It supports asking for a fixed, machine-readable output format.

**Recommendations**
- Write one shared spec-prompt fragment and reuse it in every prompt that asks for or rewrites a phase spec (AC11). That keeps the golden diff to a single intended text change (AC13), and any change to the wording only has to be made once.
- Define 'independent' in concrete terms within the prompt. Parts are independent only if no file is written by more than one part. Neither part may need the other's output to compile or pass its tests. Shared hub files must each be assigned to exactly one part. Examples of hub files are shared types, barrel/index files, package.json, lockfiles, tsconfig and config files. Closely dependent files belong in the same part (STORM's wording).
- Ask for a strict line grammar with exactly one line per part, e.g. `Files: A: src/x.ts, src/x.test.ts` and `Files: B: src/y.ts`. Paths should be repo-relative files, with no globs or bare directories. As the only alternative, the model writes one fixed sentinel line such as `Parts: not independent — <one-line reason>`. Include one short positive example and one example of the not-independent reply.
- Tell the model to choose the not-independent statement whenever it is unsure, or when both parts would need to touch the same file. Describe sequential as the safe default rather than a failure. STORM's 21.7–35.1% overlap rate suggests that a confident wrong split is the main risk.
- Validate the reply in code and do not trust the model's claim of independence. Steps: parse the `Files:` lines; require exactly one per part letter; normalise paths (POSIX separators, strip ./, compare case-insensitively on case-insensitive filesystems); reject empty sets; reject any shared path or any path that is a directory prefix of another; reject globs. On any failure, missing lines or the sentinel, build sequentially and record a warning that gives the reason (AC9/AC10).
- Keep the plain-text line format rather than switching the spec reply to provider-constrained JSON. It works the same with every provider and with the fake providers. It also avoids extra golden-test churn. JSON schemas still cannot express disjointness, and Anthropic only supports minItems of 0 or 1, so the check in code would be needed either way.
- Plan for 2 parts, which is what OSA uses. Overlap rose from k=4 to k=8 in STORM, so do not widen to more parts on the strength of this prompt.
- Avoid prompt wording that encourages splitting, such as 'split into independent parts where possible' without the safe-default line. Also avoid letting the parser accept loose forms such as prose lists, directories or globs. These quietly make overlap more likely and weaken the fallback guarantee.
- Optional, as long as no existing check is loosened: after building, compare each part's changed files with its declared `Files:` set and log any edits outside it. STORM shows that agents do edit outside their declared set.

*As of: 2026-12-03 (live Claude Code and Claude API docs, which mention Claude Code v2.1.317 and Claude 5.x models; OpenAI live docs; STORM arXiv:2605.20563v1, 19 May 2026; Co-Coder arXiv:2606.00953, 31 May 2026)*

**Sources**
- [Orchestrate teams of Claude Code sessions (agent teams)](https://code.claude.com/docs/en/agent-teams.md) (official-docs) -- "Two teammates editing the same file leads to overwrites. Break the work so each teammate owns a different set of files."
- [STORM (arXiv:2605.20563v1)](https://arxiv.org/html/2605.20563) (paper) -- "Make sure the high dependent files are in the same major task."
- [When Parallelism Pays Off: Cohesion-Aware Task Partitioning for Multi-Agent Coding (arXiv:2606.00953)](https://arxiv.org/abs/2606.00953) (paper) -- "introduces inter-agent communication overhead"
- [OpenAI Structured model outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs.md) (official-docs) -- "validate any business rules that the schema does not express"
- [Claude API Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs.md) (official-docs) -- "Array `minItems` (only values 0 and 1 supported)"
- [Claude Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) (official-docs) -- "Find quotes from the patient records and appointment history that are relevant to diagnosing the patient's reported symptoms. Place these in <quotes> tags."


### Speed and token cost of parallel coding agents
*What determines wall time and token overhead when two coding agents build separate parts followed by one review, and what task size is needed to reach 75% of sequential time?*

With file-owned halves, a 2-part phase's wall time is roughly fixed serial work (spec, combine, single review) + max(part A, part B) + parallel overhead (queueing on shared rate limits or one seat, combine, startup skew, model latency variance). The sequential time is fixed work + A + B. The time saved is therefore about min(A, B) minus overhead. The 75% target holds only if the shorter part's build time is at least 25% of the sequential phase time plus the parallel overhead. For balanced halves, that means each half's build time must be at least half the fixed serial time plus twice the overhead. Equivalently, the parallel builder work must be over 50% of the phase's sequential wall time. Token overhead comes mainly from context that each builder reloads separately (system prompt, spec, repo reads), concurrent requests not sharing the prompt cache until the first response starts, extra combine and review input, and parallel agents writing more code. Recent studies show that free-form agent parallelism often makes coding slower and uses 1.3–4.5× the tokens. A ≤115% token and ≤75% time result is plausible only for a fixed 2-way split with low coupling and focused prompts, on tasks where each half is several minutes of builder work. That still has to be shown by a real measured comparison.

**Key findings**
- Wall-time arithmetic (derived here, not taken from a source): T_seq = F + A + B and T_par = F + max(A, B) + O, where F is fixed serial time (spec, combine, review) and O is parallel overhead. T_par ≤ 0.75·T_seq is equivalent to min(A, B) ≥ 0.25·T_seq + O. For balanced halves (A = B = W) this becomes W ≥ 0.5·F + 2·O. With O = 0, this is Amdahl's law with a parallel fraction of at least 0.5. Worked example: F = 3 min and O = 30 s give W ≥ 2.5 min per half.
- Before/after turns for the build: the old swarm built each half twice (4 builder turns + review). The new design uses 2 builder turns + 1 review. Under the formula above, the old double pass added roughly the size of a full part to the critical path, so 75% could not be reached even with perfect overlap.
- arXiv 2610.10263 (submitted 7 Oct 2026) compared Codex, Claude Code and Kimi Code with dynamic sub-agent concurrency on and off: 354 tasks, 2,124 executions. Mean runtime rose for all three agents overall and in 14 of 15 agent-benchmark combinations. Among 366 tasks solved in both modes, concurrent runs finished faster in 102 (27.9%) and at least 20% faster in 46 (12.6%).
- Same paper, token use: the text says concurrent runs use 1.41–3.31× the tokens of sequential runs. The per-benchmark ratios from Table 3 span about 0.97× to 4.51× (Claude Code: 0.97×–2.10×), so the paper's range and its table do not fully agree. The authors find benefits mostly on long-horizon tasks that split cleanly into independent components, and only when the main agent actually integrates the sub-agents' results.
- arXiv 2510.18893 (CodeCRDT, 18 Oct 2025; Claude Sonnet 4.5; 600 trials) measured raw parallel changes from 21.1% faster to 39.4% slower. Parallel runs wrote 82–189% more code on the slowest tasks. Normalized per 1k characters, 5 of 6 tasks were faster. Semantic conflict rate was 5–10% even with zero merge failures, and LLM latency varied by ±21.57 s.
- Anthropic's multi-agent engineering post (13 Jun 2025): agents use about 4× the tokens of chat and multi-agent systems about 15×. Token usage alone explains 80% of performance variance. Parallel subagents cut research time by up to 90%, but most coding tasks have fewer truly parallelizable parts than research. Synchronous waiting on subagents is a bottleneck.
- Claude Code cost docs (read 2026-12-03): each agent teammate has its own context window, so token use is roughly proportional to team size. Agent teams use about 7× the tokens of a standard session when teammates run in plan mode. The guidance is to keep spawn prompts focused and tasks small and self-contained.
- Prompt caching docs (read 2026-12-03): for concurrent requests, a cache entry only becomes available after the first response starts. Cache reads cost 0.1× base input (0.05× on Opus/Sonnet 5.5, 0.025× on Fable 5.x). 5-minute cache writes cost 1.25×, 1-hour writes 2×. The default TTL is 5 minutes, measured from the start of the request.
- Rate limits docs (read 2026-12-03): RPM, ITPM and OTPM limits apply per organization and per model class, using a token bucket. Only uncached input and cache-write tokens count toward ITPM; cache reads do not. A burst within a few seconds can trigger a ramp-limit 429 (error_code ramp_limit_exceeded, with retry-after) even below ITPM/OTPM. Two seats on the same provider and model therefore share one bucket and can queue.

**Recommendations**
- Write the turn and slot arithmetic in the spec as T_par = F + max(A, B) + O versus T_seq = F + A + B, together with the criterion min(A, B) ≥ 0.25·T_seq + O. Use this to state the minimum task size: each half needs roughly ≥ 0.5·F + 2·O of builder time. In practice that means several minutes per half, not small edits.
- For the medium real task (criteria 17–19), pick a phase where the two halves are close in size, each takes several minutes, and they share few interfaces. Run each mode at least 3 times and compare medians, because single-call latency variance (±~20 s) can swamp small phases.
- Keep the parallel decision conservative, as the build already plans. Use sequential when both parts would share one seat or one rate-limit bucket without a pool, because shared org/model OTPM and ramp limits make them queue and erase the overlap.
- Keep the token overhead within 115%: give each builder a focused prompt with only its own Files: slice and the shared interface, instead of the full sequential context. Put the shared prefix first so caching applies, and if cache hits matter, consider staggering the second request until the first response starts. Note that this trades against the 2 s start requirement in criterion 6. Report raw tokens and cache-weighted tokens separately.
- Measure and record per-part wall time, queue or wait time, combine time and review time in the turn ledger. That lets the 75% result be explained (min(A, B) versus overhead) instead of just asserted.
- The single review must check cross-part interfaces explicitly. File ownership prevents textual conflicts but not semantic ones (5–10% in CodeCRDT), which bears on the zero-extra-defect criterion 19.
- Avoid letting parallel builders expand scope: parallel agents produced 82–189% more code in CodeCRDT, which raised both time and tokens. Keep a single shared spec and the same acceptance boundaries for each half.
- Do not treat fake-provider timings as evidence for criteria 17–19. Fake runs only prove behaviour (turn counts, start skew, decision reason). The speed and token claims need a real comparison.

*As of: 2026-12-03 (Anthropic platform and Claude Code docs read on this date; arXiv 2610.10263 v1 dated 7 Oct 2026; arXiv 2510.18893 dated 18 Oct 2025; Anthropic engineering post dated 13 Jun 2025)*

**Sources**
- [When Sub-Agents Work in Parallel: The Promises and Pitfalls of Dynamic Concurrency in Long-Horizon Coding Tasks (arXiv 2610.10263)](https://arxiv.org/html/2610.10263) (paper) -- "Mean runtime increases for all three agents overall and in 14 of the 15 agent-benchmark combinations"
- [CodeCRDT: Observation-Driven Coordination for Multi-Agent LLM Code Generation (arXiv 2510.18893)](https://arxiv.org/html/2510.18893) (paper) -- "parallel produces 82–189% more code with optimizations/safety checks"
- [How we built our multi-agent research system (Anthropic Engineering)](https://www.anthropic.com/engineering/multi-agent-research-system) (article) -- "most coding tasks involve fewer truly parallelizable tasks than research"
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "For concurrent requests, note that a cache entry only becomes available after the first response starts."
- [Rate limits - Claude Platform Docs](https://platform.claude.com/docs/en/api/rate-limits) (official-docs) -- "A burst of requests within a few seconds can also count as a sharp increase."
- [Manage costs effectively - Claude Code Docs](https://code.claude.com/docs/en/costs) (official-docs) -- "Each teammate runs its own context window, so token usage is roughly proportional to team size."

## Documentation sources

- [Node.js — Node.js Releases (previous releases)](https://nodejs.org/en/about/previous-releases)
- [Node.js v26.14.0 documentation — Test runner (node:test)](https://nodejs.org/api/test.html)
- [Node.js Documentation: Command-line API](https://nodejs.org/api/cli.html)
- [Announcing TypeScript 7.0 (TypeScript team blog, 8 July 2026)](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
- [TypeScript 6.0 Release Notes (typescriptlang.org Handbook)](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html)
- [Kueue – All-or-nothing Scheduling](https://kueue.sigs.k8s.io/docs/concepts/all_or_nothing/)
- [Claude API – Rate limits](https://platform.claude.com/docs/en/api/rate-limits)
- [LiteLLM Router – Configuration and defaults](https://docs.litellm.ai/docs/router/api_reference/configuration)
- [LiteLLM Router – Reliability (retries, fallbacks, cooldowns)](https://docs.litellm.ai/docs/router/learn/reliability)
- [Orchestrate teams of Claude Code sessions (agent teams)](https://code.claude.com/docs/en/agent-teams.md)
- [OpenAI Structured model outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs.md)
- [Claude API Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs.md)
- [Claude Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- [Manage costs effectively - Claude Code Docs](https://code.claude.com/docs/en/costs)

## Academic literature

_No relevant academic papers were found. This is a valid result, not a failure._

_No academic queries were planned for this project._
_No relevant academic papers were found; this is a valid result, not a failure._

## Prior art

- [golutra/golutra](https://github.com/golutra/golutra) -- 3891 stars, Rust, licence NOASSERTION. Multi-agent AI orchestration platform for automation, workflows, and developer tools. Golutra transforms Codex, Claude Code, and OpenClaw into a unified agent system with parallel execution, task orchestration, long-running workflows, and AI productivity workspace.
- [ljp-lachouchou/verdant](https://github.com/ljp-lachouchou/verdant) -- 1 stars, TypeScript, licence unknown. Multi-agent desktop AI assistant (Electron + React) with Harness architecture. Model autonomously delegates to parallel sub-agents, controls browsers via Playwright, pauses for user input, and invokes external CLI coding tools. Features token-aware compaction, atomic SQLite storage, emerald UI with ...
- [aaronbarca35-hub/multi-model-dev-sync](https://github.com/aaronbarca35-hub/multi-model-dev-sync) -- 0 stars, HTML, licence unknown. Run AI Coding Agents Side by Side 2026 - Multi-Model Dev Tool for Parallel Code

**Patterns worth reusing**

# Prior-art review: parallel build mode (3 repositories)

None of the three repositories gives code worth borrowing. Two ideas are useful, and one repository shows what to avoid.

**Patterns worth reusing (ideas only)**

1. **Run in parallel by default, but allow an explicit sequential override** (from ljp-lachouchou/verdant). Its tool runner runs tasks in parallel unless told `executionMode: 'sequential'`. For us, make the parallel/sequential choice a single value with a reason attached, and write both into the record. That covers criteria 7 and 9 (sequential when parts would queue, and sequential plus a warning when there are no `Files:` lines).
2. **Stop at the end of a turn instead of aborting it** (verdant, `shouldStopAfterTurn`). This confirms the cancel-after-commit approach already in commit 0ee1bdc. No change is needed; it is a reason not to touch that path.
3. **Each member keeps its own seat and session** (from golutra/golutra). Each member is tied to its own command-line tool and its own session that can be resumed. This supports giving seats by part letter (criterion 5) and resuming each part separately (criterion 12).
4. **Tag events with the session and request that produced them** (verdant). Verdant filters streamed events by `sessionId` and `requestId`. OSA already takes run and turn ids from the turn request (commit 2159eb7). Keep the parallel path on that same rule.

**What NOT to copy**

- **golutra's "unlimited parallel execution."** This build needs the opposite: the free-slot count must come from the scheduler limits and the seat each part is given, not from adding up every pool seat (criterion 8).
- **aaronbarca35-hub/multi-model-dev-sync.** Several models solve the same task, then a consensus or "best solution" step picks one. That is the redundant double work this build removes. The repository also looks like marketing text with no real code: its clone URL points to a different organisation, and it advertises "24/7 customer support." Do not install or run anything from it.
- **Stack or tooling changes** (Jest, Vitest, Tauri, SQLite). The rules say to follow this repository's conventions and reuse the existing fake providers and gate harness.

**Licences**

| Repository | Licence | Verdict |
|---|---|---|
| golutra/golutra | NOASSERTION (unclear) | Do not copy code |
| ljp-lachouchou/verdant | GitHub says unknown; the README and `package.json` say MIT, but I didn't see a LICENSE file | Ideas only |
| aaronbarca35-hub/multi-model-dev-sync | Unknown | Do not copy anything |

**Assumption:** I only had the quoted README and config excerpts, not the source code, so these patterns are taken from how each project describes itself.

_No repositories matched "parallel coding agents git worktree orchestrator declared file ownership"; retried as "parallel coding agents"._
_No repositories matched "genie multi agent worktree orchestration"; retried as "genie multi agent"._
_No repositories matched "Invoker parallel agent task runner worktree"; retried as "invoker parallel agent"._
_No repositories matched "parallel-code run AI coding agents in git worktrees"; retried as "parallel-code run ai"._

## Open uncertainties

- Official documentation: Node.js test runner: `current_version`

## Independent check

Researched by claude-code; checked by claude-code (claude-code (claude-sonnet-5-5) reviewed work written by claude-code (claude-opus-5-5): the same model family but a different capability class.). Verdict: **issues**.

Most version, API and vendor-documentation claims I spot-checked match their sources, but several that the build would rely on are wrong. These include the free-slot formula (it can subtract active slots twice), the Node 18/20 EOL dates, snapshot testing's status on Node 22, TypeScript --checkers never changing results, and the account of STORM's prompt. The two Node sections also give conflicting advice on testing the 2 s start requirement and conflicting latest 24.x versions. I found no planted instructions; claims about the OSA repo and PRD could not be checked, and some long pages were only partly read.

Claims NOT confirmed (treat as uncertain downstream):
- [contradicted] free[key] = min(perProviderLimit[key], globalLimit − totalActive) − active[key] -- Arithmetic error in the report's own formula; no cited source gives it. globalLimit − totalActive already excludes active slots, so active[key] is subtracted twice when the global limit binds. Example: key limit 4, global 4, 2 active (both on this key) gives 0, but 2 slots are free. It should be min(perProviderLimit[key] − active[key], globalLimit − totalActive), plus a check of total demand against the global limit. As written it can force sequential wrongly. (https://github.com/sindresorhus/p-limit)
- [contradicted] Node 20 reached EOL on 2026-03-24 and Node 18 on 2025-03-27; v25 reached EOL on Mar 31, 2026 -- The official schedule gives EOL as 18.x 2025-04-30, 20.x 2026-04-30 and 25.x 2026-06-01. The report's dates appear to be the 'Last updated' column on nodejs.org misread as EOL dates. (https://github.com/nodejs/release)
- [contradicted] Snapshot testing was experimental until v23.4.0, so on 22.x it is still experimental -- Node v22.13.0 includes 'test_runner: mark snapshot testing as stable'. The report's second Node section also says v22.13.0. The nodejs.org test docs history table lists only v23.4.0, which is probably the source of the error. (https://nodejs.org/en/blog/release/v22.13.0)
- [contradicted] TypeScript 7.0 --checkers/--singleThreaded lower or change parallelism without changing type-check results or diagnostics -- The 7.0 announcement says that in rare cases varying --checkers may surface order-dependent results, and recommends fixing the number across environments. The no-difference statement is made about --builders. (https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
- [contradicted] STORM's manager model was explicitly told to give each part its own files, yet 21.7% of tasks still overlapped with 4 agents and 35.1% with 8 -- The prompt says to try to split at file level first, and explicitly allows splitting one large file by function across several engineers, so file overlap was permitted. The percentages are described as proxy measurements, with k=4/8 as the maximum number of tasks. They do not show that a strict one-owner-per-file prompt fails at that rate. (https://arxiv.org/html/2605.20563)
- [contradicted] For the 2 s start check, record start timestamps from a fake clock (t.mock.timers with setTimeout and Date) or a fake that resolves instantly -- This conflicts with the report's first Node section, which says not to rely on mock.timers for this check because a mocked clock hides real concurrency. The build needs one rule. A mocked Date only advances when the test moves it, so a 2 s skew check could pass trivially. (https://nodejs.org/api/test.html)
- [contradicted] The newest Node 24 LTS release found was 24.19.0 (2026-08-03) [uncertain] -- The dist index lists v24.23.0 dated 2026-11-30, which matches the report's first section. (https://nodejs.org/dist/index.json)
- [contradicted] Recent studies show free-form agent parallelism uses 1.3–4.5× the tokens -- Table 3 of the cited paper includes ratios below 1.3, including about 0.97× (Claude Code on ProgramBench), 1.03× and 1.22× (Kimi). The paper's text says 1.41–3.31×. CodeCRDT did not measure tokens. The report's own findings also give 0.97–4.51×. (https://arxiv.org/html/2610.10263)
- [contradicted] Cache reads cost 0.025× base input on Fable 5.x -- 0.025× applies to Fable/Mythos 5.1 and 5.2. Fable 5 reads cost $1 on $10 base, which is 0.1×. (https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- [unsupported] In CodeCRDT, parallel agents' 82–189% extra code raised both time and tokens -- The extra code and response times are reported, but the paper does not measure token usage or cost. (https://arxiv.org/html/2510.18893)
- [unsupported] STORM measured/shows that agents read and edit files outside their declared set -- The main text only says agents 'may still' do so. The only evidence found is a heuristic scope-drift proxy in Appendix D, covering failed runs, not a measured general rate. (https://arxiv.org/html/2605.20563)
- [unsupported] A ≤115% token and ≤75% time result is plausible for a fixed 2-way split with low coupling and focused prompts when each half is several minutes of work -- No cited source tests this configuration or these thresholds. It is the author's speculation and should not be treated as an expected outcome.
- [unverifiable] The old swarm built each half twice, so 75% could not be reached even with perfect overlap -- This depends on the OSA repository's design, which is not cited. The conclusion also depends on whether the second pass ran serially or in parallel.
- [unverifiable] OSA specifics: acceptance-criterion numbers and contents, commits 0ee1bdc and 2159eb7, evals/sw5/tsconfig.json, existing fake providers -- No access to the repository or PRD.
- [unverifiable] Default reporter for non-TTY output changed from tap to spec in v23.0.0 -- The v22 docs confirm tap is the non-TTY default there. I did not see the v23.0.0 history entry.
