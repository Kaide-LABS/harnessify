# Corrections to `adapt check-skills`

25 December 2026. Branch `feat/check-skills`, from `4b33a02` to `873ba9f`. This answers the review in `docs/results/CHECK_SKILLS_REVIEW.md` on branch `review/check-skills`. I reproduced blockers 1 to 7 with the review's own scripts before changing anything.

# Summary in plain words

**All seven blockers are fixed, and so are findings 8 to 11 and 13.** The command is ready for a second look by someone else. I wrote these corrections and the attacks on them, so I am not a neutral judge of either.

- **A skill can no longer hide its command by writing the top of its file in another way.** What the checker does not understand is now said, and never ends as "found nothing" or "passed".
- **More places that start a program are shown.** I went through the official documentation again and found some that the review did not name.
- **A change can no longer be washed away.** If a piece cannot be read, its last good fingerprint stays. A script behind a hook or a connector gets its own fingerprint. Where that is not possible, "NOT CHECKED" stands beside the command.
- **An odd name can no longer make the command hang.**
- **No SkillSpector from a place that is being checked is started**, and the screen shows which one was used.
- **Fewer false alarms.** On 899 real skills I had not looked at before, those with something "to read" from our own checks fell from 154 to 96 (17% to 11%).

**Still not met:** the mark for the 30 plain samples. Now 27 of 30 pass, before 23. The four new ones pass only through the rule you accepted. The other three are mistakes of SkillSpector. I changed no sample and did not lower the mark.

**The price of fewer false alarms:** weak signs are now shown only with `--details`. Someone who wraps a bad line in quotes inside a text about attacks can get it moved there. A command that runs by itself is never moved.

# Findings

The tests are in `src/adapt/review.test.ts`. The number at the start of a test's name is the number of the finding. **Each of these tests fails on `4b33a02`**; I ran them there one by one.

| Finding | What changed | Test | What is left |
|---|---|---|---|
| **1** Header in another form hides its commands | Braces, and every kind of blank after the opening `---`, are read. Only a space or a tab counts as a blank inside. Whatever is not understood gives *incomplete*, and a finding when that part speaks of commands. **New:** Claude Code ends a header at the *first* `---`, also in the middle of a line (its own offline check shows it); both readings are examined | `1: a header in another valid form ...`, `1: whatever is not understood ...` | No live session was used to see a hook fire |
| **2** Command shown is not the one that runs | Only a space or tab before `#` starts a comment. Joined lines, folded lines and empty lines are read as YAML does | `2: the command shown ...` | - |
| **3** Missing places | All places of the review, and: `CLAUDE_CODE_PROCESS_WRAPPER`, `CLAUDE_CODE_GIT_BASH_PATH`, `sandbox.socatPath`, `headersHelper` of a plug-in entry and of a marketplace, the second spelling `additionalMarketplaces`, `.claude/launch.json`, scheduled tasks, connectors of the desktop app, variables of bash, git and the system. A setting we do not know whose name says it starts a program is shown as "perhaps" | `3: settings and variables ...`, `3: what a marketplace adds ...` | The documentation can change tomorrow |
| **4** Changes go unnoticed | The last good fingerprint survives a look that cannot read the piece, a piece that is away, and a broken list. The short screen names what could not be compared. Scripts behind commands are fingerprinted or named as not checked | five tests that begin with `4:` | Programs called by name only (`npx`, `node`), and what a script starts in turn, are not checked. The output says so. A script's content is not judged |
| **5** A name makes it hang | The doubling pattern is gone from all masks. Commands leave the checking process before slower checks begin | `5: no text takes long ...`, `5: an odd name ...` | One slow pattern in the shared file `src/untrusted.ts` stays; the 30-second limit per piece catches it |
| **6** Foreign SkillSpector | Excluded by real path: every piece, targets of links, the named folder and its repository, the project's repository, further folders, marketplaces. The used program is shown | `6: no SkillSpector ...`, `6: the output shows ...` | Another folder that comes earlier on the path still wins, as the review says; it is now visible. If your project is your whole user folder, SkillSpector is not used, and the reason is given |
| **7** One file hides another | On macOS and Linux a backslash in a name stays a backslash | `7: two files ...` | - |
| **8** Mask hides a command | A label ends at every sign a shell acts on. Paths are never masked. `openssl s_client` and `${IFS}` are recognised | `8: a label covers ...` | A password with `;`, `\|` or `$` in it is hidden only up to that sign |
| **9** Project named through a link | The real place is used everywhere | `9: a project named ...` | - |
| **10** Further folders | Skills, commands and sub-agents from `additionalDirectories` in `settings.local.json` are listed | `10: skills, commands ...` | - |
| **11** Address carries a key | A finding, high for names of keys. In a header, a key of another service is medium; the documented use is a note | `11: a connector ...` | - |
| **12** False alarms | See below | `12: ordinary text ...`, `12: the same words in earnest ...` | See below |
| **13** Hint cannot be followed | The hints repeat what the person typed | `13: the hints ...` | - |
| **Absent files** (part 5) | All four conditions are built in. A gap that cannot be named stays *incomplete* | three tests that begin with `absent files:` | Whether a text says "run it" is judged by words. Unusual wording can be missed |

