# Second review of the collector

**Not ready to merge: three blockers, all small to repair.** The seven of the first review are repaired as far as I tried them. Reviewed: `cd83436`. Scripts: [raw/review2](raw/review2). The repairs named below are untried.

## Blockers

1. **CONFIRMED: e-mail addresses with an accented letter are stored.** Through the real path (`probes.mjs`, made-up addresses): `zoë@example.com` and `mara@büro.example` stayed whole, `josé.álvarez@…` kept `josé.á`. The guide says addresses are replaced. The text is split into letters and accents before the search, and the e-mail rules do not allow the accents. Older than the repair. *Repair:* allow `\p{M}` in both e-mail rules.
2. **CONFIRMED: a small word takes the place of the password.** `the password is actually Otter4463` is stored as `the password is [[PASSWORD_1]] Otter4463`, and `was changed to …` likewise. It looks filtered and is not. Also with `probably`, `currently`, `basically`, `jetzt`, `übrigens`, `ahora`; with `now`, `still`, `just` nothing is replaced. *Repair:* skip such words and take the value after them.
3. **CONFIRMED: a red test.** `forget a project, and everything` failed in my full suite, and in 5 of 56 repeats of `store.test.ts`: `ENOENT … .git/objects/maintenance.lock`. It is the test, not the collector: it reads every file of the project while git (2.56.1 here) tidies up in the background. *Repair:* `maintenance.auto=false` in the test's git, or leave `.git` out.

**SUSPECTED:** another test of `store.test.ts` failed once with `Unterminated string in JSON at position 275`. I did not keep which one, and it did not come again.

## The seven of the first review, and nearby

All held: a moved session, also into a nested repository (made-up session files; the real `/cd` only through the online test); a home folder in git; `forget` while `count`, `on`, a hook or `ask` was at work; half-written copies; text through names; `off` with six kinds of broken settings; 60 hooks killed at random moments (60 of 60 prompts, once each). The program has no network module or call. Off by default.

## Fix later

- **The filter and the guide.** Of the guide's figures, 27 of 150 (20 of named kinds), 10 of 100 and 2 of 155 came out the same here. Of **50 new secrets, 22 came through**: 9 of 12 on command lines (`zip -P`, `redis-cli -a`, `sqlcmd -P`, `http --auth`, …) although the guide promises command lines; `<password>…</password>`, a table cell, `password -> …`, a long sentence before the value; `10.0.0.5`; folders and names the guide admits. Say so in the guide, or add rules.
- **The count** warns under the figure, but four corrections (polite, German, Spanish) gave `0.0, none unclear`, and `--settle` then has nothing to ask. "Somewhere from X to Y" should be "at least X". After `--label`, only the labelled answers are judged by you (0 became 80 in a small case), so two periods labelled unequally do not compare; print how many you judged.
- **A missing test.** With `forget everything` removing the settings only at the end, all recorder tests still pass.
- **From reading the code only:** `about-answers.txt` expires at `count` or `ask`, not at the start of a session as the guide says.

## Checked

- **Full suite:** `# tests 378`, `# pass 373`, `# fail 1` (blocker 3), `# skipped 4`.
- **Types:** `tsc -p src/adapt/collect` (6.0.3, installed in `/tmp`): no errors.
- **Five damages:** four noticed (nested repository ignored: 1 test fails; folder of an entry not checked: 4; half-written copies kept: 1; `off` keeps names: 1). The fifth, above, not: `# tests 103`, `# pass 101`, `# fail 0`, `# skipped 2`.
- **Online** (public API): all 14 jobs green on `cd83436`; the 20 fresh Windows machines green on `9389ef9`. The red test did not show there.
- **The first review's attacks, run again:** the 800 MB session file took 2.0 s, then 0.8 s.

## Not checked

Claude Code itself (I started none); Windows and macOS on this machine; a full disk; the unpublished set of 30 secrets and the 21 of 150 harmless prompts; the count against new hand labels; the merge with other branches.

MERGE VERDICT: NO
