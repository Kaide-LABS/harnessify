# PHASE_11_SPEC.md -- Antigravity CLI as a third provider identity

## §0 Phase Plan Header

**Phase 11 of 11.** This is the blueprint for Phase 11 only. It is built from the **modernised**
`multi-loopr-PRD.md` (Phase 11 pass, 2026-09-07 -- §3 item 1 as amended, §5 as amended, §5.1 B7 as
extended, §6.6, §7 I1/I3/I8, §8.10, §9 FM19-FM24, §10 row 11, and the
`## MODERNIZATION CHANGELOG -- 2026-09-07 pass` sections AF-AL), never from the pre-modernization
version.

**Provenance.** Phase 11 opens a seventh, separate feature series, confirmed via a fresh loopr
interrogation at `.loopr-state/antigravity-provider-feature/` -- Gate 1 (`baby_prd`) and Gate 2
(boundary) both confirmed, boundary hash `36be1405ddb69cb0d77dc75f0a95e0e3ae2e2dcdff870e10356bc16d25802d0d`.
It continues this project's existing phase numbering rather than restarting it, exactly as Phases
6-10 each did. `PHASE_1_SPEC.md` through `PHASE_10_SPEC.md` are historical records of shipped phases
and are **not modified, renamed, or renumbered** by this phase.

**The outcome, in one sentence.** An operator who already uses Google's Antigravity CLI can select
`"antigravity-cli"` as executor or reviewer inside `multi-loopr run` and `multi-loopr drive` -- with
config validation, role pinning, prompt construction, process invocation, result interpretation,
chat-log capture, and boundary/conformance checks all working exactly the way they do for
`claude-code` and `codex-cli` today -- and no existing two-provider setup changes behaviour in any
way as a result.

**The one thing this phase is most likely to get wrong**, stated up front so it cannot be missed:
this is **not** a pure adapter addition. Widening `PROVIDER_IDS` from two members to three breaks six
pieces of shipped code that read the global enum where they meant *this run's own two providers*
(PRD `## MODERNIZATION CHANGELOG` §AH). The worst of them silently collapses both executor slots onto
`claude-code`, destroying the cross-provider handoff that is acceptance criterion 1 of the entire
project -- **while still reporting success**. §6.1 and §7 FM-P21/FM-P11a exist for that defect
specifically. An implementation that adds `src/adapters/antigravity-cli.ts` and stops has not
completed this phase; it has broken the product.

**The one thing this phase cannot assume**, also stated up front: the Step 10 pass was **blocked**
from executing a live `agy -p` smoke test under a piped, non-TTY stdout (PRD §8.10.1). The invocation
shape in §4 is derived from the installed binary's own `--help`, from `agy changelog`, and from
Google's official headless documentation -- all primary sources -- but it has **not** been observed
producing real bytes on a real pipe. §8 AC-A5 makes that observation a **blocking** acceptance
criterion, and §7 FM-P20b specifies the HALT-and-escalate path if the real binary rejects the shape.
Do not silently substitute a different shape.

---

## §1 Files Added or Modified

### §1.1 Added (2 files)

| # | Path | Purpose |
|---|---|---|
| A1 | `src/adapters/antigravity-cli.ts` | `AntigravityCliAdapter` -- the third `ProviderAdapter` implementation. Drives `agy` in print mode over the NDJSON-stdin / `stream-json`-stdout contract. Mirrors `claude-code.ts` and `codex-cli.ts` in shape, file-header-comment style, and exported surface. |
| A2 | `src/adapters/antigravity-cli.test.ts` | Its unit tests, mirroring `claude-code.test.ts`/`codex-cli.test.ts` structure exactly: one `assertAdapterConformance()` call against a locally-built `TurnRequest` fixture, plus provider-specific `preflight`/`buildInvocation`/`interpretResult` tests. Uses `node:assert/strict` and `import type` -- both CONFORM per the confirmed brownfield classification. |

### §1.2 Modified -- production source (10 files)

| # | Path | Change | Why (PRD ref) |
|---|---|---|---|
| M1 | `src/domain/run.ts` | `PROVIDER_IDS` gains `"antigravity-cli"`. RP1/RP2/RP4 refinements re-based from `PROVIDER_IDS` onto `c.executor_providers`. Two new refinements RP5, RP6. | §6.6, §7 I8, §AH items 2-3 |
| M2 | `src/domain/driver.ts` | The same four re-based refinements plus the same two new ones on `DriveConfig`, kept byte-identical in substance to `RunConfig`'s (its own doc comment already promises this). | §6.6, §AH item 3 |
| M3 | `src/dispatch/plan.ts` | `otherProviderId` replaced by `otherExecutorProvider(config, id)`. Executor pool and pinned-reviewer lookup re-based from `PROVIDER_IDS` onto `config.executor_providers`. | §6.6, §AH items 1-2 |
| M4 | `src/adapters/registry.ts` | Third entry `"antigravity-cli": new AntigravityCliAdapter()`. Stale "two-entry"/"never more" doc comment corrected. | §10 row 11 |
| M5 | `src/adapters/conformance.ts` | `effortValueSetFor`'s binary ternary replaced by a total `Record<ProviderId, readonly string[]>`. New `antigravity-cli` forbidden/required-flag branch in check 5. | §7 I8, §AH item 4, FM22/FM23/FM24 |
| M6 | `src/verify/preflight.ts` | `PROVIDER_VERSION_RANGES` and `PROVIDER_COMMAND` gain a third entry. New `observeAntigravityHeadlessAuth()` + `interpretAntigravityAuthInputs()`. `checkProviderAuth`'s `if`/`else` and the three remediation ternaries replaced by exhaustive dispatch. `runPreflight`'s `ok` re-derived via `MIN_HEALTHY_PROVIDERS`. | §7 I8, FM19, FM21, §AH items 5-6 |
| M7 | `src/verify/boundary-rules.ts` | B7's `pattern` extended with `gemini-<digit>` and `gpt-oss` alternatives. `description` updated to match. | §5.1 B7 as extended |
| M8 | `src/dispatch/run-loop.ts` | `runExtendedPreflight` gains a per-run provider-health check over the run's own active provider set. | FM21 |
| M9 | `src/cli/doctor.ts` | Only if its own human-readable rendering hardcodes two provider rows or a two-provider verdict sentence. Verify; change only what is actually hardcoded. | FM21 |
| M10 | `README.md` | Provider list updated from two to three, with the headless-auth prerequisite for Antigravity stated. | §10 row 11 |

### §1.3 Modified -- tests (mandatory; a green suite that was not updated is a defect signal)

| # | Path | Required change |
|---|---|---|
| T1 | `src/dispatch/plan.test.ts` | `otherProviderId` tests replaced by `otherExecutorProvider` tests. **Add** the regression test that would have caught §AH item 1: a three-member `PROVIDER_IDS` with **no** `role_pins` must still produce `[execA, execB]` from `executor_providers`, never a collapse. |
| T2 | `src/verify/preflight.test.ts` | Antigravity version-range and auth-probe cases. **Add** the FM21 regression: a summary in which `antigravity-cli` is absent and the other two are healthy must yield `ok === true`. |
| T3 | `src/adapters/registry.test.ts` | Third registry entry asserted; `Object.keys(ADAPTER_REGISTRY)` length and key-set assertions updated. |
| T4 | `src/cli/run.test.ts`, `src/cli/drive.test.ts`, `src/cli/main.test.ts`, `src/cli/evidence.test.ts` | Any fixture or assertion that enumerates providers, asserts a two-element list, or asserts an exact zod error message from RP1/RP2/RP4. |
| T5 | `src/domain/driver.test.ts`, `src/domain/relay.test.ts`, `src/domain/chat-log.test.ts` | Same: enum-membership and refinement-message assertions. |
| T6 | `src/dispatch/run-loop.test.ts`, `src/dispatch/turn.test.ts`, `src/dispatch/prompt.test.ts`, `src/dispatch/record.test.ts`, `src/dispatch/artifacts.test.ts`, `src/dispatch/acceptance.test.ts`, `src/dispatch/driver-loop.test.ts`, `src/dispatch/chat-log.test.ts` | Same. `prompt.test.ts` in particular asserts the rendered legal-`provider` list, which now has three members. |
| T7 | `src/mcp/tools/run.test.ts`, `src/mcp/tools/drive.test.ts` | Same, for the MCP tool input schemas (which derive from the zod schemas and widen automatically -- assert that they did). |
| T8 | `src/verify/continuity.test.ts`, `src/util/paths.test.ts`, `src/util/exec.test.ts`, `src/adapters/claude-code.test.ts`, `src/adapters/codex-cli.test.ts` | Same; mostly fixture-literal updates. `claude-code.test.ts`/`codex-cli.test.ts` must still pass **unchanged in behaviour** -- see §8 AC-R1. |

### §1.4 Modified -- public documentation (1 file, and it is not optional)

| # | Path | Required change |
|---|---|---|
| D1 | `docs/index.html` lines ~165-166 | The published claim currently reads: *"**Wired up today: Claude Code and Codex CLI.** That's an adapter count, not an architectural ceiling -- adding a third provider is a new adapter behind the existing…"*. Update it to name **three** wired-up providers, and correct the framing to the narrower true one PRD §6.6 establishes: the provider **port** is stable and no layer above the adapters was redesigned, **but** adding the third identity also required correcting five arity-2 assumptions outside `src/adapters/**`. Do not delete the claim and do not leave it as-is; state what actually happened. |

