# Writing limit: fixes after the second check of phase 5

## Summary

**The three holes are closed, the two smaller points are done, and nine of the ten missed damages now have a test.** The tenth cannot show for an administrator. In my view nothing from the review stands in the way of the merge; one small older flaw is named below.

I saw each hole on the old code first; the network share itself only the review saw, on Windows. I saw the same look into a local folder.

## The findings

| Finding | What changed | Test |
|---|---|---|
| **1.** Any blank before `hfy-limit` | Only space, tab and line end are taken. With another blank Claude Code asks or refuses. | 12 odd blanks; in Claude Code with a program planted in the project |
| **2.** The command looks into a network share | With `*`, `?`, `[` or `~` in the line the person is asked. Braces and backslashes, so also Windows paths, already led to a question; now this is tested. | 13 paths in 5 commands; in Claude Code |
| **3.** `off` deletes a note | A file is ours only with one of our names **and** the sentence. The names are a fixed list: the trial repair would still have deleted a `lib/notes.mjs`. `on` refuses beside a foreign file; `off` names what is left. | 9 kinds of file, before and after `on`; an empty folder |
| **A longer line** starts the planted program | At the start of a session our folder is put first on the path of its shell. So `cd . && hfy-limit status` starts ours, and the person's own rules still count. | In Claude Code, two such lines |
| **`on` replaces a link** | The file behind the link is written and the link stays. If it leads nowhere, `on` stops and changes nothing. | Linux only |
| **Missed damages** | No change to the product. | One test or check for each of the nine |
| **Guide** | With git at 0.4 seconds a call: 2.5 seconds at a prompt, 2.7 at each larger write, 3.8 at the end. I measured again: 2.5, 2.5 and 3.8. | |

**Why not put the full path into longer lines?** I tried it. A permission the person had given for `hfy-limit` then no longer counted, and changing shell text by pattern can damage it.

## Results

- **Type check:** passes.
- **Full suite here, in three parts side by side:** all pass but one, which fails only because my test folder is closed to other users. In an open folder it passes; the old code fails there in the same way.
- **Claude Code 2.1.358 with the stand-in model:** 19 scenarios pass, two of them new. No paid call, no sign-in.
- **Damages:** 12 new ones and the review's nine, all noticed ([list](raw/fixes-5-b/damage.txt)).
- **Speed:** a usual write 64 ms, one near the line 99 ms; the goal is 150.
- **Online:** all jobs green on `d8aa823`, Linux and Windows.

## What is left

- **An older small flaw, not changed because it was not asked for.** After the last line, a write opens a new task. If a second write, for example of a sub-agent, comes in that same moment (about a tenth of a second), it goes through, but the limit then rests for the session. The person is told.
- **A question mark or star in a reason** now brings a question to the person. The guide says so.
- **Each session start** runs our program once more, also in other folders: about 40 ms there.
- **A line that sets its own path** (`PATH=. hfy-limit status`) can still start another program. Claude Code asked first; I tried that only where the person had not allowed `hfy-limit`.
- **Whoever has it switched on** types `on` again to get these repairs, and starts new sessions.
- **Not tried:** a real model, macOS, a share on another computer.
