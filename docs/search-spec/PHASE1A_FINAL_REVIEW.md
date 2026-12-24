# Phase 1a: final review and sealed grading

Code under test: `61b9186` on `feat/index-v2-quality`. Marks: `docs/TEST_PLAN.md` section 3. Scripts and raw results: `review/quality/`. No file in `src/` was changed and no script called a model. Hidden questions are named by id only.

## Summary

- **The tool does not pass.** On 24 hidden questions it found 39.6 percent of the required code (mark: 55). Only 17.7 percent of what it returned was relevant (mark: 25). It flagged 7 of 12 questions about absent features (mark: 80 percent). It passes only on finding the right file: 87.5 percent, against 50.0 for grep.
- **It is much better than what came before.** It finds nearly twice as much as the Stage 1a code, twice as much as the old lexical index and over seven times as much as plain grep, with fewer tokens than any of them.
- **It is two tools in one.** With a code name in the question it found 21 of 24 ranges. In plain words it found 17 of 72. The builder's explanation holds: missed code shares few words with the question.
- **"No strong match" carries no information.** It fired on 18 of 24 real questions and on 7 of 12 absent ones, so it is more likely to appear when the answer exists. Do not show it to users as evidence of absence.
- **The bug fixes are real.** All 22 regression tests fail on the old code and pass on the new. In 48 rounds of random edits the index always matched a clean rebuild, and no evidence id ever served wrong text.
- **There are new faults on the question side, none of them a blocker.** The worst: some plain questions are taken for "what calls X?" and get a short, wrong answer marked "match: ok". That happened on 9 of 20 questions I wrote, and one rule causes most of it.
- **The builder's report is honest.** Every table I sampled reproduces exactly.
- **I would merge it as a base**, and fix findings 1 to 5 before any agent relies on it.

## 1. Sealed grading

The file matched its sha256, the four checkouts were at the pinned commits, and the validator passed. I ran the scorer once with default settings. The numbers below are that run.

### Pass marks

| measure | mark | result | 95% interval | verdict |
|---|---:|---:|---:|---|
| range recall at 8k | 55 | **39.6** (38 of 96) | 25.6 to 55.8 | **FAIL** |
| precision at 8k | 25 | **17.7** | 11.2 to 25.8 | **FAIL** |
| file recall@10, by hits | 70 | **87.5** | 75.0 to 100 | PASS |
| file recall@10, points above grep | 10 | **+37.5** | 16.7 to 58.3 | PASS |
| not-found questions flagged | 80 | **58.3** (7 of 12) | not computed | **FAIL** |

The intervals resample whole questions 10,000 times. Recall is also just under the plan's 40 percent line, so by the plan's own rule "retrieval is done mostly by deterministic code" is not true of this build.

### Against the baselines

| | recall @2k | @4k | @8k | @16k | precision @8k | file@10 | tokens used, median (mean) | real questions flagged | absent flagged |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **this version** | 35.4 | 39.6 | **39.6** | 39.6 | **17.7** | **87.5** | 1,944 (1,846) | 18 of 24 | 7 of 12 |
| Stage 1a, grep channel on (its command line default) | 13.5 | 17.7 | 20.8 | 21.9 | 7.3 | 66.7 | 2,560 (3,133) | 5 of 24 | 3 of 12 |
| Stage 1a, grep channel off (what the scorer runs by default) | 17.7 | 22.9 | 24.0 | 25.0 | 9.1 | 66.7 | 2,462 (2,838) | 6 of 24 | 5 of 12 |
| plain grep | 4.2 | 4.2 | 5.2 | 5.2 | 0.8 | 50.0 | 6,055 (6,019) | - | - |
| old lexical index | 6.3 | 14.6 | 18.8 | 20.8 | 3.2 | 33.3 | 5,999 (5,902) | - | - |

### Where it works and where it does not

Recall and precision at 8k.

