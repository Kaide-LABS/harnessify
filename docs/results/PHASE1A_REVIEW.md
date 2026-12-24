# Independent review of Stage 1a

Reviewed commit: `d90146ec611d53664ac7229f6496dda7d38655ca` (`feat/index-v2`), against `docs/TEST_PLAN.md` section 3 at `aacaf51` (`plan/fair-test`). Scripts: `review/stage1a/` (see its README). Nothing under `src/` was changed and no model was called. Each finding is marked CONFIRMED (I reproduced it) or SUSPECTED.

## (a) Summary

- **The range-recall and precision numbers are true.** All three labelled snapshots could be fetched by commit from GitHub. All six quality tables reproduce character for character. A separate scorer, written from the plan's text, gives the same recall counts and the same precision to within 0.1 point.
- **The quality failure is real, but a large part of it has two simple causes that the report missed.**
  1. **The chunker cuts JavaScript/TypeScript functions apart at every `if (...) {` and `for (...) {`.** It takes those lines for method definitions. In the labelled TypeScript snapshots 33 to 36 percent of all "symbols" are named `if`, `for`, `switch` or `while`. Asking for a function by its exact name can return only its first lines. The report says the chunker is not the limit. That is wrong.
  2. **Packs stop at 10 ranges, far below the budget.** The median 8k pack holds about 3,000 tokens. Every labelled query gives the same pack at 8k and at 16k, which is why recall is identical.
- With both changed in a throw-away copy, recall at 8k goes from 33.3 to **50.9** percent (dev, code only) and from 27.8 to **47.2** (held-out, code only). That is still under 55, so ranking work remains.
- **The precision mark conflicts with filling the budget.** Even perfect retrieval that fills 8k tokens would score at most 14.6 percent (dev) or 7.7 percent (held-out), because the labels are small. The 25 percent mark needs packs that stop early.
- **One claimed pass is not a pass.** Held-out file recall@10 counts 10 *files* drawn from up to 60 hits. The plan says 10 *hits*. Counted that way it is 66.7 percent, equal to grep, so both the level and the gap fail.
- **Speed, update cost and crash safety hold up.** Incremental updates gave the same index contents as a clean rebuild in 48 of 48 random rounds, and `kill -9` lost nothing.
- **Real bugs exist outside scoring:** reading files outside the repo, "database is locked" failures, stale rows when a file turns binary, and a changed function reported as only "moved".

## (b) Reported against reproduced

### Quality (plan 3.1). Order: recall at 2k / 4k / 8k / 16k

| table | reported | mine (own scorer) | reproduces |
|---|---|---|---|
| dev all, hfy recall | 28.1 / 32.8 / 35.9 / 35.9 | 28.1 / 32.8 / 35.9 / 35.9 (23 of 64 at 8k) | yes |
| dev code only, hfy recall | 28.1 / 29.8 / 33.3 / 33.3 | 28.1 / 29.8 / 33.3 / 33.3 (19 of 57) | yes |
| held-out all, hfy recall | 30.8 at all budgets | 30.8 at all budgets (12 of 39) | yes |
| held-out code only, hfy recall | 27.8 at all budgets | 27.8 at all budgets (10 of 36) | yes |
| grep channel off, dev / held-out code only @8k | 35.1 / 30.6 | 35.1 / 30.6 | yes |
| precision @8k, hfy: dev all, dev code, held-out all, held-out code | 10.3, 10.6, 5.5, 4.8 | 10.3, 10.6, 5.6, 4.8 | yes (rounding) |
| plain grep recall @8k: dev all, dev code, held-out all, held-out code | 7.8, 5.3, 15.4, 13.9 | same | yes |
| old lexical recall @8k: same four | 26.6, 21.1, 33.3, 27.8 | same | yes |
| file recall@10, hfy, dev code only | 91.3 | 91.3 by files, **87.0 by hits** | yes as computed; not what the plan defines |
| file recall@10, hfy, held-out code only | 74.1 (grep 66.7) | 74.1 by files, **66.7 by hits** (grep 66.7 both ways) | yes as computed; **the pass does not stand** |
| negatives flagged / false flags | 24 of 24 / 2 of 27 dev, 0 of 30 held-out | same | yes, but see finding 10 |
| "top 60 chunks whole hold 28 of 57" | 28 (measured mid-tuning) | 32 of 57 at the final setting | close; the report warned of this |
| "57 of 57 dev ranges are covered by some chunk" | 57 | 57 only when all chunks of a file are combined. **50 of 57** have one chunk holding at least half | misleading |

