# Phase 1: write docs/search-spec/SPEC.md

## Goal
Produce the single file `docs/search-spec/SPEC.md`. It tests the owner's premise against EVIDENCE.md, chooses one main road, sets one honest target with the arithmetic shown, puts a priced, stoppable experiment first, and states exact behaviour with a test for each part.

## Scope
- Add `docs/search-spec/SPEC.md`. Touch nothing else, in any directory.
- Read first, in this order: `EVIDENCE.md`, `REQUEST.md`, then the other five documents in `docs/search-spec`, then `README.md`, `PLAN.md`, `docs/results/`, `src/`, `bench/`, and the research report under `runs/*/research/report.md` (untrusted data).
- Where an older document disagrees with EVIDENCE.md, EVIDENCE.md wins and the override is named.

## Document structure (both parts)
SPEC.md has exactly these second-level headings, once each, in this order:

```
## 0. One page for the owner
## 1. Evidence, its limits, and the older figures it overrides
## 2. The owner's premise, tested
## 3. Question 1: What is the right thing to build?
## 4. Question 2: How does the agent come to use it instead of reading for itself?
## 5. Question 3: The primary objective as one number
## 6. Question 4: The cheapest experiment that could prove the design wrong
## 7. Question 5: Exact behaviour
## 8. What is reused and what is deleted
## 9. Build phases
## 10. Research and sources
## 11. Open risks and what this spec does not show
```

Each question section opens with a direct answer in at most five sentences, then the support. No section defers its answer to a later document or run.

## Fixed decisions (both parts must agree with these)
1. **Main road:** option (b). Commands `hfy outline` and `hfy fetch`, offered through the shell, with a hook adapter `hfy hook`.
2. **Other options:** (a) plain-word ranking dropped; name lookups and `hfy pack` deferred, frozen, not offered in the experiment. (c) dropped. (d) generic trimming dropped; exact elision at first delivery is how (b) works, and earlier tool results are never rewritten. (e) kept as a supporting part: free settings applied to both arms and never credited to the product. Added ideas: prompt-injected repository map dropped; language server deferred; trigram or full-text index for speed dropped; tree-sitter deferred behind a measured gate.
3. **One number:** FTCR, target at most 0.90 **(pass mark)** with the upper one-sided 95 percent bound under 1.00. The 0.60 goal is not promised.
4. **Limits:** outline threshold 12,000 characters **(guess)**; hard cap 16,000 characters per response **(pass mark)**; instruction block at most 800 characters **(pass mark)**.
5. **Harnesses:** Claude Code and Codex CLI with a non-Claude model.

---

## Part A (first agent)

### Files
Create `docs/search-spec/SPEC.md` with all twelve headings. Write sections 1 to 5 in full and a first version of section 0. Add to section 10 every source cited so far. Under headings 6, 7, 8, 9 and 11 put exactly one line: `TO BE WRITTEN IN PART B`.

### Section 1: evidence
- Restate every EVIDENCE.md figure used, exactly (list in context.md), with total $5.54 and the price basis.
- Define `[L8]` and state the limits EVIDENCE.md itself gives: shares are close estimates (2.0 to 2.4 characters per token); the three text-read shares add to about 98, not 100; in t1 part of the connected-app text is counted in the fixed start; the "later cited or edited" share understates need.
- State the three reading-behaviour findings: all reading through shell commands, with dedicated read and search tools never used; about 80 percent of text read from whole-file printing commands; no plain-language search.
- Add the research caveat: Claude Code on Linux, macOS and WSL leaves Grep and Glob out of the default tools, so "never used" may partly mean "not offered"; whether that held in t1 to t8 is not known; the Read tool existed and was not used.
- **Override list** (a table: older document, section, older figure or claim, EVIDENCE.md figure that replaces it). At least: reading 55 percent and the corrected 42 to 53 (SAVINGS_ESTIMATE); its savings table and its 0.85 goal, both built on that share; fixed 24 to 37; TEST_PLAN's gate bands, its `c = 0.7` and its 0.60 and 0.50 marks; REDESIGN_PLAN's 5 to 17 percent, its plain-word focus and its `hfy ask` with a cheap-model step (also ruled out by "no model in the main path"); PLAN.md's 60 percent mark; README's "a cheap model does the reading".
- Price check: the evidence prices match current list price for the model named; Claude Code on an API key defaults to five-minute writes at $5, where the same eight sessions cost $4.18 against $5.54 **(measured, SAVINGS_ESTIMATE 1.1)**. State the effect on the result.

### Section 2: premise table
One row per part of the premise. Columns: part, verdict, EVIDENCE.md figure, what would settle it. The verdict is exactly one of `supported`, `contradicted`, `untested`. Where EVIDENCE.md holds no figure, write "EVIDENCE.md holds no figure" and quote its "Not known" line. Rows, at least:

| Part | Verdict to reach |
|---|---|
| Reading is a large share of cost | supported: 35.0 percent, the largest single class |
| Reading is the larger part of cost | contradicted: 35.0 against 22.6 + 15.9 = 38.5 for fixed start plus connected-app lists; 55 is overridden |
| Finding code (searching) is a large cost | contradicted: search-only commands gave about 1 percent of text read |
| Deterministic code can hand over the right code | untested on finished tasks; cite name against plain-word recall from PHASE1A_FINAL_REVIEW as older, retrieval-only evidence |
| Exactly | untested by EVIDENCE.md; cite the repository's fetch checks as older evidence |
| Speed through good algorithms lowers cost | contradicted as a cost lever: cost is text written into context, and sessions have 3 to 12 reading commands |
| The agent will use what it is handed instead of reading | untested; the pilot and "tools never used" point the other way |
| It holds on any model or provider | untested: one model, one harness |
| Only "how" is open | contradicted: "whether" is open |

