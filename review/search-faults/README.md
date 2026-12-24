# Review scripts for `fix/search-faults`

Report: `docs/results/SEARCH_FAULTS_REVIEW.md`. Results: `raw/`. No script calls a model or touches the sealed file.

| script | what it does |
|---|---|
| `hang.sh` | a file of 121 bytes that stops hfy |
| `false-none.sh` | small repositories where the tool says "none found" though there is a call |
| `lexer-cases.mjs` | 116 hard samples for the scanner, by language |
| `lexer-time.mjs`, `pipeline-time.mjs` | time of the scanner, and of index and question, by file size |
| `oracle-dump.mjs`, `oracle.py` | the scanner against tree-sitter on real repositories |
| `truth.py`, `callers-e2e.mjs` | caller lists against the calls tree-sitter finds |
| `ends-dump.mjs`, `ends-ts.py`, `definitions.sh` | ends of definitions, all languages |
| `firsthidden.mjs` | where the scanner first goes wrong in a file |
| `access.sh` | ways round the refusals, and what they do to ordinary users |
| `common-names.mjs` | time of caller questions for common names, and a limit on files |
| `wording.mjs` | new caller questions and new plain questions |
| `ops.sh` | several processes, `kill -9`, move from the old index |

The Python scripts need `pip install tree-sitter` and the package `tree-sitter-<language>` for each language. The reviewer's older scripts (`calls`, `ends`, `hijack`, `probes`, `fuzz`, `dbsymlink`) are on `review/index-v2-quality`.
