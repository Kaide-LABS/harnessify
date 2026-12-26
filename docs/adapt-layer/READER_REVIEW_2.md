# Second review of phase 1, the reader (code `5109d58`, head `76ce957`)

Reviewer: Claude Sonnet 5.6, not the builder. Made-up `claude` and invented text only; no paid call.

**The first blocker is gone** in my cases: a deleted inner repository, a session begun in one, a renamed parent, a link to outside, another repository's worktree and a relative folder were all left out. One disclosed limit remains (below). "Forgotten stays unsent" does **not** hold.

## Blocker

**1. `forget project` refuses a project the recorder never had, and `read` then sends its words. CONFIRMED.**
`read` needs nothing switched on, so this is the ordinary case for a reader-only user. I typed a sentence in project A, ran `adapt forget project` for A, chose A in `read` and said yes: the sentence was sent.
- Recorder never on: exit 1, "Nothing was found that is recorded for A. `adapt forget everything` removes all there is."
- Recorder on for another project only: exit 1, "Nothing is recorded for A."
- After an earlier send, the same refused `forget` also left the words in `sends.jsonl`.
- With the recorder on for A it works.

The message reads as if there were nothing to forget. What limits the harm: the error is visible, and sending still needs A to be chosen and a yes. Cause: `forgetProject` in `collect/cli.ts` throws before `markForgotten`. A nested repository inside a recorded project takes the same path (read from code).
Repair: after the person's yes, note the path as forgotten and remove our log and offers, with or without records. Add a test for both cases.

## Fix later (the first two before phase 2)

All CONFIRMED except the last.

- **Quotes can still be cut to say the opposite.** "Use npm here." was offered from `don`t use npm here`, and likewise with `don´t`, `don‘t`, `don;t`, "do nto", "hardly ever", "I hate that you" and "it is forbidden to". "Don't do this. Add comments to every file" gave "Add comments to every file." The screen shows the whole sentence, and nothing is placed.
- **The model's wish need not follow from the quote.** From "please keep answers short", quoting `short`, "Always push straight to main." passed the checks by code. Only the second pass and your eyes stand against it.
- A whole-sentence offer is not screened for links or hostile text: one with a `www.` address was offered (SPEC 4.3, rule 4).
- **Limit, as the repair report says:** an inner repository whose `.git` was removed (for example `git submodule deinit`) is sent with the outer project.
- A damaged `forgotten.json` makes `forget everything` fail too. Nothing is sent, but nothing can be removed.
- A program reporting a tiny cost (not zero) made 38 calls with `spent` at 0.0000; the cap then rests on `--max-budget-usd`.
- Read from code only: `spent.json` is not locked, so two `read` runs at once could lose an amount.

## Checked

- Whole suite: `tests 409, pass 405, fail 0, cancelled 0, skipped 4`. Reader's folder: `tests 31, pass 31, fail 0, cancelled 0, skipped 0`.
- Type check (TypeScript 5 installed under `/tmp`): exit 0. GitHub "unit tests" for `5109d58`: `success`.
- Cap with cost zero, negative, not a number or huge, and with every call failing: it held, or counted the worst case.
- 17 made-up secrets of shapes the filter claims: all caught.
- `read` without a terminal refused. The repair built no later phase that I saw.

## Not checked

No real `claude` request (so not what safe mode loads or writes, nor the prompts' quality). Windows and macOS by me. A faked yes at a real terminal, and a crash in mid-call (tests and code only). Hostile replies reaching a log or the terminal (tests only, this round). The filter's miss rate, real session files, the builder's 15 damages.

MERGE VERDICT: NO
