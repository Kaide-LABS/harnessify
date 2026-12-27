# Review of the "Fix later" list

27 December 2026, branch `review/later-list`, made from `fix/later-list` (`079fe28`); `main` had nothing newer. Last code commit: `3777433`. No paid AI call: stand-in programs and an empty home only. `labels/v1` was not opened, and nothing in search or job was changed.

## Found and repaired

1. **Blocker: private things said in plain words alone went to the reader.** The word lists see "chemo" or "mortgage". They did not see a sentence about oneself whose every word is ordinary. Now a sentence about "I", "we" or what is mine needs a word of the work in it. With a day or a month in it, even that is not enough. A code, a key or a pay that is told keeps the message back too.
2. **Small fault: a person could be refused in their own terminal without learning why.** More variables and programs count as signs of an AI tool now, and a variable can be left over in tmux or in an editor that such a tool started. The refusal now names the variable or the program and says what to do.

Each repair has a test that fails without it. The new messages are in `sets/plain-private.txt`.

## What I tried

| | Result |
|---|---|
| 80 private messages, written before I read the lists | none sent, none got a label |
| 63 harder ones in plain words, written after reading them | **13 sent**; after the repair none |
| 40 more after the first repair | 3 sent; rule widened |
| 40 more after that | 1 sent; rule widened again |
| 40 more after the last change | **none** |
| 40 ordinary wishes / 40 more that say "I" and "we" | **31 / 30** arrive; the repair cost 2 of the second 40 and none of the earlier sets |
| All 263 private ones through recorder and reader, stand-in AI | no piece of four words of any in what was sent, stored or shown |
| Queue: 25 at once; 20 at once and one killed while it held the lock | all 45 got their turn, never two at once; the dead lock was gone after 28 seconds |
| Queue through the real command: 16 at once; 16 with 6 killed | nothing that was reported as done was lost, no lock left behind |
| Servers off and on, 126 rounds, 14 kinds of settings files | 63 rounds changed the file, and each came back byte for byte; in the other 63 it was never touched |
| "Not known" shown as "off" or "free" | not found, by reading and by the tests; Claude Code itself was asked only in the online tests |
| tmux, editors, similar names, folders and users called like an AI tool | not taken for one; in a real terminal the change goes through |
| Search: 2,938 picks in 531 files | every pick covers the lines asked for; no line with a recognised secret was added; at most three lines more on each side |

## Tests

- **Here:** whole suite in parts side by side: 1,677 tests, 1,610 passed, 67 skipped. 13 were red at first, all because of the temporary folder I had chosen; they passed in the usual one. Types clean.
- **Online**, last code commit: 41 of 44 jobs green, none red, **all of Linux and Windows**. Three macOS jobs (`scout`, `check-skills`, `setup-and-mcp`) got no machine in over 20 minutes. I stopped the online tests of my own two earlier commits, which this one replaces.

## Stays as it is

- Word lists are no guarantee. Private things in plain words can still get through, more so in the six other languages, where the new rule does not work. The advice to look before typing yes stays.
- If a command is killed while it holds the lock, the others give up after 5 seconds with a clear message, and it works again after half a minute.
- On Windows only the variables are looked at, not the programs above. On macOS a program in a folder whose name begins with "codex " could be taken for the tool; the refusal now names it.
- In a file that holds the first line of a key block without its end, the search adds fewer lines beside a pick.

MERGE VERDICT: YES
