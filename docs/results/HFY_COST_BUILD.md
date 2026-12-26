# `hfy cost`: what was built

**What it does.** It reads Claude Code's session records and says where the money goes, with the free replays R0 to R3, the three settings, and the owner's four questions: cost by kind of step, a cheap helper, a cheap model typing the code, and keeping the conversation saved over breaks. It calls no model, sends nothing and only reads. It prints numbers, random project labels and public model names.

**Run it** (Node 22 or newer, nothing to install):

```
git clone --branch feat/hfy-cost https://github.com/Kaide-LABS/harnessify.git
cd harnessify
node src/cost/run.js --all
```

Add `--json` for every figure. More in `docs/COST.md`; the exact rules are in `docs/COST_RULES.md`.

**How it was checked.** On made-up records only:

- Online jobs green on Linux and Windows for the last code commit, `b2fc035`. Locally 289 tests: 287 passed, 2 skipped, none failed.
- Sums worked out by hand, broken and cut-off lines, unknown fields, empty files, Windows line ends, clocks going backwards, and a test that no words, names or paths come out.
- Ten deliberate damages, all noticed.
- A second script in Python, written from the rules: every figure equal, also on many more made-up sets than the tests use.
- Speed on a shared 4-core Linux machine, one process: a 363 MB file with 150,000 requests in 7 s (648 MB of memory); 400 files, 777 MB, in 12 s.

**Not checked.**

- No real record was ever read. Claude Code's record format is not documented, so the first run on real records is the real test.
- R0 (does it find 45, 38 and 17 percent and $1,041?) needs the owner's records. **Do this first.** If it does not match, do not trust the other figures.

**What is a guess.**

- All savings are paper sums. Equal quality is assumed, and nothing was tried.
- The bad, likely and good values are chosen numbers.
- How long the thinking was is not recorded: it is what remains after code and notes.
- "Job", "nothing left uncommitted", "easy" and "the check command is known" are read from messages, edits, commits and test commands.
- Only Opus 5.6, Sonnet 5.6, Haiku 5.5 and Fable 5.2 have prices. Others, Opus 5.5 too, are listed as not counted; `--prices FILE` adds them.

**Choices made that the spec did not.**

- R2: a row of looking steps must bring in 4,000 tokens in total, not each step.
- R1 is left out of the combined figure: it answers the same breaks as keeping the conversation saved.
- In the bad case, breaks of more than three reads are lost, although up to ten reads are paid.
- Added: `--all`, `--prices`, and `npm run cost`.
- The text shows the likely case per model; `--json` has every case, also without the largest session.
- The Python script is 755 lines, not the small one asked for, because it compares every figure.

**Before joining with `main`:** `main` has moved since this branch began, and `package.json` conflicts. Keep the lines of both sides. No pull request and no merge were made.