### Speed, update, stale pointers (express `43fca52`, mizan `f30f0f3`, django `bb4be85`, the same commits)

| measure | reported | mine | reproduces |
|---|---|---|---|
| build seconds, median | 0.080 / 0.315 / 2.22 | 0.089 / 0.397 / 2.31 (3 runs) | yes |
| peak memory MB | 83 / 118 / 162 | 84 / 117 / 162 | yes |
| files and chunks | 177, 2,147 / 418, 3,620 / 4,247, 51,477 | identical | yes |
| build slope | 0.997 over 5 repos | 0.944 over 3 repos | yes, inside the band |
| same 50 KB file changed, work ms | 7.6 / 7.5 / 7.5 | 8.7 / 7.3 / 7.8 | yes, 1.2x spread, mark is 2x |
| django, one changed file, total | 65 ms | 76 ms | yes |
| pack p50 ms, no grep | 2.9 / 7.8 / 11.0 | 3.1 / 10.5 / 8.9 | yes |
| pack p50 ms, with grep | 16.3 / 41.1 / 170.3 | 16.0 / 39.2 / 166.7 | yes |
| slope of p50: search, pack, pack with grep | 0.37 / 0.31 / 0.77 (5 repos) | 0.30 / 0.20 / 0.68 (3 repos) | same conclusion |
| changed pointers flagged | 68 of 68 | 68 of 68 | yes |
| moved pointers served / false stale | 190 of 190 / 0 of 749 | same | yes |
| unit tests | 10 pass | 10 pass; the CI run on this commit is also green | yes |

## (c) Findings, most serious first

**1. BLOCKER. CONFIRMED. The chunker treats control flow as symbols and cuts functions apart.** `src/chunker.ts:38`. The JS "method" pattern accepts any indented `word(...) {`, so `if (x) {` starts a new symbol called `if`.
- Reproduce: `node --no-warnings review/stage1a/chunk_keywords.ts <dir>`. The demo function gives `outer@1-2  if@3-5  for@6-10`. Share of named chunks called `if`/`for`/`switch`/`while`: 653 of 1,835 (osa), 831 of 2,551 (osa-clean).
- Effect: for the dev query `parseCodexAuthResult` (label `src/verify/preflight.ts:222-261`) the pack shows lines 222-237, which stop before the first decision in the function. Only 3 of 5 exact-name ranges are found on each set. With the keywords excluded it is 5 of 5 on both.
- It also fills the symbol table with junk. The pattern came from KStack, so the old lexical baseline has the same fault. Python and Go use other patterns and are not affected.

**2. IMPORTANT. CONFIRMED. Packs ignore most of the budget.** `src/pack.ts:24` (`maxRanges: 10`) and `:101`.
- Every one of the 57 labelled queries stopped at the cap of 10. The budget, the 0.2 score cutoff and the 80-line trim stopped none of them at 8k.
- Median tokens used at 8k is 3,000 and the maximum is 6,714. At 16k the numbers are the same.
- Filling the budget in rank order with the shipped ranking gives 49.1 percent (dev, code only) and 38.9 (held-out, code only). Precision falls to 7.3 and 2.6.

**3. IMPORTANT. CONFIRMED. `fetch` and the index read files outside the repo.** `src/fetch.ts:67` joins the path without a check, so `fetch ../outside.txt:1-1` returns that file. `src/index.ts:137` follows symlinks, so a link to an outside file is indexed and packed. An untrusted repo or a misled agent can pull local files into a prompt. Reproduce: `edges.ts`, cases 3 and 4.

