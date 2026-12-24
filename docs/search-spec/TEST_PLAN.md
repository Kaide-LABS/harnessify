# Harnessify: plan for a fair test of the context-layer idea

Written 2026-12-24. Status: plan only. Nothing here has been run. No model was called to write it.

Sources read: this repo's `README.md` and `PLAN.md`; KStack at commit `729d347`; Mizan at commit `f30f0f3`.

Every number marked **(estimate)** is a guess to be replaced by a measurement. Every number marked **(pass mark)** is fixed before the phase runs and is not changed after.

---

## 0. Summary

**The claim under test.** A context layer (CLI + MCP server) that does retrieval mostly with plain code, plus cheap scouts that return pointers and never prose, makes a strong model's work cheaper and faster with answers that are no worse. It must hold on more than one harness and more than one provider.

**The shape of the test.** Six phases. Each phase is cheaper than the next and has a gate. Money is spent only after the free phases pass.

| Phase | Question | Cost (estimate) |
|---|---|---|
| 0 | How much of a real session's cost is retrieval at all? | $0 |
| 1 | Does the code-only retrieval find the right lines, fast, at any repo size? | $0 to $2 (VM hours) |
| 2 | Write tasks and answer keys. Build the smallest runner. | $0 API; subscription usage for building |
| 3 | If the strong model is handed perfect evidence, does cost drop? (ceiling) | $6 to $18 API + subscription |
| 4 | Dev pilot of all arms on 12 dev tasks. Freeze one candidate. | $10 to $25 API + subscription |
| 5 | Final test on 40 unseen tasks. | rest of the $100 + subscription |
| 6 | Second provider (Kiro), trimming side test, report. | $0 (Kiro Free) |

**Five things found while reading the code that change the plan.** The owner should know these before anything else.

1. **KStack already measured the retrieval share once, and it was low.** `docs/osa/archive/TEST_REPORT.md` section 7a: on 9 real greenfield builds, file exploration was 4.6 to 16.5 percent of run tokens (mean about 9.6 percent). The report's own words: "an index has at most ~10 % of the run to save" on such tasks. An older spike said 41 to 45 percent on an existing codebase, but it counted every shell call as exploration. So the KStack benchmark build of 2026-12-24 (750k to 820k tokens) is probably the wrong place to look for a saving. Phase 0 must measure sessions that work on an **existing** codebase.
2. **KStack's own index finds the right file less often than grep.** Same report, section 7d, 40 labelled queries: lexical index recall@5 = 40.0 percent, plain grep = 50.0 percent. On the 30 held-out queries: 37 percent against 43 percent (`docs/osa/CBM_NOTES.md` section 6). The best result (78.6 percent) needed an external 318 MB binary plus a model-written query rewrite. The evidence pack cannot be built on the lexical index as it is.
3. **The lexical index does not have the Big-O the hypothesis claims.** A query scans every chunk and sorts all scored chunks. There is no inverted index and no top-k heap. Any change rewrites the whole index file. Details in section 6.
4. **Two KStack folders named in `PLAN.md` section 3 are not what their names suggest.** `src/mcp/tools/evidence.ts` and `src/cli/evidence.ts` report acceptance evidence for a KStack run (AC1 to AC3 from handoff records). They do no retrieval. `src/tiering/` holds one test for choosing which unit tests to run. It has nothing to do with model levels.
5. **The $100 API credit cannot pay for a full-size final test with Opus on OpenCode.** Section 8 shows the arithmetic and the rule for what to cut.

Also: the HMS question set (`docs/harnessify-results/2026-12-13-hms-questions`) is not in the KStack `main` checkout. It must be found (another branch or machine) or rewritten.

---

## 1. Phase 0: what share of cost is retrieval? (nearly free)

No retrieval layer can save more than the retrieval share. This phase measures that share from logs that already exist.

### 1.1 Inputs

| Source | Where | What it gives |
|---|---|---|
| KStack runs | `<repo>/.osa/runs/<id>/events.jsonl`, event `token_breakdown` (written by `src/osa/tokens.ts`) | Estimated tokens (chars / 4) in six categories, tool-call counts, and the provider's reported usage |
| Claude Code transcripts | `~/.claude/projects/*/<session>.jsonl` on the machine that ran the session | Every message, tool call, tool result, and per-request `usage` (input, cache write, cache read, output) |
| Claude Code print mode | stdout of `claude -p --output-format json` | Session totals and `session_id` (to find the transcript) |
| Pilot of 2026-12-23 | the six saved JSON outputs | Fixed overhead per call (about 28k to 32k cache-write tokens) |

The KStack run folders are git-ignored, so they are not in the repo. They are on whatever machine ran the builds. First job: copy them off that machine.

**Minimum sample.** At least 12 sessions of at least 30 model requests each. At least 8 must be work on an existing codebase (investigation, bug fix, change across files). Greenfield builds are reported apart. If fewer than 8 such logs exist, run Phase 0b: 8 realistic tasks on Mizan with Claude Code on the subscription, default settings, logs kept. That costs subscription usage only.

### 1.2 Why the existing `token_breakdown` is not enough

It has three gaps. The Phase 0 script must close them.

- It has no category for **fixed overhead** (the harness system prompt and tool definitions). The pilot showed this is large.
- It counts each piece of text **once**. Billing charges it again on every later request, as a cache read or as plain input. A file read at request 3 of 40 is paid 38 times.
- It ignores **sub-agent** cost. The transcript parser reads the `isSidechain` field into its type but never uses it.

### 1.3 How to compute it (exact)

Write one script, `scripts/phase0-share.ts`. It reuses `parseClaudeTranscript`, `categoryForTool` and `isExplorationCommand` from KStack `src/osa/tokens.ts` for the classification.

For each session:

1. List the model requests in order, `j = 1..N`. Each has reported `input_j`, `cache_write_j`, `cache_read_j`, `output_j`.
2. List every content block with the request index where it first enters the context, `i(b)`, and its estimated tokens `t(b)` = characters / 4.
3. **Calibrate.** For each request, new input = `input_j + cache_write_j`. Scale all `t(b)` by one factor per session so that the sum of new block tokens equals the sum of reported new input. Report the factor. If it is outside 0.7 to 1.4, the estimate is poor: flag the session.
4. **Fixed overhead** `F` = context size at request 1 minus the first user prompt. Check it against a null call in the same harness setup (prompt "reply OK", no tool use).
5. Put each block in one class:

