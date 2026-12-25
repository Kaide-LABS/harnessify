# Third round of corrections to `adapt check-skills`

Branch `feat/check-skills`. Answers the second review (`docs/results/CHECK_SKILLS_REVIEW_2.md` on branch `review/check-skills-2`). Last code commit: `535ab0d`. Date: 25 December 2026 (UTC).

# Summary in plain words

- **The blocker is closed.** The command no longer asks for a place on another computer that a project, a skill, a setting or a link names. It says NOT CHECKED instead. This was tested with a stand-in file system for Windows and for macOS and Linux, and with real network paths on GitHub's Windows computer.
- **Findings 2 to 8 are fixed.** Findings 9 to 14 are fixed where that was small; the rest is listed below.
- **The false alarm about missing programs fell** from 60% to 12% of 756 real skills that were not used for tuning. It is not gone.
- **The price:** warnings from our own checks rose a little, from 30 to 32 of those 756 skills. This comes from the stricter rule for quoted text.
- **No command that runs by itself was lost** on 2,433 real pieces.

# A. The blocker: places on other computers

**What was done.** A new file, `src/adapt/place.ts`, is the one guard. The inventory, the search for scripts behind commands, and the search for SkillSpector all go through it.

- The text of a path decides before any file-system call: two slashes of any kind at the start, `\\?\`, `\\.\`, `\??\`, Windows device names, and `/net`, `/Network`, `/afs`, `/smb`, `/cifs`, `/nfs` and similar folders on macOS and Linux.
- The path is judged as it is written, and again after joining, `..`, home, variables and `file:` addresses are worked out.
- Links are followed one step at a time, and each step is judged before it is asked for.
- New since the review: a project's `.git` file can name a folder (see finding 8). That goes through the guard too.

**Your own places keep working.** Your home, your settings folder, the project, the folder you name and the folders on your PATH may lie on a network drive. Then that one computer is open and every other one stays closed. A drive letter such as `Z:` counts as this computer, because only you can have connected it.

**Evidence**

- `network.test.ts`: 11 tests; the stand-in writes down every path asked for. 10 fail on the old code. The eleventh only shows that the stand-in works.
- `windows.test.ts` ran and passed on `windows-latest`. It uses `\\localhost\C$\...`, a network place that is always there: had the command asked, it would have found the file.
- The review's `network.mjs`: "asked for: nothing" in all five cases.
- I weakened the guard in 12 ways. The tests noticed 11. The twelfth removed a check that a second one repeats.

**Limits**

- I did not watch the network traffic of a Windows computer, and could not run `windows.test.ts` on the old code there without pushing it.
- SkillSpector is a separate program. On Linux I traced it on a skill full of such paths, and it asked for none of them. I did not trace it on Windows.
- If a folder on your PATH is a link to another computer, SkillSpector is not found there.
- An automount folder with an unusual name, set up by an administrator, is not recognised.

# B. Findings 2 to 8

| Finding | What was done | Evidence |
|---|---|---|
| **2** False "missing program" | Mail and web addresses, calls in code, first lines of scripts, components and system programs no longer count. A program is a script or a path that the text starts, or a script in `scripts/`, `bin/` or `tools/` | three tests; measurement below |
| **3** Quoted text | Everyday words (`detect`, `suspicious`, `payload`, `as data`) no longer count as "about attacks". "Then run `...`" is never an example. A line that is a note only because it is quoted is named in the state text. Every state without findings says when there are notes | two tests; Q1 to Q7 of the review all end as *findings* from our own checks |
| **4** Swapped scripts | `..` is worked out first. `--directory`, `-C` and a connector's `cwd` are understood. Any existing file named after an unusual starter gets a fingerprint | three tests; of the review's 102 forms 78 are noticed, 24 say NOT CHECKED, **0 are silent** (before: 35) |
| **5** Slow files | Commands from settings and headers are reported first, then those in the text, then the scripts behind them, then the word search. The first lines say when a piece could not be checked to the end | two tests; 600,000 backticks: 1.7 seconds, command shown (before: 30 seconds, not shown) |
| **6** Planted SkillSpector | Installed plug-ins are excluded also when one folder is named | one test; V2 of the review: not run |
| **7** Variables | Every variable that a project sets has a note. Those known to load code or redirect traffic are a medium finding. `NODE_OPTIONS`, `PERL5OPT`, `RUBYOPT` and Java's options count as "runs by itself" when they name code | one test; all 20 variables of the review are findings |
| **8** Second Git worktree | Skills, commands and sub-agents of the main checkout are listed where the worktree has none, and its `settings.local.json` always. A notice says what the desktop app takes from there | one test |

# C. Findings 9 to 14

| Finding | State |
|---|---|
| **9** Wording decides what is a program | Fixed for the three forms of the review. Wording can still decide in other cases |
| **10** Absent files without an ending | Fixed for the home folder and for bold names. **Left:** `/opt/shared/rules` looks like a web route, and plain words such as `README.md` in a sentence would bury the names that matter |
| **11** Hook sends a variable | Fixed: the variable is named, high for names of keys |
| **12** Readable passwords | Fixed for `redis-cli -a`, `docker login -p`, cookies and sign-in files. **Left:** passwords with `;` or `$`, because hiding more could hide a part of a command |
| **13** Mods of earlier sessions | A notice on the short screen names the folder. They are not listed one by one |
| **14** Two gaps in the tests | Both closed; both weakenings are noticed now |

# False alarms, before and after

Own checks only, read only, nothing started. "Before" is `b5f9a7f`.

| Set | Skills | "Missing program" and other gaps | To read | High |
|---|---|---|---|---|
| **Tuned on:** the seven publishers of the review | 1,505 | 602 (40%) → 286 (19%) | 76 → 80 | 16 → 21 |
| **Not tuned on:** 20 others | 756 | 453 (60%) → **90 (12%)** | 30 → 32 | 11 → 12 |

| Set | Plug-ins | Gaps | To read | High |
|---|---|---|---|---|
| Tuned on | 143 | 93 → 63 | 43 → 44 | 8 → 8 |
| Not tuned on | 29 | 25 → 17 | 3 → 3 | 1 → 1 |

- The second set: OpenAI, Google Gemini, Flutter, Angular, .NET, ClickHouse, LangChain, PostHog, Elastic, Apify, Firecrawl, Resend, Redis, Sanity, Remotion, Better Auth, Vue and three single authors. 290 of the 756 come from Firecrawl. I cannot rule out that the three single authors were among those measured in the first round.
- After measuring the second set I changed no rule for it.
- What is left is mostly scripts that really are not in the folder. Some are not: system programs such as `MSBuild.exe` and `svchost.exe`, and programs that the reader builds first (`./myapp`).
- One new high finding is a real installer line (`curl ... | bash`) that the text tells the assistant to run. The others that I read are harmless texts.

# Tests

- **Whole suite:** 148 tests pass here, none fail. 5 are skipped, as announced: 3 need Windows, 2 need the real SkillSpector.
- **Real SkillSpector 2.14.0** on all 109 samples: same answers as recorded. The plain mark stays at 27 of 30; I did not tune to it.
- **New tests on the old code:** all fail, except the one for finding 14, which was a gap in the tests, and the one that checks the stand-in. The test with 600,000 backticks was still running after more than four minutes there, so I stopped it.
- **Existing tests:** none changed or removed.
- **Scripts of both reviews**, run again: every attack is closed except the ones that were accepted before. First review: 54 of 55 places. Its header test compared 95,262 headers with a full reader and found no difference.
- **Strict type check:** no errors.
- **GitHub Actions**, run 51708931975 on `535ab0d`: four of five jobs succeeded: Linux, Windows, and the real SkillSpector on Linux and Windows. **The macOS job was cancelled because GitHub had no machine free**, and nothing of it ran. GitHub therefore shows the run as failed. On the commit before, `69b3379`, the macOS job succeeded; the two differ only in one line and a comment of the Windows test, which macOS skips.

The two runs before it failed, both in the new Windows test. The first showed a real weakness: `$` in `C$` was read as a variable, so the reason on the screen was missing. The second was a mistake in the test itself.

# What to know

- After this update, some pieces may show as "changed" once, because more scripts get a fingerprint.
- A text with a million empty lines still uses up the 30 seconds. The command is shown, and the piece is *incomplete*. The slow search is in the shared file `src/untrusted.ts`, which I left alone.
- At most 1 GB of scripts is read in one look. Beyond that the screen says "too large to be read".
- Not tried: a live Claude Code session, a person's own Windows or macOS computer, a real network drive with an account of its own.
