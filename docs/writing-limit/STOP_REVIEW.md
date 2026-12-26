# Writing limit: review of the second repair, of the stop and the rate

Reviewed: `origin/fix/writing-limit-stop` at `0c24d96`, against `main`. Sizes are in units.

## Blockers

None in the change. The full suite was red in both of my runs here; I judged neither a fault of this change (see 1). The online run of `0c24d96` is green.

## Fix later

1. **CONFIRMED: tests fail on this machine.** Run 1: `limit.test.ts` passed its 12 tests, then crashed removing a temp folder (`ENOTEMPTY`). `main` did the same in 3 of 4 runs; with git's automatic cleanup off it passed 4 of 4. The branch then passed 4 more runs. Run 2, under load: two hook or command time limits, and the new test 6 found one job where it expects two. `hook`, `state` and `stop` tests then passed alone. The test helper should switch git's cleanup off.
2. **CONFIRMED: a Python data table can still loosen the line.** Rows like `("x", 1, 2),` are not seen as data, and the language with the most lines wins. 30 TypeScript files at 9 plus 5 table files gave rate 21; `main` gives 10. Never past 3 times.
3. **CONFIRMED: pieces still get far over.** After three small refusals, writes or Edits of up to a quarter of the line pass for good: 14,550 on a line of 2,000, then sent back at the end. STOP_FIX.md says so.
4. **CONFIRMED: some honest writes now cost four sends.** Splitting a file by writing the new half before cutting the old: refused three times, then lands. The text does not say "cut the original first", which works at once. 100,000 units of `.json`, `.csv` or `.svg` data is also refused.
5. **CONFIRMED: the rate still reads dense code** in `vendored/`, `extern/`, `submodules/`, `contrib/`, `static/js/`, `public/assets/` and `wwwroot/lib/` (26 instead of 9).
6. **CONFIRMED, also on `main`:** one write of 2,000,000 units runs past git's time limit under load. It goes in, the limit rests for the session, and the person is told.
7. The first prompt is slower with many languages: 2.5 and 3.4 s, `main` 1.3 and 0.8 s (18 languages, 5,400 files, load about 10; the hook has 10 s).

## Checked

- `npm test`, run 1: `tests 784`, `pass 752`, `fail 1`, `cancelled 0`, `skipped 31`. Run 2: `tests 783`, `pass 749`, `fail 3`, `cancelled 0`, `skipped 31`.
- Type check (TypeScript 6.0.3): exit 0.
- Online, public API: 14 of 14 checks on `0c24d96` success.
- **Five damages, all noticed** by the stop, rate and budget tests (47 pass undamaged): one counter for small and large writes (1 fails); a file passes after a refusal (3); earlier session rates ignored (1); sampling from the front (1); old records get the new margin (1).
- **Ways in, stopped:** huge file again; one packed line; CR line ends; `replace_all`; symlinked folder; `dist/`, `external/`; after a commit; after a replan; after a job's end; after emptying a shell-made file; a job opened by `main` and continued here (two more refusals).
- **Ways in, open:** items 3 and 6; a fourth send after three refusals; a plan of 100,000 lines; test, Markdown, vendored, minified, generated and ignored paths; `MultiEdit` and notebook events fed to the hook by hand.
- **Honest work, not stopped:** one-line Edit or rewrite of a huge file; cut-then-split; shell rename then Edit; large tests, Markdown, lock file; restoring a deleted file; a little over the line; small fixes and removals after shell-made code; comment only; no plan, small job; question only. No loop: the end check sends back once.
- **Rate:** `external`, `deps`, `Pods`, `3rdparty`, `bower_components`, `dist`, `vendor`, virtual environments left out; TypeScript and Go tables left out; 3,000 mixed files measured 20 (true 20); two languages chosen by lines; three jobs of a session with dense code added between them stayed at 10.
- **Off:** six hook events gave no output, left project and settings unchanged and made no records.

## Not checked

A real model; the test with a stand-in model inside Claude Code (green online only); Windows and macOS by hand; the replays, cheating replays and merge replay; the starting values per language; whether the limit saves money.

MERGE VERDICT: YES
