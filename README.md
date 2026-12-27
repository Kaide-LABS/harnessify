# Harnessify

Small tools for people who let an AI coding agent work on their project. The aim is to cut the tokens the agent spends reading and writing without making its work worse. Early tests are promising, but **that aim is not proven yet**, see below. Harnessify calls no model unless you switch the scout on for a project.

## Early results

- **Reading: 20% cheaper** with the search, on two small jobs, with every result right.
- **Writing and thinking: 37% cheaper** for the whole job with a token budget, on six small jobs. This is an experiment and not yet in the tool.

This is early testing. We are confident that savings will continue in larger tests, which come next. The two were tested separately, and the budget was set from earlier runs of the same jobs. [The numbers and their limits](docs/results/EARLY_SAVINGS.md).

## What works today

| What | In plain words |
|---|---|
| Search | finds places in a project and gives the exact current lines, on the command line (`hfy find`) or inside Claude Code and other AI tools (`hfy on search`, [START_SEARCH.md](docs/START_SEARCH.md)) |
| Writing limit | limits how much code Claude Code may write for a task, switched per folder |
| `hfy cost` | shows what your Claude Code sessions paid for ([COST.md](docs/COST.md)) |
| `adapt check-skills` | lists what Claude Code loads and what of it runs by itself ([CHECK_SKILLS.md](docs/CHECK_SKILLS.md)) |

## Tested only by us

- Everything here was tested by the people and agents who built it, not by outside users.
- Installing from GitHub, switching on, switching off and removing were tried by hand on Linux only. On Windows and macOS automatic tests do the same with a packed copy; nobody has tried it there by hand.
- The search was tried in real Claude Code sessions, a few dozen short tasks in public projects ([what came out](docs/results/PLUGIN_FIND.md)); those tasks were too few to measure a saving. A later test of whole jobs is under Early results. OpenCode connects to it. It was not tried in Cursor.

## What is not proven

- **The pass marks of the search were not met** ([measurements](docs/results/PHASE1A_QUALITY.md)). On the questions kept apart from tuning it found 36.1 percent of the wanted places where the mark is 55, with a precision of 9.4 percent where the mark is 25, at a budget of 8,000 tokens. Questions about a name do much better than questions that describe behaviour in other words (8 of 9 against 5 of 27 on that set). Limits of these numbers: a small set (27 questions), code only, measured on an earlier version of the search that was not measured on this set again after later fixes.
- The writing limit has **not been shown to save anything**.
- **A saving on larger or longer jobs has not been measured**, and none is promised.

## Install, switch on, switch off, remove

You need Node 22.18 or newer (not 23.0 to 23.4).

```
npm install -g --allow-remote=root https://github.com/Kaide-LABS/harnessify/archive/refs/heads/main.tar.gz
hfy features        # what there is; after the install everything is off
hfy on search       # or: hfy on limit, in the folder it is for
hfy off search
hfy remove          # or: hfy remove --data, to delete the saved data too
```

Use `hfy remove`, not `npm uninstall` alone. The guides: [INSTALL.md](docs/INSTALL.md) for each system, step by step; [MCP.md](docs/MCP.md) for the search in other AI tools; [USE.md](docs/writing-limit/USE.md) for the writing limit.

