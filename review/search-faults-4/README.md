# Scripts of the fourth review of `fix/search-faults`

Report: `docs/results/SEARCH_FAULTS_REVIEW_4.md`. Results: `raw/` ("now" = 09bcb30, "old" = 02f556c, "main" = c1e1351). No script calls a model or a paid service. Downloaded projects are only read.

| script | what it does |
|---|---|
| `ask.mjs`, `ask-cases.mjs` | **blocker:** 79 small folders with one name each; what each version answers |
| `once.mjs`, `is-definition.py` | **blocker:** every name that stands once in a project; where the tool says "X defines it", does tree-sitter agree? |
| `wrong-definitions.sh`, `wrong-on.mjs` | **blocker:** the wrong ones as a list, asked again on the untouched projects, on each version |
| `plain-look.py` | a second look at the same places, without a parser |
| `more-than-once.mjs` | names that stand more than once: none may be told "none found" |
| `many.sh`, `growth.sh`, `hostile-e2e.mjs`, `one-file-crash.sh` | very many files, very large ones, hostile ones |
| `kill-words.sh` | kill -9 during the first reading of words; three processes at once |
| `secrets4.sh` | planted secrets: in answers, and in the stored index as text or as hash |
| `damage5.py` | 20 small damages, one at a time |
| `longest.mjs` | length of the sentences, and which parts cost most |
| `speed4.sh`, `timed.py` | time and memory, versions in turn |
| `why.mjs` | prints the sentence for given names |

`once.mjs`, `is-definition.py` and `wrong-definitions.sh` expect their results in `raw/once/`, and the copies in `/tmp/once/`. Here only the summaries of `raw/once/` are kept.