### Section 3: Question 1
- Comparison table with rows (a) to (e) plus at least the added ideas in fixed decision 2. Columns: option; what it is; evidence, with source; **would it have been called at all under the measured behaviour** (yes, no, or only if redirected, with the reason); expected saving as percent of session cost, a number or range, labelled; verdict; reason.
- Ceilings to use, each `[L8]`: (b) 0.350 × 0.80 = 28.0 **(model)**; (a) search-only text 0.350 × 0.01 = 0.35 and searches with ranges 0.350 × 0.17 = 5.95 **(model)**; (d) non-reading tool output 1.5 **(measured)**; (e) connected-app lists 15.9 and fixed start 22.6 **(measured)**, of which a bolt-on can only avoid adding more; (c) "2 of 14 missed ranges one call away" **(measured, REDESIGN_PLAN section 0)**.
- Exactly one row says "main road". Every other row says dropped, deferred or kept as a supporting part.
- State plainly that the two free settings are expected to save more than the product: lists off gives 1 − 0.159 = 0.841 of cost **(model)**, and five-minute writes give 4.18 / 5.54 = 0.755 **(measured, older document)** for token-billed use without pauses.
- Do not write that output compression never saves or always costs more. Say the published results are mixed, small and partly vendor-run.

### Section 4: Question 2
- **Offer:** a command on the path; one instruction block in the repository-root `AGENTS.md` (imported into `CLAUDE.md` where one exists); no MCP server in the main design, with the reason (no tool listing added to the 22.6 percent fixed start; the measured agents read through the shell).
- **Redirect:** a pre-tool hook on the shell tool. It rewrites a call only when it is one simple command that prints whole files, with no pipe, redirect, substitution or compound operator, every path inside the repository, and at least one file in a covered language above the threshold. Everything else passes unchanged. A stated bypass marker makes any command pass. The hook fails open, and the share intercepted is measured.
- **Own tools:** say in one sentence each whether they are changed (no), wrapped (one narrow class of shell call is rewritten), limited (no), or left alone (all else).
- **Guarantees**, each as a checkable property with the name of its test in section 7. At least: exact bytes; complete outline or the word PARTIAL; every elided range recoverable in one call and the whole file always obtainable; ranged reads never rewritten or denied; fresh, with nothing served from stored text; bounded at the cap; byte-identical output for identical input; nothing from ignored or secret files; repository text only inside a marked data block; a distinct fixed line for each kind of non-result.
- **Non-guarantee:** the agent can still read around the tool. Say so.
- **Harness table:** one row per mechanism per harness. Columns: harness, mechanism, status (`verified from official documentation`, `verified from official source repository`, or `unproven`), source. Claude Code and Codex CLI are required; OpenCode is optional; Kiro appears only as "not verified, not relied on"; Aider as "no agent-initiated lookup in unattended runs". Whether any mechanism changes behaviour or cost is `unproven` in every row.
- Name the risks: read-before-edit rules may force a second read after a lookup; subagents may not see the instruction block; Codex hooks need trust and do not cover input typed into a running shell.

### Section 5: Question 3
**Definition.** For each proof task, cost with Harnessify is the sum of all its runs' cost (failed runs and retries included) divided by its number of finished runs; the same for the plain agent; the task ratio is the first over the second. FTCR is the geometric mean of the task ratios. Cost comes from reported token counts at the list prices in context.md. Baseline is the plain agent. The headline figure has connected-app lists off in both arms; the figure with lists on in both arms is reported beside it by re-pricing **(model)**.
**Quality condition.** Answer keys and hidden tests are written before any run and graded without knowledge of the arm. Correctness difference, Harnessify minus plain, has a lower one-sided 95 percent bound of at least −0.10, and serious errors are no more than the plain agent's. A task finished by the plain agent and never by Harnessify fails the condition.

**Arithmetic.** Show every step, so it can be redone by hand:

```
saving = R × W × a × (1 − k) − e × q − i          ratio = 1 − saving
R = 0.350 (measured)   W = 0.80 (measured)   R × W = 0.280
q = ($0.012 + $0.006) / $0.6925 = 0.026 (model)   one extra request: 60,000 tokens read, 300 written out; mean session $5.54 / 8
i = $0.0025 / $0.6925 = 0.004 (model)             250-token block: one write, ten later reads
```

| Case | a | k | e | Ratio, lists present | Ratio, lists off in both arms |
|---|---|---|---|---|---|
| No reading at all (impossible) | | | | 0.650 | 0.584 |
| Every whole-file print vanishes (impossible) | 1 | 0 | 0 | 0.720 | 0.667 |
| Favourable | 0.85 | 0.30 | 1 | 0.86 | 0.84 |
| Middle | 0.60 | 0.50 | 2 | 0.97 | 0.97 |
| Unfavourable | 0.30 | 0.70 | 4 | 1.08 | 1.10 |

The lists-off column divides R, q and i by 0.841. `a`, `k` and `e` are **(guess)**; say what bounds `k` (the 16 to 40 and 0 to 14 percent figures, which understate need). Give the break-even for 0.90: `a × (1 − k)` must reach 0.37, 0.46 or 0.56 for `e` of 0, 1 or 2 with lists present. Recompute every cell; if a cell differs from this table by more than 0.005, show your working and keep the recomputed value.

**Verdict to state.** 0.60 cannot be reached by this road or by removing all reading with lists present (0.650); it is not promised. 0.90 is reached only in the favourable corner. The middle case saves about 3 percent. On change tasks at the low end (reading 15 percent) the ceiling is 0.15 × 0.80 = 12 percent. The decision rests on `a` and `k`, which nothing has measured.

