# Phase 1a results: index v2, pack, fetch (model-free tests)

Branch `feat/index-v2`. Written by the Stage 1a run. No model was called. Every number below was measured by a script in `bench/`. The raw output is in `docs/results/phase1a-raw/`.

**Where this ran.** A cloud sandbox, not the owner's Azure VM: 4 vCPU Intel Xeon @ 2.1 GHz, 16 GB RAM, Node 22.24, SQLite 3.54. It is a shared VM, so timings are noisy. Repeat runs of one build differed by up to about 15 percent (see the min-max column). The index code is single-threaded. Read times as "same order as the VM", not as VM numbers.

## 0. The short version

- The index, pack builder, fetch and CLI are built. 10 unit tests pass. A GitHub Actions workflow runs them on push.
- **Speed and update cost look good.** Build time is linear in lines (slope 0.997). A 6.1M-line repo (vscode) builds in 20 s using 530 MB. Queries stay at 21 ms median on that repo without the grep channel (slope 0.31). Changing one file costs the same work in a 2.5k-chunk repo and a 314k-chunk repo (7.6 ms vs 7.9 ms). Stale pointers: 68 of 68 changed-text pointers flagged, no stale text served, no false stale.
- **Pack quality does not meet the plan's bar.** Range recall at 8k tokens is 33.3 percent on the dev set (code only) and 27.8 percent on the held-out set. The pass mark is 55 percent. Precision at 8k is 10.6 percent (dev) and 4.8 percent (held-out). The pass mark is 25 percent. File recall@10 is good on dev (91.3 percent, 39 points over grep) but only 7.4 points over grep on held-out (code only).
- **The plan's own rule is triggered.** Plan 3.1 says: if code-only range recall is under 0.40, the phrase "retrieval is done mostly by deterministic code" is not true of the build, and the builder must be fixed or the claim changed. It is under 0.40 on both sets. Do not start the paid phases on the claim as written. Section 8 says what to try.

## 1. What was built

Files: `src/index.ts` (index and incremental update), `src/search.ts` (channels and fusion), `src/pack.ts`, `src/fetch.ts`, `src/guard.ts`, `src/cli.ts`, plus code reused from KStack (`chunker.ts`, `tokenize.ts`, `query-terms.ts`, `untrusted.ts`, `files.ts`). The README section "Stage 1a" has the commands and the complexity table. In short:

| part | choice | cost |
|---|---|---|
| inverted index | SQLite FTS5, contentless, BM25, columns: text, symbol, path | build O(L) plus FTS5 merges, measured slope 0.997 |
| symbol table | b-tree on lower-cased name (not a hash map, because it has to persist and be edited per file) | O(log S) per lookup |
| top-k | `ORDER BY bm25 LIMIT k` (bounded sorter). The fused set is at most channels x k rows | no full sort |
| update | files own their rows. Size+mtime, then SHA-256. Changed files are deleted and re-inserted | scan O(F), work O(changed bytes) |
| query bound | terms in 3,000+ chunks (or over 30 percent of chunks) are skipped, so at most 12 x 3,000 postings are read | constant in repo size, unless every query term is common (then the two rarest are read in full) |
| grep channel | `git grep` for identifiers and rare words, optional | linear in repo bytes. This is the one linear part |
| pack | live lines from disk, ids E1.., file hash and range-text hash, sorted by path then line, budget, not-found list, NO STRONG MATCH flag, guard marks | |
| fetch | OK / MOVED / STALE. Never serves old text (it is not stored) | |

**Why FTS5 and not my own structures:** it already is an on-disk inverted index with BM25, a bounded top-k sorter and per-row delete, and Node ships it. It is the plan's "quickest route".

**Two things that went wrong first and were fixed** (kept here so Stage 1b does not repeat them):
1. The first version counted a term's document frequency with the `fts5vocab` table. That walks the whole posting list, so every query was linear in the length of its most common word (1.7 s on vscode). It is now a capped count (`LIMIT 3000`).
2. The first within-file channel filtered with `rowid IN (subquery)`, which FTS5 does not use to seek (130 to 690 ms on vscode). It now uses a `rowid BETWEEN` range per file.

