# `hfy find`: best places first, and a last line that can be checked

**In short.** On the half held back, 71% of the right places are on the list for the cheap model, not 62%. Direct questions are 97% precise, not 36%. All three marks are met. One part failed and is left out: a rule against late picks. **No model was called: what it picks from the new list, and whether the strong model searches less, is not known.**

**Built:** the five frozen views, ranks added, in the same 70,000 bytes; blocks of 14 lines, and pieces that know their class and function; an index that renews itself; short answers where a question holds a name, which say that the rest was left out and how to get it; the last line, with new wording in the tool's description and the session start text; `--words a,b,c` (tool: `words`), which spares the first call.

**Reviewed and merged into main meanwhile** (`FIND_ORDER_REVIEW.md`): same figures, three faults repaired (an old and a new hfy rebuilt each other's index; an old one could break the new index; "which tests cover X" got only X). This branch holds the repairs; measured again, nothing below changed.

## Before (`b90e683`) and after: 80 used questions, 12 projects, stored first answers

| right places on the list, % | all | held back | developed on | set 1 | set 2 |
|---|---:|---:|---:|---:|---:|
| before → after | 64 → 77 | **62 → 71** | 66 → 83 | 82 → 90 | 45 → 64 |

Held back: sqlite-utils 92 → 92, miniflux 71 → 82, jsoup 88 → 94, fineract 69 → 72, livebook 22 → 51, atuin 33 → 36. Others: actual 54 → 69, fd 94 → 100, lobsters 94 → 100, medplum 43 → 76, ntfy 67 → 93, kanboard 45 → 60. By kind: how-it-works 69 → 89, cross-file 63 → 73, call-path 69 → 77, settings 33 → 100 (2 places).

| | before | after |
|---|---:|---:|
| direct questions, set 1 / set 2: precision | 43 / 32% | 100 / 95% |
| their places | 11 of 13 / 18 of 19 | 12 / 17 (one lost in each, two won in set 1) |
| cheap model off, plain questions | 8 of 174 places, 2.6% precise | 9, 2.7% (same order, new cutting) |
| the same with ten good words given | | 73, 18% |
| plain search, 684 files, Linux / Windows | 0.32 / 0.52 s | 0.34 / 0.54 s |
| 8,539 files | 0.44 / 1.20 s | 0.59 / 1.51 s |
| index, small / large | 2.7 / 32.5 MB | 2.9 / 46.3 MB |

**Marks.** 5 points on the held-back half: **met** (9), but the plan had scored that half before (72%), so it confirms the code, not the idea. Direct 80% precise, one place lost in each set: **met**, without a held-back part; two new forms of "who calls X" come from set 1 questions. At most 0.3 s slower: **met**.

## Lines that do not belong

A quarter of all lines came from direct questions, filled up with word hits. That is gone: the stored run without thinking rises from 36 to **43.5%** precision (56 → 55 places) if its other picks stay the same. In plain questions (37%, unchanged) the rest is mostly late picks: from the sixth on, 13% are right.

| "after five picks only short ones" | half it was made on | other half, scored once |
|---|---:|---:|
| without thinking | 27 → 27 places, 43 → 46% | 11 → 11, 27 → 31% |
| set 1, with thinking | 30 → 30 places, 82 → 82% | 38 → **33**, 80 → 77%: **not built in** |

## The last line (hfy on its own code, a stand-in for the model)

> searched 666 files for: hfy, notice, older, release, made, index, rebuild, without, nudge; guessed: HfyIndex, migrate, schemaOk, createTables, SCHEMA_VERSION, outdated, generation, meta. The cheap model read 82 pieces of 36 files; in none of them: rebuild, nudge. The lines are current; other places may exist.

About 85 tokens, 33 after a name; about 35 went for it. The tool list costs about 90 more a session. **It can not tell a whole answer from one with gaps:** words without a place stood in 83% of the whole ones and in 42 to 60% of the others.

## Only reckoned

Places found on set 2: about 66% (last paid run: 54%), if the model still picks 93% of what is listed; 0.5 cent a question. Own words were tried with the scout's guesses, not a strong model's: 74% on the list, the scout's own way 77%.

## Next, with money

1. **Set 2, two rounds: about $0.40, stop at $0.60.** Go on if precision is at least 50% and places at least 60%.
2. **Six whole jobs, with and without the search, twice (24 runs): about $5 to 8, stop at $8.** Count the strong model's own searches (up to ten before; mark: three), tokens, dollars, and jobs done.

**Code:** `9c05f22`, equal to main `ae8f82a`. **Tests:** 1,611 here, none failed, 65 skipped; types clean. **Online:** run 52007192324: 34 of 37 jobs green, Linux and Windows all; `scout`, `layer`, `setup-and-mcp` on macOS: got no machine. Time: run 51998139644. Scripts: `find-order-raw/`. `labels/v1` not opened.
