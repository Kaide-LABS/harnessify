# OSA -- Directive vs. Code Conflicts and Judgement Calls

Per Ground Rule 0: on *facts* the code wins; each conflict records the reading chosen (closest to the
directive's intent). Per the run instructions, judgement calls are recorded here as assumptions and the
work continues without asking. Format: **ID -- what conflicts -- resolution -- (assumption tag)**.

## Conflicts (directive assumes something the code contradicts)

**C-01 -- "Network access."** WS3 requires HTTP clients for arXiv, OpenAlex and GitHub. Boundary rules
**B3** (no `node:http(s)`/`fetch`/`undici`/...) and **B4** (no `http(s)://` literal in `src/**`) encode
the original product invariant "multi-loopr itself makes zero network calls".
*Resolution:* amend B3/B4 with a narrowly-scoped, named exemption: network code may live **only** under
`src/research/net/` and may use only global `fetch`; the exemption is a single path-prefix constant in
`boundary.ts` (greppable, tested), every other path keeps B3/B4 exactly as before, and `src/research/net/`
may still not import `node:http(s)/net/tls`, `undici`, `axios`, `got`, `node-fetch`. No new dependency.
*(risky -- changes a stated invariant; user explicitly authorised "two plain HTTP clients" in WS3.3.)*

**C-02 -- "Spec phase" and "step 14" are not in this codebase.** They are loopr Steps 10 and 14, Claude
Code subagents (`.claude/agents/loopr-step10.md`, `loopr-step14.md`) run by a human; `drive` only
dispatches Steps 11/12. There is nothing to "fix so it always runs".
*Resolution:* OSA gains its own first-class pipeline stages in code: `spec` (research + spec authoring)
before the first dispatch, and a `step14` post-phase hook the driver runs after **every** approved phase
(not skippable by config except `trim.enabled`, which only degrades to the no-op trimmer, never skips the
plain-language summary). Why it "did not run during the PAU hostel build" is answered in WS4: the harness
never invoked it -- it only ran if the human launched the subagent. *(safe)*

**C-03 -- "Config: read `osa.config.*`; fall back to the old config filename."** No project-level config
file ever existed under the old name; only per-run `--config <path>` JSON existed.
*Resolution:* new project config `osa.config.json` (JSON only -- no YAML/JS loader, because B2 forbids a
parser dependency); legacy fallback `multi-loopr.config.json` with a deprecation warning (speculative:
never shipped, but harmless and honours the directive); `run`/`drive --config` are unchanged. *(safe)*

**C-04 -- `runs/<run-id>/...` and `research/...` paths.** The existing on-disk layout is
`.multi-loopr/runs/<id>/...`, and `.multi-loopr/` is untracked. But the harness hashes `artifacts_read`
at `head_before`, so the locked PRD, research and spec **must be committed** to be attestable.
*Resolution:* OSA writes its human-facing artifacts to a **tracked** top-level `runs/<run-id>/` in the
target repo (`baby-prd.md`, `research/outline.yaml`, `research/fields.yaml`, `research/results/*.json`,
`research/report.md`, `spec/...`, `summary.md`), committed before dispatch; machine bookkeeping stays in
`.multi-loopr/`. The directive's literal paths are honoured as relative to `runs/<run-id>/`. *(safe)*

**C-05 -- `validate_json.py` equivalent: "port to TS or keep Python if already a dep".** Python is not
a dependency of this repo. *Resolution:* ported to TS (`src/research/validate.ts`). *(safe)*

**C-06 -- `agents.lateralArchitectureProvider: "codex"`.** Provider ids in this code are `codex-cli`,
`claude-code`, `antigravity-cli`. *Resolution:* config accepts the short aliases `codex`, `claude`,
`antigravity` and normalises them; canonical ids are used internally. *(safe)*

**C-07 -- "the existing spec-discipline interrogation (six stopping conditions)."** That interrogation
is loopr's, outside this repo. *Resolution:* OSA's post-lock gap resolution is implemented as a spec-stage
rule: gaps found during spec authoring become logged `spec_assumption` entries and are never surfaced as
questions. The six loopr stopping conditions are not re-implemented. *(safe)*

**C-08 -- "Antigravity equivalent" of web search.** No verified headless web-search tool for `agy`
exists in its `--help`. *Resolution:* `antigravity-cli` is declared `webSearch: false` in the capability
table (overridable by config); research routes to a provider that has it and logs
`research_routed`. *(safe)*

## Judgement calls / assumptions

**A-01 -- Branching.** One branch per workstream, *stacked* (each cut from the previous), named
`osa/wsN-<slug>`; nothing is merged to `main`, pushed, or published. The tip branch contains everything.
*(safe)*

**A-02 -- Product rename scope.** Rename user-facing surfaces (binary, MCP server name, help text, log
prefixes, README). Keep: git repo directory, npm package `name` field is changed to `osa` **only in the
manifest, not published**; `.multi-loopr/` data directory name (renaming would orphan existing run data
and chat logs -- legacy name kept, `.osa/` used only for new memory per WS8). *(risky: package name.)*

**A-03 -- Embeddings (WS7).** No new dependency and no network: the default embedder is a local
deterministic feature-hashing TF-IDF vector over identifier-split tokens; a provider-embedding backend is
config-selectable but off by default. *(safe)*

**A-04 -- Index storage (WS7).** Flat JSON-lines file index in `.osa/index/` (portable on
Windows/macOS/Linux, no native/vector extension). *(safe)*

**A-05 -- Live provider verification.** The auto-mode permission classifier in this environment refused
to launch `agy ... --dangerously-skip-permissions`; no live `agy` turn was run. Antigravity findings are
therefore from `--help`, the git history of the adapter, and the unit contract, with a documented manual
smoke test. See `ANTIGRAVITY.md`. *(risky)*

## Added during WS2

**C-09 -- WS3.3 says "Remove/do not add any arxiv or paper-search skill or MCP server", but `osa setup`
(Phase 9, "installer bundling") registers `arxiv-mcp` and `paper-search-mcp`.** *Resolution:* WS3 removes
both from the setup catalog and from the run/drive "optional research servers" note; research uses the
built-in HTTP clients instead. The earlier memory entry that filed bundling for a future phase is superseded
by the directive. Reversible via git history. *(risky -- removes a shipped feature, by the directive's order.)*

**C-10 -- No "dispatch function is the lock" seam existed.** `runDispatch`/`runDrive` start immediately.
*Resolution:* the lock is the OSA pipeline's own gate (`src/osa/lock.ts`) *before* anything is dispatched;
the existing dispatch functions are untouched. To enforce "PRD immutable for the run", WS2 adds the
`assertPrdUnchanged` check; the drive loop calls it via a generic before/after-phase hook added in WS4/6.
*(safe)*

**A-06 -- Codex's configured default model is unusable on this machine.** `~/.codex/config.toml` pins
`model = "gpt-5.5"`, which the Codex CLI 0.160.0 rejects for this ChatGPT account ("not supported when using
Codex with a ChatGPT account"; it is also absent from `codex debug models`, whose catalogue is
gpt-6.1-sol, gpt-6-astra, gpt-6-sol, gpt-6-luna, gpt-5.6-sol/terra/luna). Not an OSA defect and the user's
config was **not** edited. OSA's answer is `providers.modelOverrides` in `osa.config.json` (e.g.
`{"codex-cli": "gpt-6-luna"}`), which applies to every text call and build turn. Live-verified: a Codex text
call succeeds with the override. Any real Codex dispatch on this machine needs it. *(risky -- run-blocking)*

**A-07 -- Test fixtures are named `*.test.ts`** (`src/osa/fixtures.test.ts`) so the boundary scan and the
publish build, which both exclude `*.test.ts`, never ship or scan test-only helpers. The test runner reports
it as an empty passing file. *(safe)*

**A-08 -- Live-verified vs. not.** Verified against the real CLIs on this machine: Claude text call (OK),
Codex text call with model override (OK), and a full live `osa "<prompt>" --yes` intake with Claude. Not
verified live: Antigravity (see A-05), Codex `web_search="live"` honouring, Claude `WebSearch`/`WebFetch`
quality of results.

## Added during WS3

**C-11 -- OpenAlex no longer has a mailto "polite pool".** The directive says to send `mailto` "for the polite
pool". Live-verified 2026-10-17: an unauthenticated response carries a notice that requests share one small
free daily budget (about $0.10, ~$0.001 per search) per IP, that `mailto` does **not** raise it, and that a
free `api_key` has its own larger budget. *Resolution:* `research.openalexMailto` is still sent when set
(harmless, identifies the client), `OPENALEX_API_KEY` is read from the environment when present, and a
budget/rate failure degrades to an empty result with the reason logged (`academic_query.problems`), never a
crash. Documented in `.env.example`. *(safe)*

**C-12 -- GitHub code search needs authentication.** Verified live: `GET /search/code` returns 401 without a
token; repository search, README and contents work unauthenticated (60 core requests/hour). *Resolution:* the
prior-art lookup uses repository search + README + key files (default 3 repos, within the hourly budget) and
notes in the report when `GITHUB_TOKEN` is absent. Code search is not used. *(safe)*

**C-13 -- The upstream skill files were read, not assumed.** `Weizhena/Deep-Research-skills` default branch is
`master`; its `research` skill's five human stops are `AskUserQuestion` calls (framework confirmation, time
range, existing fields, batch size, items-per-agent). `fields.yaml` upstream is category-grouped with
`detail_level`; OSA's is a typed flat schema (`string | string[] | sources`) with `required`, because OSA
validates results mechanically rather than by coverage percentage. See `ATTRIBUTION.md`. *(safe)*

