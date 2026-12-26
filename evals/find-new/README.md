# New code search questions

40 questions about six public projects, with answer keys. 36 can be answered from the code. 4 ask for something the project does not have, and the right result is "not found".

The author did not run the tool, its search or its helper, and did not open `src/` or `docs/results/`. No question repeats one from `evals/v1/practice.json`. The questions stay fixed from here on.

## Projects

| Name in the file | Project | Language | Size (tracked files) | Licence | Commit |
|---|---|---|---|---|---|
| fd | sharkdp/fd, command-line file finder | Rust | small (61) | MIT or Apache-2.0 | `d5e53849ce96ee1dd8a9a8daa50942bc820d7811` |
| sqlite-utils | simonw/sqlite-utils, command-line tool and library | Python | small (112) | Apache-2.0 | `ede1f8ff4d8b0c3de3559bebe92ee57c2d2bc564` |
| jsoup | jhy/jsoup, HTML library | Java | middle (330) | MIT | `d90d57521d931db7bf7ee464a4c0a1a9293db088` |
| miniflux | miniflux/v2, feed reader | Go | middle (753) | Apache-2.0 | `a3a5bf320781422e50050c63875fe506bdb3344e` |
| lobsters | lobsters/lobsters, discussion site | Ruby | middle (868) | BSD, 3 clauses | `af5497b5caad2f5a601737e382b692d389a8d10f` |
| actual | actualbudget/actual, household budget application | TypeScript | large (4964) | MIT | `50547d265457a7ac0936586754a973a06d2f0468` |

## Counts

| Project | Plain, 1 place | Plain, 2 or 3 | Plain, 4 or more | Direct | Not in the project | Required ranges |
|---|---|---|---|---|---|---|
| fd | 1 | 2 | 2 | 1 | 1 | 17 |
| sqlite-utils | 2 | 2 | 1 | 1 | 0 | 15 |
| jsoup | 2 | 1 | 2 | 1 | 1 | 17 |
| miniflux | 2 | 1 | 2 | 1 | 1 | 19 |
| lobsters | 1 | 2 | 2 | 1 | 0 | 20 |
| actual | 2 | 2 | 1 | 1 | 1 | 15 |
| Total | 10 | 10 | 10 | 6 | 4 | 103 |

A "place" is one required range. Two places can be in the same file.

## Form and rules

The form is that of `evals/v1`: `id`, `repo`, `kind`, `query`, `expect` (a list of `path`, `startLine`, `endLine`, counted from 1 and inclusive) and `answer`.

- The direct questions, which name a function, are exactly those of kind `exact-name` or `callers`. All other questions with an answer are in plain words and name no function or file.
- Kind `not-in-repo` marks the four without an answer. They have an empty `expect` and a `note` that says how the absence was checked.
- A range is required if a developer must see it to answer the question or to change the behaviour. Helpers whose name already says what they do, and code that only passes a value on, are left out. Only code counts, not documentation or tests.

## How the keys were checked

1. The code was read first. A behaviour was chosen, its places were found with grep and by reading, and then the question was worded.
2. In a second reading, in the same session, the places were looked for again from the wording of each question by searching the whole project, and the result was compared with the first list. Differences were settled by reading the code.
3. The first and last line of every range were printed at the pinned commit and compared with the code.
4. `validate.mjs`, a copy of the one in `evals/v1` that knows these projects, checks commits, paths, line bounds, overlaps, unique ids and all counts. It passes.

```
node evals/find-new/validate.mjs --root fd=<dir> --root sqlite-utils=<dir> --root jsoup=<dir> \
                                 --root miniflux=<dir> --root lobsters=<dir> --root actual=<dir>
```

`bench/score.ts` and `bench/find.ts` take the file with `--questions evals/find-new/questions.json` and the same `--root` arguments. Neither was run, because that would have run the search; only the form was compared with what they read.
