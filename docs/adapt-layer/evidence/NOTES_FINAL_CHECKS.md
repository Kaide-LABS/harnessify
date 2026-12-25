# How the final SPEC.md was checked

2026-12-25, by the model that wrote its final form. These are checks of a text by its own author, not an independent review.

| Check | Method | Result |
|---|---|---|
| Requirements | script: ids `R1` to `R38` unbroken, each row with a test and a phase | pass; every phase has at least one |
| Open markers | search for `TBD`, `TODO`, `to be `, `as appropriate`, `where possible`, `if needed`, `or similar`, `may choose`, `see below`, `Filled in` | 0 hits |
| Names of hooks, settings and flags | each searched in `claude_code.md` and in the run's `research/report.md` | all found, except the five below |
| Flags of the reader's call | `claude --help`, version 2.1.356 | each flag exists; the combination was **not** run |
| Personal details, addresses, home folders, sign-in values | patterns over `docs/adapt-layer` and the run's folder | none; one hit is an example path (`/home/you/app`) in a quoted README |

**Not documented by the vendor, as far as the pages read here show; seen on this machine or in the recorder's tests:** `apiProvider`, `authMethod`, `orgId` in the answer of `claude auth status --json` (only the names of the fields were looked at); `CLAUDECODE` in a shell started by the host; message ids that begin with `msg_`; `promptSource` and `origin.kind` in session files. SPEC.md gives each a stated fallback: unknown means not sent, not admitted or not placed. For `CLAUDECODE` the fallback is the look at parent processes and the notice at the next session start.

**Where the figures come from.** Prices, 2.5 characters a token: the vendor's price and model pages, as read by the run ("Cost of standing context" in its report; its cross-check found the prices it opened in order). 281 of 1,077: arXiv 2606.12231, read in part by the run. 12 and 8 of 31: arXiv 2606.13174, read in full (`NOTES_LISTED.md`). 71, 27 and 7 of 43: the recorder's review and its repair. Chance of seeing an effect with 9 rules (about 11%): the run's own hand arithmetic on guessed rates, marked uncertain there. 6 of 81 draws in section 1: counted by hand for an invented example. Everything marked *guess* is one.

**Not checked:** the host table for anything but Claude Code was read, not tried. No model call was made for these checks beyond the session that wrote them.