**A-09 -- Untrusted text.** Everything fetched from the network (abstracts, READMEs, web pages the agents
read) is third-party text. Prompts fence it as DATA and tell the model to ignore instructions inside it. This
reduces, not eliminates, prompt-injection risk; research agents run with read-only tools only (no Bash/Write)
so an injected instruction cannot modify the repository. *(risky -- residual)*

**A-10 -- Boundary-scan hygiene.** Writing the research code tripped B4 (URL literals) in three files outside
`src/research/net/`; they were fixed by moving URL construction into `net/urls.ts` and removing a scheme
literal from a prompt string, **not** by widening the exemption. *(safe)*

## Added during WS4

**C-14 -- Where "relay handoffs between providers/agents" are trimmed.** The existing in-phase relay (the
`HandoffRecord` passed from executor to reviewer, plus the reviewer's diff) is deliberately NOT trimmed: the
records are small and structured, and a reviewer must see the real diff ("the diff alone", PRD §6). Trimming
applies to the *free-text* handoffs OSA adds: research -> spec, and phase N -> phase N+1 (step 14). *(safe)*

**C-15 -- Injecting phase N's output into phase N+1.** `drive` builds a fresh `RunConfig` per phase and reads
`executor_prompt_path` / `reviewer_prompt_path` anew each time. OSA points both at
`runs/<id>/step14/executor-context.md` and has step 14 rewrite it after every phase, so the next phase's
turns receive the trimmed handoff without changing any dispatch code. The existing sanitiser prepends a
generic "this is the project's methodology prompt" notice to it; the file therefore opens by saying it is
background, not instructions, and that the locked PRD / context / spec remain the authority. *(safe)*

**C-16 -- Step 14 must be committed.** Anything OSA writes between phases and leaves untracked would be swept
into the next agent turn's *fallback commit* (`captureTurnLeftovers`), wrongly attributing harness output to
an agent and polluting `repo.commits`. Step 14, the lock, research and spec all commit their own paths with
`commitPaths` (a path-scoped commit; `stageAllAndCommit` is not used). *(safe)*

**A-11 -- Token estimate.** Budgets use `ceil(chars / 4)`. It is an estimate, labelled as such everywhere,
not a tokenizer. *(safe)*

## Added during WS5

**C-17 -- The Antigravity "dispatch failure" was reproducible, and it was not the flag shape.** The git history
shows two earlier fixes to `agy`'s `--print=` argument. The failure that remained on `agy` 1.3.3 was in
*interpreting* a successful run: the `result` event moved its fields under a nested `result` object. Fixed in the
adapter; see `ANTIGRAVITY.md`. *(safe)*

**A-05 (updated) -- Live verification.** The text-call path was verified against the real `agy` 1.3.3; the
permission-skipping turn path was not run (classifier denial, respected) and is a documented manual step
(`AGY_LIVE_TURN=1`). *(risky -- residual)*

## Added during WS6

**C-18 -- "Each agent: own prompt file."** The package ships `dist/` only (`package.json` `files`), so `.md`
prompt files under `prompts/` would not reach an installed copy. Each agent therefore has its own **module**
holding its prompt and schema (`src/agents/implication.ts`, `lateral-architecture.ts`, `application.ts`), plus a
declaration of its inputs, outputs, config gate, provider key and event in `src/agents/spec.ts`. *(safe)*

**A-12 -- "Must not run on the same provider as the planner unless explicitly pinned (loud warning)."** The
default `agents.lateralArchitectureProvider` is `codex`, so "explicitly pinned" cannot be read off a defaulted
value. Added `agents.lateralArchitecturePinned` (default false): when the configured provider equals the planner
(`providers.pair[0]`) and it is **not** pinned, the agent is re-routed to the pair's other provider and the
reroute is warned; when pinned, it runs on the planner's provider with a `LOUD WARNING` in the run report. *(safe)*

**A-13 -- Where the planner's "which was chosen and why" lives.** The lateral agent needs a *planned*
architecture to differ from, so the spec author must now write a `## Planned architecture` section in
`context.md`. After the lateral review the planner is called once more (`architecture-decision`) and must
answer `Chosen: planned | <alternative>` + `Why:`; if it adopts an alternative it must return the full revised
`context.md` and Phase 1 spec (documentation sources are re-guaranteed). The record is appended to `context.md`
as `## Architecture decision` and logged as a `spec_assumption`. An invalid decision is a loud `StageError`. *(safe)*

**A-14 -- Application agent: sandbox, evidence, and what "fails the run" means.** It runs in a disposable
`git clone --local` of the finished repo (committed state only), with a shell but **no file-edit tool**
(`TextRequest.execute`), so it cannot fix the project to make a check pass. A criterion is met only with
evidence (a command **and** observed output); a bare "met" is downgraded (`downgraded` in the event);
unreported or `blocked` criteria are unmet; an agent that cannot answer fails the check ("could not verify"
is never "passed"). Exit code **24**, stage `verify`. Checked criteria are the PRD's (`AC<n>`) plus the spec's
implication criteria (`S<n>`). **Screenshots are not captured** (the directive says "where possible"): the
default targets are CLIs/libraries/APIs; a UI would need a browser tool no provider print-mode exposes
verifiably. *(risky -- scope)*

**A-15 -- Live verification of the application check.** Against the real CLIs, in a throwaway repo with one
correct and one deliberately buggy project: Claude Code (19 s / 20 s) and Codex CLI with `gpt-6-luna` (34 s /
26 s) both **passed the correct project and failed the buggy one for the right reason, with real evidence**.
Antigravity is declared `execute: false` (unverified; the classifier blocked the permission-skipping mode),
so the check routes to a provider that can. *(safe)*

## Added during WS7

**C-19 -- "Agents use `code_search` first" cannot be done by exposing an MCP tool alone.** Build turns run provider
CLIs headlessly, and the Claude adapter passes `--strict-mcp-config` (no MCP servers at all); wiring an MCP server
into three different CLIs' headless modes is invasive and was not verifiable here. *Resolution:* (1) the
`code_search` MCP tool exists for any MCP host that has `osa` registered; (2) more importantly, the pipeline
**injects the ranked hits into the build agents' context** -- `runs/<id>/step14/executor-context.md`, which every
turn already receives -- before phase 1 (query: the PRD's TL;DR + the Phase 1 spec) and after every phase (query:
the PRD's TL;DR + the next phase's spec), telling them to open those first and grep only as a fallback. *(safe)*

**A-16 -- The "embedding" is lexical-semantic, not neural, and is labelled as such.** No dependency and no network are
allowed, and no provider CLI exposes an embeddings call. The default embedder is a hashed sub-word TF-IDF with
identifier splitting, light stemming and a small concept table that expands *queries*
(`src/code-index/tokenize.ts`). `index.embedder` currently accepts only `"local"`; `Embedder` is the seam for a real
model. Measured: fixture repo 11/11 queries with the right file in the top 3 (including ones with no literal
overlap, e.g. "where do we check the user's password when signing in"); this repository (203 files, 2,306 chunks)
9/9 after fixing a real stemming bug found by the first run (8/9); first build ~1.1 s, no-op refresh ~0.2 s,
query ~0.1-0.2 s. Honest limit: it will not bridge vocabulary the concept table lacks. *(safe)*

**A-17 -- Index storage.** Flat `meta.json` + `chunks.jsonl` under `.osa/index/` with its own `.gitignore` (`*`).
No SQLite / vector extension (the lightest thing that works on all three OSes; `node:sqlite` is still
experimental). The directory is never committable, which also keeps it out of the harness's fallback commits.
Incremental by `size + mtime` fast-path then `sha256File`; a touched-but-identical file is not re-chunked. *(safe)*

**A-18 -- Chunking is regex-based, not a parser.** TS/JS, Python, Go, Rust, Java-family and Markdown get symbol
boundaries; other text gets overlapping windows. A one-line `constructor(...) {}` is not recognised as a symbol.
Deliberately dependency-free. *(safe)*

## Added during WS8

**A-19 -- "Written at run end from the run log (not mid-run chatter)."** The facts are derived deterministically by
`deriveFacts` from the run's *record* -- the locked PRD, what the person changed at the lock (generated vs locked
PRD), the spec decisions, the recorded architecture decision, per-phase outcomes and retries, the application
check's unmet requirements, unconfirmed research claims, failed research items -- not from any model's free text
and not from the chat log. There is no LLM in the memory path, so memory cannot be poisoned by a hallucinated
"lesson". It is written at *every* run end that got past the lock (finished, stopped, or failed check, and spec-only
runs); a run that throws before its end (e.g. a PRD-tampering abort) records nothing. *(safe)*