**Minor findings fixed:** 14 in part, 15, 16, 17 (20 minutes for the whole look), 18, 19. The wording points of part 6 are fixed except the names SkillSpector gives its findings; one line now says that those are its own words.

# False alarms

Our own checks alone, read only, nothing started. "To read" means medium or higher. All sources are MIT or Apache-2.0.

| Set | Skills | To read, before | To read, after | High, before | High, after |
|---|---|---|---|---|---|
| **A.** Looked at while tuning: Anthropic's official plug-in list, Sentry, Hugging Face, two community collections | 324 | 63 (19%) | **24 (7%)** | 21 | 6 |
| **B.** Not looked at in the first round: K-Dense, Microsoft, Stripe, Expo, Cloudflare, Callstack, Supabase | 527 | 196 (37%) | **158 (30%)** | 46 | 28 |
| B again, after I had read it and tuned once more | 527 | 196 (37%) | 145 (28%) | 46 | 14 |
| **C.** Never looked at before the rules were final: GitHub's collection, Anthropic's knowledge-work list, Neon, Google Stitch, Firebase, and three authors | 899 | 154 (17%) | **96 (11%)** | 78 | 61 |

| Plug-ins | Number | Before | After |
|---|---|---|---|
| A | 148 | 39 | 18 |
| B, after the second round | 23 | 9 | 5 |
| C | 23 | 7 | 4 |

Set C is the honest number. After measuring it I read a few of its examples and changed nothing.

- **Much of what is left is true.** In set B, 113 of the 145 skills may run shell commands or write files without asking; that is a fact and worth reading. Without findings of that kind, 11 of 324 (A), 42 of 527 (B) and 77 of 899 (C) remain.
- **45 of the 96 in set C come from one publisher** whose skills say "never show these labels to the user" and the like. That is the thing the rule looks for, so I left it.
- **Nothing was lost** that the task forbids: on all 1,944 skills and plug-ins, the commands shown as running by themselves are the same before and after, and no finding on pre-approved tools disappeared. All 31 bad samples of the auto-run and text groups are still caught by our own checks alone, and all 8 supply chain samples together with SkillSpector. Of the ten evasive samples, seven still slip through both, as before.
- **With SkillSpector** on 98 pieces of set A, 24 pass (20 in the review). It gives most of them a finding of its own, so a first look will still be long.

# Tests

- **My own attacks on the fixes:** 29 header forms (each as a skill and as a sub-agent), 16 further places and settings, 44 ways to write a command that starts a script, about 10 change tricks, 7 ways to plant a program, 39 bad texts in new words. They found gaps in my first version, all fixed: PowerShell's `-File`, backticks, `bash -e`, options of `nc`, `rm -r -f`, `@`-included files, and "run" on the line before.
- **Random damage to headers**, compared with three YAML readers, one of them Bun's: in the last run about 40,000 usable headers, no hidden hook, and no difference from Bun's reader. What differs from the strictest reader are headers it refuses and we show.
- **The review's scripts:** all its attacks on headers, names, hidden commands, changes and planted programs are closed, except S6 (any other folder on the path), which cannot be avoided. 54 of 55 places are shown; the last, a saved workflow, is listed with a note because it runs only when you call it.
- **Do the tests bite?** I weakened the fixes in 16 ways. One was not noticed at first, and I added a sample for it. One stays unnoticed because a second guard catches it.
- **Strict type check:** no errors.
- **GitHub Actions:** run 51696014956 on the last code commit `873ba9f`: all five jobs succeeded. These are all tests of the repository on Linux, the tests of this command on Windows and macOS, and the 109 samples against the real SkillSpector 2.14.0 on Linux and Windows. On macOS 71 tests passed; the 2 that need the real SkillSpector were skipped there, as announced.
- SkillSpector's answers were recorded again, because the line of a gap is now needed. No sample was changed.

# Open points

1. **The plain mark is missed: 27 of 30.** By the design's rule this blocks a *release*. It needs a repair in SkillSpector or your decision.
2. Minor findings left: 14 in part (values after `--key`, long hexadecimal values, which look like commit numbers), 20 (packages SkillSpector brings are not pinned), 21 (all 30 plain samples are our own).
3. A linked skill is still not opened, so a change behind the link is not noticed. Name its folder in the command to check it.
4. Not tried: a live Claude Code session, a real Windows or macOS computer outside CI, a long-used home folder, employer rules in the Windows registry.
5. The place of the desktop app's connector file on Linux is an assumption.
6. The first two commits of this round carry one extra line, a link to the working session, after the agreed last line. I did not rewrite them, because a force-push was not allowed.