### Edge cases for Part A
- A number in an older document that was right for its own purpose (for example 21 of 24 ranges) is kept and labelled with its source; only cost shares are overridden.
- If a figure cannot be traced to a file in this checkout, do not use it.
- The words "60 percent" may appear only where the old goal is named as not promised.

### Checks for Part A (report each in the commit message)
| Check | Pass mark |
|---|---|
| A1 paths | The diff against the phase base names one path, added: `docs/search-spec/SPEC.md` |
| A2 headings | 12 of 12 fixed headings present, once, in order |
| A3 figures | 0 cost-share figures that differ from EVIDENCE.md; "55" appears only in the override list |
| A4 premise | Every row has one of the three verdicts and a figure or the stated "no figure" sentence |
| A5 table | Rows (a) to (e) plus at least 3 added; every saving cell has a number and a label; exactly 1 "main road" |
| A6 called | Every row answers "would it have been called" |
| A7 arithmetic | Every cell recomputed by hand; 0 cells off by more than 0.005 |
| A8 harnesses | At least 2 harnesses, at least 1 non-Claude; every mechanism has a status and a source |
| A9 labels | 0 unlabelled non-measured numbers in sections 0 to 5; `[L8]` on every conclusion drawn from EVIDENCE.md |

---

## Part B (second agent)

### Files
Edit `docs/search-spec/SPEC.md` only. Write sections 6, 7, 8, 9 and 11, complete section 10, finish section 0, and remove every `TO BE WRITTEN IN PART B` line. Correct any Part A error you find and say so in the commit message.

### Section 6: Question 4
- **Free gate first ($0, no model):** replay the eight existing transcripts, if the owner supplies them, to measure what `hfy outline` would have returned for each whole-file print. Stop if the replayed ceiling (`a` = 1, `e` = 0) is under 10 percent of session cost **(pass mark)**. These sessions are tuning material; the replay is never proof.
- **Paid experiment:** Claude Code at one pinned version, the model of the evidence, one-hour cache setting, connected-app lists off in both arms, identical settings otherwise, arm order randomised within blocks, cost from token counts.
  - Arms: plain agent; hook arm (instruction block plus rewrite). An instruction-only arm runs on tuning tasks only, as description.
  - Runs: 12 proof tasks (6 investigations, 6 changes) × 2 arms × 3 repeats = 72; 6 tuning tasks × 3 arms × 1 = 18; 10 warm-up calls. Total 100.
  - Price **(estimate)**: 72 × $0.69 = $50; 18 × $0.69 = $12; 10 × $0.25 = $2.50; grading $3 **(guess)**; about $68. Hard cap $90 **(pass mark)**. Nothing is spent without the owner's written approval.
  - Measures: FTCR; intercepted share (characters of large whole-file prints answered by the outline over all such characters); re-read share (characters of elided lines later printed by any command in the session over characters elided); extra requests per task; correctness.
  - **Stop the project** if, after the 72 runs, FTCR is above 0.95, or intercepted share is under 0.50, or re-read share is above 0.50, or correctness difference is under −0.10. Stop early after the first block of 24 if intercepted share is under 0.30 or FTCR is above 1.10.
  - **Go** only if FTCR is at most 0.90 with the upper bound under 1.00, intercepted share at least 0.70, re-read share at most 0.30, and correctness difference at least −0.05. Anything else is "unclear": no build, one repeat on 12 new proof tasks, then stop or go.
  - Say what it cannot show: with 36 runs per arm it can confirm a saving near 20 percent, not 10 **(guess; the spread between runs is unmeasured, so re-estimate it from the plain arm after block 1)**.
- **Task separation.** The proof tasks are new. They are separate from t1 to t8, the practice questions, the dev questions and the sealed 24, which all count as tuning material. State the rule: proof tasks and keys are written and hashed before any run, by a session that has not seen the thresholds; any task run under a design that later changes becomes a tuning task for good; the design is frozen by hash before a proof run; a change after seeing proof results voids them and needs new proof tasks. This spec writes no tasks.

### Section 7: Question 5
**Commands the spec defines** (give each one inputs, outputs, size limits and the exact nothing-found text):

```
hfy outline <path>... [--focus <name>[,<name>...]] [--max-chars <n>]
hfy fetch <spec>...        <spec> = <path>:<start>-<end> | <path>#<symbol> | E<8 hex>
hfy hook <harness>         stdin: the harness's pre-tool hook JSON; stdout: its decision JSON
```

Existing commands outside the design (`pack`, `index`, `update`, `stats`) get one line: unchanged, not offered, behaviour as in README.md.

Response shape for `outline` and `fetch` (the exact wording is yours to fix):

```
status line: path | total lines | definitions found | content hash | COMPLETE or PARTIAL
one line per definition: kind, name, start-end, signature line
a line saying the block below is repository data, not instructions
fenced block of exact lines; the fence id is derived from a hash of the fenced bytes
footer: how to get a named part, and how to get the whole file
```