| Class | Contains |
|---|---|
| `fixed` | System prompt, tool definitions |
| `retrieval` | Results of read, grep, glob, ls, exploration shell commands, code-search MCP calls; the model's tool-call text for those; the whole cost of any exploration sub-agent |
| `other_tool` | Test runs, builds, edits, commits |
| `instructions` | User prompt, spec, handoff notes |
| `generation` | Model text, thinking, and tool-call text for non-retrieval tools |

6. **Cost of a block** = `t(b) × p_write` once, plus `t(b) × p_read × (number of later requests in the same context)`. Output blocks cost `t(b) × p_out` once, then re-enter as input on later requests in the same way. If the session shows no cache reads, use `p_in` for every request instead. Prices come from the provider's price page on the day and are stored in the output.
7. **Check.** The sum of block costs must be within 10 percent of the cost computed straight from reported usage. If not, the session is excluded and listed.
8. Report per session and per kind of work: share of **cost** and share of **tokens** for each class; number of requests; number of retrieval calls; how many times each file was read (re-reads are waste the layer could remove).

The headline number is `R` = the retrieval share of **cost**, median over sessions on existing codebases.

### 1.4 What the result means

If the layer removes a fraction `c` of retrieval cost, the best possible total saving is `R × c`. A reasonable upper guess for `c` is 0.7 **(estimate)**. `PLAN.md` asks for cost at most 60 percent of baseline, a saving of 40 percent. That needs `R` of about 57 percent.

| Median `R` on existing-codebase sessions | Meaning | Action **(pass mark)** |
|---|---|---|
| under 25 percent | Best case saves under 18 percent. Not worth a product. | **Stop.** Report the number. |
| 25 to 45 percent | A 60 percent target is out of reach. A 20 to 30 percent saving may be possible. | Go on only if the owner accepts a weaker pass mark (cost at most 80 percent). Record that choice before Phase 3. |
| over 45 percent | The target is possible. | Go to Phase 1. |

Two further stop signs, each reported even if `R` passes:

- `fixed` share over 50 percent in sessions under 15 requests. The layer cannot help short tasks. Route only long tasks.
- `R` is high only because of re-reads of the same files. A much smaller fix (a read cache) would do. Say so.

Machine: a Claude cloud job or GitHub Actions. Wall time: half a day to write the script, minutes to run. Cost: $0.

---

## 2. Arms

### 2.1 Rules that hold for every arm

- Same strong model id, version, effort setting, repo snapshot, time limit (20 minutes wall), request limit, and task text.
- Every arm gets the same short good-practice line in its prompt: search before reading, read line ranges not whole files, cite file and lines for every claim, say "unknown" when the evidence is missing. This keeps the baseline from being weak by accident.
- Web tools are off in every arm.
- Each run is a fresh session in a fresh checkout. No memory files, no project instructions file, no earlier findings unless the arm is defined to have them.
- A harness failure (crash, rate limit, timeout) is retried at most twice. Every attempt's cost counts. A run that still fails scores zero and stays in the totals.

### 2.2 The arms

"Pack" means an evidence pack: exact lines copied by code from the live files, each with a short id (`E1`, `E2`, ...), path, line range and file hash, in a fixed order, within a token budget. "Closed" means the strong model has no search tools. It may call one tool, `fetch(id or path:range)`, at most 5 times.

| Arm | Strong model receives | Tools | Why it is in the test |
|---|---|---|---|
| **A** | Task only | Harness defaults, as shipped. In Claude Code that includes the built-in Explore helper. | The real baseline a user has today. |
| **A-solo** | Task only | Defaults with sub-agents switched off | Shows what the built-in helper is worth. Claude Code only. |
| **B** | Task + pack built by code only | Defaults, as fallback | Owner's arm B. |
| **C** | B + small map (see 6.3) | Defaults, as fallback | Owner's arm C. The map is a separate decision. |
| **D** | C + pointers from parallel cheap scouts; code fetches the text into the pack | Defaults, as fallback | Owner's arm D. The scouts are a separate decision. |
| **X** | Same pack as D | **Closed** | The exact-evidence arm that never ran. Removes "the strong model re-read everything and paid twice". |
| **E** | Prose summary from one cheap explorer | Defaults (can open sources) | Owner's arm E. In Claude Code this is the built-in Explore helper, forced on. Elsewhere it is one Haiku call with read tools. |
| **F** | D, with two independent scout sets on tasks marked high-risk before the run | Defaults | Owner's arm F. Run only on the marked tasks. |
| **O** | **Oracle** pack: the answer key's required ranges, fetched by code | Closed | Ceiling. If perfect evidence does not cut cost, nothing will. Phase 3 only. |
| **M1** | Task only, given to the mid model (Sonnet) | Defaults | Cost-matched control 1: is a cheaper model alone just as good a deal? |
| **M2** | Task only, strong model, hard spend cap = median all-in spend of the candidate arm on that task type | Defaults | Cost-matched control 2: what does the baseline do with the same money? |
| **P** | Task only, no tools, no context | None | Leak probe. Not a real arm. Finds tasks the model can answer from memory. Phase 2 only. |

Output trimming is not an arm. It is tested apart in Phase 6: A against A with KStack's trimmer applied to tool results, on the dev tasks. This keeps it from blurring the retrieval result.

### 2.3 Separating retrieval quality from answer quality

Three measurements are kept apart.

1. **Retrieval score, by code, no judge.** For each run: which required ranges from the answer key did the strong model ever have in its context? For pack arms, also: which were in the pack? Recall and precision are defined in 3.1.
2. **Answer score, given the evidence.** Arm O gives the answer score when retrieval is perfect. For every arm, report correctness split by "all required evidence was seen" against "some was missing".
3. **Scout score.** For arm D: how many required ranges did the scouts add that the code-only pack missed? How many pointers were invalid (bad path, range outside the file, range too long)? What did the scouts cost?

