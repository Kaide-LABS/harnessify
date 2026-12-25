# Scripts of the third review of `fix/search-faults`

Report: `docs/results/SEARCH_FAULTS_REVIEW_3.md`. Results: `raw/` ("new" = 02f556c, "old" = a3510d6, "main" = c1e1351). No script calls a model or a paid service.

| script | what it does |
|---|---|
| `samples.mjs`, `main-says.sh` | **blocker:** small repositories with one real call; what each version answers |
| `truth-scala.py`, `truth-ruby.rb` | the independent list of calls in Scala (tree-sitter) and Ruby (its own parser). Other languages: `truth.*` of the second review |
| `deny.mjs`, `denied-on.mjs` | **blocker:** every called name of a project against the answer; the denied names asked again on each version |
| `hostile.mjs`, `hostile-questions.mjs` | hostile files at two sizes, for the index, questions and fetch |
| `secrets.sh`, `names.mjs` | git failing, lying, warning or answering for another folder; names of secret files |
| `findings56.mjs` | findings 5 and 6, and an index of another format |
| `crash.mjs`, `links.sh` | kill -9, several packs at once, links that lead outside |
| `damage.py` | damages the code in 25 small ways and runs the tests |
| `packs.mjs` | time of questions and of fetch; build times were taken with `speed.sh` of the second review |

`edits.mjs`, `same.mjs`, `ends-dump.mjs`, `ends.py`, `paths.mjs` and `speed.sh` are those of the second review, on `review/search-faults-2`, run on other projects.