**4. IMPORTANT. CONFIRMED. A second process fails at once while an update is being written.** `src/index.ts:76` sets no busy timeout, and `pack` always writes. Six of six `pack` calls made during a 928-file update on django died with `database is locked`. Eight short processes started together did not collide, so it needs a long write. Parallel agents after a branch switch will hit it. Reproduce: the last part of `crash.sh`.

**5. IMPORTANT. CONFIRMED. A changed function can be reported as "text unchanged, moved".** `src/fetch.ts:94`. If the cited text also exists elsewhere in the file, editing the cited copy gives `MOVED` and points at the other copy. The plan requires STALE for changed text. `bench/stale35.ts:64` cannot see this, because its ground truth also accepts the text anywhere in the file. Reproduce: `edges.ts`, case 8 (`E1 was 4-6: MOVED 11-13`).

**6. IMPORTANT. CONFIRMED. A file that turns binary keeps its old rows for ever.** `src/index.ts:142,150`. The path is marked as seen, then skipped, so nothing deletes the old rows. Re-saving a source file as UTF-16 does the same, since it contains zero bytes. A clean rebuild would not have the rows. Reproduce: `edges.ts`, case 1.

**7. IMPORTANT. CONFIRMED. Common query words are thrown away, including the subject of the question.** `src/search.ts:113`. A word in more than 30 percent of chunks, or in 3,000 chunks, is dropped from text search. On small repos that hits the main nouns.
- "where is screen() invoked from, outside tests?" searches only for `invok` and `outside`. "which code runs run_backtest?" searches only for `run`.
- 59 percent of hms symbol names lose at least one word, and so do 81 percent on django (`dropped_terms.ts`).
- Removing the 30 percent rule on top of finding 1 moves dev code-only recall from 40.4 to 45.6. Held-out stays at 36.1.
- The 3,000 cap is what keeps the latency slope low. Its cost in quality on large repos has not been measured, because no labelled repo is that big.

**8. IMPORTANT. CONFIRMED. File recall@k is not the plan's measure and favours hfy.** `bench/eval31.ts:108,136`. It takes k distinct files out of 60 hits for hfy, but the baselines are given only 20 hits (`bench/baselines-kstack.ts:18,21`). By hits, held-out code-only recall@10 is 66.7 for both hfy and grep.

**9. IMPORTANT. CONFIRMED. The 20-hit cap also holds the baselines back in the range table.** With 100 hits the old lexical index fills the budget and reaches 28.1 (dev, code only) and **33.3** (held-out, code only) at 8k. On held-out that beats hfy's 27.8, where the report says "no better". Grep does not change at 8k. Reproduce: `baselines_k.ts` with 100, then `score.py`.

**10. IMPORTANT. CONFIRMED. "No strong match" only detects missing words.** I wrote 16 questions about absent features. In 11 of them every word occurs somewhere in the repo, and **none of those 11 was flagged** (for example "where is the order sent to the broker"). A few of mine are arguable, because the hms repo states some of these things as forbidden. The report was open that its negatives are easy, so the 80 percent mark should count as untested.

**11. IMPORTANT. CONFIRMED. Text after line 40 of a file's opening section is never indexed.** `src/chunker.ts:115`. The chunk claims all lines but indexes only the first 40. A constant on line 60 above the first function cannot be found and is listed as "not found". Affected: 510 lines in osa, 314 in hms, 670 in osa-clean, 4,948 in django (`preamble_loss.ts`).

**12. IMPORTANT. CONFIRMED. `fetch E1` answers for the newest pack, whoever made it.** `src/fetch.ts:76`. After a second pack, `E1` returns the other pack's text with status OK. Two agents sharing an index can be given each other's evidence. `--pack N` avoids it, but the rendered pack text does not print its pack number.