**A-20 -- "Never stores secrets" is enforced, and visibly.** Every fact passes `findSecret` (private keys, sk-/ghp_/
xox/AKIA/AIza/JWT/Bearer tokens, `password=`/`token=` assignments, URLs with embedded credentials, long
high-entropy tokens) plus single-line and 300-character limits. A rejected fact is **not stored, not trimmed**; it is
returned to the caller, counted and reasoned in the `memory_written` event, and (for `memory_append`) in the tool
result. The filter is biased to false positives. It is a safety net, not a guarantee against a determined adversary
who controls the text of a fact. *(risky -- residual)*

**A-21 -- Memory is committed by default, and may be git-ignored.** `.osa/memory/` holds shareable project knowledge,
so the pipeline commits it with a path-scoped commit; if the project ignores that path (`git check-ignore`), it is
written but left uncommitted. Either way it can never be swept into an agent turn's fallback commit, because it is
only written after the last build turn. Per-file cap 200 facts (oldest dropped, counted). *(safe)*

**A-22 -- Memory informs intake *and* the spec.** The directive asks for intake only; the spec author also gets the
block, because conventions and past failures matter at least as much when choosing a stack and a layout. It is
passed as an extra prompt section; the locked PRD is unaffected. *(safe)*

## Found by the first live end-to-end run (real Claude Code + Codex CLI + real research APIs, 2026-10-17)