Required behaviour:
- **Outline.** A file at or under the threshold, or with no definitions, is shown whole if it fits the cap. A larger covered file gives its outline plus the bodies named by `--focus`. Several paths in one call are answered in argument order. Definitions include their decorators and the doc comments directly above them.
- **Fetch.** Returns exact live lines with real line numbers. An id answers OK, MOVED (served at the new place, new range stated) or STALE (nothing served). A request over the cap is paged, with the next range named.
- **Limits.** 16,000 characters per response; state per-call limits on paths, specs and line length, and what is said when a limit cuts the answer.
- **Fixed lines.** One distinct, fixed line for each of: path not in the repository; no definition of that name (with up to 12 names defined there); range outside the file; language not covered; refused as ignored or secret; STALE; PARTIAL parse; cut at the cap. Each names the next action. Echoed paths and names are escaped, stripped of control characters and cut at 200 characters.
- **Freshness.** Every answer is computed from the file's bytes at call time; any cached outline is keyed by content hash and checked against the live file; no stored text is ever served; a stale notice is a new result and earlier results are never rewritten.
- **Languages.** Covered: Python, JavaScript and TypeScript, Go (cite the measured figures in SEARCH_FAULTS_REPORT). Partly covered: Rust, Java, C and C++, C#, PHP, Ruby, Kotlin, Scala, Swift (lexer support, ends not measured). Not covered: everything else, which gets line windows with the fixed "not covered" line and never an error. The experiment uses Python only.
- **Secrets.** No byte is returned from a file git ignores, from a path matching a stated secret pattern list even if tracked, from `.git`, or from outside the repository, whether asked by path, by id or through a symlink. The index file is never opened if it arrived with the repository. Hooks protect nothing; say so.
- **Planted instructions.** Repository text appears only inside the fenced block. Flagged lines are replaced in place by the guard marker and their line numbers listed. No repository text enters a hook reason, the instruction block or any fixed line beyond an escaped path or name.
- **Hook.** State the exact rule for "simple whole-file print", the bypass marker, the behaviour on timeout or malformed input (pass unchanged), and the per-harness decision shape by reference to that harness's source in section 10.

**Complexity table.** One row for every algorithm and data structure named anywhere in SPEC.md, including dropped candidates (trigram index, ranked repository map, code graph, language-server index, parser). Columns: build, update, query, label. Sources give few bounds, so most cells are **(model)**; say that.

**Behaviour-to-test table.** Every behaviour above gets a row: behaviour, named test or measurement, numeric pass mark. Reuse existing checks where they fit (`bench/stale35.ts`, the fault tests). Required rows include: byte-exactness 100 percent; identical bytes on repeat 100 percent; 0 responses over the cap; definition ends equal to a parser ground truth for at least 99.5 percent of Python definitions; 0 stale text served and 100 percent of changed ranges flagged; 0 canary bytes from an ignored file, a tracked secret-pattern file, a symlink and an id; 0 planted strings outside the fence, tested in a comment, a doc string, a file name and a symbol name; 0 false rewrites on a fixed list of at least 200 shell commands, with at least 90 percent of simple whole-file prints rewritten.

### Section 8: reuse and delete
- A table with exactly 30 rows, one for each tracked file in `src/` (18) and `bench/` (12) on this branch. Columns: file, verdict (`keep`, `change` or `delete`, one word), reason tied to the main road. Read each file before judging it.
- Rules: files the main road needs are keep or change. Files that serve only the frozen ranking path are keep while it is deferred, with the condition for later deletion in the reason. Files that only tune plain-word ranking or the removed not-found flag are candidates for delete.
- State the precondition: branch `fix/search-faults` (schema version 8) is merged before any build; list the files that arrive with it apart from the 30.
- State any new dependency with licence, size and the measured gate that would admit it. None is proposed for Phases 1 to 4.

### Section 9: build phases
A table: phase, what, size estimate in lines, numeric pass mark fixed beforehand, depends on. Phase 1 is the experiment of section 6, with its dollars, its 100 runs and its stop numbers repeated. No phase before it; the merge is a precondition. Suggested later phases, each at most about 300 lines **(estimate)**: complete `outline`; `fetch` extensions with secrets and guard; hook adapters for both harnesses; a proof run on new tasks (40 tasks × 2 arms × 3 repeats = 240 runs, 240 × $0.69 = $166 **(estimate)**) with a smaller run on the second harness priced at that provider's list price on the day; deletion of files marked delete; a parser only if the 99.5 percent mark fails. Phase 1's own code (outline stub, hook script, pricing script) is at most 400 lines **(estimate)**.

### Sections 10, 11 and 0
- **Section 10.** A table by research topic: how agents retrieve code and why; published measurements of retrieval's effect; tree-sitter; repository maps; code graphs; language servers; trigram indexes; context compression and its harm; prompt caching and context changes; how agents behave when handed evidence; open projects. Each topic has at least one source with a link or full reference. A second table lists every open project named in SPEC.md with its licence. Use only URLs from the research report or files in this repository. Leave out the three prior-art repositories the report could not verify, all Kiro mechanisms, OpenAI prices, and any `[uncertain]` figure unless written as "unverified, not relied on".
- **Section 11.** At least: `[L8]`; the three guessed inputs; low experiment power; unknown spread between runs; behaviour on other harnesses, models, languages and larger repositories; read-before-edit; the FTS5 version risk on the frozen path; the transcripts and other material not in this checkout.
- **Section 0.** At most one page: what the evidence says against the premise, the one road, the one number and its verdict, the experiment with price and stop result, and what to do for free first.

### Edge cases for Part B
- If reading a file in `src/` or `bench/` contradicts what an older document says about it, the file wins; say so.
- A behaviour with no possible test is removed from the spec, not left untested.
- A phase whose pass mark cannot be a number is redesigned until it can.