The full spec / swarm / review stack that used to be called Harnessify now lives in [Kaide-LABS/kstack](https://github.com/Kaide-LABS/kstack). Apache-2.0.

## Size of a change: `hfy-limit measure`

Counts how much code a commit, a branch or the uncommitted work adds, in units (about one per word, number or symbol), with tests and other code apart. Moved, renamed, re-indented and re-wrapped code counts nothing. No model, no network, no state.

```
hfy-limit measure --base main                      # the working tree against main
hfy-limit measure --base HEAD~1 --head HEAD        # one commit
hfy-limit measure --base main --max-units 2000     # exit code 1 above 2,000 units, for CI
```

It prints one line of JSON. Findings with `"blocking": true` (code that says it is not written yet, a source file that cannot be read, tests removed or skipped) are the ones worth stopping for; every other finding and every note is only a hint. An error, also a git that does not answer within 60 seconds, is one sentence and exit code 2.

**Known limits.** The number can be made smaller on purpose. Packed or encoded code costs little (a program of 3,300 units then counts 6 to 725) and is not pointed out, nor is a program written into file names. Not seen either: files git ignores through `.git/info/exclude` or a git setting, work that is stashed, on another branch, or staged and then removed, changes inside a submodule, and most programs in a document file (the note `code-in-docs` finds the plain ones). Code in a file that is named like a test is not limited; it is charged when product code imports it, but that is seen only in JavaScript, TypeScript and Python, not in Rust, Go, Java, C#, Swift or PHP. Its size is shown apart in every case. In a task (`hfy-limit check` and `close`), after a merge of a large old branch with the strategy `ours`, or after deleting merged files or parts of them, lines of the task that also stand there may be free. That is so whenever the task takes merged code out: rewrites, deletes or replaces it. After `git merge --squash` git keeps no trace of a merge, so what it brought in counts as the task's own. The check needs a temporary folder it can write to.

The rules are in `docs/writing-limit/SPEC.md`; what is built and how it was checked is in `docs/writing-limit/BUILD_1_2.md`, `docs/writing-limit/COUNTER_FIXES.md`, `docs/writing-limit/REVIEW_FIXES_1_2.md`, `docs/writing-limit/BUILD_3_4.md` (the budget of a task), `docs/writing-limit/JOINED_1_4.md`, `docs/writing-limit/FIXES_REVIEW_2.md`, `docs/writing-limit/FIXES_REVIEW_3.md`, `docs/writing-limit/FIXES_REVIEW_1_4_C.md` and `docs/writing-limit/FIXES_REVIEW_1_4_D.md`.

## The writing limit in Claude Code

`hfy on limit` (or `hfy-limit on`) switches it on for a folder, `hfy off limit` off again: Claude states how large a larger job will be, is told a budget, and is refused what goes above its own estimate, but never below about 150 lines. After an update of Node or Harnessify type `hfy on limit` again. It is off by default. The guide is `docs/writing-limit/USE.md`; how it was built and tried is in `docs/writing-limit/BUILD_5.md` and `docs/writing-limit/FIXES_REVIEW_5.md`.

## `adapt`: how you work with Claude Code

One command for all of it. Everything is off until you switch it on. The recorder keeps labels from fixed lists, never your words. Only `adapt read` sends what you typed, after your own yes (`adapt check-skills` may look up names of packages, if you installed its second checker). On Windows, or if you do not program, begin with [docs/adapt/START.md](docs/adapt/START.md).

```
adapt check-skills           # what Claude Code loads here, and what of it runs by itself (docs/CHECK_SKILLS.md)
adapt on history             # the recorder, labels only: then `adapt count` says how often you correct Claude (docs/adapt/USE.md)
adapt start --numbers        # the mirror: what each request costs before your first word
adapt read --once            # the reader: what you keep saying; asks a small model, at most 1.00 dollar in all
adapt sizes                  # how big your jobs were, in numbers
adapt servers                # connected servers and claude.ai connectors: on or off, cost, use, take away; check-servers: what they send
adapt forget everything      # removes all that adapt keeps
```

`hfy adapt ...` does the same as `adapt ...`. Without installing: `node --no-warnings src/adapt/main.ts` in place of `adapt`, in the folder of this repository. `npm link` there makes the command.

## One job, counted: `hfy job`

`hfy job run REQUEST_FILE` gives Claude Code one job with a short text that asks for few tokens, and says at the end what the job really used. It has not been shown that the text saves anything. See [JOB.md](docs/JOB.md).

## Cheap helpers that look and run: `hfy scout`

`hfy scout on` gives one project of Claude Code two helpers on a cheap model: a `reader` that answers with pointers into the code, and a `checker` that runs one test or build command and reports what failed. `hfy scout on` shows what it will do and asks first. `hfy scout off` puts back what was there, `status` says what it can promise. What the two helpers cost is not counted and not limited: the $1 a day holds only for questions to `find`. It is off by default, and it has not been shown that it saves anything. See `docs/results/SCOUT_BUILD.md`.

It also lets `hfy find "<question>"` ask a cheap model where to look when the index alone can not answer; plain code checks every place and prints the live lines. `hfy get <key>` prints them again. What is sent where, and how to use another provider: `docs/FIND.md`. Only a person can switch it on: in a shell that Claude Code started, `hfy scout on` refuses. `hfy log` shows in numbers how the last days' questions were answered.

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
2. **Candidates.** About 80 chunks from an inverted index (SQLite FTS5, BM25 over text, symbol name, path and the names of the class and function a chunk lies in; what stands outside functions is cut in blocks of at most 14 lines), plus the definitions and mentions of names written in the question. Who mentions a name is stored at build time in a `refs` column. For "what calls X" every code file that holds the name is read (at most 3,000), with strings and comments of 11 language families left out.
3. **Scoring.** Every candidate is read live and scored with all the question's words. Tests, prose and import blocks are marked down, unless the question asks for them. What the best 16 chunks call gains a quarter of their score.
4. **Stopping.** The budget is a ceiling, not a target. A hit is added while `its score / best score > tokens used / patience` (patience is 4,000). Higher patience gives more recall and less precision.
5. **Pack.** Live lines from disk, with ids, paths, line ranges and hashes, in order of path and line. It lists the words and names of the question that occur nowhere in the index, as a plain fact: hfy gives no verdict on whether the thing exists. For callers and definitions it says how many were found and how many are shown, and "none found" comes with what was searched. "None found" rests on the plain text, in no language in particular: it is said only if the name, as a whole word, stands in one place in all files that git does not ignore, also those that are not indexed. It says that nothing was found outside that place and shows its line, so it is true whatever the line is, and it speaks of a definition only if the index lists one. If that place can itself be a call, the answer is the weaker one. The same sentence says how many files these are, and names what was not looked at: what git ignores, packed files, and files outside the index whose names look like secrets. A comment, a string, an import or a line in a README is enough to weaken the answer, and so is any other file that can not be looked at (missing, not readable, above 5 MB, beyond 100 MB of files outside the index in all, left out because of its name, in a folder that is not searched). Then it says "no certain call", names the places, the likeliest first, and says that some of them may be calls, or it names what was not looked at. Upper and lower case, `_`, and marks such as `?`, `!`, `=` and `$` do not count; `getName` and `name` are taken for the same in Java, Kotlin, Scala and Swift, and `my-box` for `MyBox`. A definition whose end is a guess is marked END UNCERTAIN. A definition that does not fit is shown from its start, marked CUT, with the other members and their lines. Lines that look like instructions to an AI are replaced in place.
6. **Fetch.** OK, MOVED (the same text at other lines, or in a renamed file) or STALE (changed, gone or not allowed; nothing is served). If the cited text had copies in the file and one copy was edited, the answer is STALE.

Files are only read inside the repo: symlinks that leave it, `..`, `.git` and anything that is not a regular file are refused. `fetch` also refuses files that git ignores, such as `.env`, since the index never lists them. If nothing says which files are private, because git gives no answer (the repository belongs to another user, it is damaged, git is not installed, or `git ls-files` fails or gives a list that can not be right), because a repository around the folder ignores all of it, or because there is no repository, files whose names look like secrets are refused, and so are files that start with a dot, apart from a few harmless ones. Every answer then carries a warning (without a repository: only if such a file was left out). An ignored file with an ordinary name, or a module such as `secrets.py`, can still be shown.

What the caller lookup does not see: calls that do not write the name (by a framework, an operator, or a name put together at run time). A name in a string, a template or another file that is not code is listed as a place, not as a call; calls without brackets (Ruby, Elixir, Kotlin, Scala, Swift) are listed as places that can be calls, not counted as calls. It matches names, not types: calls of another function with the same name are listed too, and `readCloses` and `read_closes` count as one name.

### Complexity

L = lines, F = files, C = chunks, S = symbols.

| | time |
|---|---|
| full build | about linear in L (measured slope in the results document) |
| update | scan O(F), one stat per file, plus work that depends on the changed bytes only |
| query | at most 24 words x 3,000 postings, then about 100 to 300 chunks read and scored, whatever the size of the repo; for "what calls X", every code file that holds X. If X stands in one place only, the words of all files are asked for too; they are read once, when the first such question comes. If every word is in 3,000+ chunks, the two rarest lists are read in full |
| fetch | O(lines of the file) |

Results: `docs/results/PHASE1A_RESULTS.md` (first version), `docs/results/PHASE1A_QUALITY.md` (second version), `docs/results/SEARCH_FAULTS_REPORT.md` (faults fixed after the final review) and `SEARCH_FAULTS_FIXES_2.md` to `_4.md`. To score any question file: `bench/score.ts`.
