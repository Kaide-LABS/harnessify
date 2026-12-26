# Collector: the second repair

Code `1095290`. The three blockers and the suspected failure are repaired. Still off by default; no new dependency, no network code. **To use it:** as before, `adapt on history`, then `adapt show --last 200`; all is in [USE.md](USE.md).

| Fault | Made-up case | Before (`cd83436`) | After |
|---|---|---|---|
| 1. Accents in addresses | `write to josé.álvarez@example.org today` | `josé.á[[EMAIL_1]]` stored | nothing of it stored |
| 1. | `mail mara@büro.example today` | stored whole | nothing of it stored |
| 2. Small word | `the password is actually Otter4463` | `is [[PASSWORD_1]] Otter4463` | `is actually [[PASSWORD_1]]` |
| 2. Word on no list | `the password is zorgly Otter4466` | `is [[PASSWORD_1]] Otter4466` | `is [[PASSWORD_1]]` |
| 2. "now" | `the password is now Otter4467` | stored whole | `is now [[PASSWORD_1]]` |
| 3. Red test | git tidies `.git` while the test reads it | git may start it | the tests' git starts nothing |
| Suspected: `Unterminated string in JSON` | half a line at position 275 | the test helper fails | the kill test passes over a cut line |
| Count | four polite or foreign corrections | `0.0, none unclear` | `at least` the figure, and how many you judged |

**The rule for passwords.** After "is", ":", "=" or "to": a word that looks like a password is taken. A plain word takes the rest of its sentence, so the real one never stands beside a label. After a known small word ("now", "actually", "jetzt") or a word that is no value ("not"), less is taken, and what is left is not marked.

**Cause of the suspected failure.** A hook killed while writing leaves half a line: in a probe, 91 of 200 killed writers did, cut where a 4096-byte page ends. The program already counts such a line as damaged and reads the event again. The test helper parsed every line. That this was the reviewer's failure is an inference: same message, and the only test that kills a writer.

## Tests

- **Full suite (`npm test`):** `# tests 398`, `# pass 394`, `# fail 0`, `# cancelled 0`, `# skipped 4`. Type check: no errors. Online: all 15 jobs green on `1095290`, Linux and Windows.
- **[repair2.test.ts](../../src/adapt/collect/repair2.test.ts):** `# tests 20`, `# pass 20`. They show: addresses in both written forms and many alphabets; small words in eight sentence shapes; nothing left beside a label; the two test faults; `forget everything` removes the switches first; the new command lines, tag, table, arrow and private addresses; harmless text left alone; speed; "at least" and the judged number; when the answers file expires.
- **Red first:** of the first 18, 15 failed on the old code. The 3 that passed guard speed, the expiry the guide now states, and the missing test.
- **Damages:** 14 of my own, all noticed, one control quiet ([damage.txt](raw/damage.txt), script [damage.mjs](raw/damage.mjs)). Two were missed at first: a test case was added for one, and the other removed only one of two guards. The 58 older ones were not run again.

## Figures ([measure.mjs](raw/repair2/measure.mjs))

| Secrets stored word for word | Before | After |
|---|---:|---:|
| 80 by a helper who had not seen the filter | 15 | 7 |
| 50 / 150 of the reviewers, 100 of the first repair | 22 / 27 / 10 | 4 / 26 / 10 |
| **Harmless prompts changed** | | |
| 155 / 147 by the helper / 81 on the new rules | 2 / 20 / 17 | 2 / 20 / 14 |

**No set has more prompts changed, but more is lost in some:** prompts that lose all their words went from 0 to 2 (of 147) and 1 to 6 (of 81), for example `the token count is higher than expected`. That is the price of the password rule. The helper's harmless figure is not fully blind: after seeing it I let a number or a name with `_` be taken alone.

## Decided without asking, and different from the plan

- The count says "at least" also when nothing is unclear.
- The guide was changed, not the code, for `about-answers.txt`: it expires at `count` or `ask` while `about` is on.
- Also repaired, not in the review: accents in `~name` and `scp` paths; `Otter;4463` and a PIN written `49 32` left half behind.
- A first version of the new rules made the filter refuse 835 of 60,000 random texts (before: 25), taking its own labels for passwords. Now 26.

## Not done, not tried

Claude Code itself on this machine (only the online jobs); macOS; real session files; the count against new hand labels; the merge with other branches. What still gets through is listed in the guide: among others `password actually X` without "is", SQL `IDENTIFIED BY`, `value="..."` beside a password key, plain words in tables, host names.
