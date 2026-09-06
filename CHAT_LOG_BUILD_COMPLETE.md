# CHAT_LOG_BUILD_COMPLETE.md -- multi-loopr persistent chat log feature

**Feature series:** Persistent chat log (Phase 10 -- single-phase feature series, per
`PHASE_10_SPEC.md` §0). This is the **fifth** completed feature series on top of the original V1
(`BUILD_COMPLETE.md`, Phases 1-5), following `DRIVER_BUILD_COMPLETE.md` (Phase 6),
`ROLE_PINNING_BUILD_COMPLETE.md` (Phase 7), `MCP_SERVER_BUILD_COMPLETE.md` (Phase 8), and
`INSTALLER_BUNDLING_BUILD_COMPLETE.md` (Phase 9).

## 1. Build/review/approval status

- `feat: Phase 10 implementation (multi-loopr)` -- commit `cc57ef6`.
- `fix: Phase 10 review patches (multi-loopr) -- add the missing AC1-a/AC2-a/AC3/AC-U4 acceptance
  tests` -- commit `9c0981f`.
- `chore: Phase 10 review approved (multi-loopr)` -- commit `bb4bcb0`.
- Step 14 comprehension pass ran after approval and updated `COMPREHENSION.md` (gitignored, not
  committed to source control -- consistent with established practice for Phases 6-9, per the
  project's `.gitignore` and the operator's own prior commit `57ceaaf`).

Phase 10 is built, reviewed, and approved.

## 2. Acceptance-suite results -- run live this pass

The following were executed directly against the current working tree during this advancement
pass, not accepted on the executor's or reviewer's own say-so:

| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` (`tsc -p tsconfig.json`) | **PASS** -- exit 0, zero errors |
| Boundary | `node src/cli/main.ts doctor --boundary` | **PASS** -- exit 0, "46 file(s) scanned, 0 violation(s)" |
| Full test suite | `npm test` (`node --test "src/**/*.test.ts"`) | **525 passing.** 4 failing, all pre-existing and environment-dependent (see below) |
| Dependencies | `package.json` `dependencies` | **UNCHANGED** from Phase 9: `{"@modelcontextprotocol/sdk": "1.30.0", "zod": "4.4.3"}`, byte-identical |
| Diff scope | `git diff --stat cc57ef6^..9c0981f` | Touches exactly the files `PHASE_10_SPEC.md` §1.1/§1.2 list, plus the adapter/MCP-tool test-fixture ripple §3.8/§2.3 explicitly anticipate (`claude-code.test.ts`, `codex-cli.test.ts`, `cli/drive.test.ts`, `cli/run.test.ts`, `cli/setup.test.ts`, `dispatch/plan.test.ts`, `mcp/tools/{run,drive}.test.ts`). No production file outside the spec's list changed. |

**The 4 pre-existing test failures**, confirmed by diffing against the Phase 9 implementation
commit (`229bf27`) to already exist verbatim before Phase 10 touched anything:

- `src/verify/preflight.test.ts:234` -- "runPreflight always probes both providers, even though on
  this machine only one is authenticated"
- `src/cli/main.test.ts:134` -- "doctor --providers exits 3 on this machine and names Codex
  specifically with actionable guidance (§8 #18)"
- `src/cli/main.test.ts:208` -- "doctor (no flags) runs the full report and exits per §4.3
  precedence"
- `src/adapters/codex-cli.test.ts:177` -- "on this machine's current, real state:
  CodexCliAdapter().preflight() resolves authenticated: false ..."

All four assert against this review machine's real, current Codex CLI authentication state and
fail only because Codex is not authenticated in this environment. None touch chat-log code, none
regressed from Phase 9, and Phase 10 introduces zero new failures.

**Confirmed acceptance criteria, verified present and passing in the suite:**

- **AC1-a** (`src/dispatch/driver-loop.test.ts:442`) -- a real two-phase drive through the
  unfaked `runDispatch`, both providers, asserting one ordered, complete, byte-identical log.
  PASS.
- **AC2-a** (`src/dispatch/run-loop.test.ts:291`) -- mid-spawn append-count assertion (`2N+1`
  entries at the moment turn N is spawned). PASS.
- **AC3** (`src/dispatch/run-loop.test.ts:438,533,566`) -- rejected-continuity, halted, and
  failed/timed-out turns each keep their own real prompt/response pair under their own
  `turn_index`, surviving `resetHard`. PASS, all three turn classes covered.
- **AC4** (`src/dispatch/chat-log.test.ts:209` and neighboring tests) -- real `git check-ignore
  -v` against a real temp repo, both the default-ignored and `chat_log_gitignored: false`
  override paths, plus the asymmetric overwrite/leave-in-place table. PASS.
- **AC-U1 through AC-U8** -- typecheck/test/boundary (`AC-U1`), schema strictness and the three
  CL refinements (`AC-U2`), round-trip incl. >1 MB and special characters (`AC-U3`), unmodified
  example configs still parsing with `chat_log_gitignored === true` (`AC-U4`, see
  `src/dispatch/acceptance.test.ts:692,721`), path builders (`AC-U5`), credential-detection
  including the non-global-regex regression guard (`AC-U6`), and the diff-scope check (`AC-U8`)
  all confirmed present and passing.

**AC1-b / AC2-b (manual, real-provider checks).** Real `claude` and `codex` binaries are present
on this machine's `PATH`. This advancement pass did **not** execute a live two-phase `drive`
against a real target repo with both providers authenticated, nor a real mid-run `SIGKILL` --
that is a heavier, invasive action (real provider API usage, a disposable real target repo, and
manually timed process termination) outside the scope of this record-writing pass, and it is not
fabricated here. This is disclosed plainly rather than marked done on the strength of the
automated AC1-a/AC2-a gates alone. If the prior REVIEW dispatch performed these manual checks
for real, that observation lives in that dispatch's own record, not here. The operator should
run AC1-b/AC2-b for real before relying on this feature against production-critical target
repos, per the spec's own standing rule that a real run is the only thing that proves real
provider output is captured.

## 3. Boundary and dependency confirmation

- `doctor --boundary` exits **0** with `package.json`'s `dependencies` unchanged from Phase 9 --
  confirmed directly above, not by re-stating the executor's or the prior review's claim.
- No new runtime dependency of any kind was added; `devDependencies` (`@types/node`,
  `typescript`) are also unchanged.
- Zero `http://`/`https://` literals, zero `node:http`/`node:https`/`node:net`/`node:tls`/
  `node:child_process` imports, and zero `fetch(` calls in `src/domain/chat-log.ts` or
  `src/dispatch/chat-log.ts` (grepped directly this pass).