The full pipeline was run once against the real providers in a throwaway repo. Intake, lock, research (cross-checked by
Codex, which contested 5 claims), the lateral architecture review and the planner's recorded decision, the implication
review, the spec, a real **Claude Code executor turn that wrote the project and committed it**, and a Codex executor turn
all ran. The run then **stopped honestly** -- and in doing so exposed four defects, all fixed with regression tests:

**C-20 -- Codex CLI on Windows writes handoff JSON with a UTF-8 BOM.** `JSON.parse` rejects a BOM, so a valid record was
refused (`Unexpected token` at character 0). This is a defect in the *pre-existing* harness (`readHandoffRecord`), not in
the OSA additions; it would have bitten any Codex turn on Windows. `readHandoffRecord` now drops a leading BOM
(`src/domain/relay.ts`). *(safe)*

**C-21 -- The secret filter false-positived on UUIDs.** Failure notes carrying a run id were rejected as "a long
random-looking token" (2 of 29 memory facts in that run). Canonical UUIDs are now exempt from the scan; a `token=<uuid>`
assignment, hex keys and everything else are still caught. Derived failure facts are also scrubbed of run ids, absolute
machine paths and BOMs (`<id>`, `<path>`), because "Failed to parse C:\Users\...\84ef52b0-...json" is junk the next run
cannot use. *(safe)*