| | questions | ranges | recall | precision | file@10 | mean tokens | flagged |
|---|---:|---:|---:|---:|---:|---:|---:|
| **by repository** | | | | | | | |
| express | 6 | 18 | 38.9 | 9.6 | 100 | 1,809 | 5 |
| mizan | 6 | 25 | 40.0 | 22.6 | 100 | 2,033 | 5 |
| caddy | 6 | 21 | 52.4 | 26.9 | 100 | 1,552 | 3 |
| django | 6 | 32 | 31.2 | 13.0 | 50 | 1,990 | 5 |
| **by the label's kind** | | | | | | | |
| exact-name | 2 | 2 | 100 | 40.8 | 100 | 944 | 0 |
| callers | 5 | 20 | 90.0 | 52.0 | 100 | 909 | 1 |
| call-path | 5 | 24 | 41.7 | 27.9 | 100 | 2,094 | 5 |
| how-it-works | 5 | 16 | 25.0 | 8.6 | 80 | 2,111 | 5 |
| cross-file | 5 | 25 | 12.0 | 5.4 | 80 | 2,390 | 5 |
| config-default | 2 | 9 | 11.1 | 4.9 | 50 | 2,449 | 2 |
| **by how the tool treated it** | | | | | | | |
| callers | 3 | 12 | 100 | 100 | 100 | 370 | 0 |
| name | 1 | 1 | 100 | 100 | 100 | 523 | 0 |
| behaviour | 20 | 83 | 30.1 | 14.6 | 85 | 2,134 | 18 |

Absent questions flagged: express 2 of 3, mizan 1 of 3, caddy 1 of 3, django 3 of 3. Not flagged: ex-h08, mz-h08, mz-h09, cd-h07, cd-h08.

### Check of the scoring

My own scorer, written from the plan's text, gives the same numbers for the new code to the decimal. Two notes:

- **Stage 1a's file recall@10 is 75.0 in my scorer and 66.7 in the builder's.** The builder's scorer asks for 100 hits, which changes that version's ranking. I ran it with its own default. The new code gives the same result either way.
- **The averages are pooled over ranges.** Averaging per question instead gives 47.6 recall and 29.7 precision, because the name questions have few ranges and score 100. The plan's wording means the pooled figures, so those are official.

### Check of the answer keys

I read all 24 keys against the code and froze my corrections, by hash, before running any scorer. I had seen no output of the tool on these questions.

- **The keys are good.** Every range points at the right code, all five caller lists are complete, and I found none of the 12 absent features.
- **One missing range:** mz-h03 leaves out a step that its own answer text describes.
- **Two ranges not needed:** one each in ex-h05 and ex-h06. Both are short pass-through code.
- **Smaller points, not changed:** ex-h02 and mz-h05 each leave out one short connecting line. dj-h03 splits one function into three ranges, so it counts three times. dj-h05 alone holds 9 of the 96 ranges, and the tool found none of them.

| keys | recall at 8k | precision at 8k | file recall@10 |
|---|---:|---:|---:|
| **as sealed (official)** | **39.6** | **17.7** | **87.5** |
| with my corrections | 38.9 | 17.6 | 87.5 |

No verdict changes.

## 2. Code review

### Are the fixes real?

| check | result |
|---|---|
| 22 regression tests | 22 fail on `d90146e`, 22 pass on `61b9186` |
| update against clean rebuild | 48 rounds of random edits on 3 repositories, including files turned binary, emptied, moved or replaced by symlinks: 0 differences in the index, 0 in 288 packs |
| evidence ids after those edits | 2,205 fetches: 1,896 OK, 127 MOVED, 182 STALE. Wrong text served: 0. Unchanged text called stale: 0 |
| paths and symlinks | 10 ways of reaching outside the repository or into `.git`: all refused |
| locks | 3 updates and 8 packs at once: all succeed. 6 of 6 packs succeed during a 928-file update of django |
| `kill -9` | 3 builds and 3 updates of django: sound afterwards, same result as a clean build |

One regression test ("an unreadable file is skipped") fails if the checkout is in a folder other users cannot read. That is a limit of the test, not a fault in the code.

### New findings

All CONFIRMED unless marked. "Probe" means `node review/quality/probes.mjs <checkout>/src`.

**1. IMPORTANT. Plain questions are taken for "what calls X?" and answered wrongly with "match: ok".** `src/search.ts:305`, with `asksCallers` at `:92`.
- If a question holds a word like "used", "uses" or "runs" and no code name, the tool picks any of its words that is also a symbol, and returns only the callers of that symbol. The flag is switched off for such answers.
- Example on caddy: "which storage is used for certificates when nothing is configured" gives 3 ranges, "match: ok".
- 9 of 20 plain questions I wrote are taken over (`hijack.mjs`). It also happened to hidden question cd-h07 and to `oc-12` in the old held-out set.
- **The rule helps one practice question.** Its code comment and a unit test use that question's wording. With the rule off, 1 of 20 is taken over. Practice loses 1 range (60.9 to 58.7) and dev loses nothing.

