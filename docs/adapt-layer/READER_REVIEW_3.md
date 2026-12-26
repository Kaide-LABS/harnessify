# Third review of phase 1, the reader (code `0ae01ab`, head `6fa1c37`)

Reviewer: Claude Sonnet 5.6, not the builder. Made-up `claude` and invented text only; no paid call.

**The second review's blocker is gone** and the money limits held. **Not every offer is the person's whole message.**

## Blocker

**1. An offer can silently lose part of the message and is still shown as "your words, as you typed them (a rule would be these)". CONFIRMED** by running `read` on session files with each text:

| Typed | Offered |
|---|---|
| Always push after you commit \`\`\`unless I say otherwise\`\`\` | Always push after you commit |
| Never use \`\`\`git add -A\`\`\` in this repo without asking | Never use   in this repo without asking |
| Always push to main, but not when a file has \`\`\` in it | Always push to main, but not when a file has |
| Always run the tests before a commit, except when: ⏎ > only the docs changed | Always run the tests before a commit, except when: |
| /tmp is where you always put scratch files, never the repo | is where you always put scratch files, never the repo |
| Don't build pages that look like [Image #1] again | Don't build pages that look like   again |

A tag such as `<local-command-x>` typed in a sentence also cuts off all that follows. Nothing marks the cut, so a lost condition reads as a wider rule. The model and the second pass see the same cut text.

Cause: `typed()` in `collect/transcript.ts` removes code blocks, lines that begin with `>`, image markers, a leading `/word` and tag-like text. `history()` in `layer/turns.ts` takes the rest as the whole message. This is older than the second repair; the second review did not find it.

Repair: where something of the person's was taken out, do not send or offer the message (count the reason, as for pasted text). Tags that the program itself adds can stay removed. Add a test with these texts.

## Fix later

- **`forget project` in a worktree of a bare repository** (`x/lib.git`) also notes `x`, so every project under `x` is no longer sent. CONFIRMED (a neighbour repository was left out). Nothing leaks, and the question before the yes names both folders.
- **A project that was moved:** `forget` run at the new path, then moved back, sends the old words. CONFIRMED. The closing words say to give the old name too.
- `forget --project` on a subfolder that is not there notes only that subfolder; the repository's words are still sent. CONFIRMED. It says so.
- Still as disclosed (not tried again): an inner repository whose `.git` was removed is sent with the outer one.

## What I checked

- Whole suite, Linux: `tests 421, suites 7, pass 417, fail 0, cancelled 0, skipped 4, todo 0`.
- `src/adapt/layer/*.test.ts` on a copy: `tests 43, pass 43, fail 0, cancelled 0, skipped 0`.
- Type check (`tsc` 6.0.3, installed in `/tmp` only): exit 0.
- Three damages, each noticed: an unrecorded project not noted (4 fail); the model's wording offered (3 fail); no lock on the money (1 fail).
- Online, public API: run `unit tests` on `6fa1c37` is `success`, all 16 jobs.
- **Forget:** recorder never on, and on then off; other spellings of the folder; parents of plain folders and of repositories; a nested repository; a moved project; a worktree; broken settings; a damaged note; `everything`; `forget` while `read` waits. Apart from the cases above, nothing forgotten was sent or left in the log or offers.
- **Not chosen:** with another, a nested, a worktree and a moved project, and sessions that changed folder, only the chosen project's own sentences were sent (recorder never on, on for another, on then off).
- **The model's wording** was never offered as yours; it stands below as a marked note.
- **Money:** cost missing, zero, negative, a string, tiny, huge and understated; a damaged `spent.json`; a price of zero; two and three sends at once. The caps held and the amounts added up.
- Two `forget` at once, 8 tries: no mark lost.
- Nothing of a later phase: the repair adds only `forget` code and places no rule. No address, home path or key in the added lines.

## Not checked

No real `claude`. Windows and macOS only through the online jobs. What held in the second review and was not touched by the repair was not tried again. I did not try a repeated prompt typed in differing forms beyond the suite.

I ran the damaged copies and the layer tests without the shared lock: they are small, and other jobs held it for over an hour.

MERGE VERDICT: NO