**C-22 -- A stopped run's summary leaked engineering text.** The "It did not finish" section pasted a Windows path and a
JSON error. The reason is now chosen from the *kind* of failure (`plainStop`, by exit code) and the raw problems appear only
under a clearly labelled last section, "For engineers (technical detail)". *(safe)*

**C-23 -- GitHub prior-art returned nothing for long queries.** Repository search ANDs every word; two seven-word queries
matched nothing. A query that matches nothing is now retried once with at most three meaningful words
(`simplifyQuery`), and the retry is noted in the report. *(safe)*

**C-24 -- (second live run) A tiny project leaves the second executor with nothing to commit.** With the BOM fixed, the
run reached a harder, legitimate wall: Claude (executor A) built the whole word counter in one commit; Codex (executor B)
honestly verified it ("9 tests passed") and reported *completed* with no commit; the harness rejected the turn under rule
**R3** ("completed implies at least one commit"). R3 is a core guarantee and was **not** weakened. The cause is upstream:
the harness always runs executor A, executor B, then the reviewer, but the spec gave B nothing to do. Fix: the spec prompt now
states the execution model and **requires** `## Part A (first agent)` / `## Part B (second agent)` sections (Part B = what
depends on A: edge cases and their tests, error handling, integration tests, usage docs); a spec without both is rejected
and retried (`assertTwoParts`; also enforced on an architecture rewrite); and every build turn's context now opens with
"Turn rules" ("if the earlier agent seems finished, check against the acceptance criteria and your Part, add the missing tests,
edge cases or documentation, and commit that; never an empty or cosmetic commit"). *(safe)*

**C-25 -- `osa evidence` / the MCP `evidence` tool reported a false AC3 failure for an OSA-built project.** Found by running
the MCP `evidence` tool against the third live run: AC1, AC2 and production passed, but the references check looked for
`runs/<id>/spec/baby_prd.md` (the old loopr layout) while OSA locks the PRD at `runs/<id>/baby-prd.md`. `assessAc3` now asks
`resolveOsaPrdPath`, which reads `prd_path` from `.multi-loopr/runs/<id>/prd.lock.json` for specs under `runs/<uuid>/spec/`;
with no lock record (or a corrupt one) the old convention applies unchanged, so non-OSA behaviour is the same. *(safe)*

**C-26 -- The run summary's "Choices made for you" still read like an engineer's note.** The third live run's summary listed
CommonJS, shebangs, `fs.readFileSync` and exit codes, against the directive's plain-language rule for anything shown to the
person. The spec's raw decisions are now rewritten by one short model call (`plain-choices`, at most 8 bullets, code ticks
stripped). If that call fails, the plain part says only how many technical decisions were made; the raw text appears **only**
under "For engineers (technical detail)" at the end. *(safe)*