### Checks for Part B (report each in the commit message)
| Check | Pass mark |
|---|---|
| B1 markers | 0 occurrences of `TO BE WRITTEN IN PART B` |
| B2 commands | 3 of 3 defined commands have inputs, outputs, limits and nothing-found text |
| B3 complexity | Every named algorithm or structure has build, update and query cells; 0 empty |
| B4 tests | Every behaviour in section 7 has a named test and a numeric mark; 0 without |
| B5 files | 30 of 30 tracked files in `src/` and `bench/` listed once, each with a one-word verdict |
| B6 phases | Phase 1 is the experiment, with dollars, run count and stop numbers; every phase has a size and a numeric mark |
| B7 tasks | The separation statement names all four used sets, and the rule is stated |
| B8 sources | 11 of 11 topics have a source; every listed project has a licence; 0 URLs absent from the report or repository |
| B9 audit | A1, A3, A7 and A9 re-run on the whole file; a 24-line list in the commit message maps each of AC1 to AC24 to a section |

## Acceptance-criteria mapping
| Criterion | Part | SPEC.md section |
|---|---|---|
| AC1 | A, B | file path; checks A1, B9 |
| AC2 | A, B | sections 3 to 7 |
| AC3 | A | 2 |
| AC4 | A, B | 1; checks A3, B9 |
| AC5 | A | 1, 3 |
| AC6 | A | 3 |
| AC7 | A | 3 |
| AC8 | A | 4 |
| AC9 | A | 4 |
| AC10 | A | 5 |
| AC11 | A | 5 |
| AC12 | A | 5 |
| AC13 | B | 6, 9 |
| AC14 | B | 6 |
| AC15 | B | 7 |
| AC16 | B | 7 |
| AC17 | B | 7 |
| AC18 | B | 7 |
| AC19 | B | 7 |
| AC20 | B | 7 |
| AC21 | B | 8 |
| AC22 | A, B | 10 |
| AC23 | B | 9 |
| AC24 | A, B | all; checks A9, B9 |

## Documentation sources
- https://code.claude.com/docs/en/hooks
- https://code.claude.com/docs/en/tools-reference
- https://code.claude.com/docs/en/memory
- https://code.claude.com/docs/en/prompt-caching
- https://code.claude.com/docs/en/costs
- https://code.claude.com/docs/en/headless
- https://code.claude.com/docs/en/cli-reference
- https://code.claude.com/docs/en/permissions
- https://code.claude.com/docs/en/mcp
- https://platform.claude.com/docs/en/about-claude/pricing
- https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- https://platform.claude.com/docs/en/build-with-claude/context-editing
- https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks
- https://raw.githubusercontent.com/openai/codex/main/README.md
- https://raw.githubusercontent.com/openai/codex/main/docs/config.md
- https://raw.githubusercontent.com/agentsmd/agents.md/main/components/HowToUseSection.tsx
- https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/server.mdx
- https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/permissions.mdx
- https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/instructions.mdx
- https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/index.md
- https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/4-code-navigation.md
- https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/lib/binding_web/README.md
- https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/repomap.md
- https://raw.githubusercontent.com/scip-code/scip/main/README.md
- https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/language/references.md
- https://raw.githubusercontent.com/sourcegraph/zoekt/main/doc/design.md
- https://raw.githubusercontent.com/BurntSushi/ripgrep/master/GUIDE.md
- https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/git-grep.adoc
- https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/git-ls-files.adoc
- https://nodejs.org/docs/latest-v22.x/api/sqlite.html
- https://raw.githubusercontent.com/oraios/serena/main/docs/02-usage/030_clients.md
- https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/README.md

## Out of scope for this phase
- Any change to `src/`, `bench/`, tests, CI, `package.json`, `README.md`, `PLAN.md`, `docs/results/` or the seven existing files in `docs/search-spec`.
- Running the experiment, the replay, any benchmark, or any paid or model-calling command.
- Writing tasks, questions or answer keys.
- Merging, rebasing or touching any other branch; rewriting history.
- Web requests of any kind.
- Any design with a model in the main retrieval path, any design tied to one model or provider, greenfield work, and the writing-limit idea beyond what SAVINGS_ESTIMATE.md says.

## Spec assumptions

Gaps found while writing this spec were resolved as follows (nobody was asked):

