# Phase 1a, search quality: bug fixes and ranking

Branch `feat/index-v2-quality`, made from `feat/index-v2` (`d90146e`). Code under test: `src/` at `151078e` (unchanged since). No model was called, no paid service was used. Raw output: `docs/results/phase1a-quality-raw/`.

## (a) Summary

**The pass marks are not met.** Quality is clearly better than in Stage 1a on every set, but no set passes all four marks, and the old held-out set misses recall and precision by a wide margin.

| code only, 8k budget | mark | dev | practice | old held-out |
|---|---:|---:|---:|---:|
| range recall | 55 | 52.6 | **60.9** | 36.1 |
| precision | 25 | **25.4** | 23.4 | 9.4 |

- **I tuned on dev and practice, so the held-out column is the fair one.** It was run once, after the code was final.
- **Questions about a name are close to solved.** "What does X do" and "what calls X" found 8 of 9 ranges on the held-out set and 28 of 28 on the tuning sets, with packs of about 200 to 500 tokens.
- **Questions that describe behaviour in other words are not solved.** The held-out set found 5 of 27 ranges, dev 11 of 38 and practice 19 of 37. This is where all the missing recall is.
- **Packs are about half the size.** The mean is 1,500 to 1,750 tokens of code, where Stage 1a used about 2,800 to 3,150 and the baselines about 5,900 to 7,000. A budget is now a ceiling, not a target.
- **The not-found flag does not really detect missing features.** It passes on the 28 questions I could see while building it, but gets only 11 of 16 on harder ones, and it wrongly flags 26 to 63 percent of the real code questions.
- **All BLOCKER, IMPORTANT and MINOR findings of the review were real, and all are fixed.** 22 regression tests fail on the old code and pass now.
- **Speed marks all pass**, but builds take about twice as long as in Stage 1a.
- **Plan rule still triggered:** held-out recall is under 40 percent, so the sentence "retrieval is done mostly by deterministic code" is still not true of the build in general. It is true for questions about names.

## (b) Pass or fail

Code only. Recall and precision are at the 8k budget. "Stage 1a" is the old code with its default grep channel, scored again with the corrected scorer (its dev and held-out recall and precision match the old report). Plain grep and the old lexical index are KStack's engines. Every engine is asked for 100 hits.

### Dev (kstack `queries.json`, osa and hms: 23 questions, 57 ranges). Used for tuning

| measure | mark | this version | verdict | Stage 1a | plain grep | old lexical |
|---|---:|---:|---|---:|---:|---:|
| range recall | 55 | 52.6 | **FAIL** by 2 ranges | 33.3 | 5.3 | 24.6 |
| precision | 25 | 25.4 | PASS, barely | 10.6 | 1.1 | 4.0 |
| file recall@10 | 70, and grep + 10 | 87.0 (+34.8) | PASS | 87.0 | 52.2 | 52.2 |
| not-found flagged | 80 | 24 of 24, all easy | PASS on easy ones only | 24 of 24 | - | - |
| real questions wrongly flagged | no mark | 6 of 23 | | 2 of 23 | - | - |

### Practice (`evals/v1/practice.json`: 16 questions, 46 ranges, 4 not-found). Used for tuning

| measure | mark | this version | verdict | Stage 1a | plain grep | old lexical |
|---|---:|---:|---|---:|---:|---:|
| range recall | 55 | 60.9 | PASS | 47.8 | 6.5 | 19.6 |
| precision | 25 | 23.4 | **FAIL** | 11.0 | 0.7 | 2.0 |
| file recall@10 | 70, and grep + 10 | 93.8 (+31.3) | PASS | 87.5 | 62.5 | 37.5 |
| not-found flagged | 80 | 4 of 4 | PASS, but see below | 0 of 4 | - | - |
| real questions wrongly flagged | no mark | 10 of 16 | | 6 of 16 | - | - |

### Old held-out (kstack `queries-heldout.json`: 27 questions, 36 ranges). Run once at the end

| measure | mark | this version | verdict | Stage 1a | plain grep | old lexical |
|---|---:|---:|---|---:|---:|---:|
| range recall | 55 | 36.1 | **FAIL** | 27.8 | 13.9 | 33.3 |
| precision | 25 | 9.4 | **FAIL** | 4.8 | 0.8 | 2.2 |
| file recall@10 | 70, and grep + 10 | 70.4 (+3.7) | **FAIL**: the level passes, the gap does not | 70.4 | 66.7 | 44.4 |
| not-found flagged | 80 | no such questions in this set | not tested | - | - | - |
| real questions wrongly flagged | no mark | 10 of 27 | | 0 of 27 | - | - |