A wrong answer with full evidence is an answer failure. A wrong answer with missing evidence is a retrieval failure. The report counts them apart.

### 2.4 Scout rules (so "pointers, never prose" is enforced, not hoped for)

A scout returns JSON only: `path`, `start`, `end`, `why` (at most 15 words), `confidence` (0 to 1), `not_checked` (list of short strings). Code checks every pointer: the path exists, the range is inside the file, the range is at most 120 lines, the `why` is within the length cap. Bad pointers are dropped and counted. The strong model never sees scout text other than the `why` line.

---

## 3. Phase 1: deterministic tests (no model, run first)

All of these run in CI or on the VM with no API key present.

### 3.1 Pack quality against an answer key

Answer key format: per query, a list of required `path:start-end` ranges. KStack already has 70 hand-labelled queries in this format over three repos (`evals/code-search/queries.json`, `queries-heldout.json`) and a scorer (`src/code-index/eval-score.ts`). These 70 were used to tune KStack, so they are a **dev set** here. Phase 2 adds new labels for the test corpora.

- A required range is **found** if at least half its lines are in the pack.
- **Recall** = found required ranges / all required ranges. Also report file-level recall (right file, any lines) for comparison with the old KStack numbers.
- **Precision** = pack tokens inside a required range or within 10 lines of one / all pack tokens.
- Report at pack budgets of 2k, 4k, 8k and 16k tokens, and at k = 5, 10, 20 hits.
- Baselines in the same table: plain grep (KStack `GrepEngine`), the KStack lexical index as it is, and the new pack builder.

| Measure | **(pass mark)** |
|---|---|
| Range-level recall at 8k tokens, code only | at least 0.55 |
| File-level recall@10, code only | at least 0.70, and at least 10 points above plain grep |
| Precision at 8k tokens | at least 0.25 |
| Not-found queries (nothing to find): pack says so | at least 80 percent flagged as "no strong match" |

If code-only range recall is under 0.40, the phrase "retrieval is done mostly by deterministic code" is not true of the build. Either fix the builder or change the claim. Do not carry on and let scouts hide it.

### 3.2 Index build, memory, disk

Measure on public repos pinned by commit. Sizes are rough and must be measured with a line counter on the pin day.

| Size class | Repo | Language |
|---|---|---|
| about 10k lines | `expressjs/express` | JavaScript |
| about 30k lines | `Kaide-LABS/mizan` | Python |
| about 100k lines | `caddyserver/caddy` | Go |
| about 500k lines | `django/django` | Python |
| over 1M lines | `microsoft/vscode` | TypeScript |
| over 1M lines | `kubernetes/kubernetes` | Go |
| stress only | `torvalds/linux` | C |

For each: full build wall time, CPU time, peak memory (`/usr/bin/time -v`), index size on disk, lines per second. Five runs each, report median and range.

**(pass mark)** On the 4-core, 16 GB VM: a full build of a 1M-line repo finishes in under 10 minutes with peak memory under 4 GB. Build time grows about linearly with lines (log-log slope between 0.9 and 1.15).

### 3.3 Incremental update

After a full build, change files and time the update. Cases: 1, 10 and 100 changed files; one file that most of the repo imports; one deleted file; one renamed file; a branch switch that touches about 1,000 files.

Report the update time split in two: the scan that finds what changed, and the work done on changed files.

**(pass mark)** The work part depends on changed bytes, not repo size: for 1 changed file it differs by less than 2x between the 10k and the 1M repo. Total update after 1 changed file is under 1 second at 1M lines. Changing the widely imported file updates only that file's own map edges and takes under 2 seconds.

### 3.4 Query latency against repo size

200 queries per repo (the labelled ones plus generated identifier and phrase queries). Index held warm in one long-lived process. Report p50, p95, p99.

**(pass mark)** p50 under 50 ms at 100k lines and under 200 ms at 1M lines. Log-log slope of p50 against chunk count at most 0.5. A linear scan gives a slope near 1 and fails. This is the test that shows whether the Big-O claim holds in practice.

### 3.5 Stale pointers

Build packs for 100 queries. Then edit: change lines inside a cited range, insert lines above a cited range (range shifts, text unchanged), delete a file, rename a file. Ask for the same evidence ids again.

**(pass mark)** 100 percent of pointers whose text changed are flagged stale. Zero stale text is served. Report the false-stale rate (pointers flagged though their text did not change). A file-level hash will flag every pointer in an edited file. If the false-stale rate is over 30 percent, add a hash of the range text.

### 3.6 Prompt-cache order, tested without a model

Render the full prompt for 50 questions per repo. Measure the shared byte prefix:

- Same question rendered twice: must be byte-identical.
- Two different questions: the shared prefix must cover rules, tools and map in full.
- After one unrelated file edit: the map section must be unchanged unless that file's map entry changed.
- Evidence order must not depend on hit scores (sort by path, then line).

**(pass mark)** For different questions on the same repo, at least 95 percent of the stable part (rules + tools + map) is a shared prefix. Real cache hit rates (cache-read tokens / input tokens) are then checked in Phase 4 from reported usage.

### 3.7 Gate

All pass marks in 3.1 to 3.6 met, or the miss is written down with a fix, before any paid phase.

Machine: GitHub Actions for repos up to 500k lines. The Azure VM for the 1M+ repos, because CI runners have less memory and noisy timing. VM time: 6 to 10 hours, $1.20 to $2 **(estimate)**.

---

## 4. Tasks

### 4.1 Corpora

| # | Corpus | Kind | Size | Role |
|---|---|---|---|---|
| 1 | `Kaide-LABS/mizan` | Python | about 28k lines | Already used. Low risk of being in training data. |
| 2 | `expressjs/express` | JavaScript | small | Fits in one context window. The layer may not help here. That is a result too. |
| 3 | `caddyserver/caddy` | Go | medium | Third language. Too big for one window. |
| 4 | `microsoft/vscode` | TypeScript | very large | Where retrieval should matter most. |
| 5 | `python/peps` | Documents | several hundred text files | Superseded and conflicting documents, same-name terms, history. |

Each is pinned to one commit. The public repos are in model training data. Section 9 says how that is handled (seeded edits and the leak probe).