**2. IMPORTANT. A string such as `"text/*"` or `'/api/*'` hides the code after it from the caller lookup.** `src/search.ts:129`.
- The `/*` is read as the start of a comment, so lines are ignored until the next `*/`. The tool then states "no call of X was found", which is false.
- On caddy, 391 code lines of `modules/caddyhttp/encode/encode.go` are lost. "where is isSSE called?" says there is no call, but there is one at line 313.
- Python files with a line that starts with `//` have a related fault: comments and doc strings are then counted as calls.

**3. IMPORTANT. Caller lists can be incomplete without saying so.**
- Lists are cut at about 4,000 tokens (`src/pack.ts:117`) with no note. "what calls ImproperlyConfigured?" on django shows 21 ranges, "match: ok". A plain text search finds 132 places.
- Only the first 400 references are read, in storage order (`src/search.ts:345`). If those are all tests, the tool says nothing calls the function. Probe: "over 400 references".
- Three forms of use are missed, again with "no call was found": `parse<T>(x)`, `cached?.(x)`, and a one-word function passed as a value. Probe: "caller form".
- On real code the lookup returned 97.9 percent of call sites on mizan, 96.2 on django, 86.4 on express and 80.2 on caddy, for up to 514 sampled names each (`calls.mjs`). Most losses on caddy were not traced to a cause. Part of them is common names shared with library functions, and calls inside a function's own body are left out on purpose.

**4. IMPORTANT. "What does X do?" returns only part of many definitions, with "match: ok".** `src/chunker.ts:167-177`, `src/index.ts:264`.
- **Classes stop at their first method.** "what does HttpRequest do?" on django returns 7 lines. 47 percent of django's classes are cut short in the symbol table (5,216 of 11,106).
- **Functions stop at the first flush-left line**, such as text in a multi-line string, a comment in Python, or a Go label. In caddy, `unsyncedConfigAccess` starts at line 1196 of `admin.go`. The answer ends at 1244, just before a label, and the function ends at 1379.
- **Functions over 80 lines that contain another function stop at the inner one.**
- Functions cut short: 146 of about 34,000 in django and mizan, 37 of 3,986 in caddy. So this is mostly a problem for classes.

**5. IMPORTANT. A cloned repository can make hfy write outside itself.** `src/index.ts:77`. Also present in Stage 1a.
- If the repository ships `.hfy`, or `.hfy/index.db`, as a symlink, hfy follows it.
- In `dbsymlink.sh`, `hfy pack` added its tables to another SQLite database belonging to the user. Where that database already had a `meta` table with other columns, hfy stopped with an error and changed no tables.
- Fix: refuse to open an index path that passes through a symlink.

**6. IMPORTANT. The not-found flag does not separate absent from present.** `src/pack.ts:93`.
- The builder says so too, but the hidden set shows it is worse than reported. Of 11 packs marked "match: ok", 5 were for absent features.
- The builder calls the "these words occur nowhere" reason reliable. Here it fired 5 times, always on a real question. All 7 correct flags came from the other reason, "no single place holds half of the question".

**7. MINOR.** Each reproduces with the probes.
- `fetch` on a named pipe inside the repository hangs (`src/safe-read.ts:51`).
- If a cited file is deleted and an identical copy already existed, the answer is "MOVED, file renamed". The text is right, but the reason is not (`src/fetch.ts:111`).
- A file name in a question is read as a symbol: "server.ts" becomes the name `ts` (`src/search.ts:221`).
- `fetch` serves files that git ignores, such as `.env`. This may be intended, but it should be a decision.
- `bench/build32.ts`, `update33.ts` and `control33.ts` write to a fixed folder, `/home/user/work/db`.
- The report's section (g) does not say that its Stage 1a rows need `--cfg '{"grep":true}'`.

**8. MINOR. SUSPECTED.** A search runs several reads without one transaction. An update from another process in between could mix old and new chunk positions. The text would still be the live text. I did not reproduce it.

### Special-casing

There are no repository names, paths or hidden question text in `src/`. The rule in finding 1 is the only case I found of code shaped by a single question. Three practice questions are partly quoted in `ranking.test.ts`, which is harmless.

### Do the report's numbers reproduce?

| | result |
|---|---|
| dev, practice, old held-out, hard negatives: this version | identical in every cell |
| baselines on dev and old held-out | identical |
| dev at patience 6,000 | identical (59.6 / 22.7) |
| Stage 1a on dev and practice | identical, with the grep channel on |

| speed | reported | mine |
|---|---:|---:|
| build, mizan / django, seconds | 0.76 / 3.4 | 0.47 / 2.46 |
| peak memory, MB | 129 / 178 | 129 / 178 |
| pack p50, ms | 33.1 / 25.2 | 22.4 / 22.2 |
| one changed file on django, ms | 86 | 90 |