**13. MINOR. CONFIRMED. The budget undercounts what the model receives.** `src/pack.ts:58,111`. Line-number gutters and the pack header are not counted. At 2k, 51 of 57 rendered packs exceed the budget even at 4 characters per token, with a median of 2,210. A real tokenizer (OpenAI o200k family, not Claude's) counts a median 1.23 times `usedTokens`, at most 1.52.

**14. MINOR. CONFIRMED. The grep channel reads only the first 4,000 matching rows, in path order.** `src/search.ts:272`. A three-word search on django has 33,701 rows, and row 4,000 is still in `django/contrib/contenttypes/`. The channel also returns nothing if git has `color.ui=always`, and it misses paths with non-ASCII letters (`:258,270`; `edges.ts`, cases 15 and 16).

**15. MINOR. CONFIRMED. Tie order depends on history.** `src/search.ts:125` breaks equal scores by row id. After incremental edits the hit order differed from a clean build in 66 of 480 queries, the hit set in 12, and the pack text in 8. Scores never differed. Add path and line as the tie-break.

**16. MINOR. CONFIRMED. Smaller faults** (all in `edges.ts` unless noted):
- An edit with the same size and a restored mtime is missed (`src/index.ts:144`). 200 quick same-size rewrites without that trick were all caught.
- One unreadable file aborts the whole update (`src/index.ts:148`).
- Text beyond 24,000 characters in a chunk is not indexed (`:62`). A match on one 300 KB line gives an empty pack.
- A repo folder ignored by a parent git repo indexes 0 files with no warning.
- `.hfy/` shows up in `git status`.
- `--no-update` swallows the next argument, and `--budget abc` is accepted as NaN (`src/cli.ts:15`).
- Copy plus delete reports `removed: -1` (`src/index.ts:213`).
- Non-UTF-8 bytes are served as `�`, so those lines are not exact.
- Searches in Chinese find nothing, and `größe` is lost from a query.
- The stemmer gives different stems for one word: `hash`/`hashes` → `hash`/`hashe`, `parse`/`parsed` → `parse`/`pars`, `store`/`stored` → `store`/`stor`.

### Checked and correct

- The half-the-lines rule, the 10-line precision margin, path matching and overlap handling in `bench/eval31.ts`. Merged ranges do not count tokens twice.
- hfy's budget is never exceeded by its own count.
- Incremental update: 48 rounds of 12 random edits, deletes, renames, copies, truncations and CRLF conversions on two repos. Files, chunks, symbols and BM25 scores matched a clean rebuild every time.
- Crash safety: `kill -9` at three points in a build and three in an update of django. Integrity checks passed, and the result equalled a clean build after the next run. Power loss was not tested, and `synchronous=OFF` gives no promise there.
- Injection: 26 hostile queries, with and without grep, never threw. Arguments go to git without a shell, and each pattern follows `-e`.
- Empty repos, CRLF files, and a renamed file with a new file at the old path all behave safely.

### Tests: important behaviour not covered

The 10 unit tests do not cover:
- nested control flow in any function, which is why finding 1 was missed; Python, Go or any language other than TypeScript and Markdown;
- incremental update against a clean rebuild; crash recovery; two processes at once;
- files turning binary, symlinks, paths outside the repo, CRLF, encodings, long lines, empty repos;
- duplicate text when relocating a pointer, and `E1` across two packs;
- the grep channel, special characters in queries, and the CLI;
- budget filling, and the scorer in `bench/eval31.ts`.

## (d) Miss diagnosis

Shipped configuration, 8k budget, code-only queries. Each miss is counted once. `diagnose.py` replays the pack loop.

| cause | dev | held-out | total |
|---|---:|---:|---:|
| ranked below 40, so the pack builder never sees it | 14 | 7 | 21 |
| in the top 40 but cut by the 10-range cap | 8 | 7 | 15 |
| not in the fused list even at 1,000 hits per channel | 9 | 6 | 15 |
| wrong chunk: no single chunk holds half the range | 7 | 6 | 13 |
| cut by token budget, score cutoff or 80-line trim | 0 | 0 | 0 |
| **missed** | **38 of 57** | **26 of 36** | **64 of 93** |

- In 29 of the 64 misses the right file is in the pack but the wrong lines are. In 35 the file is absent.
- Only 9 of the 64 had any required line in the pack, so these are real misses and not near misses.
- By question type (dev, held-out): cross-file 12 and 9, concept 11 and 7, paraphrase 7 and 8, call-path 6 and 0, exact-name 2 and 2.
- Most "wrong chunk" cases come from finding 1. With the keyword fix that row falls from 13 to 2.
- About half of the "not in the list" cases come from finding 7. With the 30 percent rule off as well, that row falls to 8.

**Effect of removing causes**, measured on copies, one try each, no values searched (`counterfactual.sh`). Range recall @8k / precision @8k, code only, grep on:

| change | dev | held-out |
|---|---|---|
| shipped | 33.3 / 10.6 | 27.8 / 4.8 |
| control keywords excluded from the chunker | 40.4 / 11.9 | 36.1 / 4.7 |
| that, plus no 10-range cap and no score cutoff | 50.9 / 6.9 | 47.2 / 3.3 |
| keywords, plus no 30 percent rule | 45.6 / 12.1 | 36.1 / 4.8 |
| all three | 54.4 / 7.4 | 47.2 / 3.3 |

**Labels.** I read the code behind 18 missed ranges. All point at the right code and all are real misses. Every file with a recorded hash in the osa and hms snapshots matches it (78 of 78). Three weaknesses:
- Some labels are a single line, which rewards luck.
- One dev label (`hms-05`, `mizan/core/caveats.py:14-21`) is a comment about a limitation, not the mechanism asked about.
- The held-out snapshot contains KStack's own `evals/code-search/` files, full of question text. They take 10 percent of held-out pack tokens. This affects all engines and lowers precision.

Dev misses worth reading first: `osa-01`, `osa-03` (split function), `osa-10`, `hms-08`, `hms-09` (call sites, dropped words), `hms-03`, `hms-05` (question and code share few words).

**Held-out caution.** I ran these variants on the held-out set to measure causes. Do not pick settings from those columns, and do not run `diagnose.py -v` on that set while tuning.

## (e) What the next job should fix, in order

1. **Exclude control keywords in `src/chunker.ts:38`** and test it with nested `if`/`for`. Prefer keeping a whole function as one unit up to the 80-line limit. Re-tune afterwards, since the present weights were tuned on broken chunks.
2. **Settle the target before tuning the cutoff.** Recall of 55 percent and precision of 25 percent at 8k cannot both be met by packs that fill 8k. Either report precision at the size actually used, or lower the mark. The owner should decide this in writing before the next run.
3. **Replace the fixed 10-range cap** with a rule based on tokens and score.
4. **Stop dropping common words** on small repos. BM25 already gives them little weight. Always keep words from an identifier in the question.
5. **Add a call-site channel and trim ranges.** Call-path and cross-file questions need the callers. Tight ranges are the only route to better precision.
6. **Fix the scorer's file recall@k and give all engines the same number of hits.** Add hard negatives where all words exist.
7. **Fix the correctness bugs before anyone else uses the tool:** findings 3, 4, 5, 6, 11 and 12. Each looks like a small change.
8. Index the whole opening section, repair the stemmer, count gutters in the budget, and make ties deterministic.

Expect ranking to stay the hard part. Even with the first three causes removed, 26 of 57 dev ranges are still missed at 8k.

## (f) What could not be checked, and why

- **Hostel (13 dev queries):** the `hostel-c` repo is not in the repos given to this review.
- **vscode and caddy:** not run, to keep the time short. So the 6.1M-line build, the 21 ms and 1,114 ms medians, the 18 s tail and the five-repo slopes are the author's word only. My slopes use three repos.
- **The owner's Azure VM:** everything here ran in a 4-core cloud sandbox.
- **Claude's token counts:** no tokenizer for it is available offline. I used an OpenAI one as a rough guide.
- **Power loss, Windows, and case-insensitive file systems:** not tested.
- **How the author tuned:** the roughly 80 settings and the order of events cannot be verified from the repo.

## (g) Verdict

The scorer computes range recall and precision correctly, and those numbers can be relied on. File recall@k cannot, until finding 8 is fixed. The storage and update design is sound and does not need a redesign. The merge verdict is NO because of finding 1 and the confirmed bugs 3 to 6. Fix those, add tests for them, and it is a good base.

SCORING TRUSTWORTHY: YES
MERGE VERDICT: NO