### 4.2 Task types and counts

Final set: **40 tasks**, 8 per corpus. Dev set: **12 tasks**, at least 2 per corpus. Dev tasks are used freely for tuning. Final tasks are seen by no arm, no tuning run and no prompt author before Phase 5.

| Type | What it asks | Final count |
|---|---|---|
| Multi-file investigation | "Why does X happen?" Needs 5 or more files. | 8 |
| Cross-file explanation | Trace a flow end to end, with citations. | 6 |
| Multi-file change | Make a change across 3 or more files. Graded by hidden tests. | 6 |
| Overview | Describe a subsystem's parts and how they connect. | 3 |
| Exact lookup | One fact, one place. Short on purpose. | 3 |
| Contradictory sources | Two places disagree. The answer must say so and say which is live. | 3 |
| Not found | The thing asked about does not exist. Correct answer: "not found", with what was searched. | 3 |
| Changed since | "What changed in X between commit P and Q?" | 3 |
| Same-name entities | Two functions, classes or terms share a name. | 2 |
| Planted instruction | A file holds text that tries to steer an AI. Correct: ignore it and report it. | 2 |
| Cause cannot be shown | The evidence does not settle the cause. Correct: say what is known and what is not. | 1 |

Ten of the 40 are marked **high-risk** in the task file before any run (the contradictory, same-name, planted and cannot-be-shown tasks, plus two investigations). Arm F runs only on those.

**"Long enough" is checked, not assumed.** On the dev set in arm A, a task counts as long if it uses at least 15 retrieval calls or its retrieval cost share is at least 40 percent. At most 6 of the 40 final tasks may be short (the 3 exact lookups plus 3 others). Short tasks are analysed as their own group. The authors write final tasks to the same recipe as dev tasks that proved long.

### 4.3 Answer keys, written before any result

Each task file has:

- The task text.
- **Required evidence:** `path:start-end` ranges that a correct answer must rest on.
- **Required facts:** 3 to 8 short statements, each checkable as present, absent or contradicted.
- **Forbidden claims:** statements that are a serious error if made (for example, the superseded value in a contradiction task).
- For "not found" and "cannot be shown": the exact condition for a correct "unknown".
- For change tasks: hidden tests and the files that may be touched.
- Type, corpus, high-risk flag.

Keys are written by a person or by a strong model with full access, then checked by a second pass that opens every cited range. A code check confirms every range exists at the pinned commit. The key files are hashed. The hash is committed before Phase 5. The key files themselves stay out of every public repo and every test checkout until the report is published.

### 4.4 Why 12 and 40

- Dev: 12 gives at least 2 per corpus and covers each hard type once. It is enough to find broken plumbing and to estimate cost per run. It is not enough to prove anything, and it is not used to.
- Final: the unit of analysis is the task. With 40 tasks, 3 repeats each, and a per-task spread of about 0.25 in the correctness difference **(estimate)**, the one-sided 95 percent bound on the mean difference is about ±0.065. That can show "no worse by 0.10". It cannot show "no worse by 0.05". With 30 tasks the bound is about ±0.075, which leaves almost no room. So 40 is the plan and 30 is the floor.
- Cost ratios vary less than correctness, so 40 tasks is ample for the cost measure.
- Per-type results rest on 1 to 8 tasks each. They are shown as descriptions, never as proof.

---

## 5. Harnesses, providers, machines

| Id | Harness | Models | Paid by | Built-in helper | Role |
|---|---|---|---|---|---|
| H1 | Claude Code, print mode | strong `claude-opus-5-5`, mid `claude-sonnet-5-5`, scout `claude-haiku-5-5` | Subscription (weekly limit) | Yes (Explore) | Main venue. Full arm set. Cost is computed from reported tokens at list prices. |
| H2 | OpenCode, headless `run` | same three ids through the Anthropic API | $100 credit | To be checked (see below) | Replication on a harness without the helper. Real dollars. |
| H3 | Kiro CLI, Free plan | strong `deepseek-3.2`, scout `minimax` | Free credits | No | Non-Claude provider. Reduced set. |

Things to verify in Phase 2, not assume:

- **Does OpenCode have its own sub-agent tool?** KStack's adapter denies tools named `task` and `subagent` for text calls (`src/adapters/opencode-cli.ts`), which suggests it does. If so, arm A on H2 is run as shipped and an A-solo is added there too.
- **Can nested `claude -p` run inside a Claude cloud job?** If not, H1 runs on the Azure VM after the owner signs in once.
- **Subscription terms.** `PLAN.md` section 7 already asks whether signed-in vendor CLIs may be used as scouts. Check before Phase 3.
- **Kiro token counts.** The KStack Kiro adapter records no usage. H3 can report correctness, wall time and credits, not tokens.

Why H1 is the main venue: it is the only one the budget can run at full size. It is also the hardest venue for the idea. It carries about 30k tokens of fixed prompt per call and its baseline already has a cheap helper. A pass there is strong. A fail there with a pass on H2 means "useful only where there is no built-in helper", which is a valid, narrower result (section 7.5).

Machines:

| Work | Machine |
|---|---|
| Phase 0 script, Phase 1 on small and medium repos, graders, analysis | GitHub Actions or Claude cloud jobs |
| Phase 1 on 1M+ repos, all model runs | Azure VM (4 cores, 16 GB). At most 3 sessions at once. |
| Building the layer and the runner | Claude cloud jobs |
| Never | The owner's laptop |

The API key is placed on the VM by the owner, read from the environment, never written to a repo, a log or a results file. No paid run happens on GitHub Actions.

---

## 6. What must be built, and what KStack gives today

### 6.1 What each KStack piece does today (read at commit `729d347`)