- The old lexical index comes close on held-out recall (33.3), and at a 16k budget it passes this version (38.9 against 36.1). At 8k it uses almost four times the tokens, at 2.2 percent precision.
- With the prose questions included: dev 53.1 recall and 22.7 precision, held-out 38.5 and 10.3.
- Hostel (13 dev questions) could not be run: that repo is not available.

**The not-found flag on harder questions.** The review wrote 16 questions about absent features, mostly with words that do occur. I had read them, but did not use them to choose the rule. The flag catches **11 of 16 (69 percent): FAIL**. This is the most honest number for the 80 percent mark.

### By kind of question (ranges found, precision)

| how the tool treated the question | dev | practice | old held-out |
|---|---|---|---|
| name | 5 of 5, 100% | 2 of 2, 100% | 5 of 5, 100% |
| callers | 14 of 14, 83% | 7 of 7, 100% | 3 of 4, 38% |
| behaviour | 11 of 38, 17% | 19 of 37, 20% | 5 of 27, 6% |

## (c) What each step gained

Range recall / precision / file recall@10, code only, 8k budget:

| | dev | practice | old held-out |
|---|---|---|---|
| Stage 1a | 33.3 / 10.6 / 87.0 | 47.8 / 11.0 / 87.5 | 27.8 / 4.8 / 70.4 |
| after the bug fixes alone (`38f5aee`) | 40.4 / 11.6 / 82.6 | 43.5 / 9.2 / 87.5 | 36.1 / 4.8 / 74.1 |
| after the ranking changes | 52.6 / 25.4 / 87.0 | 60.9 / 23.4 / 93.8 | 36.1 / 9.4 / 70.4 |

- On the held-out set the bug fixes gave all of the recall gain. The ranking changes gave no more recall there. They gave twice the precision with less than half the tokens (mean 1,754 against 3,853).
- On practice the bug fixes alone lowered recall by 2 ranges. The old weights were tuned on the broken chunks.

### Each ranking change switched off

From `bench/ablate.sh`. Recall / precision at 8k. One range is 1.8 points on dev and 2.2 on practice, so ignore small differences.

