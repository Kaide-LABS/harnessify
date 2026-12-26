# Fourth review of the collector

**Not ready to merge: one leak left in the repaired place, and the last commit is red online.** Reviewed: `1350b11`, changes since `99d734d`. Scripts: [raw/review4](raw/review4). All data made up.

## Blockers

**1. CONFIRMED: a label stops at an accent, and the rest of the word is stored beside it.** Real path ([leak.mjs](raw/review4/leak.mjs), `acme` on the never-store list):

| Typed | Stored |
|---|---|
| `use Acme-Peña2024 for it` | `use [[LISTED_1]]̃a2024 for it` |
| `use Acme-São-7781 for it` | `use [[LISTED_1]]̃o-7781 for it` |
| `use Acme-mật-7781 for it` | `use [[LISTED_1]]̣̂t-7781 for it` |
| `use Acme·Señor2024 for it` | `use [[LISTED_1]]·Señor2024 for it` |

The guide says a label takes its whole word. Cause: `APART` in `filter.ts` uses `scx` of Chinese, Japanese and Thai, which also holds the tilde, the dot below, the overline, `·` and `ʼ`. So these end a word in any writing. It needs a find of part of a word (a listed word, a key); after "password is" the whole word was found in my cases. Earlier versions left as much or more, so this is the old fault not fully repaired.

*Repair, tried on a copy:* `const APART = /\s|(?![\p{M}\u00b7\u02bc\u02d7])[\p{scx=Han}…\p{scx=Thai}]/u;`. All eight cases of `leak.mjs` are then clean; `filter`, `repair2`, `repair3` tests have no failure. Add the cases as tests.

**2. CONFIRMED red, cause SUSPECTED to be the runner: online run of `1350b11` failed** in `collect-time (ubuntu-latest)`, "the time of each hook" (the other 15 jobs passed). Same job failed on `1f5c15e`, passed on `34f9ebe` and `b6459ab`. `1350b11` adds only a text file. Here, at load about 8, both `99d734d` and the new code missed the 100 ms limit in 2 runs each (`UserPromptSubmit` medians: old 125, 138 ms; new 88, 165 ms), so I found no slowdown from the repair. Run it again until green, or give the test more room.

## Fix later

- **A prompt with a long token before a password is now not recorded at all.** `curl -H "Authorization: Bearer <about 160 signs>" -u ci:sunflower …`: before, stored with two labels; now the last look refuses, and the prompt is missing from history. Nothing leaks. The command-line rules count distance in the original text. With the repair of blocker 1, refusals in my 8,000 sentences fall from 482 to 314 (before: 184).
- The same cause, rarely, lets a tail through where earlier versions took all: after the repair, seen only in an odd password with Chinese signs.
- Joined ranges: no test notices if the label is not named after the earliest rule.

## Checked

- **Three versions, 14,000 generated sentences** ([cmp.mjs](raw/review4/cmp.mjs), seeds 7 and 99991). A label with part of the secret left: new 556 and 439; `99d734d` 1783 and 1350; `cd83436` 2219 and 1610. Much of this is words after a blank or after Chinese or Thai signs, as the guide says. Left by new but not by an earlier one: 10/12 and 14/15 (cd83436/99d734d); with the repair 2/2 and 4/4.
- **50 sentences of my own** ([fifty.mjs](raw/review4/fifty.mjs)): secret or part left: new 1 (the accent), `99d734d` 2, `cd83436` 11.
- **Third review's `leak.mjs`:** all clean (one prompt not kept as text). **Its `measure.mjs`:** 7 of 50 secrets, 19 of 100 harmless, as before. **`repair2/measure.mjs`:** 7 of 80, 14 of 81, 20 of 147, as the guide says.
- **Full suite:** `# tests 405`, `# pass 401`, `# fail 0`, `# cancelled 0`, `# skipped 4`.
- **Types** (TypeScript 6.0.3, `tsc -p src/adapt/collect`): exit 0.
- **Two damages noticed:** listed words not widened at the end (`repair3`: `# pass 2`, `# fail 3`, `# skipped 2`); no span rule marks anything (`filter`: `# fail 3`; `repair2`: `# fail 6`). The skips are copies without git history.
- **Online:** public API, no sign-in; see blocker 2. I could not read the job logs.

## Not checked

Claude Code itself (none started); macOS; Windows on this machine; real session files; the other damages; the change in `judge.ts` beyond the suite; whether the two history tests ran online.

MERGE VERDICT: NO