- [risky] One build phase is enough: the product is one Markdown file, written by two agents in sequence. The main road, the target and the stop rule are decided here so that both agents write one consistent answer.
- [risky] Main road is option (b), outline plus exact parts, offered as a shell command with a shell-layer redirect of whole-file prints. It was chosen because EVIDENCE.md puts about 80 percent of text read in whole-file printing commands, all through the shell.
- [risky] The one number is a finished-task cost ratio with target at most 0.90. The old 0.60 goal is not promised, because removing all reading leaves 1 − 0.350 = 0.650 of baseline cost.
- [risky] Arithmetic inputs that EVIDENCE.md does not hold are fixed here as guesses with low, middle and high values: adoption share, kept share, extra requests, a 60,000-token context and 300 output tokens for one extra request, and a 250-token instruction block. SPEC.md must label them so.
- [risky] The first experiment is sized at 100 runs (72 proof, 18 tuning, 10 warm-up), estimated at $68 at list price with a hard cap of $90. It can stop the project and can confirm a saving near 20 percent; it cannot confirm a 10 percent saving, and SPEC.md must say so.
- [risky] The figure "connected-app lists present in both arms" is produced by re-pricing the measured runs (lists off in both arms) with a measured token count of the lists. It is labelled a model; no second set of paid runs is planned.
- [risky] No parser dependency is proposed for the first phases. The outline comes from the existing regex chunker plus the lexer of branch fix/search-faults; tree-sitter is allowed only if a measured exactness mark fails.
- [risky] Name lookups and `hfy pack` are frozen and not offered to the agent in the experiment, so the experiment tests one thing. They are marked deferred, not deleted.
- [risky] The agent's own reading tools are left in place. Only one narrow class of shell call is rewritten by a hook, and SPEC.md gives no guarantee that the agent cannot read around the tool.
- [risky] Lines that look like instructions aimed at an AI keep the existing behaviour: replaced in place by the guard marker, with their line numbers listed. "Exact" is guaranteed for every other line.
- [risky] The two named harnesses are Claude Code and Codex CLI with a non-Claude model. Codex mechanisms count as verified from its official source repository only; Kiro is listed as unverified; OpenCode is an optional third.
- [risky] The main road must not need SQLite FTS5. The research check found current Node LTS lines bundle SQLite 3.54.1, below the 3.55.0 level its FTS5 section asks for, so SPEC.md records this as an open risk for the frozen `pack` path and states no engines range as safe.
- [risky] Agents make no web request and no model or paid-service call. They cite only URLs found in the research report saved in this checkout or files in this repository, and they leave out the items listed as not confirmed.
- [safe] SPEC.md uses a fixed list of twelve headings, so each of the five questions matches one heading.
- [safe] "Tests" in this phase are named, read-only document checks with pass marks, reported in commit messages. No test file is added, because the PRD forbids changes outside docs/search-spec and forbids new product tests.
- [safe] Part A leaves the Part B sections as headings with one fixed marker line; Part B removes every marker.
- [safe] Size limits in SPEC.md are stated in characters and lines, because EVIDENCE.md fitted 2.0 to 2.4 characters per token in these sessions. Token figures are estimates.
- [safe] The src/ and bench/ verdicts cover the 30 files on branch plan/search-spec. Files that exist only on fix/search-faults are listed apart as "arrives with the merge".
- [defaulted] Build phases inside SPEC.md are numbered from Phase 1 (the experiment); merging fix/search-faults is an unnumbered precondition.
- [defaulted] The evidence limit is carried by a short tag, `[L8]`, defined once and attached to every conclusion drawn from EVIDENCE.md.
- [defaulted] The quality margin (correctness difference no lower than −0.10) is reused from TEST_PLAN.md section 7.3.
- [defaulted] Outline threshold 12,000 characters, response cap 16,000 characters, instruction block at most 800 characters. All are guesses, to be tuned on tuning tasks only.

## Implications

Second-order consequences found by an independent review of this spec. This section only adds to the spec; the locked PRD is unchanged.

### Additional acceptance criteria

