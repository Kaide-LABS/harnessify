# Job 3, contents list for the scout: built, off by default, not yet proven

**Two settings of the scout are there, both off.** With both off, the requests to Haiku are the same bytes as before (`757f92e`); a test compares them. **The free check confirms the plan:** with contents, 86.5% of the right places are in view instead of 72.4%. Whether Haiku opens the right ones is not known. No question went to a model.

## What was built

- **`"contents": true`**: 50,000 bytes of code, and beside it up to 250 lines (at most 20,000 bytes) with file, lines, kind and name of further places, never code. Haiku may open up to 8. Only then a third call shows them with its picks, and it makes its final choice.
- **`"list": 2`**: the usual list twice as long, nothing else. Both together are refused, with a sentence.
- **If the third call fails, is late or answers nonsense,** the picks of the second stand. It gets 4 seconds, or twice what the second call took, and never more than what is left of the whole time.
- **`bench/find-contents.mjs`** (free check, paid runner, scorer) and **`bench/find-contents.md`** (the exact commands for P2). The free commands were run as written there.

## The free measurement: set 4, stored first answers through the real code

| right places in view | today | contents | list doubled |
|---|---:|---:|---:|
| all 4 stored rounds (124 answers, 384 places) | 72.4% | **86.5%** | 81.0% |
| gain on today, 95% of draws | | +7.5 to +21.1 | +3.8 to +13.8 |
| bytes in the prompt, mean | 64,900 | 61,900 | 128,000 |

93 of 93 stored lists of the present search came out again exactly; the other 31 are from an older version. 63 places (16%) stand only in the contents; 52 of them on a line with a name, 11 on a line that gives only file and line numbers.

## What differs from the plan, and why

- **Files outside the job's list.** `src/scout/back.ts`: the two settings are read there. `src/scout/layer.ts`: the length of the list lives there, not in `find.ts`; and `hfy scout get` would otherwise call every answer made with a setting on "changed since". `texts.ts` was not needed.
- **P2 with three arms does not quite fit $0.60:** reckoned $0.66 for all 31 questions that need the model. The arms share a stored first answer, one question of each project is asked in turn, and the runner stops at the limit, probably after 26 to 28. Contents and doubled list alone fit, for about $0.50.
- **The third call may drop a pick,** as the plan says ("final picks"). In the rejected second look dropping lost right places, so it is told to drop only what an opened place shows to be wrong. P2 has to show whether that holds.
- **Not listed:** imports, and places over 20,000 bytes, which could not be opened.

## Tests

- 16 new tests. 37 faults planted one by one in the new code: each makes at least one of them fail.
- Full suite here, in four parts side by side: 1,681 tests, 1,611 passed, 67 skipped, 3 failed on their time limits under that load; none of them touches this change, and each passes alone. After the last change only to a test file, the scout, MCP and document tests ran again: 250 passed, 13 skipped, none failed. Type check clean.
- **Online, last code commit `1fbdb92`** (run 52063560351): all Linux and Windows jobs green. macOS too.
- The run before it (`a6adf7c`) had one red Windows job: an older test with a limit of 20 seconds took 20.1. My new tests wrote their large project again and again beside it, the likely cause. They now write it once; the limit was not touched.

## What is not proven

- That Haiku opens the right entries, finds more places, or keeps its precision. In view is not found.
- The wording of the new instructions: no model has seen it.
- Price and time: reckoned only (`--json` now has the price of each call). Set 4 is used up and only about 15 places a round decide: it can choose between the two settings, not prove one.
- My first stand-in run of the runner started the Claude Code program without giving it a question. Now it starts none; checked with a decoy.

READY FOR REVIEW: YES
