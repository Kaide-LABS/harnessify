# Collector: third repair

**The blocker is repaired at its root.** Every rule now reads the original text and only marks ranges. The ranges are widened to whole words and joined, and then the labels go in, once. No rule sees another's label. Use it as before ([USE.md](USE.md)).

| Fault (made-up case; `acme` on the never-store list) | Before | After |
|---|---|---|
| `the password is Acme!2024` | `…is [[LISTED_1]]!2024` | `…is [[LISTED_1]]` |
| `password: Acme-7781#q` | `…[[LISTED_1]]-7781#q` | `…[[LISTED_1]]` |
| `the db password is sk-abcdefghij12!Zz9` | `…[[KEY_1]]!Zz9` | `…[[KEY_1]]` |
| `the password is Otter4463#key=abc123def` | `…Otter4463#key=[[TOKEN_1]]` | `…is [[TOKEN_1]]` |
| `no, that is fine, continue` | counted as a correction | unclear |
| `the pass for the zip is Plover-6628` | stays | stays; named in the guide |
| `the code is actually 49 3217` | stays | stays; named in the guide |
| "token count is higher than expected" loses its end | loses it | the same; example added to the guide |

**What the tests show** (`repair3.test.ts`, 7 tests, all failed on the old code):

- The review's passwords are gone through the real path.
- In 6,000 made-up secrets, where there is a label, no 3 characters of the secret are left.
- With the rules in reverse order, the same text is left over (1,500 sentences).
- On the 6,000 secrets, nothing is stored that `cd83436` or `99d734d` took away.
- A label takes its whole word and no more; a "no" that agrees is unclear.

**Harmless text** is changed as often as before: 14 of 81 and 20 of 147 (`measure.mjs`), 19 of 100 (third review). Of the 81, 5 now lose all their words, before 6. Secrets that come through are also unchanged: 7 of 80, and 7 of 50.

**The price:** a changed prompt now loses more around the secret. `PGPASSWORD=x`, `curl -u name:x` or an address with a login lose the name and host too.

**Damages:** 7 new ones, all noticed. Two older tests had become too weak to notice theirs and are sharper now. One older damage can no longer change anything and is removed. Output in [raw/damage.txt](raw/damage.txt).

**Counts, as printed**

- `repair3.test.ts`: `# tests 7`, `# pass 7`, `# fail 0`, `# skipped 0`.
- Full suite here, load about 16 on 4 cores: **not clean.** Run 1: `# tests 405`, `# pass 399`, `# fail 2`, `# skipped 4`. Run 2: `# pass 398`, `# fail 3`. The failures were in time-limit tests and one `write EPIPE` in `repair.test.ts`. Their files then passed alone: `switch` 10 pass, 1 skipped; `repair` 29 pass; `runs` 3 pass.
- Types (TypeScript 6.0.3): no errors.
- Online: all 16 jobs green on `34f9ebe`. On `1f5c15e` (text record only) the Linux hook timing job failed. The empty commit `b6459ab` ran it again: green. The new filter was not slower than the old one in my timings.

**What differs, and what I decided**

- `password=Otter4463,timeout=30` is one word, so all of it goes now. An older test expected `,timeout=30` to stay; I changed it.
- One or two signs, such as `),`, may stay beside a label. Chinese, Japanese and Thai signs end a word.
- A joined label is named after the earliest rule in it.
- The old test of the filter's last look used a case that now passes; it uses another. A never-store word that is also a label's name, such as `email`, gets such prompts refused, as before.
- For the tests: the rules are exported, and two online jobs fetch the whole history for the comparison. Without history those two tests skip; I could not read the online logs to confirm they ran there.

**Not tried:** Claude Code itself here, macOS, Windows by hand, real session files.
