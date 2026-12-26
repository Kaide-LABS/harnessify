# Third review of the collector

**Not ready to merge: one blocker, new with the second repair, and small to repair.** The three of the second review are gone as far as I tried them. Reviewed: `99d734d`. Scripts: [raw/review3](raw/review3).

## Blocker

**CONFIRMED: part of a password is stored beside a label, so it looks replaced and is not.** When an earlier rule takes a piece of a password, the new password rule passes over what is left. Through the real path ([leak.mjs](raw/review3/leak.mjs), `acme` on the never-store list):

| Typed | Stored |
|---|---|
| `the password is Acme!2024` | `the password is [[LISTED_1]]!2024` |
| `password: Acme-7781#q` | `password: [[LISTED_1]]-7781#q` |
| `the db password is sk-abcdefghij12!Zz9` | `…is [[KEY_1]]!Zz9` |
| `the password is Otter4463#key=abc123def` | `…is Otter4463#key=[[TOKEN_1]]` (all of the password stays) |

The filter of `cd83436` stored `[[PASSWORD_1]]` in all four. The guide says the real password does not stay beside a label. Cause: in `filter.ts`, `told` skips a first word that holds a label (`!LABEL.test(w.v)`), and `strong` refuses every such word. *Repair (untried):* take the whole word, label and all, when something with letters or digits is left beside the label; add these cases as tests.

## The three of the second review

- **Addresses with accents:** gone, with accents as one sign or two, in more alphabets of my own. Only a full-width address (`ｊｏｅ＠…`) stays whole.
- **Small word before the password:** gone for some thirty words of my own in five sentence shapes. Only `... Otter4463` (three dots first) stays whole, unmarked.
- **Red test:** did not come again (below). The suspected failure did not either.

## Fix later

- **"at least" is not certain.** `no, that is fine, continue` and `No, keep it as it is. Great work` are counted as corrections. `--list` shows them.
- **Codes:** `the code is actually 49 3217` stays whole.
- **The guide:** of my 50 secrets these came through that it does not clearly name: `the pass for the zip is …`, and a password before its telling word (`enter … when it asks for the passphrase`). Neither is marked as replaced.
- **More harmless text goes:** `the token count is higher than expected` loses its end. The guide says so.

## Checked

- **Filter, my own sets** ([measure.mjs](raw/review3/measure.mjs)): **7 of 50** secrets came through (`cd83436`: 10); five are passwords, one health, one name. **19 of 100** harmless prompts changed (`cd83436`: 19, but it took less of each).
- **Guide's figures, run again:** 7 of 80, 20 of 147, 14 of 81, as printed.
- **Full suite:** `# tests 398`, `# pass 394`, `# fail 0`, `# cancelled 0`, `# skipped 4`.
- **`store.test.ts`, 45 times:** each `# tests 13`, `# pass 12`, `# fail 0`, `# skipped 1`. Another 6 runs before them were the same.
- **Types** (TypeScript 6.0.3, in `/tmp`): no errors.
- **Four damages** (accents dropped; small words not skipped; a "no" not counted as judged; digit groups left): each `# tests 74`, `# pass 73`, `# fail 1`.
- **Online** (public API): all 15 jobs green on `99d734d`, Linux and Windows.
- **The seven of the first review:** the repair touched only the filter and the count's output; I ran no new attacks on the rest, the suite covers it.

## Not checked

Claude Code itself (I started none); macOS, and Windows on this machine; a full disk; real session files; the count against hand labels; the older damages and the figures of 150, 100, 50 and 155; the merge with other branches.

MERGE VERDICT: NO
