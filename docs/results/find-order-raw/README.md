# Raw material of FIND_ORDER

Throwaway scripts, no model call. Run from a folder with `w/`: `repos/` (the 12 projects at the commits of the two sets), `q1.json` and `q2.json` (`questions.json` of `labels/find-new` and `labels/find-new-2`, not copied here), `raw/` (`runs.jsonl`, `new-1..3.jsonl` of `test/find-words`, `fast-1.jsonl`). `BEFORE` is the full path of a checkout of b90e683 merged with main 9669ea0.

| script | what it does | result |
|---|---|---|
| `eval.mjs <checkout> w <tag>`, `show.mjs w <tag>...` | sends the stored first answers through the real `find()` and reads the list from the second prompt; also the search without a model | `lists.txt` (`before`, and `v5` = this branch) |
| `less.mjs w fix`, then `score 5,70` once | the rule against late picks | `LESS_RULE.md` |
| `own.mjs`, `off.mjs` | the stored words as own words, with and without a scout | in the report |
| `miss.mjs w` | whether words without a place tell a whole answer from one with gaps: they do not | `miss.txt` |
| `tot.mjs` | the stored fast run with the direct questions answered as now; length of the last line | in the report |
| `ms.mjs` | time of the order alone | |

The frozen order (`FROZEN.md` of plan/find-80) differs here in three small things: candidates are the best 400 of each view from the full text, and only they are scored; a word's middle piece is taken by the full text's own score; a piece that holds none of the words is not listed (tried on the development half: 82.8 to 83.1% against 83.1%). The held-back half was scored once, at commit a6571ab; the later run gave the same figures.