| switched off | dev | practice |
|---|---|---|
| nothing (final) | 52.6 / 25.4 | 60.9 / 23.4 |
| all three kinds of question treated as one | 45.6 / 18.6 | 58.7 / 18.7 |
| only the "name" kind | 52.6 / 21.9 | 60.9 / 21.6 |
| only the "callers" kind | 31.6 / 20.1 | 47.8 / 20.1 |
| evidence along calls | 47.4 / 22.9 | 50.0 / 17.9 |
| stop rule, filling the budget instead | 63.2 / 8.9 | 65.2 / 6.6 |
| stop rule, first 10 ranges instead | 59.6 / 22.5 | 60.9 / 19.3 |
| new chunk boundaries (Stage 1a's, with the keyword fix) | 54.4 / 26.7 | 50.0 / 20.7 |
| Porter stemmer (old one instead) | 50.9 / 23.9 | 60.9 / 23.3 |
| keeping common words | 50.9 / 26.4 | 60.9 / 23.5 |
| marking down import blocks | 49.1 / 23.1 | 60.9 / 23.4 |
| marking down prose | 49.1 / 21.1 | 54.3 / 16.6 |
| marking down tests | 49.1 / 22.2 | 60.9 / 21.5 |
| weight on symbol name and path | 52.6 / 24.3 | 58.7 / 21.0 |

"Only the callers kind" scores lower than "all treated as one" because a caller question then falls into the "name" kind and gets just the definition.

### What was built

1. **Three kinds of question.** Callers get about 6 lines on each side of every call. A name gets its whole definition. The rest is ranked.
2. **References stored at build time.** A `refs` column holds every name a chunk calls or mentions. Finding callers is a lookup, so the `git grep` channel is gone. It scanned the whole repo and did not clearly help.
3. **Two stages.** The index gives about 80 candidates. Each is then read live and scored with all the question's words, so common words count again without costing speed.
4. **Evidence along calls.** What the 16 best chunks call gains a quarter of their score.
5. **Better chunks.** A chunk ends where its block ends, nested functions stay inside their parent, and long functions are cut without overlap. `x.y = function` is recognised.
6. **One stop rule.** A hit is added while `score / best score > tokens used / patience`.

### Tried and dropped

All settings and results are in `tuning-log.md` (about 160 rows; the results of a few quick trials of the fitted model were re-run for the log).

- **A fitted model with up to 21 signals.** Logistic and per-question softmax. With one repo left out it scored about the same as text score plus the call signal, so the simple formula stayed.
- **Did not help across repos:** expansion from the top hits, neighbouring word pairs, evidence from the rest of the file, related-word groups, an English stop-word list, and tests or documents as bridges to code.
- **Too small a gain to keep:** trimming chunks to their matching lines.

## (d) Review findings

I checked each finding by writing a test that fails on `d90146e`. I found none to be wrong. Tests are in `src/bugs.test.ts` unless another file is named. Results: `bug-tests-on-old-code-final.txt` (22 of 22 fail) and `bug-tests-after-fixes.txt`.

| # | finding | level | status | test |
|---|---|---|---|---|
| 1 | chunker cuts functions at `if` / `for` | BLOCKER | fixed | "finding 1" |
| 2 | packs stop at 10 ranges | IMPORTANT | replaced by the stop rule | `ranking.test.ts`, "stop rule" |
| 3 | files outside the repo are read | IMPORTANT | fixed: one reader for all file access, also refuses `.git` | "finding 3" (3 tests) |
| 4 | `database is locked` | IMPORTANT | fixed: waits up to 60 s, and rescans if two updates race | "finding 4" (2 tests), and the review's `crash.sh`: 6 of 6 packs succeed |
| 5 | a changed function reported as MOVED | IMPORTANT | fixed. One gap: if the cited text is edited and an identical copy is pasted elsewhere in the same file, the copy is still reported as MOVED | "finding 5"; the truth check in `bench/stale35.ts` is corrected too |
| 6 | stale rows when a file turns binary | IMPORTANT | fixed | "finding 6" |
| 7 | common words dropped | IMPORTANT | fixed | `ranking.test.ts`, "common words" |
| 8 | file recall@k counted files, not hits | IMPORTANT | fixed in `bench/score.ts` | `bench.test.ts` |
| 9 | baselines got fewer hits | IMPORTANT | fixed: 100 for every engine | setting `--k` in `bench/score.ts` |
| 10 | the flag only sees missing words | IMPORTANT | improved, **not solved**: see (b) | `ranking.test.ts`, "a name that is defined but never called" |
| 11 | opening section not indexed after line 40 | IMPORTANT | fixed | "finding 11" |
| 12 | `E1` answers for the newest pack | IMPORTANT | fixed: ids are made from the evidence (`E1a2b3c4d`). `E3` needs `--pack N` | "finding 12" |
| 13 | budget ignores gutters and headings | MINOR | fixed | "finding 13" |
| 14 | grep channel reads 4,000 rows; colour and non-ASCII paths | MINOR | the last two were fixed and tested in `38f5aee`; then the channel was removed | none now |
| 15 | tie order depends on history | MINOR | fixed: the review's fuzz test gives 0 differences in 450 queries (it was 66 in 480) | "finding 15" |
| 16 | smaller faults | MINOR | all fixed, except that a match on one very long line is named and not shown | "finding 16" (10 tests) and `ranking.test.ts`, "stemmer" |

Also checked with the review's scripts: after 45 rounds of random edits, the updated index and its packs were identical to a clean rebuild. `kill -9` during three builds and three updates lost nothing.

**Changes to know about.** The index format is new, so an old index is rebuilt on first use and old packs are dropped. The option `--no-grep` is accepted and does nothing.

## (e) Recall against precision against tokens

`patience` is the one setting that moves along this curve. Each cell is recall / precision / mean tokens used per question, code only, 8k budget.

| patience | dev | practice | both |
|---:|---|---|---|
| 1,000 | 42.1 / 36.0 / 703 | 45.7 / 35.8 / 638 | 43.7 / 35.9 / 677 |
| 2,000 | 45.6 / 31.9 / 1,048 | 54.3 / 28.3 / 983 | 49.5 / 30.5 / 1,022 |
| 3,000 | 50.9 / 28.4 / 1,361 | 56.5 / 23.5 / 1,291 | 53.4 / 26.5 / 1,332 |
| 3,500 | 50.9 / 27.5 / 1,409 | 58.7 / 23.5 / 1,396 | 54.4 / 25.8 / 1,403 |
| **4,000 (default)** | 52.6 / 25.4 / 1,584 | 60.9 / 23.4 / 1,508 | 56.3 / 24.6 / 1,553 |
| 5,000 | 56.1 / 23.3 / 1,807 | 60.9 / 19.4 / 1,816 | 58.3 / 21.7 / 1,811 |
| 6,000 | 59.6 / 22.7 / 2,004 | 60.9 / 17.1 / 2,061 | 60.2 / 20.4 / 2,027 |
| 8,000 | 59.6 / 18.4 / 2,495 | 60.9 / 14.5 / 2,442 | 60.2 / 16.8 / 2,473 |
| 20,000 | 61.4 / 14.2 / 3,800 | 65.2 / 10.6 / 3,826 | 63.1 / 12.8 / 3,811 |
| fill the budget | 63.2 / 8.9 / 6,770 | 65.2 / 6.6 / 6,392 | 64.1 / 8.0 / 6,615 |

- **No tested setting meets both marks**, not even on the questions used for tuning.
- **I recommend 4,000.** It is the closest to both marks. Above 6,000, tokens grow fast and recall hardly does.
- **The decision is the owner's.** If a missed range costs more than 500 extra tokens, choose 6,000. Setting it takes one number: `PACK_DEFAULTS.patience` in `src/pack.ts`.
- Expect lower numbers on new questions. On the held-out set the default gave 36.1 / 9.4 / 1,754.

**The flag has a trade-off too**, on the 28 dev and practice questions of the behaviour kind (prose questions included) and the 28 not-found ones:

| flag when no single place holds this share of the question | not-found questions flagged | real behaviour questions wrongly flagged |
|---:|---:|---:|
| never (missing words only) | 24 of 28 | 3 of 28 |
| 30% | 25 of 28 | 6 of 28 |
| 40% | 26 of 28 | 11 of 28 |
| **50% (default)** | 28 of 28 | 16 of 28 |

The first row catches none of the four hard ones. I chose "half" because it is easy to explain and meets the mark on these sets. The pack text gives the reason, so a reader can tell "these words occur nowhere" (strong evidence) from "no single place holds more than 36 percent" (weak evidence).

## (f) Speed and updates

Same kind of cloud sandbox as Stage 1a (4 cores), not the Azure VM. Five builds each, three for django and vscode. 200 generated queries per repo, now including 40 "what calls X" questions.

| | express | mizan | caddy | django | vscode |
|---|---:|---:|---:|---:|---:|
| indexed lines | 27k | 69k | 152k | 725k | 6.1M |
| build, median s (Stage 1a) | 0.19 (0.08) | 0.76 (0.32) | 0.93 (0.38) | 3.4 (2.2) | 39.4 (20.5) |
| peak memory, MB | 89 | 129 | 128 | 178 | 565 |
| pack p50, ms | 12.7 | 33.1 | 26.2 | 25.2 | 53.2 |
| pack p95, ms | 19 | 57 | 46 | 47 | 106 |
| Stage 1a pack p50 with grep (its default) | 16.3 | 41.1 | 46.2 | 170.3 | 1,114 |
| Stage 1a pack p50 without grep | 2.9 | 7.8 | 7.9 | 11.0 | 21.1 |
| one changed file, scan + work, ms | 9 | 10 | 12 | 86 | 316 |
| same 50 KB file changed, work ms | 11.3 | 13.1 | 10.7 | 13.7 | 11.8 |

| mark | result | verdict |
|---|---|---|
| query p50 under 50 ms at 100k lines | 26 ms (caddy) | PASS |
| query p50 under 200 ms at 1M lines | 25 ms (django), 53 ms (vscode) | PASS |
| latency slope at most 0.5 | 0.19 | PASS |
| build slope 0.9 to 1.15 | 0.94 | PASS |
| 1M lines built in under 10 min and 4 GB | 6.1M lines in 39 s, 565 MB | PASS |
| one-file update under 1 s | 316 ms at most | PASS |
| update work does not grow with the repo (under 2x) | 1.3x at most, and no trend with size | PASS |
| stale pointers caught | 102 of 102, no stale text served | PASS |

- Against Stage 1a without grep, queries are about 2.3 to 4.4 times slower, because every candidate is now read and scored live. Against its default they are faster on every repo.
- 2 of 574 unchanged pointers were reported stale. Both belong to a file the test renamed to a name that mizan's `.gitignore` excludes, so the tool cannot see it.
- Changing 998 files on vscode took 3.6 s (Stage 1a: 2.2 s).

## (g) How to score any question file

Needs Node 22.18+, a checkout of each repo at its pinned commit, and for the baselines a kstack checkout with `npm ci --ignore-scripts` done. Run from the harnessify folder. I ran the first command from a fresh clone and it gave the practice numbers above, in about 80 seconds.

```
git show origin/labels/v1:evals/v1/practice.json > /tmp/practice.json

# hfy, plain grep, old lexical index, and the not-found flag, in one table
node --no-warnings bench/score.ts --questions /tmp/practice.json \
  --root express=<dir> --root mizan=<dir> --root caddy=<dir> --root django=<dir> \
  --kstack <kstack dir>
```

- **Another file:** change `--questions`. Any file in the kstack or `evals/v1` format works. Questions with an empty `expect` count only for the flag.
- **hfy alone:** leave out `--kstack`. That takes a few seconds.
- **False alarms:** the last column, "flagged weak", counts real questions that were flagged.
- **More:** `--detail` prints one line per question, `--json out.json` saves everything, `--k 100` sets the hits per engine, `--cfg '{"patience":6000}'` changes a setting, and `--src <dir>/src` scores another version of the code.
- **The Stage 1a rows need the grep channel.** They were scored with `--src <Stage 1a checkout>/src --cfg '{"grep":true}'`. Without that setting the scorer runs Stage 1a with the channel off, which is not its command line default, and the numbers differ. (Note added after the final review.)
- **Since `fix/search-faults` there is no not-found flag.** The scorer prints "removed" for this version in the "flagged weak" column and for the not-found questions. Older versions given with `--src` are still scored for it, and `bench/flag.ts` is gone.
- **Where it writes:** the index goes to a temp folder, or to `--db <dir>`. The old lexical index writes a `.osa` folder into each repo it reads; hfy ignores it.

The dev and old held-out sets:

```
node --no-warnings bench/score.ts --questions <kstack>/evals/code-search/queries.json --negatives bench/negatives.json \
  --root osa=<dir> --root hms=<dir> --kstack <kstack dir>
node --no-warnings bench/score.ts --questions <kstack>/evals/code-search/queries-heldout.json --root osa-clean=<dir> --kstack <kstack dir>
node --no-warnings bench/score.ts --questions bench/negatives-hard.json --root osa=<dir> --root hms=<dir>
```

Snapshots, made with `git archive`: osa is kstack `2ac3f97`, hms is mizan `fe60f06`, osa-clean is kstack `4e2c517`.

Switching changes off: `bench/ablate.sh <work dir> --questions ... --root ...`. Curves: `bench/curve.ts`.

## (h) What is still weak, and what next

**Can a deterministic builder reach the marks?** For questions that contain a name from the code: yes, it is there now. For questions in plain words: I do not think so with this kind of signal.

- With the budget filled, recall reaches only 63 to 65 percent on the tuning sets, at under 10 percent precision.
- When a question says "anti-forgery value" and the code says `csrf`, no counting of words connects them. One practice question like that loses 7 of its 46 ranges.
- 21 extra signals did not beat the simple formula on repos left out of the fit.
- The overall score therefore depends on the mix of questions. A set with many name and caller questions can pass, and a set of paraphrases will not.

**How far to trust these numbers.**

- 39 questions are few, and I saw all of them. The patterns that recognise caller questions were written with them in view, then widened to other phrasings with unit tests. New wordings may be missed.
- Weights are flat: most changes move recall by one or two ranges, so the weights themselves are probably not overfitted. The design choices may be.
- I read the review, which reports held-out results for some variants. I did not use them for choices, and I did not read the held-out questions. The sealed file was not opened.

**What I would try next, in order.**

1. **Let a cheap model translate the question into code words** (names, likely terms) before this search runs. The gap is vocabulary, and the search is good once it has a name. This needs the owner's agreement, because the core would no longer be model-free for these questions.
2. **Let the agent ask twice.** A first pack shows names, and a second question about those names is the kind this tool answers well. It costs nothing to build and can be measured in Phase 2.
3. **Judge the marks per kind of question.** One average hides one strong part and one weak part.
4. **Drop the claim that the flag detects absent features**, or let a model make that call from the pack. Keep "these words occur nowhere", which is reliable.
5. **More labelled questions of the behaviour kind** before any more tuning.