**Reused from KStack:** the chunker (one change: a doc comment or decorator directly above a symbol is part of that symbol's chunk), the tokenizer's sub-word split and concept groups (not the hashed vectors), file listing, query-term extraction, and the injection detectors from `untrusted.ts`. The guard here replaces a flagged line in place so line numbers stay true. KStack's version also removed the whole prose block around it. Fusion was rewritten for chunk ids (plain reciprocal-rank fusion, weights in `src/search.ts`). `GrepEngine` and `LexicalEngine` are used only as baselines.

**Not reused, on purpose:** KStack's `search.ts` (linear scan, full sort), `store.ts` (rewrites the whole index), the hashed vectors.

## 2. Test 3.1: pack quality

### 2.1 What could and could not be run

- The 70 labelled queries point at three repos plus a held-out OSA snapshot. **Hostel (13 dev queries) could not be run**: `hostel-c` is not in any repo this session can read. So the dev set here is **27 queries** (14 osa at `2ac3f97`, 13 hms = Kaide-LABS/mizan at `fe60f06`). The held-out set is all **30** (`osa-clean` at `4e2c517`). Snapshots were made with `git archive`. The mizan snapshot has the 93 files the labels expect.
- "Code only" means the 4 dev and 3 held-out `spec-artifact` queries are removed. The plan did not define it more exactly. Both versions are shown.
- Range recall follows the plan literally: found required ranges over **all** required ranges. A range counts if at least half its lines are in the pack. Concept, call-path and cross-file queries list several ranges, so they need several finds. The query-level numbers (at least one range found) are under each table.
- Baselines: plain grep and the old lexical index are KStack's own engines, run from a copy of KStack at `729d347`, 20 hits each. Their hit lists become packs the plain way: hits in rank order, each hit's own range, until the budget is full. They do not use my pack's cutoff rules.
- **Dev tuning.** I tuned fusion weights, a prose-file penalty, the pack cutoff and the NO STRONG MATCH thresholds on the dev queries (about 80 settings in total, see `bench/tune*.ts`). With 27 queries this overfits easily, so read the dev numbers as optimistic. The held-out set was not used to pick weights or pack settings. One exception, to be plain about it: my first NO STRONG MATCH thresholds gave 57 percent false flags on the held-out positives, I saw that, and then I changed the rule (to the idf-weighted share of missing terms). I chose the new numbers from the dev table, but I had seen the held-out result first, so the held-out false-flag rate (0 of 30) is not a clean test. The final config is the one in `src/`.
- **Not-found queries.** The dev set has no queries about things that are absent, so I wrote 24 (12 for osa, 12 for hms; `bench/negatives.json`) before choosing thresholds, and checked with `grep -ril` that their distinctive words are absent from the snapshots. They are easy: each contains at least one word that occurs nowhere in the repo. Harder negatives (all words present, feature absent) are **not** tested.

### 2.2 Dev set, all 27 queries

| engine | range recall 2k | 4k | 8k | 16k | file recall@5 | @10 | @20 | precision @8k |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| plain grep (KStack GrepEngine) | 6.3% | 7.8% | 7.8% | 7.8% | 55.6% | 59.3% | 88.9% | 1.8% |
| old KStack lexical index | 23.4% | 23.4% | 26.6% | 26.6% | 55.6% | 63.0% | 63.0% | 4.7% |
| **hfy index v2 + pack** | 28.1% | 32.8% | 35.9% | 35.9% | 85.2% | 92.6% | 92.6% | 10.3% |

Query-level range recall (at least one required range found) at 2k/4k/8k/16k: grep 14.8/18.5/18.5/18.5 percent, old lexical 44.4/44.4/44.4/44.4, hfy 44.4/48.1/51.9/51.9.

### 2.3 Dev set, code only (23 queries)

| engine | range recall 2k | 4k | 8k | 16k | file recall@5 | @10 | @20 | precision @8k |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| plain grep (KStack GrepEngine) | 3.5% | 5.3% | 5.3% | 5.3% | 47.8% | 52.2% | 87.0% | 1.4% |
| old KStack lexical index | 19.3% | 19.3% | 21.1% | 21.1% | 47.8% | 56.5% | 56.5% | 4.1% |
| **hfy index v2 + pack** | 28.1% | 29.8% | 33.3% | 33.3% | 87.0% | 91.3% | 91.3% | 10.6% |

Not-found flag: 24/24 negative queries flagged NO STRONG MATCH (100.0%); missed: none. False flags on the 23 positive queries: 2 (8.7%).

### 2.4 Held-out set, all 30 queries (not tuned on)

| engine | range recall 2k | 4k | 8k | 16k | file recall@5 | @10 | @20 | precision @8k |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| plain grep (KStack GrepEngine) | 10.3% | 12.8% | 15.4% | 15.4% | 43.3% | 63.3% | 73.3% | 1.0% |
| old KStack lexical index | 25.6% | 33.3% | 33.3% | 33.3% | 40.0% | 66.7% | 66.7% | 3.7% |
| **hfy index v2 + pack** | 30.8% | 30.8% | 30.8% | 30.8% | 66.7% | 73.3% | 83.3% | 5.5% |

Query-level range recall at 2k/4k/8k/16k: grep 13.3/16.7/20.0/20.0, old lexical 33.3/43.3/43.3/43.3, hfy 36.7/36.7/36.7/36.7. False NO STRONG MATCH flags on the 30 held-out queries: 0.

### 2.5 Held-out set, code only (27 queries)

| engine | range recall 2k | 4k | 8k | 16k | file recall@5 | @10 | @20 | precision @8k |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| plain grep (KStack GrepEngine) | 11.1% | 13.9% | 13.9% | 13.9% | 44.4% | 66.7% | 70.4% | 0.9% |
| old KStack lexical index | 25.0% | 27.8% | 27.8% | 27.8% | 44.4% | 63.0% | 63.0% | 2.5% |
| **hfy index v2 + pack** | 27.8% | 27.8% | 27.8% | 27.8% | 70.4% | 74.1% | 85.2% | 4.8% |

### 2.6 Ablation: grep channel off (code only)

| set | range recall 2k / 4k / 8k / 16k | file recall@5 / @10 / @20 | precision @8k |
|---|---|---|---|
| dev, grep on | 28.1 / 29.8 / 33.3 / 33.3 | 87.0 / 91.3 / 91.3 | 10.6 |
| dev, grep off | 28.1 / 35.1 / 35.1 / 35.1 | 87.0 / 91.3 / 91.3 | 11.9 |
| held-out, grep on | 27.8 / 27.8 / 27.8 / 27.8 | 70.4 / 74.1 / 85.2 | 4.8 |
| held-out, grep off | 30.6 / 30.6 / 30.6 / 30.6 | 63.0 / 70.4 / 85.2 | 5.7 |

The grep channel does not clearly help quality, and it is the only part that scans the repo. It is still on by default in the CLI. Stage 1b should decide with more labelled data.

### 2.7 Pass marks, plan 3.1

| pass mark | result | verdict |
|---|---|---|
| range recall @8k >= 0.55 (code only) | dev 0.333, held-out 0.278 | **FAIL** |
| file recall@10 >= 0.70 and >= 10 points above grep (code only) | dev 0.913 vs grep 0.522 (+39.1). Held-out 0.741 vs grep 0.667 (+7.4). All-query held-out is 0.733 vs 0.633 (+10.0, on the line) | **PASS on dev. Held-out: level passes, gap fails (code only)** |
| precision @8k >= 0.25 | dev 0.106, held-out 0.048 | **FAIL** |
| not-found queries flagged >= 80 percent | 24 of 24. False flags on positives: 2 of 27 dev, 0 of 30 held-out | **PASS, on easy negatives only** |
| code-only range recall under 0.40 means the "mostly deterministic" claim must change | 0.333 / 0.278 | **TRIGGERED** |

Against the old KStack index: range recall at 8k, dev code-only 33.3 vs 21.1 percent (better). Held-out code-only 27.8 vs 27.8 percent (no better). File recall@10: dev 91.3 vs 56.5, held-out 74.1 vs 63.0 (better). Precision is better but far below 25 percent in all cases.

### 2.8 Why range recall is low

- Every required range of the 23 code-only dev queries is covered by some chunk (57 of 57), so the chunker is not the limit.
- The limit is ranking. If the pack took the top 60 chunks whole, only 28 of those 57 required ranges (49 percent) would be inside (measured part-way through tuning, so the final setting may be a little better). The first range of a query is usually found. The second and third ranges of concept, call-path and cross-file queries are not.
- Precision is low because a pack holds up to 10 chunks of up to 80 lines, and the labelled ranges are 3 to 60 lines. At this chunk size precision and recall pull against each other.
- The biggest single gain was a score penalty on prose files (md, txt, yaml) unless the question asks "why / which rule". File recall@10 (dev, code only) went from 73.9 to 91.3 percent. These repos have large spec documents that repeat the code in prose.

## 3. Test 3.2: build, memory, disk

Pins are `git rev-parse HEAD` of depth-1 clones made on 2026-12-24. "Indexed lines" counts lines in files the index accepts (code and docs by extension, under 400 KB, no vendor or build dirs). "Tracked lines" is `wc -l` over all tracked files, for comparison. Peak memory is `process.resourceUsage().maxRSS` of a fresh process per run (`/usr/bin/time` is not installed here). Five runs for the three small repos and **three** for django and vscode.

| repo @ commit | tracked lines (wc -l) | indexed lines | files | chunks | runs | wall median s (min-max) | CPU s | peak RSS MB | index MB | lines/s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| express @ 43fca52 | 27,332 | 27,129 | 177 | 2,147 | 5 | 0.080 (0.072-0.096) | 0.12 | 83 | 0.6 | 340,911 |
| mizan @ f30f0f3 | 69,175 | 68,529 | 418 | 3,620 | 5 | 0.315 (0.302-0.341) | 0.37 | 118 | 2.7 | 217,605 |
| caddy @ 5d7ae8c | 172,309 | 152,487 | 510 | 5,900 | 5 | 0.384 (0.335-0.438) | 0.45 | 101 | 2.5 | 397,214 |
| django @ bb4be85 | 1,153,196 | 725,161 | 4,247 | 51,477 | 3 | 2.221 (2.153-2.352) | 2.37 | 162 | 16.4 | 326,500 |
| vscode @ 37fc5ba | 7,714,136 | 6,127,575 | 19,376 | 313,862 | 3 | 20.498 (19.444-20.598) | 20.80 | 530 | 116.3 | 298,941 |


Log-log slope of build time against indexed lines over the five repos: **0.997** (pass band 0.9 to 1.15). Django has 1.15M tracked lines, not the 500k the plan guessed. vscode has 7.7M. kubernetes and linux were not tried.

| pass mark | result | verdict |
|---|---|---|
| 1M-line repo builds in under 10 min with under 4 GB, on the 4-core 16 GB VM | vscode (6.1M indexed lines): 20.5 s and 530 MB. django (0.7M indexed, 1.15M tracked): 2.2 s and 162 MB. On this sandbox | **PASS on the sandbox. Not measured on the VM** |
| build-time slope 0.9 to 1.15 | 0.997 | **PASS** |

The index is about 19 bytes per indexed line (116 MB for 6.1M lines).

## 4. Test 3.3: incremental update

"Scan" = list files with git, `stat` every file, hash those whose size or mtime moved. "Work" = chunk, tokenise and write the changed files. Each cell is `scan ms / work ms (files touched)`, median of three repetitions on a fresh copy of the repo. Express and mizan have fewer eligible files than 100, so "100 changed" touched 50 and 75 there.

| case | express | mizan | caddy | django | vscode |
|---|---:|---:|---:|---:|---:|
| 1 changed file | 5.3 / 0.6 (1) | 7.1 / 1.0 (1) | 9.0 / 0.9 (1) | 61.5 / 3.7 (1) | 208.3 / 0.8 (1) |
| 10 changed files | 4.9 / 6.4 (10) | 6.9 / 8.7 (10) | 9.1 / 7.5 (10) | 59.2 / 94.7 (10) | 202.1 / 8.5 (10) |
| 100 changed files | 6.1 / 17.2 (50) | 9.1 / 57.4 (75) | 12.3 / 139.6 (100) | 65.8 / 75.1 (100) | 215.5 / 445.1 (100) |
| 1000 changed files (branch-switch size) | not run | not run | not run | not run | 240.4 / 1949.0 (998) |
| 1 widely imported file | 5.5 / 0.7 (1) | 7.6 / 2.2 (1) | 8.6 / 4.2 (1) | 63.4 / 3.0 (1) | 197.4 / 4.0 (1) |
| 1 deleted file | 5.5 / 0.4 (1) | 6.4 / 0.5 (1) | 8.4 / 0.7 (1) | 58.3 / 0.4 (1) | 192.2 / 0.9 (1) |
| 1 renamed file | 5.2 / 0.4 (1) | 7.0 / 0.9 (1) | 8.0 / 0.8 (1) | 55.6 / 0.4 (1) | 203.1 / 1.9 (1) |


**Fixed-size control.** The one-file rows change a different file in each repo, so the byte counts differ. This control changes the **same 50 KB file** in every repo, 21 repetitions each (`bench/control33.ts`):

| repo | chunks | files | work ms median (p90) | scan ms median |
|---|---:|---:|---:|---:|
| express | 2,548 | 178 | 7.6 (9.5) | 5.4 |
| mizan | 4,021 | 419 | 7.5 (9.5) | 6.6 |
| caddy | 6,301 | 511 | 8.0 (10.1) | 8.2 |
| django | 51,878 | 4,248 | 7.5 (10.7) | 59.9 |
| vscode | 314,263 | 19,377 | 7.9 (11.8) | 196.0 |


Work for the same file differs by 1.03 times between a repo with 2.5k chunks and one with 314k chunks. Scan grows with the file count (5 ms to 196 ms for 178 to 19,377 files), as designed.

Noise: single-file rows move by a few milliseconds, and some rows show spikes (django "10 changed files" work was 94.7 ms here and 14 ms in an earlier run). The likely cause is FTS5 segment merges or a WAL checkpoint landing in the timed window. That is why the control uses 21 repetitions.

| pass mark | result | verdict |
|---|---|---|
| work for 1 changed file differs under 2x between the smallest and largest repo | 1.03x (same 50 KB file, 7.6 vs 7.9 ms median) | **PASS** |
| total update after 1 changed file under 1 s at 1M lines | django 65 ms, vscode 209 ms (scan 208 ms) | **PASS** |
| widely imported file updates only its own edges, under 2 s | 201 ms on vscode | **PASS but weak.** There is no map yet, so "its own map edges" do not exist. This only shows that one file's rows are rewritten. Re-test in Stage 1b with map v0 |

Other notes: delete and rename are cheap (under 2 ms of work). A rename is handled as delete plus re-insert (counted as "renamed" when the content hash matches a vanished file), because the path is part of the indexed text. A 1,000-file change (branch-switch size) took 2.2 s on vscode (0.24 s scan, 1.95 s work). It was **not run on django** (my picker needed 3,000 code files). The plan sets no pass mark for it.

## 5. Test 3.4: query latency

200 generated queries per repo, not labelled: 100 symbol names drawn from the index and 100 phrases of 4 to 6 words cut from comments and docstrings of the repo itself (seeded; `bench/latency34.ts`). They are probably easier than real questions, because their words come from the repo. The index is warm in one process, after 20 warm-up queries. The labelled queries were not added because they exist only for osa and hms.

"search only" is the BM25 + symbol + within-file + concept channels. "pack, no grep" adds the live-line read, hashes and guard. "pack + git grep" adds the literal-text channel.

| repo | chunks | indexed lines | search only: p50 / p95 / p99 ms | pack, no grep: p50 / p95 / p99 | pack + git grep: p50 / p95 / p99 |
|---|---:|---:|---:|---:|---:|
| express | 2,147 | 27,129 | 2.4 / 4.7 / 9.9 | 2.9 / 5.0 / 6.2 | 16.3 / 23.8 / 32.7 |
| mizan | 3,620 | 68,529 | 5.2 / 10.6 / 15.5 | 7.8 / 15.4 / 18.5 | 41.1 / 73.3 / 96.8 |
| caddy | 5,900 | 152,487 | 6.2 / 13.2 / 16.5 | 7.9 / 15.3 / 17.9 | 46.2 / 83.4 / 98.8 |
| django | 51,477 | 725,161 | 10.9 / 27.6 / 50.6 | 11.0 / 22.5 / 39.0 | 170.3 / 286.9 / 441.6 |
| vscode | 313,862 | 6,127,575 | 20.2 / 166.3 / 203.0 | 21.1 / 183.5 / 233.4 | 1114.3 / 18190.0 / 20303.2 |


Log-log slope of p50 against chunk count: search only **0.37**, pack without grep **0.31**, pack with grep **0.77**.

| pass mark | result | verdict |
|---|---|---|
| p50 under 50 ms at 100k lines | caddy (152k lines): 6.2 ms search, 7.9 ms pack, 46.2 ms with grep | **PASS** (with grep, barely) |
| p50 under 200 ms at 1M lines | django (0.7M indexed): 11 ms, 170 ms with grep. vscode (6.1M): 21 ms, **1,114 ms with grep** | **PASS without grep. With grep: pass at django, FAIL at vscode** |
| p50 slope vs chunk count <= 0.5 | 0.37 and 0.31 without grep, **0.77 with grep** | **PASS without grep, FAIL with grep** (it is a literal scan by design) |

Tails: on vscode the p95 is 166 to 184 ms without grep, because queries made only of very common words fall back to reading the two rarest posting lists in full. With grep, vscode p95 is 18 s: `git grep` over 7.7M lines with a common word runs into my 20 s timeout. The old KStack lexical index was not run on these repos. On KStack's own small snapshots its median was 97 ms per query and plain `git grep` 463 ms.

## 6. Test 3.5: stale pointers

Run on a copy of mizan (`bench/stale35.ts`). 100 queries (50 symbol names, 50 comment phrases), 100 packs, 817 evidence pointers. Then, on separate files: 25 files edited inside a cited range, 25 got three lines inserted at the top, 10 deleted, 10 renamed. Then every pointer was fetched again. Ground truth comes from the old text and the new files on disk, without using the index.

| measure | result |
|---|---|
| pointers whose text changed or vanished | 68 |
| of those flagged STALE with no text served | 68 (100 percent) |
| stale text served | 0 |
| pointers whose text did not change | 749 (of which 190 moved to other lines or another path) |
| false STALE (flagged though the text was unchanged) | 0 (0.0 percent) |
| moved pointers re-located and served with the right text | 190 of 190 |
| what a file-level hash would have flagged falsely | 296 (39.5 percent) |

| pass mark | verdict |
|---|---|
| 100 percent of changed-text pointers flagged, zero stale text served | **PASS** |
| false-stale rate under 30 percent (else add range hashes) | 0 percent with range hashes. A file hash alone would have been 39.5 percent |

Notes. (a) For 14 pointers the deleted file's exact content still existed at another path (a duplicate doc), so fetch served it as MOVED. The text is byte-identical to what was cited, checked by range hash, so I count it as a relocation, not stale text. (b) A pointer whose text moved to a **different file that also changed** is not found (that would need a repo scan). It comes back STALE, which is safe. (c) One repo, one run, simple edits.

## 7. What could not be run, and why

- **Hostel queries (13 of 40 dev queries):** `hostel-c` is not readable from this session. The dev set is 27 queries.
- **Not-found queries are my own** and easy. No hard negatives.
- **Azure VM numbers:** not run. All timings are from the sandbox.
- **kubernetes and linux:** not tried. vscode was the only 1M+ repo.
- **Five runs per build:** django and vscode got three.
- **1,000-file update on django:** not run (see section 4).
- **Widely imported file with map edges:** needs map v0 (Stage 1b).
- **Test 3.6 (prompt-cache order):** not part of Stage 1a. The pack is deterministic (same query and index give the same bytes; a unit test covers it) and ordered by path then line.
- **Old KStack lexical index on the big repos:** not run. The plan already shows it is linear.

## 8. What Stage 1b should do

1. **Fix retrieval quality before any paid run.** Range recall is about 0.3 against a 0.55 mark, and the plan says to fix the builder or change the claim. Ideas that cost no model calls, in rough order:
   - Return tight ranges, not whole chunks: score lines or small windows around term matches inside the winning chunks, so a pack holds more, tighter ranges. This helps precision and recall together.
   - The second and third ranges are the main loss. Add a call-site channel (grep for the symbol name in non-test code, one chunk per caller) for "what calls X" queries, and follow imports from the top file.
   - Expand a query with identifiers found in the top hit (pseudo-relevance feedback). Still deterministic.
   - Add hard negatives and about 40 labelled queries on express, mizan, caddy and django (the Phase 2 labels), so tuning does not rest on 27 queries.
   - Decide on the grep channel (section 2.6).
2. **Map v0 for arm C** (definitions, imports, headings and links per file, under 3k tokens for a medium repo). Then re-run the "widely imported file" case from 3.3 with real edges.
3. **Prompt-cache order test 3.6**, using `renderPack` (already deterministic and path-ordered).
4. **1M+ repos on the VM:** vscode and kubernetes. Re-time with 5 runs and add `/usr/bin/time -v` memory. Look at the vscode p95 tail (common-word queries) and put a hard timeout or a cache on the grep channel.
5. **Pointer re-location across files** (moved and edited), if the arms show agents asking for it.
