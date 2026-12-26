# Second review of the join: only what the last repair changed (`504c87d`)

One blocker, small, in the list of names. Everything else that was repaired holds. Made-up data and a made-up `claude` only.

## Blocker

**CONFIRMED: names on the list are not hidden, while the screen gives the right number of words.** If `never-store.txt` holds the names as a list pasted from Word (`• Acme`, `1. Acme`), in quotes (`"Acme"`) or with a comma behind (`Acme,`), the whole line is taken for the name. For each of the four, `on history` said `Words on your list never-store.txt: 2`, stored both names in plain words, and `read` sent both to the made-up model after the yes.
- *How ordinary:* not by the line in START.md; that one is safe. But START.md shows names in quotes with commas, and then sends the person to Notepad to add more; a list kept in Word is just as likely. Its only check, "if that is not your number, stop", says that all is well.
- The same, less often: Word's curly apostrophe (`O’Brien` on the list, `O'Brien` typed), and signs that nobody sees (soft hyphen, zero width).
- *Cause:* `names()` in `store.ts` only trims blanks; `listed()` in `filter.ts` takes `'` and `’` for two letters.
- *Repair tried:* [names.patch](raw/join-review-2/names.patch), about 6 lines: take off bullet, number, quotes and end commas; split `"A", "B"` in one line; treat both apostrophes as one. All of the above are then hidden, in the store and in what is sent. With it, 22 adapt test files (one ran twice): `tests 343, pass 329, fail 0, skipped 14`; types clean. New tests are still needed.

## Fix later

- Names on one line without quotes (`Zoë Winter, Acme`) count as 1 and are not hidden. The number tells it; START.md could say "one name in a line" beside the number too.
- `Winter, Zoë` does not hide `Zoë Winter`; `Zo?` or `ZoÃ«`, written by another program, hides nothing. The number is right in both.
- `sizes`, a run of empty lines (`COMMIT` in `size.ts`): 5,000 took 0.02 s, 20,000 0.25 s, 50,000 1.4 s, 200,000 21 s. **Ordinary use does not reach it:** it needs tens of thousands of empty lines in one command. `[^\S\n]*` for the first `\s*` made 50,000 take 0.2 ms; five commands with empty lines before `git commit` were judged the same.
- `forget project` prints "What was recorded is still there" just before it removes it. Confusing, no more.

## Checked

1. **forget:** at a real keyboard, two projects, folders with blanks; after `on` (three sources), `ask`, `count --settle`, `read` with a send, `sizes`, `check-skills`, and a change to settings as `start` makes it. `forget project` took that project only: no file named it any more but the ledger, and the screen said so. The other project's records stayed whole. `forget everything` left the two notes without words that it names, and took our plug-in out of Claude Code's folder. No sentence was false.
2. **List of names,** 37 kinds of file: ANSI with accents, `>>` of 5.1 on a file of another kind (three shapes), the old DOS letters, UTF-32: all stop. Empty and missing: 0, and which of the two. Accents in two parts, hard blanks: hidden.
3. **START.md,** from a copy without git: each `node` line works. "no" and "y" sent nothing, nor did `p`; the calls to the made-up model came only after `yes` with the number. I made the list as 5.1 writes it; I have no PowerShell here.
4. **Patterns:** 19 million random commands, 0 judged otherwise than before, for `changes` and (without `#`) for commits; 14 real shapes right, the comment with an apostrophe too. `changes` on hostile text of 200,000 letters: 1 ms at most.
5. **Joining:** `origin/main` `9035a99` goes in **without any conflict**, so there is nothing to resolve. On the join, types: all four parts clean. Full suite in two parts side by side: `tests 1236, pass 1186, fail 1, skipped 49`. The red one (`finding 16` in `src/bugs.test.ts`) starts the program as another user, who may not enter my temporary folder; in an open folder that file gave 22 of 22. Not a fault of the code.
6. **Online,** `504c87d`: `mirror` (51950830627) green on all three systems. `unit tests` (51950830566) is **not finished**: at 13:19 UTC 3 green, 31 queued, none red. On `008547b` the Windows jobs `list` and `store` were green; its one red test (our own folder may not be read) is the one that `504c87d` changes. Wait for the run before merging.

## Not checked

Windows, PowerShell, Word and macOS themselves: I wrote the bytes and the text that they are known to leave. A real Claude Code. `start` with its own offer: the change was made through its code, `undo` at the keyboard.

MERGE VERDICT: NO
