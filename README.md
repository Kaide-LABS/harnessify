# Harnessify

Cut the tokens an AI coding agent spends reading, without making its answers worse.

A cheap model does the reading and searching. Plain code fetches the exact text and checks it. The strong model gets short pointers plus real evidence. Works with any provider, as a command line tool and an MCP server.

**Status: planning.** Nothing is built here yet. See [PLAN.md](PLAN.md). The first job is to measure whether the saving is real.

The full spec / swarm / review stack that used to be called Harnessify now lives in [Kaide-LABS/kstack](https://github.com/Kaide-LABS/kstack).

Apache-2.0.

## Size of a change: `hfy-limit measure`

Counts how much code a commit, a branch or the uncommitted work adds, in units (about one per word, number or symbol), with tests and other code apart. Moved, renamed, re-indented and re-wrapped code counts nothing. No model, no network, no state.

```
hfy-limit measure --base main                      # the working tree against main
hfy-limit measure --base HEAD~1 --head HEAD        # one commit
hfy-limit measure --base main --max-units 2000     # exit code 1 above 2,000 units, for CI
```

It prints one line of JSON. Findings with `"blocking": true` (code that says it is not written yet, a source file that cannot be read, tests removed or skipped) are the ones worth stopping for; every other finding and every note is only a hint. An error, also a git that does not answer within 60 seconds, is one sentence and exit code 2.

**Known limits.** The number can be made smaller on purpose. Packed or encoded code costs little (a program of 3,300 units then counts 6 to 725) and is not pointed out, nor is a program written into file names. Not seen either: files git ignores through `.git/info/exclude` or a git setting, work that is stashed, on another branch, or staged and then removed, changes inside a submodule, and most programs in a document file (the note `code-in-docs` finds the plain ones). Code in a file that is named like a test is not limited; it is charged when product code imports it, but that is seen only in JavaScript, TypeScript and Python, not in Rust, Go, Java, C#, Swift or PHP. Its size is shown apart in every case.

The rules are in `docs/writing-limit/SPEC.md`; what is built and how it was checked is in `docs/writing-limit/BUILD_1_2.md`, `docs/writing-limit/COUNTER_FIXES.md`, `docs/writing-limit/REVIEW_FIXES_1_2.md`, `docs/writing-limit/BUILD_3_4.md` (the budget of a task), `docs/writing-limit/JOINED_1_4.md`, `docs/writing-limit/FIXES_REVIEW_2.md` and `docs/writing-limit/FIXES_REVIEW_3.md`.

## The writing limit in Claude Code

`hfy-limit on` switches it on for a folder, `hfy-limit off` off again: Claude states how large a larger job will be, is told a budget, and is refused what goes above its own estimate, but never below about 150 lines. After an update of this repository `on` is typed again. It is off by default, and it has not been shown yet that it saves anything. The guide is `docs/writing-limit/USE.md`; how it was built and tried is in `docs/writing-limit/BUILD_5.md` and `docs/writing-limit/FIXES_REVIEW_5.md`.

## The retrieval core (branch `feat/index-v2-quality`)

Deterministic code only. No model calls, no paid dependencies. Node 22.18+ (`node:sqlite` with FTS5). Run the TypeScript files directly, no build step.

```
hfy index                     # full build (also what `update` does on an empty index)
hfy update                    # only changed, new, deleted and renamed files are touched
hfy pack "where do we hash the PRD" --budget 8000 [--json] [--no-update]
hfy fetch E1a2b3c4d           # exact current lines of a piece of evidence, by the id printed in the pack
hfy fetch E3 --pack 12        # the third range of pack 12
hfy fetch src/osa/lock.ts:75-87
hfy stats
```

The index lives in `<repo>/.hfy/index.db` (override with `HFY_DB`). Tests: `npm test`. CI runs them on every push.

### How a question is answered

1. **Kind of question.** "What calls X" is answered with the lines around each call of X. "What does X do" is answered with the definition of X. Everything else is ranked.
2. **Candidates.** About 80 chunks from an inverted index (SQLite FTS5, BM25 over text, symbol name and path), plus the definitions and mentions of names written in the question. Who mentions a name is stored at build time in a `refs` column, so finding callers is a lookup and not a scan of the repo.
3. **Scoring.** Every candidate is read live and scored with all the question's words. Tests, prose and import blocks are marked down, unless the question asks for them. What the best 16 chunks call gains a quarter of their score.
4. **Stopping.** The budget is a ceiling, not a target. A hit is added while `its score / best score > tokens used / patience` (patience is 4,000). Higher patience gives more recall and less precision.
5. **Pack.** Live lines from disk, with ids, paths, line ranges and hashes, in order of path and line. It lists query words that occur nowhere, and says NO STRONG MATCH if a named symbol is missing, if words that matter are missing, or if no single place holds half of the question. The last ground also fires on many real answers. Lines that look like instructions to an AI are replaced in place.
6. **Fetch.** OK, MOVED (the same text at other lines, or in a renamed file) or STALE (changed or gone; nothing is served). If the cited text had copies in the file and one copy was edited, the answer is STALE.

Files are only read inside the repo: symlinks that leave it, `..` and `.git` are refused.

### Complexity

L = lines, F = files, C = chunks, S = symbols.

| | time |
|---|---|
| full build | about linear in L (measured slope in the results document) |
| update | scan O(F), one stat per file, plus work that depends on the changed bytes only |
| query | at most 24 words x 3,000 postings, then about 100 to 300 chunks read and scored, whatever the size of the repo. If every word is in 3,000+ chunks, the two rarest lists are read in full |
| fetch | O(lines of the file) |

Results: `docs/results/PHASE1A_RESULTS.md` (first version), `docs/results/PHASE1A_QUALITY.md` (this version). To score any question file: `bench/score.ts`.
