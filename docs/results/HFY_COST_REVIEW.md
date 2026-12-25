# Review of `hfy cost` (branch `feat/hfy-cost`, commit 1e23306)

The shares of what was paid for matched sums by hand. Several "saved" figures do not hold, and they are the ones that would steer the work. All cases below are made-up records, list prices.

## Blockers

1. **CONFIRMED. Pictures are counted as huge texts** (`records.js` `textLength`): base64 data counts at 4 characters a token. Three screenshot reads, then 50 more requests: helper "likely" saves $1.40 of $2.37. With 1,600-token text results instead: -$0.04.
2. **CONFIRMED. The helper is credited with a break it cannot remove** (`owner.js`, `was`). Two test runs 2 hours apart at 200,000 tokens: helper "likely" $1.18 of $3.25; 10 seconds apart: $0.01. The main conversation would still expire while it waits.
3. **CONFIRMED. The code-typing replay omits the notes of failed tries** (`owner.js`, `typist`). The strong model writes notes, the try fails, it types the code anyway; the notes are never charged. 10,000 tokens of code, bad case: $0.036 printed, about $0.006 by hand. Likely case: $0.115 against about $0.10.
4. **CONFIRMED. "Easy" carries over to later messages while anything is uncommitted** (`replays.js`, `easyJobs`). "fix the typo", one edit, no commit, then "now rewrite the password migration and deploy it": R3 counts 100% of cost as easy. The summary says these jobs have no risky words.
5. **CONFIRMED. "saved if you had never switched model" does not mean that** (`text.js`). It is what restarts would still save in such a history. Two switches cost $0.84 (60% of all); the line prints $0.00, 0.0%. Say "restarts would still save".

## Fix later

- CONFIRMED: "shorten at 150,000" after a break prices the summary as a cheap read. 200,000 tokens after 2.5 hours: $1.21 "saved"; storing it all again first gives about -$0.35.
- CONFIRMED: "nothing counted twice" is not quite true. Helper and typing both credit reading the same removed code: $0.13 of a $1.50 combined figure.
- CONFIRMED: the restart replay can charge a restart on a request the agent had already shortened (-$0.03; spec 7.1 says it should not fire).
- CONFIRMED: a long unbroken string in a message is slow (quadratic): 100,000 characters 11 s, 200,000 44 s.
- CONFIRMED: with an unpriced model doing most work, shares and pass marks still print (on a $0.01 rest), with one "NOT counted" line.
- CONFIRMED: `--prices` refuses a file with a byte-order mark. SUSPECTED: Windows PowerShell 5.1 adds one, also breaking `--compare` on the documented `cost.json`.
- From the code: "asked N times" counts model calls, not your messages. "do not switch model" shows the whole re-storing cost, not less what reading and the other model's price would cost. A 5 to 60 minute re-store counts as a "break" even under one-hour storing, and "keep it saved" claims it.

## Checked

- `npm test`: `# tests 289`, `# pass 287`, `# fail 0`, `# skipped 2`. Cost tests alone: 14, 14 pass, 0 skipped. Online jobs for 1e23306: success.
- `bench/cost_damage.mjs`: 10 of 10 noticed. My six damages: helper's own cost, restart's extra requests and typing model's cost noticed by both test files; one-hour surcharge and owner of resumed messages only by the Python comparison (skipped without Python); **a tool result counted twice: not noticed**.
- By hand, equal: one answer in three lines, resumed file, sub-agent, Haiku either side of 100,000, unknown model, broken lines, one-hour re-storing.
- 150 made-up sets (with resumes, model changes, both storing times, Windows line ends): Python differs in 0, no planted word in any output, "together" at most 0.39 of cost. Equal to Python means the code follows its rules, not that the rules are right.
- Hostile file, folder, model, tool and session names: nothing shown. Link and named pipe not followed or hung on. Folder unchanged. `strace`: no socket, no file opened for writing. Also ran with Node allowing reads only.
- 337 MB, 150,000 requests: 6.6 s, 657 MB.

## Not checked

No real records, so R0 is still open. No Windows machine. The 400-file speed run. `--watch` beyond one line. No paid tool was started. The joined result with `main` (a trial merge shows one conflict, as the builder says).

Fix 1 to 5 before using any figure to decide work; R0 comes next.

MERGE VERDICT: NO
