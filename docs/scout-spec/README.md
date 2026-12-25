# docs/scout-spec

Inputs and results of one spec-only run for the scout and index layer.

- `SPEC.md`: the finished specification.
- `FINAL_REPORT.md`: two pages for the owner (added last).
- `raw/arithmetic.py`, `raw/arithmetic_output.txt`, `raw/check_arithmetic.py`: all sums of the spec, their printed result, and the check. `raw/run_record.txt`: stages, models, tokens and cost of the KStack run.
- `../../runs/fab7a3ae-5cf0-45a9-8a85-4f05792c59d9/`: what the KStack run wrote (locked plan, research report, brief).
- `REQUEST.md`: the request given to the run, word for word.
- `EVIDENCE.md`: the evidence given to the run, word for word.
- `EARLIER_SEARCH_SPEC.md`, `EARLIER_SEARCH_REPORT.md`: copies of `docs/search-spec/SPEC.md` and `FINAL_REPORT.md` from branch `plan/search-spec-final`.
- `TEST_PLAN.md`: copy of `docs/TEST_PLAN.md` from branch `plan/fair-test`.
- `PHASE1A_FINAL_REVIEW.md`: copy of `docs/results/PHASE1A_FINAL_REVIEW.md` from branch `review/index-v2-quality`.
- `SEARCH_MERGE_CHECK.md`: copy of `docs/results/SEARCH_MERGE_CHECK.md` from branch `review/search-merge-check`.

Hidden test set: branch `labels/v1` was not opened. The copied files were searched for question text of the hidden set; none was found (they name hidden questions by id only, for example `cd-h07`), so no line had to be left out. Example questions quoted in `PHASE1A_FINAL_REVIEW.md` are the reviewer's own probe questions, not hidden ones.

Network check before the run (2026-12-25, `curl` through the session proxy): `export.arxiv.org`, `api.openalex.org` and `arxiv.org` all answered `CONNECT tunnel failed, response 403` (blocked by this environment's network settings). An academic search that returns nothing in this run therefore means "blocked", not "no papers".