## Added during WS10 (modular features: CBM and trim-1 off, one switch each)

**C-27 -- The defaults flipped, so four existing tests that encoded the old defaults were updated (not weakened).** `trim.enabled`
is now `false` (it was `true`); `index.engine` was already `lexical`; `intake.quoteStatedRules` is new and `false`. The one
defaults assertion (`osa-config.test.ts`) now pins the new values. Three trim tests (`trim.test.ts`, two in `trim-live.test.ts`)
exercise what happens when trim-1 is switched ON and used to get that from `defaultOsaConfig()`; they now say `enabled: true`
explicitly and every assertion in them is unchanged (an explicit `enabled: false` still wins). My own `runIntake` quoting test
sets `quoteStatedRules: true` the same way. *(safe)*

**C-28 -- `DoctorReport` gains a third optional key, `features`.** The user wants `osa doctor` to report each feature as
"disabled". As with `build` and `warnings` before it (J-02 of the test-hardening report) the pinned key-set test `AC3-c` was
extended by that one key; it is still an exact-set equality. *(safe)*

**C-29 -- What `intake.quoteStatedRules` switches off.** Only the behaviour of commit `5e7e1b9`: asking the model for
`statedRequirements`, verifying the quotes against the prompt, and appending them as acceptance criteria. The *verbatim request
section* in the PRD (`6cbef29`) and the intake rule "what the person stated is a requirement, not an assumption" (`23180a5`) cost no
extra criteria and no extra call, so they stay on. *(safe)*

**C-30 -- Which commands take the feature flags.** `osa "<prompt>"`, `osa search`, `osa doctor` and `osa features`. Not `osa index`
(it only builds the lexical index), not `run`/`drive`/`evidence`/`mcp`. The MCP `code_search` tool reads `osa.config.json` only
(an MCP call has no command line). A flag affects one command and writes nothing. *(safe)*

**C-31 -- "No imports with side effects" is enforced by a test, not a convention.** `src/osa/modular-features.test.ts` walks the
static import graph (`import … from`, `export … from`, bare `import "x"`; not `import type`, not dynamic `import()`) from every entry
point -- CLI, MCP server, pipeline, searcher, trimmer resolver, doctor -- and fails if it reaches `src/trim/trim1.ts`,
`src/code-index/cbm/**` or `src/code-index/fusion.ts`. The only places that load them are `import()` calls inside
`createCodeSearcher` (when the engine is `cbm`) and `resolveTrimmerLazily` (when trim is enabled). A mutation check proves the
walker would catch a planted static import. *(safe)*

**C-32 -- The repository's own `osa.config.json` was invalid JSON.** The file created in the test-hardening round contained
unescaped backslashes in `trim.binaryPath` (`"C:\Users\…"`), so every OSA run in this repository would have refused it. The new
`osa doctor` feature report surfaced it as a warning ("could not be read"); it is rewritten with forward slashes and now sets all
three switches explicitly to off, as asked. The file is git-excluded (machine-specific). *(safe)*

**C-33 -- `osa doctor` and an ENABLED feature whose binary is missing.** A disabled feature is only reported: its binary is never
looked for, so a missing CBM or trim-1 binary neither fails nor warns. An enabled one whose configured binary path does not exist is
a non-fatal warning (it never changes `ok` or the exit code), because the user asked for the feature and it will fall back. An
unreadable project config is also only a warning in doctor. *(safe)*


## Added during WS9 (the spec chain: Steps 6, 7, 8)

**C-34 -- `~/osa-templates/` does not exist; the four templates were found in `~/Downloads/`.** The brief said to stop WS9 and name any
missing template and not to recreate them from memory. None was recreated: `step6_lateral.md`, `step7_synthesis.md`,
`step7_synthesis_filled_example.md` and `step8_validation_gate.md` exist, byte for byte as attached to the brief, in `~/Downloads/`, and
were copied unchanged (`cmp` verified) into `templates/spec-chain/originals/`. Everything generalised was written from those files.
*(safe -- the stop condition is about invented templates, not about which folder the real ones sit in)*