**Why D1 is in scope rather than a nicety.** The confirmed soft context for this build named this exact
public claim as a watch-out and asked that any unexpectedly invasive change be *surfaced honestly rather
than quietly under-reported to make the public framing look more accurate than the code actually is*.
The Step 10 pass found five such changes (§AH). Shipping them while leaving a now-known-inaccurate
public claim standing is precisely the under-reporting that was flagged.

### §1.5 Explicitly NOT modified

`src/ports/provider-adapter.ts` (the port is unchanged -- that is the point), `src/domain/relay.ts`,
`src/domain/chat-log.ts`, `src/domain/roles.ts`, `src/domain/tiers.ts`, `src/domain/errors.ts`,
`src/verify/continuity.ts`, `src/verify/commits.ts`, `src/verify/git.ts`, `src/verify/boundary.ts`
(the scanner; only the **rule table** M7 changes), `src/dispatch/prompt.ts` (it already reads
`PROVIDER_IDS` at runtime and widens correctly -- **verify this, do not edit it**),
`src/dispatch/turn.ts`, `src/dispatch/record.ts`, `src/dispatch/artifacts.ts`,
`src/dispatch/acceptance.ts`, `src/dispatch/chat-log.ts`, `src/dispatch/driver-loop.ts`,
`src/dispatch/driver-state.ts`, `src/mcp/**`, `src/setup/**`, `src/cli/setup.ts`, `src/util/**`,
`package.json`, `tsconfig.json`, `tsconfig.build.json`, and every
`PHASE_1_SPEC.md`--`PHASE_10_SPEC.md`.

**A `package.json` diff in a Phase 11 review is a defect signal, not an expected change** (PRD §7 I1
Phase 11 dependency note; boundary rule B2).

---

## §2 Dependencies

### §2.1 Runtime dependencies -- UNCHANGED, and not negotiable

```json
"dependencies": {
  "@modelcontextprotocol/sdk": "1.30.0",
  "zod": "4.4.3"
}
```

Exactly two, exactly as Phase 8 left them. **Phase 11 adds none and is not authorized to.** Boundary
rule B2 fails the build (`multi-loopr doctor --boundary`, exit `7`) on any third key. If an
implementation concludes it needs a library -- an NDJSON parser, a JSON-streaming parser, a Go-duration
formatter, an INI/JSON settings reader, a process-spawn helper -- that is a **HALT-and-escalate**
condition (`## OPEN ARCHITECTURE QUESTIONS`), never a silent third entry. None is needed: `JSON.parse`,
template literals, `node:fs/promises`, `node:os`, `node:path`, and the existing `runProcess()`
(`src/util/exec.ts`) cover every requirement in this spec.

### §2.2 Dev dependencies -- UNCHANGED

```json
"devDependencies": { "@types/node": "26.2.0", "typescript": "7.0.2" }
```

### §2.3 Toolchain -- UNCHANGED

Node `>=24.0.0` (observed `v24.15.0`), git `>=2.40` (observed `2.54.0.windows.1`), test runner
`node:test`, no build step. All [VERIFIED-LOCAL] 2026-09-07.

### §2.4 Provider CLI version ranges -- one new entry

`PROVIDER_VERSION_RANGES` (`src/verify/preflight.ts`) becomes:

```ts
export const PROVIDER_VERSION_RANGES: Readonly<Record<ProviderId, { min: string; maxExclusive: string }>> = {
  "claude-code": { min: "2.1.200", maxExclusive: "3.0.0" },
  "codex-cli": { min: "0.128.0", maxExclusive: "1.0.0" },
  "antigravity-cli": { min: "1.1.20", maxExclusive: "2.0.0" },
};
```

The two existing rows are **unchanged**. `claude` `2.1.211` and `codex-cli` `0.147.0` were both
re-probed 2026-09-07 and remain in range -- no drift, no change (PRD §AF item 8).

**`1.1.20` is derived, not copied from what happens to be installed.** Four releases each contribute a
capability this adapter depends on, and the floor is the highest of them
(`docs/modernization_log.md` §3):

| Release | Capability this adapter depends on | Source |
|---|---|---|
| `1.1.13` | `GEMINI_API_KEY` + `modelProvider: "gemini"` headless mode -- acceptance criterion 3 | LOCAL `agy changelog` |
| `1.1.15` | `--input-format stream-json` reading NDJSON prompts from stdin -- §4's prompt channel | LOCAL `agy changelog` |
| `1.1.18` | Print mode no longer reporting a dropped agent-state stream as a clean success -- FM20 | LOCAL `agy changelog` |
| `1.1.20` | Print mode no longer treating benign tool errors and permission denials as fatal | DOC (public web) releases page |

Installed here: `1.1.20` [VERIFIED-LOCAL] `agy --version`. Latest released: `1.1.27` (2026-09-05).

**The Antigravity CLI is not a dependency of multi-loopr in any sense.** It is a Go-compiled standalone
binary the operator installs themselves; there is no npm package and nothing to pin in `package.json`
(PRD §7 I1 Phase 11 note).

---

## §3 Schemas (zod -- multi-loopr's `extra="forbid"` equivalent)

Every schema below is `z.strictObject(...)` per this project's established pattern -- an unrecognised
key is rejected, never ignored. **No schema's field list changes in this phase.** What changes is one
enum's membership and the object-level refinement set on two existing schemas.

### §3.1 `PROVIDER_IDS` / `ProviderId` / `ProviderIdSchema` (`src/domain/run.ts`)

```ts
/**
 * The provider CLIs multi-loopr can drive (PRD §5 as amended, §6.6). Three identities as of Phase 11.
 *
 * This is the set of providers multi-loopr *can* drive. It is NOT the set of providers any given run
 * uses -- that is always exactly two, and it is read from `RunConfig.executor_providers`, never from
 * this constant (PRD §7 I8). Any expression whose correctness depends on how many providers a run has
 * is reading the wrong thing if it reads this.
 */
export const PROVIDER_IDS = ["claude-code", "codex-cli", "antigravity-cli"] as const;
```

`ProviderId` and `ProviderIdSchema` derive from it unchanged. **Order matters and is fixed:** the two
existing members keep their existing positions, and the new member is appended last, so
`PROVIDER_IDS[0]`/`[1]` mean what they meant before and `PreflightSummary.providers` keeps its
documented "always in `PROVIDER_IDS` order" contract with the existing two rows in their existing
positions.

**Everything downstream that widens for free, verified rather than assumed** (do **not** edit any of
these): `RunConfig.reviewer_provider`, `RunConfig.role_pins`, `RunConfig.model_overrides`,
`DriveConfig`'s equivalents, `HandoffRecord.provider` (`src/domain/relay.ts`),
`ChatLogEntry.provider` (`src/domain/chat-log.ts`), every MCP tool input schema derived from these,
and `handoffRecordFieldSpecLines()`'s rendered legal-`provider` list (`src/dispatch/prompt.ts`, which
reads `PROVIDER_IDS` at runtime for exactly this reason and whose rendered text
`-- whichever of them appears in the handoff file name above` remains self-disambiguating with three
members).

### §3.2 `RunConfig` refinements (`src/domain/run.ts`) -- four re-based, two new

`RunConfigShape`'s **field list is unchanged**. Its `.refine()` chain becomes six links. Each is one
named rule, independently nameable and independently testable -- the existing idiom, extended, never a
combined boolean predicate.

**RP1 (re-based).** No provider eligible for the executor role.
```ts
.refine((c) => c.executor_providers.some((p) => c.role_pins?.[p] !== "reviewer"), {
  message: "role_pins must not pin every provider to reviewer -- no provider would be left eligible for the executor role (RP1)",
  path: ["role_pins"],
})
```

**RP2 (re-based).** No provider eligible for the reviewer role.
```ts
.refine((c) => c.executor_providers.some((p) => c.role_pins?.[p] !== "executor"), {
  message: "role_pins must not pin every provider to executor -- no provider would be left eligible for the reviewer role (RP2)",
  path: ["role_pins"],
})
```

**RP3 (unchanged).** Already reads `c.reviewer_provider` and `c.role_pins` only, never `PROVIDER_IDS`.
Keep byte-identical.

**RP4 (re-based).**
```ts
.refine(
  (c) => c.reviewer_provider === null ||
         c.executor_providers.every((p) => p === c.reviewer_provider || c.role_pins?.[p] !== "reviewer"),
  {
    message: "reviewer_provider disagrees with the provider role_pins has pinned to reviewer -- conflicting reviewer configuration (RP4)",
    path: ["reviewer_provider"],
  },
)
```

**RP5 (new).** The reviewer must be one of the run's own two providers.
```ts
.refine(
  (c) => c.reviewer_provider === null || c.executor_providers.includes(c.reviewer_provider),
  {
    message: "reviewer_provider must be one of executor_providers -- a run activates exactly two providers, and a reviewer outside that pair would make three (RP5)",
    path: ["reviewer_provider"],
  },
)
```

**RP6 (new).** Role pins may only name the run's own two providers.
```ts
.refine(
  (c) => c.role_pins === undefined ||
         Object.keys(c.role_pins).every((p) => (c.executor_providers as readonly string[]).includes(p)),
  {
    message: "role_pins may only name providers listed in executor_providers -- pinning a role to a provider this run does not activate has no effect and would silently mislead (RP6)",
    path: ["role_pins"],
  },
)
```

**Both new rules are vacuously true for every config that is valid today** -- with a two-member enum,
`executor_providers`' two distinct members *are* `PROVIDER_IDS`, so `includes` always held. They
change no shipped configuration's meaning. They exist so that the two-active-provider cap is enforced
deterministically at parse time rather than by the accident of the enum's size (PRD §6.6). This is a
**strictly stronger** guarantee than V1 had.