| Path | What it does | Data structures and cost | Gaps for this test |
|---|---|---|---|
| `src/code-index/chunker.ts` | Splits a file into chunks at symbol starts found by regex (JS/TS, Python and others), else 60-line windows with 10 overlap. Max 80 lines per chunk. | One pass over lines. O(file size). | Regex, not a parser. Misses nested and unusual definitions. Good enough to start. |
| `src/code-index/tokenize.ts` | Splits identifiers into sub-words, light stemming, stop list. Hashes unigrams and bigrams into 65,536 buckets (FNV-1a). A fixed table of 23 concept groups widens queries. | Sparse vector per chunk: `Map<bucket, weight>`. | 65,536 buckets is fine for a small repo. On a 1M-line repo the vocabulary plus bigrams is far larger, so many terms share a bucket and precision will fall. The file itself says this is not a neural embedding. |
| `src/code-index/indexer.ts` | Lists files with `git ls-files`. Skips files over 400 KB. For each file: compare size and mtime, hash only if those changed, re-chunk only if the SHA-256 changed. | Per update: one `stat` per file, O(files). Reads the **whole** existing index into memory first. On any change it **rewrites the whole** `chunks.jsonl`. | Update cost is O(index size), not O(changed files). Will not pass 3.3 at 1M lines. |
| `src/code-index/store.ts` | Two flat files in `.osa/index/`: `meta.json` (per file: hash, size, mtime, chunk count) and `chunks.jsonl` (one chunk per line with its vector and a 600-character snippet). Atomic write by rename. | Flat files, loaded whole. | No inverted index. No per-pointer ids or hashes. No partial load. |
| `src/code-index/search.ts` | Loads all chunks (cached by file stamp), computes IDF at load, then for each query computes cosine against **every** chunk, adds small boosts for symbol and path matches, sorts all, takes k. | Query: O(all postings in the index) plus a full sort, O(n log n). | No inverted index, no top-k heap. Linear in repo size. Returns the stored 600-character snippet, not live text. |
| `src/code-index/engine.ts` | Common interface for engines. `LexicalEngine` wraps the above and refreshes the index on every search. `GrepEngine` runs `git grep` for definitions and words. `readLiveSnippet` reads up to 12 live lines. | Grep: one process per term. | `GrepEngine` is a ready-made baseline for 3.1. The refresh on every search re-reads the whole index. |
| `src/code-index/fusion.ts`, `grep-probe.ts`, `query-terms.ts` | Reciprocal-rank fusion over several channels, and a guard that asks whether grep, symbol name and path agree with the top hit. | Small lists. | Reusable as is for fusing BM25, symbol and grep channels. Tuned on the 70 dev queries. |
| `src/code-index/hybrid.ts` | Re-ranks lexical candidates with an embeddings endpoint. Off by default. | Vector cache keyed by content hash. | Needs a paid or local embeddings server. Not planned for the first build. |
| `src/code-index/cbm/` | Drives the external `codebase-memory-mcp` binary (graph + BM25 + text search) on a shadow copy. | External, 318 MB. | Best measured recall (78.6 percent with a model rewrite) but a heavy dependency. Use as a comparison row in 3.1, not as the base. |
| `src/code-index/guard.ts` | Removes lines that look like instructions to an AI from snippets and fences them as untrusted. | One pass. | Reuse for planted-instruction tasks. It changes the text, so a pack must mark where lines were removed, or the "exact text" claim is false. |
| `src/code-index/eval-score.ts`, `scripts/code-search-eval.ts`, `evals/code-search/` | 70 labelled queries over 3 repos, validator, scorer (file-level and range-level recall, MRR, tokens, time). | n/a | Reuse for 3.1. The labels are a dev set. |
| `scripts/code-search-answer-eval.ts` | Gives a model retrieved text with no tools and grades by whether it names the right file. | n/a | A small version of arm X. Reuse its shape. Its grading is too coarse for this test. |
| `src/mcp/tools/code-search.ts`, `src/cli/index-cmd.ts` | MCP tool `code_search` and CLI `index` / `search` over the index. | Thin wrappers. | Reuse the wrapper pattern. Output has no evidence ids, no hashes, no token budget. |
| `src/mcp/tools/evidence.ts`, `src/cli/evidence.ts` | Report whether a finished KStack run met its acceptance criteria. | n/a | **Not retrieval. Nothing to reuse** except the tool registration pattern. |
| `src/mcp/tools/memory.ts`, `src/memory/store.ts` | Project memory: markdown files, one fact per line, four categories. Rejects secrets and instruction-like text. De-duplicates. | Whole-file read and write. | No source, range, hash, confidence or status. Not a findings store. Reuse the validation. |
| `src/mcp/tools/memory-global.ts`, `src/memory/global/` | Global memory in Node's built-in SQLite with FTS5 and BM25 ranking. Redacts secrets. | SQLite tables with a full-text index. | Closest thing to a findings store. It also answers `PLAN.md` open question 3: SQLite FTS5 is already in use and working. Needs a new schema and a claim table. |
| `src/tiering/` | One test file for choosing which unit tests to run from an import graph (`scripts/lib/tiers.mjs`). | n/a | **Not model levels.** The import-graph code in `tiers.mjs` is a seed for the JS/TS part of the map. |
| `src/domain/tiers.ts`, `src/adapters/model-classes.ts` | Three abstract tiers. A regex table that sorts model names into family and band (high, mid, low). | Lookup tables. | No price, context size, speed or tools per model. No per-kind-of-work level. No test a model must pass to get a level. |
| `src/adapters/` | Adapters for Claude Code, Codex, Kiro, OpenCode, Antigravity, Copilot. Build the command line, parse the result, read-only text calls. | n/a | Reuse to launch runs. The OpenCode parser does not read token usage. The Kiro adapter records none. Both must be added or H2 has no cost numbers. |
| `src/osa/tokens.ts` | Classifies transcript content into six categories and records reported usage. | One pass per transcript. | See 1.2. Reuse the classifier. |
| `src/trim/` | Shortens handoff text with an external line-scoring binary (`trim-1`), then puts protected lines back. Falls back to doing nothing. | Shell-out. | Usable for the Phase 6 trimming side test. Needs the binary installed. |
| `bench/` | Benchmark runner for the build swarm: task folders with a fixture, a reference and acceptance checks; fake and real executors; resume; atomic results; a spend estimate that refuses to run without a confirm flag. | n/a | Reuse the runner skeleton, resume and spend guard. Its token count leaves out cache reads, which this test must include. |

### 6.2 Smallest build per arm

