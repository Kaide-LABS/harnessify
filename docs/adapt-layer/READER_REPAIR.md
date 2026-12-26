# Adapt, phase 1 (the reader): repair after the review

Code `5109d58` on `feat/adapt-reader`; the online tests are green there. The blocker and every "Fix later" point are repaired. All cases are made up; the real `claude` was not called.

**Use** (in a terminal of its own, not inside Claude Code): `node --no-warnings src/adapt/collect/cli.ts read --once`. To send, type what the question shows, for example `yes 4821`.

| Fault | Before (same made-up case) | After |
|---|---|---|
| **Blocker:** words of another or unknown place go out with project A | Sent: words of a deleted repository, a moved one, a session begun in a deleted one, a link, a worktree | All left out and counted. Recorder and reader use one rule (`tie`) |
| Same, next to it: another source whose folder is gone; a text the filter had masked | Both sent | Both left out |
| Quote cut so that it says the opposite or less (12 cases) | 10 offered | 0 offered |
| "Always …" and "Never …" (or "tabs" and "spaces") become one offer | 1 offer "Always …" with 2 quotes | 2 offers, 1 quote each; no check moves |
| Wishes for less care (7); a package nobody typed (2) | 5 and 2 offered | 0 and 0 |
| Gateway set in the folder the call uses, not the recorder's | Call made | Nothing sent |
| Forgotten event, project or everything | Sent again | Not sent |
| A `yes` written before the question; `CLAUDECODE` unset below Claude Code | Sends; accepted | Nothing sent; refused (Linux, macOS) |
| Program reports cost 0, cap 0.03 | 10 calls, spent 0.0000 | 2 calls, spent 0.0172 |
| `forget everything` gives back the 1.00 dollar | Yes | No |
| Quoted turns of one wish in the second pass | 40 | 10 |
| Old log lines; a `forget` of one thing; Ctrl-C; "turns sent" after an early stop | Stayed until `read`; numbers deleted; offers lost; all turns | Go at any command or session start; numbers stay; offers in `offers.txt`; turns really sent |

**Tests.** Whole suite on Linux: `tests 409, pass 405, fail 0, cancelled 0, skipped 4`. The reader's folder: `tests 31, pass 31, fail 0, cancelled 0, skipped 0`. Type check clean. `repair.test.ts` has a test for each row; all 17 failed on the old code. 15 deliberate damages, all noticed.

**Requirements.** R4: only typed shapes are sent. R5: false or cut quotes give no offer. R6: names nobody typed are dropped. R7: no trait in a rule. R8: no facts, no wish for less care. R9: only the confirmed account, route and chosen projects. R10: logged before each call. R11: caps hold, also with no cost reported. R12: nothing without the yes. R13: a new source is one file.

**Where this differs from the plan or from before**

- **Worktrees are now left out by the recorder too.** It kept them until now; one of its tests and the guide changed.
- **A "not", a condition or an exception, or another language:** the offer is your whole sentence, or nothing. A check stays only on a bare "never …", or a "… before …" rule. So expect fewer offers and fewer checks, and differently worded "never" wishes no longer add up. The phase 1 measurement will show it.
- The yes carries a number. `forget` of everything keeps two notes without words (`forgotten.json`, `spent.json`).

**Limits and not tried**

- A folder deleted and made again under the same name, or an inner repository whose `.git` was removed, is taken for what is there now.
- **A project reached through a link is left out whole, if Claude Code records the path through the link.** Not tried with the real program, and not on a real Windows or macOS computer. The count on the screen would show it.
- The word lists are English and incomplete. A "not" two sentences away is not seen. A sentence with no such word is still offered in the model's words, which can drop a detail such as a place.
- The parent check can be escaped by a program that detaches itself; Windows has none. A gateway set only in an administrator's settings file is not looked for.
- The two reader prompts have still never met a real model.