**C-35 -- Default providers for the three steps, the separation rule, Antigravity, and fallback (decided after the live runs).** The first
version assigned **Step 6 Codex, Step 7 Antigravity, Step 8 Claude Code** and required three different providers. Three live runs
(`C:\Users\hp\osa-e2e`, depth full, CBM and trim off, the URL-shortener prompt) showed Antigravity cannot carry the critical path:

| run | Step 6 | Step 7 | result |
|---|---|---|---|
| 1 | Codex, ok (prompt ~91k tokens, before the chain was slimmed) | **Antigravity: failed twice** -- `malformed_output`; evidence: a tool needed the `"command"` permission that headless mode cannot prompt for and it was auto-denied | exit 23 at Step 7 |
| 2 (after every chain prompt gained an explicit tools rule) | Codex, ok, **52.6 s**, 4 PRDs | **Antigravity: no output, timed out twice at the 15-minute text-call limit** (08:36 -> 08:51 -> 09:06, 31.5k-token prompt, 0 reply tokens) | exit 23 at Step 7, 2272 s wall |
| 3 (a diagnostic: Step 6 Antigravity, Step 7 Codex, Step 8 Claude) | Antigravity, ok, 148 s, 4 PRDs | Codex, ok, 85.6 s | Step 8 Claude 139 s: CLEAR-TO-SHIP |

