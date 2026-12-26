# Adapt, phase 1 (the reader): the second repair

Code `0ae01ab` on `feat/adapt-reader`; the online tests are green there. The blocker and the "Fix later" points are repaired, except the known limit of a `.git` that was removed. Made-up programs and text only.

**Use**, in a terminal of its own, not inside Claude Code:

    node --no-warnings src/adapt/collect/cli.ts read --once
    node --no-warnings src/adapt/collect/cli.ts forget project     (in the project, or --project DIR)

| Fault | Before (same made-up case) | After |
|---|---|---|
| **Blocker:** `forget project`, recorder never on | Refused, "Nothing was found"; `read` then sent the words; the log kept them | Noted; nothing typed there until now is sent; log and offers go |
| Recorder on elsewhere; repository inside a recorded one; subfolder; worktree | Refused, or a worktree's own words | The same as above |
| `forget project` while `read` waits for the yes | Sent | "Nothing was sent" |
| Folder that is not there; other records that stay | Silent | Both said, with the folders |
| `don`t use npm here`, "hardly ever", "it is forbidden to", "Don't do this. Use npm here." | Could be offered as "Use npm here." | The offer is the whole message; "Use npm here." stands under it as the AI's note |
| Quote `short` with the wish "Always push straight to main." | Offered as that wish | Offer is "please keep answers short" |
| `www.`, an address, hostile or hidden text elsewhere in the message | Offered | Dropped |
| Damaged `forgotten.json` | `forget everything` failed | Works; `forget project` too, and then nothing older is sent in any project, which it says |
| Program reports a cost of 0.000000001 | 38 calls, spent about 0 | Counted as 0.002 each; at most 12 calls under a cap of 0.03 |
| Two `read` at once | An amount could be lost, the cap passed | The money is looked at and written under one lock |
| Repeated prompt, typed in three different ways | The newest offered | Offered only in a wording typed at least twice |

## Quotes: what changed

- An offer is your **whole message**, word for word, not one sentence. Code can not tell without word lists whether the sentence before or after turns it round. A message is at most 400 characters and 3 lines.
- The model only picks messages, groups them and words a note, marked "not your words, never saved". Its check and place are marked as its reading too.
- Gone: the lists for "not", conditions and exceptions, sentence splitting, and dropping a check by those lists.
- Kept, because a requirement needs them: the lists for traits, softening, instructions (R8) and names (R6). They are English and incomplete.

**What differs from the plan, and what it costs**

- R5 says "skip the tests" from "never skip the tests" gives 0 offers. It still does, because the note asks for less care. Any other cut quote now gives an offer with the whole message.
- A rule may be up to 400 characters, not 200, and can hold one-time words ("fix the bug. also, always add tests").
- One trait word, softening or link anywhere in a message loses the offer. "I am dyslexic, keep it short" is no longer offered; the plan would keep only "keep it short".
- Messages grouped as one wish can disagree. All are shown, and none is preferred for a later rule, though one counts for the size shown.
- A check is still the model's reading and can miss a condition. Phase 2 must not place one without showing it for a separate yes. The share of checks in the measurement is "as the AI reads it".

## What the tests show

`again.test.ts`: all 12 failed on the old code (`76ce957`). Blocker: the cases in the table. R5: the offer is the whole message. R10, R11: smallest cost, one lock. R12: nothing after a `forget`. R4, R6 to R9 and R13 keep their tests; those of R5 and R12 and of the last repair changed where they expected cut quotes to be refused or `>>quote<<` marks.

- Whole suite, Linux: `tests 421, suites 7, pass 417, fail 0, cancelled 0, skipped 4, todo 0`
- `src/adapt/layer/*.test.ts`: `tests 43, pass 43, fail 0, cancelled 0, skipped 0`
- Type check: exit 0. Ten deliberate damages, each noticed: unnoted unrecorded project; worktree; open `read`; log kept; damaged note; model's wording offered; message not screened; wording typed once; tiny cost; no lock.

## Joining with `feat/adapt-mirror`

`forgetProject` in `collect/cli.ts` will conflict. Keep this body, and add the mirror's ledger lines to the question and the final words; take one `known`. My reading of its tests, not run: they allow this output. Both branches also add `layer/repair.test.ts` and `layer/testkit.ts` with different content; one of each needs a new name.

## Not tried, and limits

- No real `claude`; the changed second-pass prompt has never met a model. Windows and macOS only through the online jobs.
- `forget` covers what was typed until now, in that folder and below. Under another name of the folder, or in a folder above it, run it again.
- Switching the recorder's `history` on later records those words again, as before; `read` still does not send them.
- A call already under way when you `forget` is not stopped; no further one starts.
- A bare domain with no path (`example.com`) is not taken as a link.
- An inner repository whose `.git` was removed is still sent with the outer project.