I did not run vscode, or the ablation tables.

## 3. What it means

### Is the gap really vocabulary?

Yes. The split is sharp:

| | questions | ranges found | recall (95% interval) | precision |
|---|---:|---:|---:|---:|
| the question holds a name from the code | 8 | 21 of 24 | 87.5 (68 to 100) | 39.7 |
| plain words | 16 | 17 of 72 | 23.6 (13 to 35) | 12.6 |

**"Close to solved" is right for recall, but only partly for precision.** The four name questions the tool recognised scored 100 percent on both. The other four were treated as general questions: precision there was 9 to 58 percent, and all three missed ranges are among them.

Why the 58 missed ranges were missed:

| cause | ranges |
|---|---:|
| different vocabulary: under a third of the question's words are in that code | 51 |
| - of these, never considered at all | 35 |
| - considered, but cut by the stop rule | 9 |
| - considered, but ranked too low even for a full 8k pack | 7 |
| enough shared words, but never considered or ranked too low | 5 |
| treated as the wrong kind of question | 2 |
| wrong chunk | 0 |

- On average the missed code holds 14 percent of the question's words. The found code holds 37 percent.
- **The stop rule is not the main problem.** Filling the whole 8k would add 9 ranges and reach 49 percent, still under the mark. On the builder's own sets, filling the budget cut precision to under 10 percent.
- Chunking no longer causes misses on this set. In Stage 1a it did.

### Ceilings of the two ideas

Both are upper bounds, not forecasts. I had read the keys before choosing any name.

**(a) Ask again with one or two correct code names added.** I picked 33 names for 17 questions by hand from the repositories' symbols: the function, class or setting a developer who knows the code would name. For 24 of the 33, the definition overlaps a key range. That was hard to avoid, because the right name is usually the answer.

| | recall | precision | tokens |
|---|---:|---:|---:|
| first pack only | 39.6 | 17.7 | 1,846 |
| question plus names, second pack alone | 65.6 | 37.4 | 1,563 |
| that, plus the definitions of the names | 78.1 | 33.6 | 1,985 |
| strict: only names defined outside the key ranges (8 questions still have one), second pack alone | 41.7 | 21.0 | 1,638 |
| strict, first and second pack together | 44.8 | 17.8 | 2,152 |

**With the right names, this search would pass both marks. With names that are only nearby, it gains 2 to 5 points.** So everything depends on whether a model can guess the exact names, and that is what to measure next.

**(b) A second query built automatically from names in the first pack.** The rule was fixed before I saw results: take the names held by most ranges, weighted by how rare they are.

| | hidden: recall / precision | practice: recall / precision |
|---|---:|---:|
| first pack only | 39.6 / 17.7 | 60.9 / 23.4 |
| rule, 1 name added | 41.7 / 16.9 | 60.9 / 21.8 |
| rule, 2 names | 42.7 / 15.1 | 60.9 / 19.9 |
| rule, 3 names | 42.7 / 16.0 | 60.9 / 19.6 |
| best single name, chosen with the key | 67.7 / 22.2 | 76.1 / 26.6 |

**The automatic rule is not worth building.** But a useful name is often already in the first pack, so a reader who can pick it, such as the agent itself, could gain a lot. For dj-h06, no single name from the first pack helped.

### What can be claimed today

> Harnessify finds code by name: in a sealed test on four public repositories, it returned 21 of 24 required code ranges when the question contained a name from the code, using about 1,000 tokens per question and no AI model. For questions in plain words it found about one in four, so it does not yet replace an agent that searches for itself.

Not supported today: that it finds most of the needed code in general, that it can tell when something is not in a repository, or that it makes an agent cheaper or better. The last was not tested.

### What to do next, in order

1. Fix findings 1 to 5. Each looks like a small change.
2. Remove the "NO STRONG MATCH" verdict. List the words that were not found as a plain fact, without a conclusion.
3. Measure idea (a) with a cheap model that has not seen any key.
4. Write new questions first. These 24 have now been used, and more tuning against them would mean nothing.

## Limits of this review

- 24 and 12 questions are few. One question moves the scores by 4 to 8 points.
- I both corrected the keys and chose the names for idea (a). A second person might choose differently.
- My 20 questions for finding 1 were written to look for that fault. The 9 of 20 shows that it is easy to trigger, not how often users will meet it.
- Windows, macOS and power loss were not tested.

PASS MARKS MET: NO
MERGE VERDICT: YES
