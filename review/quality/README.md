# Review scripts for `feat/index-v2-quality`

No script calls a model. Report: `docs/results/PHASE1A_FINAL_REVIEW.md`. Results: `raw/`. For the sealed set, keep the readable file, the dumps, the index folders and the names file outside the repository.

| script | what it does |
|---|---|
| `dump.mjs`, `score.py` | collect packs and hits; second scorer, with bootstrap intervals |
| `leakcheck.py` | fails if anything to be pushed holds text or ranges of a sealed set |
| `misses.mjs` | why each missed range was missed |
| `ceiling.mjs` | upper bounds for adding names to a question, and for a second automatic query |
| `probes.mjs`, `dbsymlink.sh` | attempts to break the tool on small made-up repositories |
| `calls.mjs` | call sites the caller lookup loses on real repositories |
| `hijack.mjs` | plain questions wrongly answered as "what calls X" |
| `ends.mjs`, `ends.py` | ends of functions and classes against Python's own parser |
| `fuzz.mjs` | random edits: update against clean rebuild, and evidence ids against the real text |

Copy the checkout to a world-readable folder such as `/tmp` before running the regression tests: one test drops its privileges and fails otherwise.
