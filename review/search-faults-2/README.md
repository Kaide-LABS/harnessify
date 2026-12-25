# Scripts of the second review of `fix/search-faults`

Report: `docs/results/SEARCH_FAULTS_REVIEW_2.md`. Results: `raw/` ("c04d6dd" = the version of the first review, "new" = a3510d6, "main" = c1e1351). No script calls a model or a paid service.

| script | what it does |
|---|---|
| `runs-of-one-character.sh` | **blocker 1:** time of `hfy index` on a C# or Swift file that is one run of `$`, `"` or `#` |
| `one-character.mjs`, `hostile.mjs`, `pipeline.mjs` | hostile files for every language: runs of characters, 116 samples for the scanner, 132 for index and questions |
| `small-cases.sh` | **blocker 2:** small repositories with one call, and what the answer says |
| `no-brackets.mjs` | names that are only called without brackets, on all three versions |
| `truth.sh` with `truth.php`, `.rb`, `.go`, `.py`, `paths.mjs` | the independent list of calls: PHP's, Ruby's, Go's and Python's own parsers, tree-sitter for the rest |
| `every-name.mjs`, `false-none.mjs`, `show.mjs` | every called name of a repository, or a sample through the whole tool |
| `hidden.mjs` | calls that the scanner takes for text |
| `git-half.sh`, `secrets.sh` | **blocker 3:** git failing in different ways, 83 names of secret files |
| `links.sh` | reading and writing outside the repository |
| `ends-dump.mjs`, `ends.py` | ends of definitions against tree-sitter, paired by the exact line |
| `edits.mjs`, `crash.sh`, `same.mjs`, `speed.sh`, `wording.mjs` | random edits, crashes and moves, same evidence, speed, wording |

Needs Node 22, PHP 8, Ruby, Go, and Python with `tree-sitter` and the packages `tree-sitter-<language>`. In `raw/ends-*.txt` most "early" cases in Scala are the parser counting one line more.