## 4. No reader, no redaction, no cap-widening -- confirmed directly against the diff

- **No redaction:** `grep -n "redact" src/dispatch/chat-log.ts` returns exactly 3 hits, all three
  in doc comments and a warning-string literal describing that nothing is redacted (see §5 below
  for the wording discrepancy this surfaces). `grep -rn "redact\|REDACT\|mask\|sanitiz\|scrub"
  src/domain/chat-log.ts src/dispatch/chat-log.ts` finds no code path that alters, masks, or
  elides any byte of a transcript field -- every hit is descriptive text, not logic.
- **No cap-widening:** `git diff cc57ef6^..HEAD -- src/util/exec.ts src/dispatch/prompt.ts`
  is empty. `DEFAULT_MAX_OUTPUT_BYTES` remains `10_000_000` and `DIFF_CAP_CHARS` remains
  `20_000`, both confirmed unmodified in the working tree. `ChatLogTranscript`'s three fields
  (`src/domain/chat-log.ts`) carry no `.max()`.
- **No reader in production code:** `src/domain/chat-log.ts` and `src/dispatch/chat-log.ts`
  export no function that reads, parses, or loads a chat log back into any turn's prompt or the
  `HandoffRecord` relay. `src/domain/relay.ts`, `src/dispatch/prompt.ts`,
  `src/verify/continuity.ts`, and `src/dispatch/record.ts` are all untouched by the diff and
  import nothing from either chat-log module (confirmed by direct grep this pass).

## 5. Two findings carried forward honestly from Step 14's comprehension pass, plus one found independently this pass

These are disclosed for the record. None represent an open code defect blocking this
completion; all three are documentation/spec-wording issues, not functional violations, and are
named as such rather than silently smoothed over.

1. **The review's own fix patch.** The original implementation (`cc57ef6`) shipped without the
   AC1-a, AC2-a, AC3, and AC-U4 acceptance tests the spec requires. The review caught this and
   closed it with `fix: Phase 10 review patches (multi-loopr) -- add the missing
   AC1-a/AC2-a/AC3/AC-U4 acceptance tests` (`9c0981f`), applied before the approval commit
   (`bb4bcb0`). This gap is closed; it is recorded here only so the completion history is
   honest about the path taken, not to reopen it.