**Deliberately NOT added, and the omission is reasoned:** no refinement rejects a `model_overrides`
key naming a provider outside `executor_providers`. Such an override is inert, not incoherent, and
rejecting it would break a legitimate shared config an operator reuses across runs. Its *consequence*
is surfaced loudly at dispatch time as a `RunResult.warnings` entry (§6.5), never at parse time --
exactly the precedent `reviewerReviewedOwnWork` already set ("a structurally valid configuration whose
consequence is surfaced loudly, never rejected at parse time", `src/domain/run.ts`).

### §3.3 `DriveConfig` refinements (`src/domain/driver.ts`)

Identical treatment: RP1/RP2/RP4 re-based onto `c.executor_providers`, RP3 unchanged, RP5 and RP6
added with byte-identical predicates and byte-identical messages. `DriveConfigShape`'s field list is
unchanged. The file's own doc comment already promises these are "byte-identical in substance to
`src/domain/run.ts`'s `RunConfig` refinements" -- **keep that promise true**, and a reviewer should
diff the two `.refine()` chains against each other as a check.

### §3.4 Schemas explicitly unchanged

`HandoffRecord`, `FileRef`, `RepoRelPath`, `IsoUtc`, `ChatLogEntry` and its sub-schemas,
`DriverLogEntry`, `DriverStateIdSchema`, `DriverDecisionKindSchema`, `AuthProbeStateSchema`,
`RolePinSchema`, `ModelTierSchema`, `RELAY_SCHEMA_VERSION`, and every MCP tool input schema's own
declared shape. No `schema_version` anywhere is bumped: widening a `z.enum`'s membership is an additive
change to the set of accepted values, not a change to the record's structure, and every previously
written record still parses.

---

## §4 The provider's own invocation contract (this project's CLI equivalent of "API route signatures")

multi-loopr exposes no HTTP surface. The contract this phase must get exactly right is the argv/stdin/
stdout contract of the `agy` binary. Every fact below traces to
`docs/modernization_log.md` §9 and PRD §8.10.2.

### §4.1 The invocation `buildInvocation` must produce

**ARCHITECTURE DECISION -- 2026-09-07, superseding this section's original `--print` shape.** The
shape below was never executed against the real binary before this phase's own dispatch; the smoke
test in §8 AC-A5 falsified it. `PHASE_11_OPEN_ARCHITECTURE_QUESTIONS.md` records the full evidence:
against the installed `agy` v1.1.27, a bare `--print` immediately before another flag is consumed as
`--print`'s own value (`Error: --print took "--input-format" as its prompt`); FM-P20b's three
prescribed fallbacks (`--print ""`, `--print -`, `--prompt`) were each tried and each rejected with
exit code 2 for the same reason or its mirror (`--input-format stream-json` explicitly refuses a
non-empty command-line prompt value: `Error: --input-format stream-json reads prompts from stdin, so
a prompt given on the command line would be ignored`). A fourth shape, outside the prescribed ladder
because FM-P20b was written before this exact rejection text was known, was verified directly against
the real binary and is the one this section now specifies: `--print=` -- an explicit, attached, EMPTY
value. This clears agy's argv parser (a real `init` event, exit `0`) because it is neither "no value"
(which agy rejects: `flag needs an argument: -print`) nor "a value" (which `--input-format stream-json`
refuses outright) -- it is a third, distinct state agy's own flag library apparently only reaches via
the attached-empty-string form. This is a spec correction, not an adapter-level improvisation: the
normative shape below is now `--print=`, and `buildInvocation` conforms to it exactly, the same as it
would conform to any other version of this section.

```
command: "agy"
args (in exactly this order):
  --input-format   stream-json
  --output-format  stream-json
  --disable-slash-commands
  --dangerously-skip-permissions
  --effort         <low|medium|high>
  --print-timeout  <req.timeoutMs>ms
  [--model <req.modelOverride>]        // ONLY when req.modelOverride !== null
  --print=                              // MUST be last; MUST carry an explicit, empty, attached value
env:   {}                              // empty object; the additive-overlay contract does the rest
cwd:   req.repoDir
stdin: JSON.stringify({ event: "user", message: { content: req.prompt } }) + "\n"
```

**Fixed argument order is normative, not stylistic.** `buildInvocation` must be pure and two
structurally equal fixtures must produce a `deepStrictEqual` result (conformance check 4); a fixed
order is how that is achieved without relying on object-key iteration order.

**Every flag except `--model` is unconditional in every branch** -- an element of the array literal,
never pushed inside an `if`. This is the same structural guarantee `claude-code.ts` gives for
`--permission-mode bypassPermissions` / `--setting-sources project` / `--strict-mcp-config` /
`--allowedTools`, and `codex-cli.ts` gives for `approval_policy="never"` / `--sandbox workspace-write`
(PRD §9 FM7/FM8). A reviewer can confirm it by reading the array literal, with no branch analysis.

**Per-flag justification and failure mode averted:**

| Flag | Why it is there | Averts |
|---|---|---|
| `--print=` (last, empty attached value) | Print mode is the only non-interactive entry point; there is no `--headless` flag. Must be last and must carry an explicit empty value -- see this section's ARCHITECTURE DECISION above for why neither a bare `--print` nor a non-empty `--print <value>` is accepted by the real binary | FM-P20b |
| `--input-format stream-json` | The prompt goes on **stdin**, never argv. `agy --help` states verbatim: *"stream-json reads one NDJSON message per line from stdin and runs a turn for each; it requires `--output-format stream-json`"* | FM24b (Windows ~32,767-char argv wall; a reviewer prompt carries Step 12 text + a 20,000-char diff) |
| `--output-format stream-json` | Required by the line above, and its NDJSON event stream maps onto the line-scanning `interpretResult` pattern `codex-cli.ts` already established | FM20 |
| `--disable-slash-commands` | multi-loopr prompts embed loopr Step 11/12 text containing literal `/arxiv`, `/paper-search`, `/loop`; `agy` expands slash commands and skills in print mode | FM24a |
| `--dangerously-skip-permissions` | The analogue of `claude --permission-mode bypassPermissions` and `codex -c approval_policy="never"`. Without it a headless turn can end `WAITING` on an approval nobody is there to answer | FM7 |
| `--effort <tier>` | Abstract tier -> this provider's own effort enum (PRD §6.2) | FM4 |
| `--print-timeout ${req.timeoutMs}ms` | `agy`'s own default is `5m0s`; `RunConfig.turn_timeout_ms` defaults to 30 minutes and may be 2 hours. Omitting it lets the provider's internal bound truncate the turn *inside* the provider, so `RawInvocationResult.timedOut` stays `false` and the failure is misattributed | FM23 |
| `--model <slug>` | Operator-supplied only; `req.modelOverride` is "the only place a concrete model name may appear at runtime, and it is operator-supplied data, never source" | FM4 |

**`${req.timeoutMs}ms` is a valid Go duration literal** and is a pure function of `req` -- no clock
read, no arithmetic that could differ between calls. Emit the integer milliseconds followed by the
literal `ms`; do not convert to minutes or seconds.

### §4.2 Flags that must NEVER appear, under any `TurnRequest` value

| Never emitted | Because |
|---|---|
| `-c`, `--continue`, `--conversation` | Every turn is a **fresh conversation**. Carrying `agy`'s own conversation state across turns smuggles raw transcript context past PRD §6.4's ISOLATION RULE and §7 I5, through a channel no relay check can see because it never touches the `HandoffRecord`. **The trap:** in `agy`, `-c` is a short alias for `--continue`; in `codex exec`, `-c` is a config override. A copy-paste from `codex-cli.ts` lands `-c` here and silently enables continuation. FM22. |
| `--sandbox` | A **boolean** here (unlike Codex's `--sandbox <mode>`), documented as "terminal restrictions". An executor turn must run `git`; restricting the terminal breaks the commit history AC1's continuity check reads. Tool access is granted deliberately and explicitly by `--dangerously-skip-permissions`. |
| `-i`, `--prompt-interactive` | An interactive session in the run path. B5/AC2. |
| `--input-format text` | The default; emitting it would contradict `--input-format stream-json`. |
| `--output-format text`, `--output-format json` | Not the contract this adapter parses. |
| `--new-project`, `--project`, `--add-dir`, `--agent`, `--mode`, `--json-schema`, `--log-file` | Each is a behaviour multi-loopr has not specified and does not need. |
| Any `agy` subcommand (`mcp`, `models`, `plugin`, `update`, `install`, `remote-control`, `changelog`, `mic-serve`, `agent`, `agents`) | multi-loopr drives print mode only. `install`/`update` in particular would modify the operator's toolchain, which is out of scope by the confirmed boundary. |

### §4.3 The stdout contract `interpretResult` must parse

`--output-format stream-json` emits newline-delimited JSON. Three event types (DOC
https://antigravity.google/docs/cli/headless/):

| `event` | When | multi-loopr's use |
|---|---|---|
| `init` | once, at stream start | ignored |
| `step_update` | per step transition / text delta | ignored |
| `result` | once, at the end | **the decisive signal** |

The final `result` event carries a `status` from the closed set `SUCCESS`, `ERROR`, `CANCELED`,
`INTERRUPTED`, `INVALID`, `WAITING`, `RUNNING`. Only `SUCCESS` is a successful turn. `WAITING` in
particular means the run stalled on an approval -- a `--dangerously-skip-permissions` regression, and
exactly the FM7 class -- and must be reported as such, never as a timeout and never as a success.

**The `status` field is more specific than the exit code**, and the official docs say so directly.
`interpretResult` therefore checks the event stream **before** the exit code, which is the identical
ordering `CodexCliAdapter.interpretResult` already uses and for the identical reason.

### §4.4 The exported surface of `src/adapters/antigravity-cli.ts`

```ts
/** `agy --effort` accepted values. [VERIFIED-LOCAL] `agy --help` v1.1.20: "(low|medium|high)". */
export const ANTIGRAVITY_EFFORT_VALUES = ["low", "medium", "high"] as const;
export type AntigravityEffortValue = (typeof ANTIGRAVITY_EFFORT_VALUES)[number];

export class AntigravityCliAdapter implements ProviderAdapter {
  readonly id: ProviderId = "antigravity-cli";
  preflight(): Promise<PreflightReport>;
  resolveEffort(tier: ModelTier): AntigravityEffortValue;
  buildInvocation(req: TurnRequest): Invocation;
  interpretResult(raw: RawInvocationResult): TurnOutcome;
}
```

Exactly mirrors `CLAUDE_EFFORT_VALUES`/`ClaudeCodeAdapter` and `CODEX_EFFORT_VALUES`/`CodexCliAdapter`.
`ANTIGRAVITY_EFFORT_VALUES` **must** be exported: `src/adapters/conformance.ts` imports it (§6.4).

**Module-private (not exported):** `TIER_TO_EFFORT`. PHASE_1_SPEC.md §3.2 forbids this table living in
`src/domain/`, and PHASE_2_SPEC.md §3.3 deliberately does not share it between adapters because the
providers' effort value sets differ -- which is more true here than anywhere, since `agy`'s set has
three members where the other two have five.

### §4.5 Exit codes -- UNCHANGED

No new exit code. Antigravity failures flow through the existing modelled errors:
`TurnTimeoutError` for a timeout, `InternalError` for everything else, `ExitCode.PREFLIGHT_FAILED`
for an unhealthy required provider, `7` for a boundary violation, `9` for a B7 model-literal hit.

---

## §5 Migrations

**None.** No database, no persisted schema version, no on-disk format change.

Three near-migrations, each deliberately a non-migration:

1. **Existing `HandoffRecord` and `ChatLogEntry` files still parse.** Widening a `z.enum` adds an
   accepted value; it removes none. Every record written by every prior phase remains valid. No
   `schema_version` is bumped.
2. **Existing `RunConfig`/`DriveConfig` JSON files still validate.** RP5/RP6 are vacuously true for
   any config valid under the two-member enum (§3.2). An operator's config on disk needs no edit.
3. **No provider CLI is installed, updated, configured, or signed into.** The operator installs `agy`
   themselves and configures its headless mode themselves. multi-loopr observes and reports (B6). In
   particular `multi-loopr setup` is **not** extended to install the Antigravity binary -- an explicit
   scope edge of the confirmed boundary.

---

## §6 Implementation Logic Flow

Deterministic anchors are marked **[DET]**. A [DET] function has no I/O, no clock, no randomness, and
no environment read beyond what its arguments carry -- so its behaviour is fully determined by its
inputs and it is unit-testable without spawning anything.

### §6.1 `src/dispatch/plan.ts` -- the correction that matters most

**`otherExecutorProvider(config, id)` replaces `otherProviderId(id)`. [DET]**

```ts
/**
 * [DET] Total over a `RunConfig`'s own `executor_providers` (a two-tuple whose members the schema
 * guarantees are distinct): returns the member that is not `id`. Throws `InternalError` if `id` is
 * not one of the pair, or if no other member is found -- unreachable given the schema's own
 * `.refine(([a, b]) => a !== b)`, defended anyway per this codebase's established
 * "exhaustive-over-a-closed-set, defend at runtime" idiom (`getRole()`, every `resolveEffort()`).
 *
 * Replaces `otherProviderId`, which read the GLOBAL `PROVIDER_IDS` and was therefore correct only
 * while that enum happened to have exactly two members (PRD §6.6, §7 I8). With three members,
 * `PROVIDER_IDS.find(p => p !== id)` returns an arbitrary provider rather than the run's other one.
 */
export function otherExecutorProvider(config: RunConfig, id: ProviderId): ProviderId
```

Steps, in fixed order:
1. If `!config.executor_providers.includes(id)` -> throw `InternalError` naming `id` and the pair.
2. `const other = config.executor_providers.find((p) => p !== id)`.
3. If `other === undefined` -> throw `InternalError` (unreachable; RP-refined).
4. Return `other`.

**`planTurnSequence(config)` -- three edits, no restructuring. [DET]**

The function's shape, its returned three-slot array, its `reviewerReviewedOwnWork` computation, and
every existing doc comment stay as they are. Exactly three expressions change, each replacing
`PROVIDER_IDS` with the run's own pair:

```ts
// BEFORE: const executorPool = PROVIDER_IDS.filter((p) => !isPinned(config, p, "reviewer"));
const executorPool = config.executor_providers.filter((p) => !isPinned(config, p, "reviewer"));

// BEFORE: const pinnedReviewer = PROVIDER_IDS.find((p) => isPinned(config, p, "reviewer")) ?? null;
const pinnedReviewer = config.executor_providers.find((p) => isPinned(config, p, "reviewer")) ?? null;

// BEFORE: const naiveDefault = otherProviderId(diffWriter);
const naiveDefault = otherExecutorProvider(config, diffWriter);
```

`executorPool.length === 2 ? [firstExecutor, secondExecutor] : [executorPool[0], executorPool[0]]`
**stays exactly as written** -- and is now *correct*, because `config.executor_providers` has exactly
two distinct members, so the pool's length is 2 or 1 and never 3. That is the whole of the fix for
§AH item 1.

**The regression this prevents, stated so a reviewer can reproduce it:** before the fix, a
three-member `PROVIDER_IDS` with **no `role_pins` at all** -- the ordinary default configuration --
gives `executorPool.length === 3`, fails the `=== 2` test, and collapses both executor slots onto
`PROVIDER_IDS[0]` (`"claude-code"`). Both executors become the same provider, `AcceptanceEvidence`'s
AC1 check (`first.provider === second.provider`) fails, and the cross-provider handoff -- acceptance
criterion 1 of the entire project -- silently stops happening. T1 must contain a test that fails
against the unfixed code.

**Byte-identical-behaviour requirement.** For every `RunConfig` whose `executor_providers` are the two
pre-Phase-11 providers, `planTurnSequence` must return a `deepStrictEqual` result before and after
this change, for every combination of `role_pins` and `reviewer_provider`. That is PRD §7 I8's first
bullet, and it is testable exhaustively: with two providers there are 3x3 `role_pins` states times 3
`reviewer_provider` states, minus the RP-invalid ones.

### §6.2 `src/adapters/antigravity-cli.ts` -- the adapter

**File-header comment.** Mirror the two existing adapters': state which flags are never emitted under
any input and why, cite `docs/modernization_log.md` §9 as the source for every flag, and carry forward
the `[UNVERIFIED-P11]` marker for §4.1's invocation shape verbatim from §8 AC-A5 -- including whether
it was closed by the smoke test and what the real binary actually printed. `claude-code.ts`'s own
`[UNVERIFIED-P2]` closure note is the template for how that is recorded.

**`resolveEffort(tier)`. [DET]**
```ts
const TIER_TO_EFFORT: Readonly<Record<ModelTier, AntigravityEffortValue>> = {
  "research-grade": "high",
  "verification-grade": "high",
  "high-volume-low-effort": "low",
};
```
Total over `ModelTier`; throws `InternalError` on an unreachable tier value, byte-identical in shape
to both existing `resolveEffort` implementations. `"medium"` is a legal `agy` value that no tier maps
to today -- that is deliberate and matches both existing adapters, which likewise leave middle values
unused.

**`buildInvocation(req)`. [DET, pure]** Produces exactly §4.1. Reads only `req` and this file's own
fixed tables -- never `process.env`, never the clock, never the filesystem. Steps:
1. Build the fixed `args` array literal in the fixed order of §4.1, with `this.resolveEffort(req.tier)`
   and `` `${String(req.timeoutMs)}ms` `` interpolated in place.
2. `if (req.modelOverride !== null) args.push("--model", req.modelOverride);` -- the only conditional.
3. Return `{ command: "agy", args, env: {}, cwd: req.repoDir, stdin: buildStreamJsonStdin(req.prompt) }`.

**`buildStreamJsonStdin(prompt)` -- module-private, [DET, pure].**
```ts
function buildStreamJsonStdin(prompt: string): string {
  return `${JSON.stringify({ event: "user", message: { content: prompt } })}\n`;
}
```
`JSON.stringify` handles every escaping concern (newlines, quotes, backslashes, control characters)
that would otherwise make a hand-built NDJSON line a correctness hazard. The trailing `\n` is required:
`agy` reads **one NDJSON message per line**. Exactly one message is written per turn.

**Do not** read `req.chatLogId` or `req.chatLogGitignored` here -- `TurnRequest`'s own doc comments
state that a `ProviderAdapter` must never read either, and that prohibition is unchanged.

**`interpretResult(raw)`. [DET]** Fixed branch order, and the order is normative:

1. **Timeout, unconditionally first.** `if (raw.timedOut)` -> `{ ok: false, record: null, failure: new
   TurnTimeoutError("antigravity-cli turn timed out", { exitCode, signal }) }`. Checked before any
   exit-code inspection, so a timed-out run is never resolved as a success regardless of exit code.
   This is conformance check 7 and it is not optional.
2. **Scan every parseable NDJSON stdout line for the `result` event.** Reuse the exact tolerant
   line-parse shape `codex-cli.ts` established: split on `"\n"`, skip lines whose `trim()` is empty,
   `JSON.parse` inside a `try`, `return null` on failure, accept only a non-array plain object. An
   unparseable line is **skipped, not treated as a crash** -- the documented contract is the event
   vocabulary, not a guarantee that a naive split parses every implementation detail.
3. **No `result` event found -> failure.** `InternalError("antigravity-cli produced no result event
   ...")` with a `stdoutExcerpt: raw.stdout.slice(0, 2000)` in `details`. **This branch fires for exit
   `0` with empty stdout**, and that is its entire purpose: FM20's non-TTY silent-empty class must
   never be read as a success. It is checked **before** the exit-code branch.
4. **`result.status !== "SUCCESS"` -> failure.** `InternalError` whose message names the observed
   status verbatim and whose `details` carry `{ status, error, exitCode, signal }` (the `error` field
   from the event when present). `"WAITING"` gets its own sentence in the message naming it as a
   permission stall and pointing at `--dangerously-skip-permissions` -- it is the one status whose
   remediation differs and the one an operator will otherwise misread as a hang.
5. **`raw.exitCode !== 0` -> failure.** `InternalError` with `{ exitCode, signal, stderrExcerpt:
   raw.stderr.slice(0, 2000) }`. `exitCode === null` (a spawn-level failure) falls into this branch, as
   it does for both existing adapters.
6. **Success.** `{ ok: true, record: null, failure: null }`.

`record` is **always `null`**, in every branch: this method receives none of the arguments
`handoffPath()` needs to locate an on-disk `HandoffRecord`. Combining this signal with a file read is
the dispatch loop's job, unchanged since Phase 3. Conformance check 8 asserts this.

**`preflight()`.** One line: `return buildProviderPreflightReport("antigravity-cli");` -- identical to
both existing adapters. All provider-specific probe logic lives in `src/verify/preflight.ts` so there
is exactly one copy of the version-range and auth-interpretation logic (PRD §9 FM9).

### §6.3 `src/verify/preflight.ts` -- auth observed, never established

**`PROVIDER_COMMAND` gains `"antigravity-cli": "agy"`.** It is a total `Record<ProviderId, string>`,
so `tsc --noEmit` fails if the entry is missing -- the type checker is the guard (PRD §7 I8).

**`checkProviderCli("antigravity-cli")` needs no change.** It runs `agy --version`, which
[VERIFIED-LOCAL] prints a bare `1.1.20`; `parseSemverish` extracts the triple from that unchanged.

**The auth problem, and why it is solved differently here.** `agy` has **no** auth, login, logout, or
status subcommand [VERIFIED-LOCAL] `agy --help` subcommand list. Credential state cannot be probed by
shelling out the way `claude auth status` and `codex login status` are. It is observed from
configuration instead.

**AMENDMENT (post-ship, operator-confirmed):** this section originally required headless Gemini
API key mode exclusively -- "only the headless mode counts... because that is the only mode this
project's no-interactive-prompt design permits" -- and listed any interactive/browser-OAuth or
system-keyring auth flow as explicitly out of scope (§7's out-of-scope list, item 3; AC-A3). The
operator explicitly confirmed wanting their own Google Gemini **subscription** recognized too, not
only a standalone API key, and accepted the risk the original exclusion was written to avoid: a
subscription session can expire mid-run with no one present to complete a browser re-auth. This is
a deliberate, confirmed amendment to that exclusion, not a silent loosening -- both modes remain
strictly *observed*, never established (B6 is untouched), and it is recorded here plus in this
section's own text below rather than left as a decision a future reader would have to reconstruct
from a diff. A cached Google account OAuth session is recognized via
`~/.gemini/oauth_creds.json` carrying a non-empty `refresh_token` -- deliberately not the
short-lived `access_token`, and deliberately not the credential's own liveness/expiry (checking
that would mean either a live call, which B3/B4 forbid, or over-probing what B6 permits as a
presence-only observation). As long as a `refresh_token` is present, `agy`'s own OAuth client
renews the session silently, which is what keeps this still consistent with the no-interactive-
prompt design in spirit, if not in the original letter.

**`observeAntigravityHeadlessAuth(): Promise<AuthProbeResult>`** -- the impure shell:
1. Resolve `join(homedir(), ".gemini", "antigravity-cli", "settings.json")` via `node:os` +
   `node:path`. Never hardcode a separator, never hardcode a drive letter.
2. `readFile(..., "utf8")` inside a `try`. On **any** error (missing, unreadable, permission denied) ->
   call the pure interpreter with `settingsRaw: null`.
3. Read `process.env["GEMINI_API_KEY"]`.
4. **(Amendment)** Resolve `join(homedir(), ".gemini", "oauth_creds.json")` (one level up from the
   `antigravity-cli` subdirectory -- shared Google/Gemini CLI credential store) and `readFile(...,
   "utf8")` inside its own `try`; on any error, `oauthCredsRaw: null`.
5. Delegate everything else to the pure interpreter below.

**`interpretAntigravityAuthInputs(settingsRaw, env, oauthCredsRaw)`. [DET, pure, exported]** -- the
unit-testable core, exported for exactly the reason `parseClaudeAuthResult`/`parseCodexAuthResult`
already are ("injected fake process results", PHASE_1_SPEC.md §1.6). Internally two independent
pure checks, either sufficient on its own:

*Headless Gemini API key mode* (`interpretAntigravityHeadlessSettings`):

| Input state | Verdict | `detail` |
|---|---|---|
| `settingsRaw === null`, or it does not `JSON.parse`, or it parses to a non-object | `"indeterminate"` | names that the settings file could not be read or parsed, and that this is **not** the same as being signed out |
| parses to an object with **no** `modelProvider` key | `"indeterminate"` | the operator may be signed in via the system keyring, which multi-loopr cannot observe without spending quota -- **not** "signed out" |
| `modelProvider === "gemini"` **and** `env["GEMINI_API_KEY"]` is a non-empty string | `"authenticated"` | `"authenticated via headless Gemini API key mode"` |
| `modelProvider === "gemini"` and the key is unset/empty | `"unauthenticated"` | names that headless mode is configured but the key is absent, and that **both** halves are required |
| `modelProvider` present but not `"gemini"` | `"unauthenticated"` | names that the configured provider mode is not the headless one multi-loopr requires |

*Subscription (Google account) OAuth mode (Amendment)* (`interpretAntigravityOAuthCreds`):

| Input state | Verdict | `detail` |
|---|---|---|
| `oauthCredsRaw === null`, does not `JSON.parse`, or parses to a non-object | `"indeterminate"` | names that the OAuth credentials file could not be read or parsed |
| parses to an object whose `refresh_token` is absent or an empty string | `"indeterminate"` | names that the file has no usable refresh token |
| `refresh_token` is a non-empty string | `"authenticated"` | `"authenticated via cached Google account (subscription) OAuth session"` |

*Combined precedence:* headless-authenticated wins outright; else subscription-authenticated wins;
else a genuine headless `"unauthenticated"` claim (a mode the operator deliberately configured but
left broken) is preferred over the other check's vague `"indeterminate"`; else whatever the
subscription check found (always `"indeterminate"` at that point, since its own function never
returns `"unauthenticated"`). A stale or unrelated `modelProvider` setting must never mask a
genuinely valid subscription session -- that ordering is a unit-tested requirement, not incidental.

Construct every result through the existing private `authProbeResult(...)` helper so
`authenticated === (authState === "authenticated")` stays a property of the type rather than a
convention each branch must remember.

**Both halves are genuinely required by the CLI** for headless mode specifically, which is why that
row is `"unauthenticated"` and not `"authenticated"`: `GEMINI_API_KEY` alone has no effect, and
`modelProvider: "gemini"` without the key prevents startup [VERIFIED-DOC]
https://antigravity.google/docs/cli/install/ . Subscription mode has no equivalent second
requirement -- the refresh token alone is the complete, sufficient signal.

**Boundary-critical constraints on this function, all greppable:**
- It **reads** and never writes. It must never create, edit, or repair `settings.json` or
  `oauth_creds.json`, and must never set an environment variable. Writing the operator's provider
  configuration is establishing state, not observing it (B6).
- The `refresh_token` value is held to the exact same discipline as `GEMINI_API_KEY` below: only its
  emptiness is used, and it must never appear in a `detail` string, an `InternalError.details`, a
  chat-log entry, or `Invocation.env` (FM19, extended by amendment).
- `GEMINI_API_KEY`'s **value** must never leave this function. Only its emptiness is used. It must
  never appear in a `detail` string, an `InternalError.details`, a chat-log entry, or
  `Invocation.env`. FM19.
- No HTTP call validates the key. FM19; B3/B4.
- `GOOGLE_GEMINI_BASE_URL` is neither read nor written. It is `agy`'s own concern.

**`checkProviderAuth(id)` becomes exhaustive.** Replace the `if (id === "claude-code") { … } return
codexPath;` shape with a `switch (id)` having one `case` per provider and a `default` that throws
`InternalError` -- so a fourth provider added later is a compile-and-runtime failure, not a silent
routing of an unknown provider into the Codex branch (§AH item 6). The two existing branches keep
their exact current logic.

**The three remediation ternaries become total records.** `notFoundRemediation`, `authRemediation`,
and `indeterminateAuthRemediation` currently branch `id === "claude-code" ? A : B`. Replace each with a
`Readonly<Record<ProviderId, string>>` (or a `Record<ProviderId, (detail: string) => string>` for the
third), so `tsc` catches a missing provider. Antigravity's strings:

- *Not found:* "Antigravity CLI (`agy`) was not found on PATH. Install it yourself; multi-loopr never
  installs or signs in on your behalf."
- *Unauthenticated:* must name **both** required halves -- the `modelProvider` setting and the
  `GEMINI_API_KEY` environment variable -- and must point the operator at `agy --help` and Google's own
  documentation for how to set them, **without** spelling out an interactive sign-in command. This is
  the same discipline the file's own header comment already documents for the other two providers:
  B6's source-pattern regex matches those word sequences regardless of whether they appear in real
  invocation code or inert remediation text, so embedding one here would make
  `doctor --boundary` fail on this very file.
- *Indeterminate:* must be worded as a **different instruction** from the unauthenticated case -- "the
  check itself did not answer the question, so do not trust either answer", not "go sign in" -- exactly
  as the existing `indeterminateAuthRemediation` doc comment requires. For Antigravity this is the
  common case for a keyring-signed-in operator, and telling them to sign in would be actively wrong.

**`runPreflight`'s `ok` derivation -- the FM21 fix. [DET]**

```ts
/**
 * The number of fully-healthy providers a machine needs for multi-loopr to be usable at all. Two,
 * because multi-loopr's entire premise is a two-provider handoff (PRD §5, §6.6) and a run activates
 * exactly two providers. A THIRD recognised provider that the operator has not installed is reported
 * -- never hidden -- but is not, by itself, a reason to call this machine broken (PRD §9 FM21, §7 I8).
 */
const MIN_HEALTHY_PROVIDERS = 2;

// BEFORE: const ok = node.inRange && git.inRange && providers.every((p) => p.problems.length === 0);
const healthyCount = providers.filter((p) => p.problems.length === 0).length;
const ok = node.inRange && git.inRange && healthyCount >= MIN_HEALTHY_PROVIDERS;
```

`runPreflight`'s **signature is unchanged**, every provider is still probed, and
`PreflightSummary.problems` still accumulates **every** provider's problems -- nothing is hidden, only
the *verdict* changes. For a two-member enum this is byte-identical to today's meaning
(`healthyCount >= 2` over two providers ⟺ both healthy), which is exactly what makes it a safe
substitution rather than a loosening.

When `ok` is `false` **because** of the count, append one problem line stating how many providers are
usable and that at least `MIN_HEALTHY_PROVIDERS` are needed -- so an operator with three broken
providers reads a diagnosis rather than three unrelated complaints (the G3/FM-D3 "silence read as
evidence" discipline).

### §6.4 `src/adapters/conformance.ts` -- the silently-wrong test, fixed

**`effortValueSetFor` becomes a total record. [DET]**
```ts
// BEFORE: return adapter.id === "claude-code" ? CLAUDE_EFFORT_VALUES : CODEX_EFFORT_VALUES;
const EFFORT_VALUE_SETS: Readonly<Record<ProviderId, readonly string[]>> = {
  "claude-code": CLAUDE_EFFORT_VALUES,
  "codex-cli": CODEX_EFFORT_VALUES,
  "antigravity-cli": ANTIGRAVITY_EFFORT_VALUES,
};
```
**Why this is a real defect and not tidying:** under the old ternary a third adapter falls into the
`else` and is checked against Codex's value set. Because `"low"` and `"high"` are members of *both*
Codex's and Antigravity's sets, **the conformance test would pass while verifying the wrong contract**
(§AH item 4). A total `Record<ProviderId, …>` makes a forgotten provider a `tsc` error instead.

**Check 5 gains an `antigravity-cli` branch**, mirroring the existing `codex-cli` branch's structure.
It asserts both directions, because both are load-bearing:

*Must be absent (FM22, FM7):*
`-c`, `--continue`, `--conversation`, `--sandbox`, `-i`, `--prompt-interactive`.
*Must be present (FM7, FM23, FM24):*
`--dangerously-skip-permissions`, `--disable-slash-commands`, `--print-timeout`,
`--input-format` (with value `stream-json`), `--output-format` (with value `stream-json`).

Add two provider-agnostic checks to the shared battery, since both express contracts that should hold
for *any* adapter and neither can fail for the two existing ones:

- **Check 9 -- the prompt is never on argv.** For a fixture whose `prompt` is 50,000 characters, assert
  `first.args.every((a) => a.length <= 1024)`. Directly encodes FM24b. Both shipped adapters pass
  trivially; a future adapter that regresses to an argv prompt fails immediately.
- **Check 10 -- an empty successful process is never a successful turn.** Assert
  `adapter.interpretResult(fakeRaw({ exitCode: 0, stdout: "" })).ok === false`. Encodes FM20 as a
  contract every adapter must satisfy. Verify each existing adapter already passes before adding it:
  `claude-code` fails `JSON.parse("")`, `codex-cli` -- **check this explicitly** -- currently returns
  `ok: true` for empty stdout with exit `0`. If it does, that is a **pre-existing latent defect this
  phase has surfaced**; record it honestly in the phase's implementation notes and in
  `COMPREHENSION.md`'s honesty audit, and either fix it in the same commit (preferred, it is two lines)
  or scope check 10 to `antigravity-cli` only with the reason stated in the code. **Do not** quietly
  weaken the check to make an existing adapter pass.

### §6.5 `src/dispatch/run-loop.ts` -- per-run provider health

`runExtendedPreflight(config, preflightFn)` gains one block, in the same "is everything this run needs
actually present and healthy" concept as its existing readability checks -- **not** a new exit code:

1. Compute the run's active provider set: `config.executor_providers`, plus `config.reviewer_provider`
   when non-null (RP5 guarantees it is already a member, so the set is exactly the pair).
2. For each, find its `PreflightReport` in `summary.providers`. If it is missing, or its `problems` is
   non-empty, set `ok = false` and push a problem line naming **that provider and the role it was to
   fill** ("`executor_providers[1]` names `antigravity-cli`, which is not healthy: …").
3. Leave `summary.problems`' existing contents in place. Every provider's state is still reported.

**This is a genuine tightening, not just FM21 compensation.** Today a run can pass preflight on
aggregate health without per-slot health ever being checked. With three providers the distinction
becomes load-bearing, so it is made explicit now.

**In the same function, add the `model_overrides` warning (§3.2's deliberate non-rejection):** for each
key of `config.model_overrides` that is not in the run's active provider set, add a
`RunResult.warnings` entry naming the key and stating the override is inert for this run. It must go
to `warnings`, **never** to `problems`, and must never affect `ok` or any exit code -- `problems` is
this project's "something is wrong with the build" channel and using it here would state the opposite
of the truth, the same reasoning FM12(b) and I6 already apply.

### §6.6 `src/verify/boundary-rules.ts` -- B7 extended

```ts
// BEFORE:
// pattern: /claude-(opus|sonnet|haiku|fable)|\bgpt-5[\w.-]*|\bo[34](-mini)?\b|["'](opus|sonnet|haiku|fable)["']/,
pattern: /claude-(opus|sonnet|haiku|fable)|\bgpt-5[\w.-]*|\bgpt-oss[\w.-]*|\bgemini-\d[\w.-]*|\bo[34](-mini)?\b|["'](opus|sonnet|haiku|fable)["']/,
```

Update `description` to name the two new alternatives. `exitCode` stays `9`. B1-B6 and B8 are
**unchanged**; do not touch them.

**The `\d` anchor in `gemini-\d` is load-bearing and must not be relaxed.** It matches
`gemini-3.8-flash-high` while **not** matching `GEMINI_API_KEY`, which must remain legal in
`src/verify/preflight.ts` as a presence test (FM19). A broader `/gemini/i` would make the FM19-mandated
auth probe a B7 violation and force the implementer to either weaken the boundary or abandon the probe
-- so the narrow anchor is what lets both rules coexist. Verify this by running
`node src/cli/main.ts doctor --boundary` after the change and confirming exit `0`.

`src/verify/boundary-rules.ts` remains excluded from its own scan (it contains every forbidden literal
by construction); that exclusion is exact and non-negotiable and is not modified.

**This is a tightening, never a weakening.** PRD §5's "the boundary outranks modernization" clause
forbids enhancements that weaken the boundary; adding patterns strengthens it and is permitted.

### §6.7 `src/adapters/registry.ts`

```ts
export const ADAPTER_REGISTRY: AdapterRegistry = Object.freeze({
  "claude-code": new ClaudeCodeAdapter(),
  "codex-cli": new CodexCliAdapter(),
  "antigravity-cli": new AntigravityCliAdapter(),
});
```

`AdapterRegistry = Readonly<Record<ProviderId, ProviderAdapter>>`, so a missing third entry is a `tsc`
error. Correct the now-false doc comment ("The fixed, two-entry provider registry. Exactly
`PROVIDER_IDS`'s two members, never more (PRD §3: no third provider …)") -- it cites a PRD clause this
pass amended. Replace it with the three-entry statement and a pointer to PRD §6.6 and §7 I8. **Leaving
a stale comment that contradicts the amended PRD is a review finding**, not cosmetic.

### §6.8 `src/cli/doctor.ts`

Read it before editing. It already loops over `summary.providers`, in which case only its rendered
verdict sentence may need adjusting to match §6.3's `MIN_HEALTHY_PROVIDERS` rule. Change only what is
genuinely hardcoded to two; do not restructure it.

---

## §7 Failure-Mode Guards

For each anticipated Phase 11 failure mode: the guard that prevents it, and **exactly what the review
agent should check**. FM19-FM24 are the PRD §9 entries this phase introduces; FM-P* are phase-local
guards for existing invariants that this phase puts under new pressure.

### FM19 -- the Gemini API key turning multi-loopr into an LLM client

**Guard.** Boundary rules B3/B4 (already shipped) fail the build on any socket import, `fetch(`, or
`http(s)://` literal in `src/**`. `GEMINI_API_KEY` is read as a **presence test only**, in exactly one
place, and its value never leaves that function.

**Review agent checks.** Grep the phase diff for `generativelanguage`, `googleapis`, `aiplatform`,
`GOOGLE_GEMINI_BASE_URL`, `fetch(`, `node:https`, `node:http`, `undici`, `axios`. **Any hit outside a
`*.md` file is a HALT.** Grep for `GEMINI_API_KEY`: it may appear **only** in `src/verify/preflight.ts`
and its test, **only** as a presence/emptiness test, and **never** in `buildInvocation`, in any
`Invocation.env` value, in a `detail`/`details` payload, or in a chat-log field. Run
`node src/cli/main.ts doctor --boundary` and require exit `0`.

### FM20 -- a headless turn that produces nothing and reports success

**Guard.** `interpretResult` step 3 (§6.2) treats **no parseable `result` event** as a failure,
unconditionally and **before** the exit-code branch. Empty stdout is never a success in any branch.
`PROVIDER_VERSION_RANGES`' floor of `1.1.20` independently keeps operators off the affected builds.

**Review agent checks.**
- A unit test asserting `interpretResult({ exitCode: 0, stdout: "", timedOut: false, … }).ok === false`.
- A unit test for exit `0` with a well-formed `init`+`step_update` stream but **no** `result` event ->
  `ok === false`.
- **AC-A5's executed smoke-test evidence is present in the phase's implementation notes.** A unit test
  alone is **necessary and not sufficient** -- the whole point of FM20 is that the real binary's real
  behaviour on a real pipe was never observed. A Phase 11 that ships without that evidence is **not
  approvable, however green its unit tests are.**

**FM-P20b -- the escalation path if the smoke test falsifies §4.1.** If the real binary rejects
`--print` with no value under `--input-format stream-json`, or otherwise refuses the §4.1 shape, the
implementation must **HALT and escalate** with a `## OPEN ARCHITECTURE QUESTIONS` block recording the
exact command, the exact output, and the exact exit code. It must **not** silently fall back to putting
the prompt on argv: that path is closed by FM24b's Windows command-line length wall, and taking it
would ship a provider that works in testing and fails on real reviewer prompts. Fallbacks that may be
tried first, in this order, each recorded with its real observed output: (1) `--print ""`, (2)
`--print -`, (3) `--prompt` in place of `-p`/`--print`. If none is accepted, HALT.

### FM21 -- a provider the operator does not use breaking their `doctor`

**Guard.** §6.3's `MIN_HEALTHY_PROVIDERS = 2` verdict rule, plus §6.5's per-run active-provider check.

**Review agent checks.**
- A test constructing a `PreflightSummary` where `antigravity-cli` is absent/unhealthy and the other
  two are healthy, asserting `ok === true` **and** that `problems` still contains the Antigravity line
  (reported, not hidden).
- Its mirror: a provider named in `executor_providers` is unhealthy -> `runDispatch` returns
  `ExitCode.PREFLIGHT_FAILED` with a problem naming that provider **and its slot**.
- `runPreflight`'s signature is unchanged and every provider is still probed.

### FM22 -- silent conversation continuation smuggling transcript state past the isolation rule

**Guard.** `-c`, `--continue`, `--conversation` never appear in `buildInvocation`'s output under any
`TurnRequest` value -- absent from the array literal entirely, not gated behind an `if`.

**Review agent checks.** Grep `src/adapters/antigravity-cli.ts` for `"-c"`, `continue`, `conversation`
-- **zero hits outside a comment explaining why they are forbidden.** Conformance check 5's
`antigravity-cli` branch asserts all three are absent. **Pay particular attention to any code that
looks copied from `codex-cli.ts`**, where `-c` is a legitimate config-override flag: that is the
identified likely route in, and a diff that reuses `codex-cli.ts`'s `args.push("-c", …)` shape here is
a HALT.

### FM23 -- the provider's own 5-minute timeout silently truncating a turn

**Guard.** `--print-timeout` emitted unconditionally, derived purely from `req.timeoutMs`.

**Review agent checks.** Assert `--print-timeout` present for **every** fixture; assert its value is a
pure function of `req.timeoutMs` by building two fixtures differing only in `timeoutMs` and requiring
two different values; assert the format is `<integer>ms` (not seconds, not minutes, not a float).

### FM24 -- the prompt eaten as a slash command, or refused by argv

**Guard.** `--disable-slash-commands` unconditional; the prompt delivered on stdin as one NDJSON line,
never on argv.

**Review agent checks.** Assert `--disable-slash-commands` present for every fixture. Assert
conformance check 9 (no argv element over 1,024 characters for a 50,000-character prompt) passes.
Assert `Invocation.stdin` parses as a **single-line** JSON object with `event === "user"` and
`message.content` **strictly equal** to `req.prompt` -- no trimming, no truncation, no re-wrapping
(PRD §7 I7: verbatim means verbatim). Assert a prompt containing a literal newline, a double quote, a
backslash, and a leading `/` round-trips exactly through `JSON.parse(stdin).message.content`.

### FM-P11a -- the executor-slot collapse (the phase's highest-severity regression)

**Guard.** §6.1's re-basing of `executorPool` onto `config.executor_providers`.

**Review agent checks.** T1 contains a test that **fails against the unfixed `plan.ts`**: a
`RunConfig` with `executor_providers: ["claude-code", "codex-cli"]` and **no `role_pins`**, asserting
`planTurnSequence` returns executor slots `["claude-code", "codex-cli"]` and **not**
`["claude-code", "claude-code"]`. Grep `src/dispatch/plan.ts` for `PROVIDER_IDS`: it should appear only
in imports/comments, never in a `filter`/`find`/`some`/`every` whose result feeds slot assignment.

### FM-P11b -- an existing two-provider run changing behaviour

**Guard.** PRD §7 I8's first bullet, enforced as a test.

**Review agent checks.** An exhaustive parametrised test over every valid combination of `role_pins`
(3x3 states for the two pre-existing providers) and `reviewer_provider` (3 states), asserting
`planTurnSequence`'s output and the set of zod issues are `deepStrictEqual` to the pre-Phase-11
values. Any diff to `src/adapters/claude-code.ts` or `src/adapters/codex-cli.ts` beyond a comment is a
finding -- neither should need to change.

### FM-P11c -- a new runtime dependency entering by the side door

**Guard.** Boundary rule B2, unchanged.

**Review agent checks.** `git diff package.json package-lock.json` is **empty**. Any non-empty diff is
a HALT, not a discussion. If the implementation claims it needs an NDJSON parser, a duration formatter,
or a settings reader, that is a `## OPEN ARCHITECTURE QUESTIONS` escalation (§2.1).

### FM-P11d -- a concrete model name escaping the adapters directory

**Guard.** B7 as extended (§6.6).

**Review agent checks.** `node src/cli/main.ts doctor --boundary` exits `0`. Grep the whole diff for
`gemini-3`, `gpt-oss`, `claude-sonnet-4`, `claude-opus-4`: hits are permitted **only** in
`src/adapters/**`, `*.md`, and `docs/**`. In practice this phase should add **zero** model literals
anywhere -- `--model` carries `req.modelOverride`, which is operator data.

### FM-P11e -- the honesty finding being quietly dropped

**Guard.** §1.4 (D1) makes the public-claim correction a required file change.

**Review agent checks.** `docs/index.html` is in the diff and its "adapter count, not an architectural
ceiling" passage now reflects PRD §6.6's narrower true claim. The phase's implementation notes state
plainly that widening the enum required corrections outside `src/adapters/**`, with the file list. A
Phase 11 that ships the code and not the correction has failed the confirmed soft context's explicit
request.

### FM9 (existing) -- version drift, re-armed for a third CLI

**Guard.** `PROVIDER_VERSION_RANGES["antigravity-cli"] = [1.1.20, 2.0.0)`; preflight records the
observed `--version` and range-checks it; multi-loopr never auto-updates a provider CLI.

**Review agent checks.** The range is present and matches §2.4 exactly. `agy update` is never invoked
from `src/**`. The `[UNVERIFIED-P11]` marker in the adapter's header comment states which version the
flags were verified against (`1.1.20`), so a future reader knows the scope of the verification.

---

## §8 Phase Acceptance Criteria

Every criterion is concrete and testable. **A criterion that cannot be demonstrated is not passed**;
saying it "should work" fails it. The five AC-A criteria map 1:1 onto the confirmed
`baby_prd.md` acceptance criteria; AC-R and AC-B are the regression and boundary floors this phase
must also clear.

### AC-A1 -- config acceptance and real subprocess invocation
*(baby_prd AC1)*

A `RunConfig` naming `"antigravity-cli"` in `executor_providers` (or `reviewer_provider`, or
`role_pins`) parses without error, and `multi-loopr run` against a real target repo actually invokes
the **real `agy` binary** -- not a mock. Demonstrated by: the recorded `ChatLogEntry`'s
`provider` field reading `"antigravity-cli"` with correct `model_tier`/`model_override`, **and** the
actual subprocess being observable (the constructed `Invocation` logged, or the process visible while
running). A test double satisfying this criterion does **not** satisfy it.

### AC-A2 -- a two-provider role-pinned drive, end to end, across at least two phases
*(baby_prd AC2)*

`multi-loopr drive` with `role_pins: {"claude-code": "executor", "antigravity-cli": "reviewer"}` (or
the reverse) completes at least two target-build phases. Confirm all four:
1. The reviewer's output is correctly interpreted (its `HandoffRecord` parses; its verdict drives the
   driver's next decision).
2. Boundary and conformance checks run against Antigravity's own output identically to the other two.
3. The chat log records **both** providers' turns with correct `provider` attribution.
4. `verifyContinuation()` returns `CONTINUED` across the cross-provider handoff -- i.e. the handoff
   genuinely worked, which is the whole claim.

### AC-A3 -- auth confirmed, and never established by multi-loopr
*(baby_prd AC3)*

Two halves, both required:
1. **A recognized mode works.** Originally: `agy` runs headless with no browser OAuth using
   `modelProvider: "gemini"` + `GEMINI_API_KEY`; since this machine was **not** configured that way
   (PRD §8.10.2), the operator would configure it themselves before AC-A1/AC-A2 ran. **AMENDMENT
   (post-ship, operator-confirmed):** the operator instead uses their own Google Gemini
   subscription, not an API key, and explicitly confirmed wanting that recognized -- see §6.3's own
   amendment note. Observed result on this machine: subscription mode, via a cached
   `~/.gemini/oauth_creds.json` refresh token, is what `doctor` reports as `"authenticated"`; the
   original headless-API-key path remains available and unmodified for an operator who configures it.
2. **multi-loopr never establishes it.** The preflight probe correctly reports `"authenticated"`,
   `"unauthenticated"`, and `"indeterminate"` across both recognized modes' input states in §6.3's
   tables, verified by unit tests on the pure `interpretAntigravityAuthInputs`. And -- checkable by
   grep -- `src/**` never writes `settings.json` or `oauth_creds.json`, never sets an environment
   variable, and never invokes a sign-in path. `doctor --boundary` exits `0`.

### AC-A4 -- the third value is present everywhere the existing two are
*(baby_prd AC4)*

Grep `PROVIDER_IDS`, `ProviderId`, and every schema/type that previously hardcoded
`["claude-code", "codex-cli"]`, and confirm no schema silently excludes the third value.
**Enumerated, so this is checkable rather than impressionistic:** `RunConfig`
(`executor_providers`, `reviewer_provider`, `role_pins`, `model_overrides`), `DriveConfig` (the same
four), `HandoffRecord.provider`, `ChatLogEntry.provider`, `ADAPTER_REGISTRY`, `PROVIDER_COMMAND`,
`PROVIDER_VERSION_RANGES`, `EFFORT_VALUE_SETS`, every MCP tool input schema (`run`, `drive`,
`doctor`, `evidence`), every CLI arg parser path that accepts a provider name, and
`handoffRecordFieldSpecLines()`'s rendered legal-`provider` list.
**Additionally** -- and this is the half a naive grep misses -- confirm no *remaining* call site reads
`PROVIDER_IDS` where it means the run's own pair: grep for `PROVIDER_IDS` across `src/**` and justify
each surviving occurrence against PRD §6.6 item 4's list of legitimate uses.

### AC-A5 -- the full suite passes, plus new adapter tests, plus the executed smoke test
*(baby_prd AC5, extended by PRD §8.10.3)*

1. `npm run check` (typecheck + full test suite + `doctor --boundary`) exits `0`.
2. `src/adapters/antigravity-cli.test.ts` exists and mirrors `claude-code.test.ts`/`codex-cli.test.ts`
   coverage: one `assertAdapterConformance()` call, plus provider-specific `preflight`,
   `buildInvocation`, and `interpretResult` tests.
3. **No regression in either existing provider's behaviour** -- see AC-R1.
4. **BLOCKING: an executed non-TTY smoke test of the real binary.** Run the §4.1 invocation with
   stdout and stdin **piped** (not a TTY) -- the exact conditions `runProcess()` creates -- and record
   in the phase's implementation notes: the exact command, the exact stdout (or the fact that it was
   empty), the exact stderr, and the exact exit code. This closes the `[UNVERIFIED-P11]` marker the
   Step 10 pass could not close (PRD §8.10.1/§8.10.3), and it is the criterion that distinguishes a
   working provider from a plausible-looking one. **If the invocation shape is rejected, do not
   improvise -- follow FM-P20b's escalation ladder and HALT if it is exhausted.**

### AC-R1 -- zero regression for existing two-provider setups

- Every pre-Phase-11 test passes with **behavioural** changes only where §1.3 requires them (a fixture
  gaining a third enum member is acceptable; an assertion being **weakened** to make a test pass is
  not).
- The FM-P11b exhaustive `planTurnSequence` equivalence test passes.
- The FM21 `doctor`-with-a-missing-third-provider test passes.
- `src/adapters/claude-code.ts` and `src/adapters/codex-cli.ts` have **no behavioural diff**.

### AC-B1 -- boundary floor

`node src/cli/main.ts doctor --boundary` exits `0`. `git diff package.json package-lock.json` is
empty. No `http(s)://` literal, socket import, or `fetch(` in any file this phase touches. No
interactive/browser flow anywhere in the run path. No commit-attribution trailer in any commit this
phase produces (PRD §7 I4; the user's own global instruction likewise forbids
`Co-Authored-By: Claude` trailers and "Generated with Claude Code" lines).

### AC-B2 -- type-safety floor

`npm run typecheck` (`tsc -p tsconfig.json`) exits `0` under the project's full strict flag set
(`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`,
`noFallthroughCasesInSwitch`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `isolatedModules`). No
`any` outside an explicitly annotated boundary-parsing site that immediately narrows via zod. No
`enum` and no parameter properties (`erasableSyntaxOnly`; Node's type stripping cannot execute them).
Every provider-keyed table is a total `Record<ProviderId, …>`.

---

## §9 Explicit NON-GOALS

Not built in Phase 11. Each is either a confirmed scope edge of this feature's boundary, or a prior
phase's territory that this phase must not wander into.

1. **Antigravity's desktop app, SDK, or enterprise cloud integration.** CLI binary only.
2. **Antigravity's own Agent Skills, Hooks, Subagents, or plugin system.** multi-loopr uses a
   provider's prompt-in/response-out exec contract and never its own orchestration features -- which is
   the same architectural rejection §4's Traycer decision made, applied to a different vendor.
3. **Any interactive browser-OAuth or system-keyring auth *flow*.** multi-loopr never triggers,
   completes, repairs, or writes any credential configuration (B6) -- this remains absolute and is
   unamended. **AMENDMENT (post-ship, operator-confirmed, narrower than this item, not a repeal of
   it):** *recognizing the presence* of an already-established cached Google account OAuth session
   (`~/.gemini/oauth_creds.json`'s `refresh_token`) as a second, independently-sufficient
   `"authenticated"` signal alongside headless Gemini-API-key mode is now in scope -- see §6.3.
   Multi-loopr still never initiates, refreshes, or repairs that session; it only observes whether
   one already exists, exactly as it already did for the API-key path.
4. **Generalizing `role_pins`/`model_overrides` beyond the two-slot executor/reviewer structure.**
   Three or more concurrently active providers stays out of scope, and RP5/RP6 now refuse it
   explicitly. N-provider routing and dynamic provider selection remain out (PRD §3 item 1 as amended).
5. **Any Gemini CLI compatibility or migration path.** Antigravity is a distinct, separately-installed
   product; multi-loopr never supported Gemini CLI and does not start now.
6. **Extending `multi-loopr setup` to install the Antigravity binary.** Setup may, in some later
   phase, register MCP servers into an Antigravity configuration now that it is a recognised provider
   -- but it does **not** become responsible for installing the binary, and this phase adds no setup
   behaviour at all. `src/setup/**` and `src/cli/setup.ts` are untouched (§1.5).
7. **Using `agy`'s `--json-schema`, `--agent`, `--mode`, `--add-dir`, `--project`, or `mcp`
   subcommand.** Each is a real capability and none is specified here.
8. **Multi-turn conversation reuse within a run.** Every turn is a fresh `agy` conversation. FM22.
9. **Consuming Antigravity's `usage` token counts.** The `--output-format json` envelope carries a
   full `usage` object, and Claude Code and Codex expose comparable surfaces. V1 deliberately consumes
   none of them (PRD §3 item 3, cost tracking out of scope); Phase 11 does not change that.
10. **Any change to the relay schema, isolation rule, continuity verifier, chat-log schema, driver
    state machine, MCP tool surface, or any exit code.**
11. **Raising `DEFAULT_MAX_OUTPUT_BYTES` or `DIFF_CAP_CHARS`** to accommodate a third provider's output
    shape. Both remain exactly where Phase 10 left them (PRD §7 I7, FM18b).
12. **Resolving the raw-trace-versus-structured-relay tension** the literature surfaced (PRD §8.10.4).
    It is quantified, named, and deferred; acting on it would mean reopening a locked decision, which
    is not this phase's to do.
13. **Modifying `PHASE_1_SPEC.md` through `PHASE_10_SPEC.md`.** They are historical records of shipped
    phases.
14. **Phase 12+ of anything.** This spec covers Phase 11 only.
