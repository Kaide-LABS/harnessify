# Review of the job counter (`src/job`)

Branch `review/job-count`, from `2d57bb7`, with main `9669ea0` merged (one conflict, in `test.yml`; the tests of both sides stay). Real Claude Code 2.1.358 ran against a listener on the same computer, without a network. No paid call.

## Checked and seen

1. **The count is true.** Right with helpers (also in the background), two models, several results, a retry, `--resume` (also after another session or a kill), `--continue`, `--fork-session`, `--max-turns`, a dollar cap, an error and a connection that breaks off. The reader of `hfy cost` finds the same requests, input and output in the same records. Resumed sessions are counted as a whole, as JOB.md says.
2. **The request arrives whole** through standard input, never through a shell: quotes, `$(...)`, Windows line ends, other scripts, a dash at the start. Two exceptions are under Fix later.
3. **Stops.** Ctrl+C at the terminal gave the true count and left nothing running, before and after the repairs.
4. **Privacy.** The history holds no request, name or path. Six jobs at the same time wrote six whole lines.
5. **Main.** `hfy cost` reads all old sessions, the job counter one new one; nothing is there twice that should go. The command could not start from an installed package.
6. **The documents** claim no saving.

## Repaired

Each has a test that fails without it, except where said.

- **`hfy job run` and `hfy job text`** work, also from an installed package. `node src/job/cli.ts` still does.
- **UTF-16 files** (Windows PowerShell's `>` writes them) reached Claude as nonsense. They are understood now; a file that is no plain text is refused before anything starts.
- **The added text contradicted some requests** ("no explanations", "at most 3 lines"). One new sentence says that the request counts where the two differ. **So the text is no longer word for word text A of SPEC.md**; a paid test of text A should use the new one. What a real model makes of it was not tried.
- **SIGTERM** lost the count, a **closed terminal** lost the history line, and a **SIGINT to this command alone** was ignored. All three now end the job, keep the line and leave nothing running.
- **A `claude.exe` in the project** would have been started on Windows. The test shows there that a plain start takes it and ours does not. Git is now found by main's safe way.
- **Helpers in folders below `subagents`** were left out of the requests (shown with made-up records).
- **The history** was readable by all users, could land in the project (relative `XDG_STATE_HOME`), and a cut-off last line spoiled the next. `hfy remove --data` deletes it now.
- **JOB.md** now names all that is kept and the limits below (no test).

## Tests

- **Here, on `0265694`:** full suite in four parts: 1,519 passed, 1 failed, 24 skipped. The failure is in the recorder (`src/adapt/collect/repair.test.ts`, "switched off, or forgotten"), which is the same as on main: its helper is stopped after 40 s, and on the full machine the test took 43 s. Alone it passed 3 of 3 here and on main, then its whole file, 29 of 29. Types clean in all five parts.
- **Online, on `0265694`:** "mirror" 4 of 4 green; "unit tests" 35 of 37 green, all of Linux and Windows. `scout (macos-latest)` and `check-skills (macos-latest)`: got no machine.
- **Main moved to `eaea1d8` meanwhile.** It merges without a conflict. On the joined code the types and the tests of `src/job` and `src/setup`, and `src/mcp/server.test.ts`, passed here; the full suite and the online tests did not run on it.

## Fix later

- Claude Code itself damages some letters that are not plain English in requests above about 64 KB. A plain `claude -p` does the same.
- A request that begins with a command such as `/clear` runs as that command and counts as done well.
- A request that broke off is in the tokens but not in the number of requests.
- After a closed terminal the figures can be "not known". After `kill -9` of this command nothing is counted and Claude Code goes on alone.
- Less than half a cent is shown as "0.00 dollars". `claude.cmd` from npm can not be started on Windows.

**Not checked:** Ctrl+C and a closed window on Windows, file rights and simultaneous jobs there, macOS for `src/job`, a real model.

May be merged: `02656949936da3b74098dba303f6081c01be4530` (after it only this report).

MERGE VERDICT: YES
