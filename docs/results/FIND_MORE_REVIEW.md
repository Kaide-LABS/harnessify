# Review of `hfy find`: more places and three repairs

Code `b0c4662` on `feat/find-more` against `main` (`a6249b8`), by a separate reviewer, on Linux, with a stand-in scout; no real model was asked.

**In plain words:** no blocker. Everything that was hidden before is still hidden, and the seven forms and a password typed as `password: ...` are no longer sent. The price: a question with a colon behind `password`, `token` or `auth` loses the next word, and then the search is sometimes worse.

## Blockers

None.

## What was checked

| | Result |
|---|---|
| **1. Quoted texts** | 1.5 million random lines, and 6.4 million lines of 8 public projects (files over 400 kB left out): the same quoted texts as the old pattern. 900,000 random blocks of several lines, in all three kinds of file: nothing less hidden. Only a stray carriage return or U+2028 behind a backslash is read differently. Hostile text: 2,100 pairs of signs, 40,000 long, at most 0.02 s; 150,000 times `\"` under 0.5 s, before 48 s |
| **My list** | 54 forms, 528 values. The old code sent something in 13 forms, the new one in 2: `"Key": "correct horse 9"` (blanks) and `Sign in as admin / ...` (a sentence). I had seen the diff before I wrote the list, so it is not blind |
| **2. The typed question** | Through the real command, written in three ways: the password is in no prompt, on no screen, and in no file of the home, state, project and temporary folders. Questions without `:` or `=` stay as they are, also all 40 in `bench` and `docs`. With them: see "Fix later" 1 |
| **3. Seven forms** | In the 6.4 million lines 6 changed: 5 passwords, 1 harmless cache key. Of 49 harmless snippets chosen to provoke it, 25 lost a word, such as `"key": "ctrl+alt+1"`; the names stay |
| **4. Limit of 8** | 24 and 30 picks: 8 kept. Doubles become one. Wrong piece, lines, order or anchor: refused. No JSON: one repeat, then the plain search. Each printed line was on disk |
| **5. Tests** | On `e49fa43` two new tests fail; of the third I ran one of its 18 texts there: 48 s, and 5 s are allowed for all. Suite: 908, 870 pass, 37 skipped, 1 failed while three parts ran side by side (`measure ... under 10 seconds`); alone it passes in 3 s. The 6 scout tests with Claude Code itself pass. Types of both folders pass |
| Online, `b0c4662` | Run 51947501421: all 16 jobs green, among them the scout on Windows and macOS |
| **Joining** | No conflict; the joined code is that of the branch |

## 6. Why a question takes 17 to 23 s on the laptop (a finding, not measured there)

- **Two starts, one after the other:** Claude Code is started for the names and again for the picks, a third time after an unusable answer.
- **Start-up alone is not slow on every Windows:** the online test with one start took 0.6 s there and 0.2 s on Linux. Here 0.2 to 0.3 s pass until the request and under 0.1 s from the answer to the end. A virus scanner that reads the large program (326 MB here) may cost more on the laptop; a guess.
- **Shell:** `claude.exe` is started directly; `claude.cmd` (npm), if first on the PATH, through `cmd.exe`.
- **Flags:** none limits the thinking; the request says effort "medium". So most of the 7 s in the cloud is probably the model.
- **Waiting for the end:** `run` waits until the program and all that holds its output have closed. Little here; there not known.
- **To find out there:** time `claude --version` and `hfy find --no-scout "..."`, and compare `duration_ms` with `duration_api_ms` in Claude Code's JSON answer.

## Fix later

1. `auth:sanctum`, `auth.ts:45`, `password: length` lose what is behind the colon, also with `--no-scout`, where nothing is sent. In 16 questions written to provoke it the deciding file was among the pieces 15 times before and 12 times now; with a path and line number it stayed. No blocker: it needs a colon or `=`, `docs/FIND.md` says it, and it errs on the safe side. Tried: let a word of small letters only and a line number behind a file name stay: 15 of 16 again, the tests for passwords pass. Its price: `password: hunter fails` is sent.
2. Still sent from a question: `password: "Winter2024! fails` (quote not closed), `--password ...`, `-u me:...`. Say so in `docs/FIND.md`.
3. The word "removed" itself is searched for; leave it out of the search.

## Not checked

A real model, so neither the 88% nor whether the scout picks well; Windows and macOS by hand; private projects.

MERGE VERDICT: YES