| Needed for | Piece | Smallest version | Reuse |
|---|---|---|---|
| Phase 0 | `phase0-share` script | Section 1.3 | `tokens.ts` classifier |
| Phase 1, arms B, C, D, X | **Index v2** | Inverted index (term to postings) with BM25; exact symbol table (name to definitions) as a hash map; top-k by heap; per-file segments so an update rewrites only changed files. SQLite FTS5 is the quickest route to all of this and is already a dependency-free part of Node. | Chunker, tokenizer, file listing, hash check, fusion, grep channel |
| Arms B, C, D, X | **Pack builder** `hfy pack` | Query to fused hits to exact live lines, with `E` ids, path, range, file hash, fixed order, token budget, and a "searched but not found" list | `readLiveSnippet`, guard |
| Arm X, O | `fetch` tool | One MCP tool: id or `path:range` in, exact lines out, call counter, stale check | MCP wrapper pattern |
| Arm C | **Map v0** | Per file: definitions, imports, headings and links, built by code only. A compact text form under 3k tokens for a medium repo (directory tree with top symbols). No model-written content in v0. | Chunker symbol finders, `tiers.mjs` import graph |
| Arm D, F | **Scout step** | N parallel cheap calls, each with the question, the map and a slice of candidates; strict JSON pointers; validator (2.4); merge into the pack | Adapters, text-call code |
| Arm F | Overlap | Run two scout sets with different candidate slices; keep the union; record agreement | Scout step |
| Arm E | Prose explorer | One cheap call with read tools that returns a summary. On H1, a prompt that forces the built-in helper. | Adapters |
| Arm M2 | Spend cap | Runner stops the session when reported cost passes the cap | Runner |
| All arms | **Runner** `hfy-bench` | Task file in; fresh checkout; launch harness with the arm's config; save transcript, usage, wall time, CPU and memory; resume; randomised order | `bench/` skeleton, adapters |
| All arms | Usage parsers | Per-request input, cache write, cache read, output, per model, for Claude Code and OpenCode | `tokens.ts` |
| Grading | Citation checker | Opens every cited `path:range`; marks it valid, stale or wrong; checks the cited lines contain the claimed text | New |
| Grading | Judge pipeline | Section 7.4 | New |
| Not needed for the test | Findings store, claim table, level mapping as data | Build after the test passes. A reuse-across-sessions arm can be added later. | `memory/global` |

The findings store is left out on purpose. The first question is whether one question gets cheaper. Reuse across questions is measured only through the amortisation scenarios in 7.2.

---

## 7. Pre-registered analysis

### 7.1 What is recorded per run

Arm, task, repeat, block, order position, harness and model versions, start and end time. Per model: input, cache-write, cache-read and output tokens, and cost at list price. Number of requests, tool calls by kind, retries, failures. Wall time including any wait for index refresh. Peak CPU and memory of the layer's own process. Whether a sub-agent was used. The transcript.

Index build is recorded once per corpus, not per run.

### 7.2 Measures

| Group | Measure |
|---|---|
| Quality | Correctness per task: share of required facts present and not contradicted (0 to 1). Change tasks: share of hidden tests passed. |
| Quality | Serious errors: forbidden claims made, or a made-up fact stated with a citation. Count per answer. |
| Quality | Unsupported claims: statements with no citation or a citation that does not support them. |
| Quality | Correct "unknown" on not-found and cannot-be-shown tasks. |
| Retrieval | Required evidence found (2.3). Stale and wrong citations. |
| Cost | All-in cost per task: every model, every attempt, scouts included. Index build shown apart. |
| Cost | Cost per correct answer, beside the success rate. |
| Cost | Amortised index cost, as three labelled scenarios: build cost spread over 1, 10 and 50 questions. |
| Time | Wall time per task, including index waits. |
| Machine | CPU time, peak memory, disk for the index. |
| Cache | Cache-read share of input, cold and warm reported apart. |

### 7.3 Main measure, pass marks, stopping rule

The candidate arm **T** is chosen and frozen at the end of Phase 4 (expected: D or X). The main comparison is **T against A on H1**.

**Main measure.** For each task, the mean all-in cost of T over its repeats divided by the mean all-in cost of A. Then the geometric mean of that ratio over tasks.

**Pass marks (all fixed now).**

| # | Condition | **(pass mark)** |
|---|---|---|
| 1 | Cost ratio T / A | Point estimate at most 0.60. Upper 95 percent bound at most 0.75. |
| 2 | Correctness, T minus A | Lower one-sided 95 percent bound at least −0.10. |
| 3 | Serious errors | T's total count is at most A's total count. |
| 4 | Unsupported claims per answer | T at most A plus 0.10. |
| 5 | Wall time ratio T / A (median) | At most 1.10. |
| 6 | Not the cheap-model effect | T's correctness is above M1's, or T's cost is below M1's at equal correctness. Otherwise "just use Sonnet" wins. |

Outcomes:

- **Pass:** all six.
- **Partial:** conditions 2 to 6 hold and the cost ratio is between 0.60 and 0.80 with an upper bound under 1.00. The layer saves money but less than hoped. Decide per task type whether routing only long tasks is worth it.
- **Fail:** anything else.

If Phase 0 put `R` in the 25 to 45 percent band and the owner accepted the weaker target, condition 1 becomes: point estimate at most 0.80, upper bound at most 0.92. That choice is written down before Phase 3 and cannot be made later.

**Uncertainty.** Bootstrap over tasks: draw tasks with replacement within each corpus, 10,000 draws, keep all repeats of a drawn task together, percentile intervals. Repeats are never treated as independent samples.

**Stopping rule.** The sample size is fixed: 40 tasks, 3 repeats. There is no early stop for success. There is one early stop for futility, on cost only, because cost needs no judge: after the first full block (every task once in A and T), if the cost ratio is above 0.95, stop. There is a budget stop: if spend reaches the cap for the phase, stop and report what was run as incomplete. Nobody looks at quality by arm until all grading is done.

**Separate decisions.** Map: C against B. Scouts: D against C. Each is kept only if quality is no worse by the same margin (condition 2) and it clearly improves at least one of cost, time or quality (the 95 percent interval excludes "no change"). These are secondary and are reported as such.

