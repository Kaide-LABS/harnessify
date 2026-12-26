# `hfy find`: best places first, and a last line that can be checked

**In short.** On the half held back, 71% of the right places are now on the list for the cheap model, not 62%. Direct questions are 97% precise, not 36%. All three marks are met. One part failed and is left out: a rule against late picks. **No model was called: what the cheap model picks from the new list, and whether the strong model searches less, is not known.**

Branch `feat/find-order`, code `3e348f2`. Before = `b90e683` with main `9669ea0`. 80 used questions, 12 projects, stored first answers.

**Built:** the five frozen views with ranks added, in the same 70,000 bytes, now up to 100 smaller pieces; blocks of 14 lines and pieces that know their class and function; an index that renews itself (several programs at once, one killed, an older hfy at work); short answers where the question holds a name, which say that the rest was left out and how to get it; callers of `Tag#allowed?` and "who calls X, and what do they do with it"; the last line, with new words in the tool's description and the session start text; `--words a,b,c` (tool: `words`), which spares the first call.

## Before and after

| right places on the list, % | all | held back | developed on | set 1 | set 2 |
|---|---:|---:|---:|---:|---:|
| before → after | 64 → 77 | **62 → 71** | 66 → 83 | 82 → 90 | 45 → 64 |

- **Project:** sqlite-utils 92 → 92, miniflux 71 → 82, jsoup 88 → 94, fineract 69 → 72, livebook 22 → 51, atuin 33 → 36 (held back); actual 54 → 69, fd 94 → 100, lobsters 94 → 100, medplum 43 → 76, ntfy 67 → 93, kanboard 45 → 60.
- **Kind:** how-it-works 69 → 89, cross-file 63 → 73, call-path 69 → 77, settings 33 → 100 (only 2 places).

| | before | after |
|---|---:|---:|
| direct questions: precision, set 1 / set 2 | 43 / 32% | 100 / 95% |
| their places, set 1 / set 2 | 11 of 13 / 18 of 19 | 12 / 17 (one lost in each, two won in set 1) |
| cheap model off, plain questions: places, precision | 8 of 174, 2.6% | 9 of 174, 2.7% |
| the same with ten good words given | | 73 of 174, 18% |
| plain search, 684 files, Linux / Windows | 0.32 / 0.52 s | 0.34 / 0.54 s |
| plain search, 8,539 files, Linux / Windows | 0.44 / 1.20 s | 0.59 / 1.51 s |
| index, small / large project | 2.7 / 32.5 MB | 2.9 / 46.3 MB |

**Marks:** 5 points on the held-back half: **met** (9). Direct 80% precise, one place lost in each set: **met**, but without a held-back part, and the two new caller forms come from set 1 questions. At most 0.3 s slower: **met**.

**Cheap model off:** the order stays as it was, only cutting and direct answers change. Not worse, and still weak without words.

## Lines that do not belong

In the stored run without thinking, 27% of the lines came from direct questions, filled up with word hits. That is gone: precision of the whole run rises from 36 to **43.5%** (56 → 55 places) if all other picks stay the same. In plain questions the extra lines are mostly late picks (from the sixth on 13% right), not whole pieces or doubles.

| "after five picks only short ones" | rule made on this half | other half, scored once |
|---|---:|---:|
| run without thinking | 27 → 27 places, 43 → 46% | 11 → 11 places, 27 → 31% |
| set 1, with thinking | 30 → 30 places, 82 → 82% | 38 → **33** places, 80 → 77% |

It loses right places, so it is **not built in**. Plain questions stay at 37%.

## The last line (hfy on its own code, a stand-in for the model)

> searched 666 files for: hfy, notice, older, release, made, index, rebuild, without, nudge; guessed: HfyIndex, migrate, schemaOk, createTables, SCHEMA_VERSION, outdated, generation, meta. The cheap model read 82 pieces of 36 files; in none of them: rebuild, nudge. The lines are current; other places may exist.

About 85 tokens, 33 after a look-up by name; two older lines (about 35) went. The tool's description costs about 90 more a session. **Its limit:** in stored answers, words without a place were as common in whole answers (83%) as in those with gaps (42 to 60%). It tells what was done, not whether the answer is whole.

## Only reckoned

- **Places found on set 2:** about 66% (54% in the last paid run), if the cheap model still picks 93% of what is listed. Cost about 0.5 cent a question.
- **Own words** put 74% of the places on the list, the scout's own 77%. These were the scout's guesses, not a strong model's.

## Next, with money

1. **Set 2, two rounds: about $0.40, stop at $0.60.** Go on if precision is at least 50% and places at least 60%.
2. **Six whole jobs, with and without the search, twice each (24 runs): about $5 to 8, stop at $8.** Count the strong model's own searches after an answer (up to ten before; mark: three), tokens, dollars, and whether the job was done.

**Tests:** 1,567 here, none failed; type check clean. **Online:** run 51998477076 on `3e348f2`: 34 of 37 jobs green, Linux and Windows all; `check-skills`, `layer` and `scout` on macOS: got no machine. Time: run 51998139644 (`ad59859`, same search). Scripts: `find-order-raw/`. `labels/v1` not opened.