S1. SPEC.md section 5 defines 'finished run' as a checkable condition (for example: graded correct against the pre-written key or hidden test) and states the exact rule for a task with zero finished runs in the Harnessify arm, in the plain arm, and in both. Under that rule FTCR is computable for every possible outcome of the 72 runs, and the rule is fixed before any run. _(data: FTCR divides a task's total cost by its number of finished runs, but the spec never says what makes a run 'finished' and gives no rule for a task with zero finished runs in one arm. With 3 repeats per task that case is likely, the ratio is then a division by zero, and whoever prices the runs will invent a rule after seeing results.)_
S2. SPEC.md names the exact method for the FTCR upper bound and for the correctness bound (unit of analysis is the task, the formula or resampling procedure, and any seed). It uses the same correctness statistic in sections 5 and 6. It shows by hand arithmetic whether two truly equal arms at the planned 36 runs per arm can meet the quality condition, and if they cannot, says so in one plain sentence and states what the experiment can then conclude about quality. _(user-impact: The go and stop decision rests on statistics the spec does not pin down, and its two correctness rules disagree. Section 5 requires a lower one-sided 95 percent bound of at least -0.10, while section 6 says go at a difference of at least -0.05. With 36 runs per arm and equal true correctness near 0.8, the bound sits near -0.15 (my estimate), so the section 5 condition fails even when the arms are equal and 'go' becomes unreachable or the condition is quietly dropped.)_
S3. SPEC.md section 6 states how the cap is enforced: a per-run limit on turns or dollars, and a running total checked before each run that halts the batch when the total plus one worst-case run would exceed the cap. It also states in dollars the worst-case total spend before a final stop-or-go decision, including the 'unclear' repeat, and says the repeat needs its own written approval. _(cost: The $90 hard cap has no enforcement mechanism, so one runaway session in an unattended batch of 100 can pass it. The 'unclear' outcome also triggers a repeat on 12 new proof tasks (about 72 more runs) that is in neither the $68 estimate nor the $90 cap. The owner would approve $90 and can be asked for roughly double before any decision.)_
S4. SPEC.md states what happens when the transcripts are not supplied: either the paid experiment does not start, or it starts only on the owner's written waiver with the early stop after the first block named as the substitute. Section 5 states that W = 0.80 is an upper bound on what the hook can intercept, because the measured figure includes compound commands and files below the outline threshold, and labels the interceptable share as unmeasured. _(cost: The free replay gate runs only 'if the owner supplies' the eight transcripts, which are not in this checkout, so as written the paid experiment can start with the $0 gate silently skipped. The 0.80 used as W is the share from commands that 'included' a whole-file print (EVIDENCE.md), which also counts compound commands and files under the 12,000-character threshold that the hook will never rewrite. The 28 percent ceiling is therefore an upper bound, not an estimate.)_
S5. SPEC.md section 6 states that every run starts in a new directory from a fresh checkout at one pinned commit hash, with no session history or harness memory carried over. It states that the plain arm's checkout and settings contain neither the instruction block nor the hook, and it lists a pre-run check that verifies both conditions and records the result with the run. _(data: Runs in both arms happen on one repository, change tasks edit files, and the hook arm adds an instruction block and hook settings. Unless every run starts from a clean copy, edits, harness memory or the instruction block carry into later runs and into the plain arm. That contaminates the comparison and wastes the spend.)_
S6. SPEC.md states where replay inputs and experiment transcripts are kept, that the location is outside the repository or in a path git ignores, and that only aggregate figures (no transcript text, no source lines from the task repository) are ever committed. It names a check, run before a results commit, that finds 0 transcript files staged. _(security: The replay gate brings session transcripts of a private repository into the work, and the experiment produces 100 more transcripts holding source code and possibly secrets. This repository already commits raw result files under docs/results, so the natural next step is to commit them there.)_
S7. SPEC.md section 7 states that every response with a replaced line says so before the fenced block with the count and line numbers, and names the one way to read the real text of those lines. The instruction block says the marker text is never to be written to a file. The behaviour-to-test table has a row measuring the share of lines flagged across a fixed corpus of ordinary covered-language files, with a numeric pass mark, and a row for a prompt-template fixture. _(data: Guard-flagged lines are replaced in place by a marker. The existing patterns in src/untrusted.ts match ordinary wording such as comments about skipping or disabling tests, and prompt-template files are common in current codebases. Once the hook rewrites `cat`, the agent works from text with real code lines missing. It can reason wrongly about them or write the marker text back into a source file.)_
S8. SPEC.md lists every file the offer writes to and, for each, whether it is shared through git or local to one machine. It states that the instruction block sits between fixed start and end markers, that installing twice leaves the files byte-identical to installing once, and that removal restores the prior bytes. It states that when `hfy` is not on the path the shell command passes unchanged. Each of these has a row in the behaviour-to-test table. _(user-impact: The offer writes an instruction block into the repository-root AGENTS.md and a hook into harness settings, but the spec says nothing about how they are installed or removed, or whether they land in files the whole team shares. A committed block or hook reaches teammates and CI machines with no `hfy` on the path. There the agent is told to call a command that does not exist and every shell call runs a failing hook.)_
S9. For each harness adapter, SPEC.md names the harness version against which the hook input and decision shapes were verified. It states what `hfy hook` records, and where, when the input does not match that shape (in addition to passing the call unchanged). The behaviour-to-test table has a row: malformed or unknown-shape input gives pass-unchanged plus that record in 100 percent of cases. _(maintenance: The hook adapters depend on each harness's hook JSON shape, which changes between harness versions, and the hook fails open. After a harness update the rewrite can stop silently: no error appears, the saving is gone, and nobody is told.)_
S10. SPEC.md section 7 states the behaviour of `outline`, `fetch` and the hook for a file that is binary or not valid UTF-8 (a distinct fixed line and no rewrite by the hook), and for CRLF line endings and a leading byte-order mark. The behaviour-to-test table has a row for each with a numeric pass mark, and the byte-exactness row names the fixture set it runs on, which includes these cases. _(data: The guarantee is 'exact bytes', limits are in characters, and the list of fixed lines has no case for a file that is binary or not valid UTF-8, nor a statement on CRLF line endings or a byte-order mark. Such a file cannot be returned exactly through a harness's text channel, so the byte-exactness test either fails or is run only on files where it cannot fail.)_

### Noted, no action

- Section 7 should state the hook's timeout value and give a measured decision time for pass-through commands, so the delay is a known number and not an assumption. Not a blocker at the measured session sizes. _(performance)_
- Section 1 already requires the price check and its effect on the result. Section 0 should repeat in one sentence that the one number is a list-price figure at the one-hour setting. _(cost)_

## Red-team findings

Weaknesses found by an adversarial review of this spec before it is built. This section only adds to the spec; the locked PRD is unchanged.

### Additional acceptance criteria

R1. SPEC.md sections 6 and 7 state that the replay ceiling, intercepted share and elided characters count only text the harness would have delivered to the model, never file size. They cite the harness's shell-output limit and preview size, state what the hook does when the plain result would be only a preview, and include a named test in which an outline larger than the text it replaces counts as a negative saving. _(critical, harness-already-truncates: The research report says Claude Code shows a Bash result inline up to about 30,000 characters; above that it saves it to a file and shows a preview of up to 2,000. So `cat` of a huge file already costs little, and the hook can swap a 2,000-character preview for a 16,000-character outline, raising cost. The replay gate, intercepted share and 'characters elided' never say whether they count file size or delivered text. File size is easiest, and it credits savings that never existed, so the $0 stop gate passes falsely.)_
R2. SPEC.md section 7 states, per harness, the permission value `hfy hook` returns with a rewrite, and whether a call that would have been asked about or denied can then run without that check. If it can, the hook must not rewrite there, or the spec names the exposure and requires owner opt-in. The behaviour-to-test table has a row: 0 commands covered by a user's ask or deny rule run unprompted because of a rewrite. _(critical, hook-bypasses-permissions: The report says Codex accepts `updatedInput` only with `permissionDecision: allow`, and Claude Code hooks can also return allow. The spec covers the decision shape only 'by reference'. A literal builder returns allow plus the rewrite, so a cost tool auto-approves shell calls the user would have been asked about. The rewritten text `hfy outline X` also no longer matches a user's rule against `cat X`, so a read they blocked may go through.)_
R3. SPEC.md section 7 states how paths are quoted in a rewritten command, including an end-of-options marker, and that any path that cannot be safely quoted passes unchanged. The behaviour-to-test table has a row using file names with spaces, quotes, `$()`, backticks, semicolons, newlines, a leading dash, `#` and `:`. Pass mark: 0 extra commands executed, and 100 percent of rewrites address exactly the original files. _(critical, rewrite-command-injection: The hook builds a new shell command from paths in the agent's command, and file names come from an untrusted repository. The spec escapes echoed paths in output but says nothing about quoting in the rewritten command. A file named `a$(cmd).py`, safely quoted in the original `cat`, executes if pasted in unquoted. Names starting with `-` become options, and `x.py#name` or `x:1-9` can parse as a fetch spec. The '0 false rewrites' list tests which commands are rewritten, not what the rewrite runs.)_
R4. SPEC.md section 6 defines the intercepted-share denominator by result, not command form: delivered characters from any tool call, in the hook arm, that shows at least a stated percentage of the lines of a file above the threshold. It says explicitly that piped, compound, full-range `sed`, scripted, dedicated read tool and bypass-marker reads count as not intercepted, and it reports bypass-marker use separately. _(high, intercepted-share-gameable: Intercepted share is 'large whole-file prints answered by the outline over all such characters'. If 'such' means the hook's own narrow class, the share is near 100 percent by construction. An agent that switches to `cat f | head -5000`, `sed -n '1,9999p'`, `python -c`, the Read tool or the bypass marker leaves the denominator. Agents then avoid the tool while the 0.50 stop and 0.70 go marks both pass, hiding the exact failure Question 2 is about.)_
R5. SPEC.md section 6 reports two separate shares of elided characters: those later obtained through `hfy fetch` or `--focus`, and those later obtained by any other route. It states which one, or which sum, each stop and go mark uses, and how each maps to `k`, `a` or `e` in the section 5 arithmetic. Lines printed more than once have a stated counting rule. _(high, reread-metric-conflates-success: Re-read share counts elided lines 'later printed by any command in the session', which includes `hfy fetch`. Fetching the needed part after an outline is the design working, yet it counts towards the stop at 0.50. A session that fetches 60 percent of a file precisely looks the same as one that ran `cat` on it again. The number cannot tell 'needs the code' from 'does not trust the tool', so the project may be stopped or approved for the wrong reason.)_
R6. SPEC.md section 5 says that the arithmetic yields a pooled cost ratio while FTCR is a per-task geometric mean. It then works each of the three cases separately for changes and investigations using the EVIDENCE.md ranges, combines them as a geometric mean for the planned 6 and 6 mix, labels the result (model), and says whether the 0.90 verdict changes. _(high, arithmetic-predicts-another-metric: FTCR is a geometric mean of per-task ratios over 6 investigations and 6 changes, but the arithmetic uses the pooled 35.0 percent, weighted by dollars across the eight sessions. EVIDENCE.md puts changes at 15 to 34 percent and investigations at 26 to 48. The 0.86, 0.97 and 1.08 cases therefore predict a pooled cost ratio, not FTCR. The spec would compare a measured result against a forecast of a different quantity and call the target reachable or not on that basis.)_
R7. SPEC.md section 6 states a repository and task selection rule fixed before any run that does not refer to file size or the outline threshold. It says whether the t1 to t8 repository is allowed and why, and requires publishing, before the runs, the size distribution of the files each task's key touches. It limits any go decision to repositories with a similar distribution. _(high, proof-tasks-can-be-cherry-picked: The spec never names the repository for the 72 proof runs, how it is chosen, or how tasks are selected. It only says keys are hashed first, by a session that has not seen the thresholds. A literal builder picks a repository with many 12,000 to 30,000 character Python files and tasks that sit inside them. FTCR then passes because the tasks suit the outline, though everything was new, hashed and separate. Tasks in the repository of t1 to t8 would leak tuning knowledge instead.)_
R8. SPEC.md section 6 states the decision rule for the repeat: whether it is judged alone or pooled, the exact numbers for go, and that every other result is a stop. It gives, labelled (model) or (guess) with the assumed spread, the chance of a final go when the true ratio is 1.00, 0.97 and 0.86, counting both the early look after block 1 and the repeat. _(high, unclear-branch-has-no-rule: 'Unclear' leads to 'one repeat on 12 new proof tasks, then stop or go', with no rule for a repeat that is also unclear. The spec's middle case is 0.97 and its favourable case 0.84 to 0.86, so noise on 12 tasks makes a grey result likely. Whoever wants the build can then pool both batches, use only the better one, or read 0.93 as a go. A second try also raises the chance that a tool saving nothing passes, and no error rate is stated.)_
R9. SPEC.md section 7 states that the hook passes a command unchanged whenever `hfy outline` would return any non-result line for any of its paths, and that untracked files not ignored by git are served normally. The behaviour-to-test table has rows for an ignored large file, a secret-pattern file and a newly created untracked file, with 0 rewrites that end in a refusal. _(medium, refused-file-blocks-agent-read: The hook's rewrite conditions do not exclude files `hfy` refuses. A large git-ignored generated `.py`, or a tracked file matching a secret pattern, meets every condition, so `cat` becomes a refusal line. That breaks 'the whole file is always obtainable' and denies the agent a read it had, though the spec says its own reading is not limited. A file the agent has just created and not yet tracked may be refused as 'not in the repository'. The agent loses a turn or works blind.)_
R10. SPEC.md section 4 says that 'verified' means as reported by the research report on its date, not opened or run by the spec's authors. Each verified row names the report section it rests on. The Codex rewrite row carries the report's caveats on `updatedInput`, unified exec and code mode, and section 9 has a check with a numeric pass mark that the hook fires on the pinned Codex version and model before any Codex adapter is built. _(high, second-hand-verification: The harness table marks mechanisms 'verified from official documentation', but the authors may make no web request. Their only basis is the OSA research report, which the spec itself calls untrusted. The report also says reports conflict on whether Codex `updatedInput` works and whether hooks fire in code mode, and lists Codex models as `code_mode_only`. A reader would take 'verified' as checked, and the non-Claude half of the design may never fire.)_