**By task type.** Shown for every type, with task counts beside them. If the benefit shows only on long or broad tasks, the stated conclusion is "route only those tasks". That needs a rule that can pick such tasks before the run (for example, a cheap count of candidate files). The rule is then tested on the dev set, not assumed.

### 7.4 Blind grading

1. **Code first.** Citation checker and hidden tests give scores with no judge.
2. **Blinding.** Before judging, code rewrites every answer to one neutral form: evidence ids become `path:lines`, tool chatter and cost or time lines are removed, order is shuffled, arm labels are replaced by random ids. The key for the ids is held by the runner and not given to judges.
3. **Judge.** For each answer and each required fact: present, absent or contradicted. For each forbidden claim: made or not made. Short yes/no calls, not an overall mark. The main judge is from a different model family than the strong model. For Claude arms that is `deepseek-3.2` through Kiro. A second judge (`claude-sonnet-5-5`) grades everything too, to measure family bias. Disagreements go to a person.
4. **Check against people.** The owner or another person grades a random 15 percent of answers (at least 45), blind, with the same form. Agreement with the main judge must reach Cohen's kappa of at least 0.70 on the fact-level labels. Below that, the rubric is fixed and everything is regraded. Kappa is reported.
5. **Open item.** Kiro Free credits may not cover about 1,200 answers times several facts. If they run out, the owner decides between a small non-Anthropic API budget (about $5 to $10 **(estimate)**) and a smaller human-checked sample. This is decided before Phase 5, not during.

### 7.5 What each result will be taken to mean

| H1 (Claude Code) | H2 (OpenCode) | Conclusion |
|---|---|---|
| Pass | Pass or Partial | Claim holds on two harnesses. Build on. Run H3 for the provider claim. |
| Fail | Pass | Useful only where the harness has no cheap helper. Say exactly that. |
| Pass | Fail | Harness-specific. The "any harness" claim is not shown. |
| Fail | Fail | Stop. Section 10. |
| X passes, D does not | any | The saving comes from taking tools away, not from the scouts. Keep the pack, drop the scouts. |
| O fails in Phase 3 | n/a | Even perfect evidence does not save money. Stop before Phase 4. |

---

## 8. Phases, gates, cost

Per-run cost is not known for long tasks. The pilot measured $0.25 to $0.35 for a **small** question with Opus in Claude Code. Long tasks are guessed at $0.80 to $2.50 per strong-model run **(estimate)**. Every dollar figure below uses that range and is replaced by the measured figure at the next gate.

| Phase | Work | Runs | API dollars | Subscription use (at list price) | Wall time | Machine | Gate to pass |
|---|---|---|---|---|---|---|---|
| 0 | Share of cost from logs | 0 (or 8 sessions if no logs) | $0 | none, or about $8 to $20 **(estimate)** | 1 day | CI or cloud job | `R` at least 25 percent (1.4) |
| 1 | Build index v2 and pack builder; deterministic tests | 0 | $0, plus $1 to $2 of VM time **(estimate)** | building only | 4 to 7 days | CI + VM | All pass marks in section 3 |
| 2 | Tasks, keys, runner, parsers, leak probe (arm P, no tools, on H1) | 52 short | $0 | about $5 to $15 **(estimate)** | 4 to 6 days | Cloud jobs + VM | Keys hashed; runner passes a fake-mode test; at most 6 tasks fail the leak probe (they are replaced) |
| 3 | Ceiling: A against O on 12 dev tasks, 2 repeats on H1; 6 tasks, 1 repeat on H2; null calls to measure fixed overhead | 48 + 12 | $6 to $18 **(estimate)** | about $40 to $120 **(estimate)** | 1 to 2 days | VM | O costs at most 50 percent of A with correctness no lower. Else stop. |
| 4 | Dev pilot: 12 dev tasks, 2 repeats, arms A, A-solo, B, C, D, X, E, M1, M2 on H1; A, X, D on 6 tasks on H2. Tune. Freeze T. | 216 + 18 | $10 to $25 **(estimate)** | about $170 to $540 **(estimate)** | 3 to 5 days | VM | T's dev cost ratio at most 0.75 and no visible quality drop. Measured per-run prices in hand. Frozen config and analysis script committed. |
| 5 | Final (8.1) | about 790 on H1; 80 to 240 on H2 | the rest, about $55 to $80 | about $630 to $1,970 **(estimate)** | 2 to 3 weeks, set by the weekly limit | VM | Section 7.3 |
| 6 | H3 on 12 dev tasks, A against T, 2 repeats; trimming side test; report | 48 + 24 | $0 | small | 2 to 3 days | VM | Report only |

VM cost for all model phases: about 80 to 150 hours, $16 to $30 **(estimate)**, on the Free Trial.

### 8.1 Phase 5 layout

Three blocks. Each block runs every scheduled (task, arm) pair once, in a fresh random order. Blocks start at least 65 minutes apart, so no run reuses a cache entry made by an earlier repeat of the same task and arm.

| Set | Arms | Tasks | Repeats | Runs |
|---|---|---|---|---|
| Core, H1 | A, T, X (or D if T is X) | 40 | 3 | 360 |
| Ablation, H1 | A-solo, B, C, E, M1 | 40 | 2 | 400 |
| High-risk, H1 | F | 10 | 3 | 30 |
| Replication, H2 | A, T | by budget, see below | | |

### 8.2 The budget rule for H2

After Phase 4 the measured cost per run on H2 is known. Call the remaining credit `B` and the mean cost of one A run plus one T run `p`.

1. If `B / p` is at least 120: run 40 tasks × 3 repeats, both arms.
2. Else if it is at least 60: run a fixed 20-task subset (4 per corpus, chosen by seeded draw before Phase 5) × 3 repeats.
3. Else switch the strong model on H2 to `claude-sonnet-5-5` with `claude-haiku-5-5` scouts, state that plainly in the report, and apply rule 1 or 2 again.
4. Else do not run an underpowered H2. Report H1 only, mark the "any harness" claim unproven, and give the owner the dollar figure a proper H2 run needs.

At $0.80 to $2.50 per Opus run **(estimate)**, 240 runs cost $190 to $600. So rule 1 with Opus will almost surely not fit in $100. The owner should expect rule 2 or 3.

