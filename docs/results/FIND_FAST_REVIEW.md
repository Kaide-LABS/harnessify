# Review of the faster search (`feat/find-fast-2`, `b90e683`)

26 December 2026. On `review/find-fast-2`: `b90e683` joined with `main` (`9669ea0`, no conflict) and two small repairs. Tried by hand on Linux with the real Claude Code 2.1.358 and older ones against a local stand-in for the model; nothing was paid. **Windows was tried only by the online tests.** `labels/v1` was not opened.

**The commit that may be merged: `64ef03a4af304f16ec48708472c1b76944d33754`** (this report on top changes no code).

## What I tried, and saw

- **Money.** A `claude` started early and not needed sent no question and no code. Names, `--no-scout`, `get`, scout off, another destination and the day's limit reached start nothing. The limit held in 15 of 15 cases, also when the process died at once or between the turns. A password in the question and in a file was in neither request.
- **The person's settings.** With hooks, memory files, an MCP server and thinking set, none reached the child. Other fields of their `CLAUDE_CODE_EXTRA_BODY` are passed on, as on main; only `thinking` is replaced. Plugins were not tried by themselves; `--safe-mode` is unchanged.
- **Nothing left running.** After SIGTERM, Ctrl+C, a closed terminal, and an MCP server ended in the middle, nothing was left, also with a stand-in that hangs. After `kill -9`, `claude` ends by itself: at once, or when its answer has come (as on main).
- **Old answers.** 260 questions through command and server, while files were deleted, renamed, ignored, replaced by links to outside, or changed with the old time stamp; also in a linked work folder, with a nested repository, and with git and hfy writing beside it: no old line, no hidden file.
- **Scout off:** 216 answers compared with main (five folders): the same but for the times in `--json`.
- **Versions.** 2.1.200 and 2.1.300 work with one process. 2.1.100 and 1.0.100 lack options that main needs too: plain search answers and says why.

## Repaired (each test fails without it)

1. **Kept code open to others.** Under a umask of 0, `.cache` and its file could be written by every user, who could then have had their code run. Now only the owner can. I found no other way in.
2. **Ctrl+C was not heard during a long update of the index** (new here, because hfy handles signals once `claude` is open). If 200 or more files have changed, the early `claude` is given up and started again when it is asked. Measured with 1,500 files: 7 ms, 439 ms before.

## Is "mark met" honest?

Yes by its rules, which were fixed first, and the report says that it is narrow. It is narrower than it sounds: **one place decides it** (47 of 86 found; 46 would have missed). In 9 of the 34 questions the model is never asked; in the 25 where it is, the loss is 2.4 points, not 1.9. One run can not tell that from chance. The mark also does not count extra lines, though choosing more makes it easier to meet.

**What the lower precision means for a person** (34 questions, stored runs):

| | before (three rounds) | now |
|---|---:|---:|
| lines given, mean / median | 57 / 40 | 75 / 69 |
| the same, only where the model was asked | 48 / 37 | 72 / 69 |
| share that is needed | about half | about a third |

So about 18 lines more to read for a question, nearly all not needed, for an answer 3.6 s sooner. Nothing wrong is shown, and the size limit of an answer still holds.

**I would merge now**, not only together with `feat/find-order`: the extra lines are a cost, not harm. But `feat/find-order` should follow soon; if it does not come, decide about thinking again.

## Tests

- **Here:** full suite in three parts side by side: 1,549 tests, 1,494 passed, 55 skipped, 0 failed. Types clean (limit, scout, mcp, collect).
- **Online on `64ef03a`:** "unit tests" ([51996991956](https://github.com/Kaide-LABS/harnessify/actions/runs/51996991956)): 34 of 37 jobs green, Linux and Windows all, and `scout` on macOS, which holds the test of repair 2; none red. Three on macOS (`layer`, `check-skills`, `setup-and-mcp`): **got no machine** and were cancelled, so repair 1 was not tried there. "mirror" and "time of the plain search" are green.

## Fix later

- `feat/find-order` conflicts with repair 2 in one place, `update` in `src/index.ts`: keep its loop and pass `much` on to `tryUpdate`.
- An early `claude` contacts its provider's address when it starts, even if it is not needed: no question, no code.
- If a version does not report thinking tokens, the time line says "0 of them thinking", also where thinking was on (as on main).
- A server that lost the open process twice in a row uses two calls for each question until it is started again.
- By reading only: after one `sudo hfy`, `.cache` belongs to root, and the person's own hfy can not renew it (slower, not wrong).

MERGE VERDICT: YES
