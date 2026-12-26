# Raw material of the plan FIND_80

Throwaway scripts; nothing here is product code. No model was called through a key or `claude -p`. `WORK` is a folder with `base/` (checkout of `feat/elixir`, 03af400), `repos/` (the 12 projects at the commits of the two question sets), `q1.json`, `q2.json` (the sets), `raw/` (stored runs of `test/find-words`), `models/`, `hist/` (commit messages with file names, up to 3,000 commits deep).

| step | script | result |
|---|---|---|
| split, before anything | `split.py` | `split.txt` |
| index, today's rankings, replay of the stored answers | `index.mjs`, `export.mjs`, `terms.mjs` | |
| places among the first N, all groups | `baseline.py` | `baseline.txt` |
| what the scout made of its list | `choosing.py` | `choosing.txt` |
| direct questions, short answer | `direct.mjs` | `direct.txt` |
| pieces cut anew | `export2.mjs` | |
| trials on the development part | `trial.py`, `bm.py`, `t1.py` to `t4.py`, `sens.py`, `rerank.py`, `embed.py` | `t*.txt`, `sens.txt`, `rerank.txt`, `embed-times.txt` |
| the frozen order, then the held-back part once | `FROZEN.md`, `final.py` | `final-dev.txt`, `final-held.txt` (by question: `.json`) |
| why places are missing; file first | `why.py` | `why.txt` |
| arguable places, whole questions, reckoning | `reckon.py`, `precision.py` | `reckon.txt`, `precision.txt` |
| money, time, size | `money.py`, `fts.mjs`, `white.py` | `money.txt`, `fts.txt`, `white.txt` |
| looked at after the freeze, changed nothing | `t4.py`, `sens.py`, `missing2.py` | `after-freeze-*.txt` |
| papers and models | | `sources.md` |

"@50" is a list of 70,000 characters (as today), "@100" of 140,000. In `sens-novector.txt` and `t3.txt` the names of the ways are those of the scripts. Direct questions count in `baseline.txt` by the search's order, not by what is printed; that is in `direct.txt`.

Slips on the way: the branch first grew from an old copy of main and took in the real `origin/main` by a merge. The direct questions of all 12 projects were used together, so the rule for them has no held-back part.