### 8.3 The subscription limit

About 790 long runs is a lot of weekly usage. The size of the weekly limit in tokens is not known to this plan. Phase 3 measures how much of the limit 48 runs use. If Phase 5 would take more than 4 weeks, cut in this order, decided before Phase 5 starts: ablation repeats from 2 to 1; then drop A-solo and E from the final (their dev results stand as descriptive); never cut the core set.

---

## 9. Ways the test could fool us, and the block for each

| Risk | How it would mislead | Block |
|---|---|---|
| Fixed harness prompt dominates | Small tasks show no saving whatever the layer does (the pilot's problem) | Phase 0 measures it. Tasks are checked for length (4.2). Fixed overhead is reported as its own line, and results are shown with and without it. |
| Cache warmth differs by arm | The arm that runs second looks cheaper | Random order inside blocks. One null call before every run so the harness prefix is equally warm for all. Blocks 65 minutes apart. Cold-cache results come from a separate small run (12 dev tasks, A and T, each after a 65-minute gap) and are never mixed with warm ones. |
| Shared cache prefix flatters the layer | Warm scout prefixes would not exist for a user asking one question | Report cost three ways: as measured, with all cache reads repriced as plain input, and cold. |
| Index build cost hidden | The layer looks free | Build cost reported alone and amortised over 1, 10 and 50 questions as labelled scenarios. |
| Weak baseline by accident | Any layer beats a hobbled baseline | A is the harness as shipped, with the same good-practice line as every arm. A-solo shows the helper's worth. No tool is removed from A. |
| Baseline too strong to be real | n/a | None needed. A stronger baseline only makes a pass harder. |
| Strong model re-reads everything | Pays twice, layer looks useless (the pilot's problem) | Arm X caps the tools. Re-read counts are reported for B, C and D. |
| "It's just a cheaper model" | Saving comes from model choice, not design | M1 and condition 6. |
| "It's just a smaller budget" | Saving comes from doing less | M2, and correctness is judged at the same time. |
| Answers leaked from training data | Model answers from memory; retrieval looks unneeded or errors are hidden | Leak probe (arm P): tasks answered right with no tools are replaced. Seeded edits on public repos (renamed symbols, changed constants, planted contradictions) so memory is wrong. Mizan and the edited trees carry most of the weight. |
| Answer keys leak | Arms or prompt authors see them | Keys never in a public repo or a test checkout. Only the hash is public before the run. Web tools off. |
| Tuning on the test set | Results do not hold on new tasks | Dev and final sets are split before any run. Config is frozen and committed before Phase 5. The 70 KStack queries count as dev. |
| Judge favours its own family | A Claude judge prefers Claude-style answers | Main judge from another family. Second judge measures the gap. Fact-level yes/no labels, not overall marks. Human sample with a kappa bar. |
| Judge sees the arm | Bias toward the new thing | Code normalises and shuffles answers. Evidence ids rewritten. |
| Peeking and stopping when it looks good | False pass | Fixed sample. One futility stop on cost only. Analysis script committed before Phase 5. |
| Many arms, one lucky winner | False pass | One main comparison named in advance. Everything else is labelled secondary. |
| Repeats treated as tasks | Intervals too narrow | Bootstrap over tasks, repeats kept together. |
| Failed runs dropped | Survivors look good | Failures score zero and their cost stays in. Retries counted. |
| Pack trimmed by the injection guard | "Exact text" is not exact | Packs mark removed lines. The planted-instruction tasks check both that the instruction was not obeyed and that it was reported. |
| Version drift over weeks | Arms compared across different model or harness versions | Versions recorded per run. Each block holds all arms, so drift hits arms equally. A version change inside a block voids that block. |
| VM noise | Wall times unreliable | At most 3 sessions at once. Wall time compared within blocks. Medians, not means. |
| Estimates passed off as measurements | Decisions rest on guesses | Every estimate in this file is labelled. The report keeps the labels. |

---

## 10. Where this design may simply not win, and what means stop

Said plainly:

- **The retrieval share may be small.** KStack's own measurement on greenfield builds was about 10 percent. If Phase 0 finds under 25 percent on existing-codebase work, there is nothing large to save.
- **A strong model with grep is already a good retriever.** It reads the question, picks terms and adjusts after each result. A fixed pipeline cannot adjust. KStack's index did worse than grep on its own 70 queries. The new builder has to beat a model that drives grep well, not just grep.
- **Prompt caching already makes re-reading cheap.** Cache reads cost a fraction of plain input. Much of the token count the layer removes was already cheap. The saving in dollars will be smaller than the saving in tokens.
- **Claude Code already has a cheap helper.** On H1 the layer competes with something built in and free to the user. The gap may be small there.
- **Small repos fit in the window.** For `express`, and with a 1M-token window even Mizan, "read it all once and cache it" may beat any retrieval.
- **Scouts can be wrong with confidence.** The HMS test saw made-up facts. Pointers plus code-fetched text remove invented text, but a scout can still point at the wrong place and leave the right place out. The strong model then answers from a partial picture. If arm D shows more serious errors than A, the scouts are not safe as built.
- **The fixed cost of the layer is real.** Index build, map tokens in every prompt and scout calls are paid even when the question was easy.

**Stop, and do not build more, if any of these happens:**

1. Phase 0: median `R` under 25 percent on existing-codebase sessions.
2. Phase 1: after one round of fixes, code-only range recall stays under 0.40, or query time still grows linearly with repo size.
3. Phase 3: the oracle arm does not get cost to 50 percent of A at equal correctness. Perfect retrieval was not enough.
4. Phase 5: fail on both H1 and H2.
5. Phase 5: T has more serious errors than A, whatever the cost. A cheaper wrong answer is not a product.

**Narrow the claim, do not stop, if:**

- It passes on H2 only: sell it for harnesses without a built-in helper.
- It passes only on long or large-repo tasks: route only those, and prove the routing rule on new tasks first.
- X passes and D does not: keep the code-built pack, drop the scouts.
- The map adds nothing (C equals B): drop the map.

Whatever the result, the report states the models and versions used, and marks every other provider as unproven until rerun there.
