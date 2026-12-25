# Harnessify

Cut the tokens an AI coding agent spends reading, without making its answers worse.

A cheap model does the reading and searching. Plain code fetches the exact text and checks it. The strong model gets short pointers plus real evidence. Works with any provider, as a command line tool and an MCP server.

**Status: planning.** Nothing is built here yet. See [PLAN.md](PLAN.md). The first job is to measure whether the saving is real.

The full spec / swarm / review stack that used to be called Harnessify now lives in [Kaide-LABS/kstack](https://github.com/Kaide-LABS/kstack).

Apache-2.0.

## The retrieval core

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

The index lives in `<repo>/.hfy/index.db` (override with `--db` or `HFY_DB`). If a part of that path inside the repository is a symlink, or the index file itself is one, it is refused before anything is opened or written, because a cloned repository could ship one that points at a file of yours. Links outside the repository are followed, as on macOS, where `/tmp` is one. Tests: `npm test`. CI runs them on every push.

### How a question is answered

1. **Kind of question.** "What calls X" is answered with the lines around each call of X. "What does X do" is answered with the whole definition of X. Everything else is ranked. A question counts as "what calls X" only if its wording clearly asks for callers and X is a name from the code; in doubt it is ranked.
2. **Candidates.** About 80 chunks from an inverted index (SQLite FTS5, BM25 over text, symbol name and path), plus the definitions and mentions of names written in the question. Who mentions a name is stored at build time in a `refs` column. For "what calls X" every code file that holds the name is read (at most 3,000), with strings and comments of 11 language families left out.
3. **Scoring.** Every candidate is read live and scored with all the question's words. Tests, prose and import blocks are marked down, unless the question asks for them. What the best 16 chunks call gains a quarter of their score.
4. **Stopping.** The budget is a ceiling, not a target. A hit is added while `its score / best score > tokens used / patience` (patience is 4,000). Higher patience gives more recall and less precision.
5. **Pack.** Live lines from disk, with ids, paths, line ranges and hashes, in order of path and line. It lists the words and names of the question that occur nowhere in the index, as a plain fact: hfy gives no verdict on whether the thing exists. For callers and definitions it says how many were found and how many are shown, and "none found" comes with what was searched. "None found" is said only if every file that holds the name was read and the name stands in code nowhere but in definitions and imports, and nowhere as `name(` in a string, a comment or a declaration. Otherwise the answer says "no certain call" and lists the places, because in Ruby, Kotlin, Scala and Swift a call needs no brackets, and the scanner can misread a file. A definition whose end is a guess is marked END UNCERTAIN. A definition that does not fit is shown from its start, marked CUT, with the other members and their lines. Lines that look like instructions to an AI are replaced in place.
6. **Fetch.** OK, MOVED (the same text at other lines, or in a renamed file) or STALE (changed, gone or not allowed; nothing is served). If the cited text had copies in the file and one copy was edited, the answer is STALE.

Files are only read inside the repo: symlinks that leave it, `..`, `.git` and anything that is not a regular file are refused. `fetch` also refuses files that git ignores, such as `.env`, since the index never lists them. If there is a repository but git gives no answer (it belongs to another user, it is damaged, git is not installed, or `git ls-files` fails or gives a list that can not be right), files whose names look like secrets are refused, and so are files that start with a dot, apart from a few harmless ones. Every answer then carries a warning. An ignored file with an ordinary name, or a module such as `secrets.py`, can still be shown.

What the caller lookup does not see: calls made by a name in a string, through reflection or from templates and other files that are not code; calls without brackets (Ruby, Kotlin, Scala, Swift) are listed as places that can be calls, not counted as calls. It matches names, not types: calls of another function with the same name are listed too, and `readCloses` and `read_closes` count as one name.

### Complexity

L = lines, F = files, C = chunks, S = symbols.

| | time |
|---|---|
| full build | about linear in L (measured slope in the results document) |
| update | scan O(F), one stat per file, plus work that depends on the changed bytes only |
| query | at most 24 words x 3,000 postings, then about 100 to 300 chunks read and scored, whatever the size of the repo; for "what calls X", every code file that holds X. If every word is in 3,000+ chunks, the two rarest lists are read in full |
| fetch | O(lines of the file) |

Results: `docs/results/PHASE1A_RESULTS.md` (first version), `docs/results/PHASE1A_QUALITY.md` (second version), `docs/results/SEARCH_FAULTS_REPORT.md` (faults fixed after the final review). To score any question file: `bench/score.ts`.