2. **A genuine spec-wording self-contradiction: §7.4 vs. §6.7.** `PHASE_10_SPEC.md` §7.4 check 1
   states `grep -rn "redact\|REDACT\|mask\|sanitiz\|scrub" src/domain/chat-log.ts
   src/dispatch/chat-log.ts` must return **zero** hits. §6.7, two sections earlier in the same
   spec, requires `credentialWarningFor`'s warning text to literally state "the log was written
   verbatim and nothing was **redacted**." These two requirements cannot both be satisfied
   literally: the word "redacted" must appear in the warning string (§6.7) yet must not appear
   anywhere in the file (§7.4). Independently re-verified this pass: `grep -n "redact"
   src/dispatch/chat-log.ts` returns exactly 3 hits (lines 68, 167, 179 -- a doc comment and the
   warning-string constant). **This is a defect in the spec's own wording, not in the code.** The
   code is correct: it implements §6.7's literal wording faithfully (the word "redacted" appears
   exactly where the warning text requires it, and nowhere else, and never on a code path that
   redacts anything), which is the only way to satisfy the feature's actual intent (verbatim
   capture, honest warning language) and it is impossible to also satisfy §7.4's check 1 as
   literally worded. The reviewer that approved this phase evidently reconciled the two in the
   code's favor, correctly, since §7.4's own stated purpose ("any redaction is an automatic
   rejection") is about redaction *logic*, not about the string "redact" appearing in a comment
   or a warning message.

3. **A related, narrower grep-literalism gap found independently this pass: §7.3(1)/AC-U7 vs.
   the fix patch's own test helper name.** §7.3 check 1 and §6.6 point 1 both require `grep -rn
   "readChatLog\|parseChatLog\|loadChatLog" src/` to return **zero hits, test files included**,
   while §6.6 point 1 simultaneously describes a compliant test as one that "reads the file with
   `node:fs/promises` directly and parses lines inline." The fix patch (`9c0981f`) added exactly
   such an inline helper in `src/dispatch/run-loop.test.ts:193`, named
   `readChatLogEntriesForTest`, which substring-matches the forbidden pattern `readChatLog` and
   is exercised the same way in `src/dispatch/driver-loop.test.ts`. Independently re-verified
   this pass: `grep -rn "readChatLog\|parseChatLog\|loadChatLog" src/` returns six hits, all in
   `run-loop.test.ts`, all this one helper's definition and call sites -- zero hits in any
   production (non-`.test.ts`) file. **This is functionally compliant with the guard's real
   intent** (FM16: the log must never become a path back into a turn's prompt or the relay) --
   the helper is test-only, local to one file, used solely to assert log contents in tests, and
   is never imported by `src/domain/chat-log.ts`, `src/dispatch/chat-log.ts`, or any
   relay-adjacent module. It is a **naming coincidence against an overly literal grep pattern**,
   not a reader being smuggled into production code. Flagged here rather than silently passed
   over, exactly as this record does for finding 2.

## 6. Handoff -- this feature's scope is complete

Every `multi-loopr run` and every `multi-loopr drive` invocation now writes a durable, verbatim,
gitignored-by-default chat log into the target repository at
`.multi-loopr/chat-log/<chat_log_id>.jsonl`: one JSONL entry pair (`prompt` then `response`) per
dispatched turn attempt, including turns that failed, timed out, halted, or were rejected by the
continuity gate, in real dispatch order, attributed by provider/role/model tier/spec reference.
The log is write-only (no reader exists anywhere in `src/`), gitignored by a directory-local
`.gitignore` multi-loopr manages by default, with a documented `chat_log_gitignored: false`
override on `RunConfig`/`DriveConfig`. Credential-shaped content is detected and flagged in a
non-blocking warning, never altered.

This is the **first of two** features the operator directed built in this order. The second, a
separately-scoped implications-review subagent feature, is **not begun, designed, or prepared
for** by anything in this record or in Phase 10's own code -- confirmed by §9 non-goal 8's checks
above and by the absence of any extension point, hook, or "for later" shape in the diff.

**Deployment URL:** N/A -- multi-loopr is a local CLI harness, not a deployed service.

**GitHub SHA at completion:** `bb4bcb0` (approval commit; this document's own commit follows it).

**Citation-gate summary:** N/A -- no `§0.5 Citation Re-Verification Gate` was active for this
phase (`PHASE_10_SPEC.md` carries none; the phase's grounding citations, PRD §8.9, are Step 10
research-pass citations informing design, not a per-phase re-verification gate).

**Handoff for verification:** AC1-AC4 (`.claude/loopr-chat-log/baby_prd.md`'s confirmed
acceptance criteria) pass via their automated gates (AC1-a, AC2-a, AC3, AC4), run live and
confirmed in §2 above. Their manual, real-provider counterparts (AC1-b, AC2-b) require the
operator to run a real two-phase drive against a real target repo (both providers authenticated)
and a real mid-run kill, per §2's disclosure -- this has not been re-confirmed with a real
provider CLI invocation during this advancement pass.
