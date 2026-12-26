# The adapt layer, joined

Mirror, reader, sizes and `main` are merged into `feat/adapt`, on top of the recorder. Last code commit: `f76f91c`. Everything stays off until it is switched on. Start page for Windows: [START.md](START.md).

**The rule for hiding.** Where the filter finds something, the whole word around it goes, up to the next blank or full-width punctuation. A listed name counts anywhere in a word; one of up to three letters needs a word of its own, or "Ed" would hide "edit". Chinese, Japanese and Thai put no blanks between words, so their letters at the two ends stay. What is in doubt is hidden, and no prompt is refused for it.

| Fault | Before | After |
|---|---|---|
| Label stops at an accent | `use [[LISTED_1]]̃a2024` | `use [[LISTED_1]]` |
| Listed name glued into a word | 11 of 27 prompts still show it | 0 |
| Prompt lost, for example by a long token before a password | 852 of 14,000 made-up sentences | 0 |
| Part of a secret beside a label, same sentences | 980 | 558, mostly after a blank |
| Hook time test fails on a busy machine | limit in ms; failed at load 8, once also idle | limit of 6 starts of Node, each timed just before its hook: 4.7 idle, 4.2 at load 8 and 16 |
| Settings file lost, then `on` | second folder, "0 events" | `on` refuses and names the old records; those past their date go |
| `show git` with no such events | source not named | named |
| Damaged labels | "Nothing is labelled yet" | named as unreadable, not written over |
| `undo`, ledger is a link to nowhere | "No change is on record" | "can not be read" |
| `forget EVENT`, record folder can not be opened | "no such event" | the folder is named |
| Reader 1, 2: unknown block, or a piece of a known one | sent as the person's words | message left out and counted |
| Reader 4: `forget` beside a hidden bare repository | words typed in the folder above are sent | not sent |

**Cost of the rule** ([raw/join](raw/join)). 76 ordinary prompts in 16 languages: none changed. The two older harmless sets lose what they lost before (14 of 81, 20 of 147). In prompts with a listed name, 15.7% of the letters are hidden (before 8.2%). "Mark" on the list also hides "markdown".

**Tests.** Full suite, Linux: `tests 1075`, `pass 1035`, `fail 0`, `cancelled 0`, `skipped 40`. Adapt tests as an ordinary user: `tests 292`, `pass 288`, `fail 0`, `skipped 4`. 14 damages, each noticed by a test. Online: 35 of 35 jobs green on `825e871`, an empty commit on the same code, because one macOS job had got no machine.

**Left, or changed on purpose**

- **Reader 3 is not repaired.** A block such as `<system-reminder>` that you type yourself on its own lines is still cut off. The session file does not show who wrote it, and older tests ask for the cut. USE.md says so.
- One old test wanted the filter to refuse a text; it now wants the text with the part hidden.
- The new time limit allows more milliseconds on a slow machine.
- A prompt of which more than half is hidden still keeps none of its words; an older test asks for that.
- As before, a password is missed if other letters stand between it and the Chinese, Japanese, Korean or Thai word for "password".

**Not tried:** a real Claude Code session with a model or account; Windows and macOS other than online; START.md with a person who does not program.