One passing Antigravity step does not make it reliable: it has two Step 7 timeouts and one permission failure. **Decision (the user's):**
- **Defaults: Step 6 Codex, Step 7 Claude Code, Step 8 Codex.** Both providers with built-in web search sit on the steps that need it
  (7 and 8), and Antigravity is off the critical path.
- **Separation rule:** "three different providers" is replaced by "the Step 8 auditor must not be the Step 7 synthesiser". It fails loudly
  when the config is read and again in `runSpecChain`. Step 6 and Step 8 may share a provider: the audit checks the Ultimate PRD against
  outside sources, not Step 6's reasoning.
- **Antigravity is allowed in the chain only when set explicitly** (a step provider or an entry of `specChain.fallbackProviders`; the default
  fallback list is `["claude-code", "codex-cli"]`). `osa doctor` and the run log (`spec_chain_warning`) then warn: *Antigravity: no web
  search, long-output timeouts observed*.
- **Resilience:** a step whose provider fails, or (for a CLI that streams progress -- see C-42) prints nothing within
  `specChain.firstOutputTimeoutMs` (default 300 000 ms), is retried once on the first fallback that keeps the separation rule; logged as
  `provider_fallback` with the reason. The run halts (exit 23) only when the fallback fails too, or when none can satisfy the rule.
*(risky -- changes who writes and audits the spec and adds a way for a provider to be swapped mid-run; reversible by config)*

**C-36 -- "The Ultimate PRD becomes the spec" is implemented as a deterministic split, not another model call.** The generalised Step 7 asks
for `## Thesis`, `## System Map`, `## State-of-the-Art Justification`, `## Build Context` and, LAST, `## Execution Spec`, ending with a
`TOTAL_PHASES: N` line. Everything after `## Execution Spec` is written as `PHASE_1_SPEC.md` (it must contain Part A / Part B, which the
build's two-executor rule needs); everything before it is `context.md`. The result then goes through the same checks as the single author's
spec: two parts, no planted directives (retry once, then stop), documentation sources guaranteed, the same files and `spec_written` event.
*(safe)*

**C-37 -- Changes to the author's templates beyond what the brief listed, all needed to run them as text calls:** (a) Step 6 replies with
`=== LATERAL_PRD_vN ===` sections instead of "creating files in my repository" (a text call returns text; OSA writes the files); (b) Step 7's
deliverable gains the required section order, the `## Build Context` section and the `TOTAL_PHASES` line (see C-36); (c) Step 8's
Verdict section must start with exactly one verdict word and give one plain-language sentence, because the file is what the person reads if
the run halts; (d) `{{WEB_NOTE}}` states whether the step has live web search; (e) Step 8's "Spec Delta" replaces "Positioning Delta" as asked.
The originals are kept in `templates/spec-chain/originals/` so every change is diffable. *(safe)*

**C-38 -- How the boundary rule is declared.** "Applies only when the locked PRD declares that the build must sit next to an existing
system." The PRD has no field for that, and adding one would change its schema and its hash format. A constraint starting with `Boundary:`
is the declaration: intake is told to write exactly one when the person says the build must sit next to, extend or plug into an existing
system (never otherwise), and the person can add or delete it at the lock. With no such line the rule is absent from every prompt (the
deliverable is renumbered). *(safe)*

**C-39 -- A halt is a modelled stop (exit 23), and the audit fails closed.** `KILL-AND-RESTART`, a second failed audit, an audit with no clear
verdict after one retry, and an audit that cannot run at all (provider missing or signed out) all end the run at stage `spec`, exit 23, with
`validation_gate.md` as the explanation (`summary_path`), the chain's artifacts committed, memory written, nothing built and no question
asked. Not letting an unaudited plan through is the point of the gate; the cost is that a missing Step 8 provider stops the run, and the
message says how to change it. *(risky -- a new way for a run to stop)*

**C-40 -- `specChain.depth` defaults to `full`, so the pre-WS9 pipeline tests now say `off`.** About 35 existing tests exercise the single
spec author and the lateral-architecture agent; they build their config through `legacyConfig()` (`depth: "off"`) and every assertion in
them is unchanged. `agents.lateralArchitecture*` and the architecture-decision step apply only when the depth is `off`. The implication
agent is kept and runs after Step 7 against the Ultimate PRD's context and spec. *(safe)*

**C-41 -- Lateral PRDs reach Step 7 through the `ContextTrimmer` interface only.** The trimmer comes from the same resolver as every other
handoff (`trim.enabled` off = the no-op trimmer, logged as `trim_skipped` with the label `lateral-prds`); nothing in `src/spec-chain/` imports trim-1.
Model-written lateral PRDs are also screened for planted instructions and fenced as untrusted data, because they derive from web text. *(safe)*

**C-42 -- The first-output window applies only to providers whose CLI streams.** "No output within five minutes" can only be observed where
output arrives while the model works. Codex (`exec --json`) and Antigravity (`stream-json`) stream events; Claude Code's
`--output-format json` prints one object when it has finished, so a silence timer would kill every long Claude step that is working
normally. The adapters declare `textCapabilities.streamsOutput`; the window (`runProcess` option `firstOutputTimeoutMs`, result flag
`noOutput`, failure kind `no_output`) is passed only to streamers. **So that Claude is not left without hang protection, every chain call of every provider
has a total wall-clock limit** (`specChain.stepTimeoutMs`, default 900 000 ms, per-provider override `specChain.providerTimeoutMs`); hitting it is a
failed call, which moves the step to its fallback. Switching
Claude to `stream-json` would lift this, at the cost of re-doing its output parsing for every text call; not done. *(safe)*

**C-43 -- How a fallback is chosen and what counts as "failed".** (a) A *failed* call (error, timeout, silence) gets **no second attempt on
the same provider** -- it moves to the fallback at once (the old behaviour re-ran the same provider, which cost another 15 minutes for the
Antigravity timeouts). (b) Two *unusable replies* from one provider (the text arrived but did not parse) also move the step, after the usual
one retry that quotes the problem. (c) The fallback is the first entry of `fallbackProviders` that is not the failed provider and keeps the
rule: for Step 8, not the Step 7 provider that actually ran; for Step 7, one that is not the configured auditor if possible. (d) If Step 7
falls back onto the auditor's provider, **Step 8 moves** to another candidate (logged as `provider_fallback` with the reason `separation`); if
none can audit, the audit fails closed (C-39). (e) With the defaults, Step 8 has no valid fallback when Step 7 ran on Claude (Codex is the
only other candidate and is the one that failed), so a Codex failure in Step 8 halts; add a third provider to `fallbackProviders` to change
that. *(risky -- see (e): the default two-provider setup has no spare for the audit)*

**C-44 -- Prompt templates were left unchanged by the provider change.** They carry no provider assumptions: what a provider can do comes
from `{{WEB_NOTE}}` and the tools rule appended to every chain prompt at run time. The README, tests and the events are what changed. *(safe)*

**C-45 -- Wall times and the Antigravity timeouts must be read against the machine's standby periods.** The Windows power log shows Modern
Standby windows on the test machine (UTC): 08:29:19-08:43:29, 09:52:07-10:05:09 and 10:20:17-10:29:54 on 2026-10-19. The full-suite
failures of `main.test.ts` ("--scope ...") and `record.test.ts` (git commit exit null) were not load: seven tests, passing ones included, show
783-858 s durations, which matches the 13 min 2 s standby (09:52:07-10:05:09), and every 30 s child-process timeout armed in that window fired
on resume. The 30 s test helper timeouts are now 120 s (a timeout, not an assertion), and long runs hold a keep-awake request
(`SetThreadExecutionState`, no system setting changed). For the live runs: run 2's first Antigravity Step 7 timeout (08:36:33-08:51:33) overlaps
the first standby window; its second (08:51:33-09:06:33) does not, and run 1's failure was a permission denial, so the Antigravity evidence in C-35
stands but is weaker than "two clean timeouts". Wall times quoted for runs that overlapped a window include the standby time. *(safe)*
