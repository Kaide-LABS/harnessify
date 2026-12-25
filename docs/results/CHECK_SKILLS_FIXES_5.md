# Fifth round of corrections to `adapt check-skills`

Branch `feat/check-skills`. Answers the fourth review (`docs/results/CHECK_SKILLS_REVIEW_4.md` on branch `review/check-skills-4`). Last code commit: `84b21f0`. Date: 25 December 2026 (UTC).

# Summary in plain words

- **Both blockers are closed.** A plug-in that a project brings is now shown before the first session, and a later swap is noticed. Keys that `docker run -e NAME` hands on are hidden again.
- **The better safeguard exists.** A test starts Claude Code itself in an empty home, once for each of 63 documented ways to load code, and compares what ran with what our screen showed. It passes. When I ran it on the code of the last round, 31 of its then 63 tests failed.
- **It found more than the review did.** For example, a person's own settings can point Claude Code to a second settings folder, whose hooks then ran without a word on our screen. All of these are fixed; section A lists them.
- **The short screen is shorter:** 654 lines became 75 for the 65 skills. Two of the eleven installations got longer (section F).
- **I also found faults of my own and one old one** while checking. They are in section G.
- **Not everything could be tried.** One trial was stopped by the safety rules of this environment (section B). The weekly test starts only after the merge.

# A. Finding 1: ways to load code

The table of all ways (way, what the screen does, how I know) is in [`docs/CHECK_SKILLS.md`](../CHECK_SKILLS.md), section "Ways in which Claude Code comes to run code".

**Fixed, each confirmed by starting Claude Code 2.1.358:**

- Lists of plug-ins in a folder or file on this computer, in every settings file, with whole, relative and `~` places. A relative place counts from the root of the repository, even in the person's own settings.
- A plug-in installed from such a folder: Claude Code runs the folder itself, not the copy in its record. We showed the copy.
- A list added by hand, a prepared folder for containers (`CLAUDE_CODE_PLUGIN_SEED_DIR`), a folder with several plug-ins.
- **Folders named in the settings of the person or the organisation**, such as `CLAUDE_CONFIG_DIR`. In a project's own file Claude Code ignores these since version 2.1.251. We cannot know the version, so the screen says that the folder was not looked at.
- What the review only suspected is true: a plug-in that was really fetched, and whose list the project names, stayed invisible afterwards. It is shown now.

**When the files lie elsewhere,** the screen now says, for example: "The AI tool may fetch it at the next start from https://github.com/example-team/plugins, and then run what is in it." The piece counts as not looked at in the first lines. I played GitHub and another git server on the same computer, before and after the fetch.

**A random comparison:** 370 made-up installations with lists in folders. 239 commands ran, and the screen named every one. It also named 366 that did not run, for example from lists that Claude Code refuses. Saying too much is the smaller mistake here, but it is a mistake.

# B. Findings 2 and 3: secrets

- **Of the 53 forms of the review, 4 are still shown; it was 17.** Two are `npx --token X`. Two are keys in the path of a connector's address: they stand only in `--details` now, as in `2cc5243`.
- **15,168 generated everyday forms:** nothing is shown that `2cc5243` hid, except where the word can be a package or script. Those are options such as `--token X` directly behind `npx`, `npm exec`, `npm x`, `pnpm`, `yarn`, `bun`, `bunx` and `tsx`, before the name.
- Other starters (docker, uv, python, sudo and so on) stop with an error at an option they do not know, so the secret is hidden there. **I know this from how these programs are built and did not try it out:** the trial was stopped by the automatic safety check of this environment. The review's own comparison with the real programs shows no loss for eight of its nine kinds.
- One test of the third round demanded the opposite for those starters. I changed it.
- **Left:** a program with a name like a key can still be hidden in rare cases, such as behind `timeout -s INT 5` (2 of 58 commands of that kind). The screen says that something is hidden, and where.

# C. Finding 4: promises

- A plain "0 run a command by themselves" is said only when everything that was found was also opened. Otherwise: "0 that these checks could find. 1 piece could not be looked at."
- This now also holds for a header or a settings file that our reader cannot take apart.
- The texts say what the checks know how to find, and that Claude Code may load more. The short screen says that options on the command line are not seen.

# D. Finding 5: long commands

- The two cases that took over 30 seconds now take 1.5 and 1.2.
- 24 kinds of long text, each at three lengths: the time grows with the length only.
- The start of a very long command is reported before anything is searched in it.

# E. The test with Claude Code itself

- **No call can be paid or leave the machine.** The test runs in a network of its own without a way out, and its first step makes sure of that. A listener on the same computer plays the model. There is no sign-in.
- It runs online on every push with the pinned version 2.1.358, in under two minutes. Linux only.
- **The weekly job with the newest version is written, but GitHub starts scheduled jobs only from the main branch.** Until the merge it runs only when its own files change. It ran four times here and passed. The newest version today is the pinned one, so it has not yet met a different one.
- In this environment Claude Code noticed a sign-in file of the environment itself. Nothing could leave the machine. On GitHub there is no such file.

# F. Finding 6: the short screen

Lines, counted as the review did, own checks only:

| Installation | Before | After |
|---|---|---|
| Superpowers | 27 | 27 |
| Context7 | 18 | 17 |
| Anthropic, documents | 26 | **28** |
| Anthropic, five official plug-ins | 79 | 52 |
| wshobson, three plug-ins | 22 | 19 |
| everything-claude-code | 47 | **60** |
| claude-mem | 48 | 43 |
| gstack, 65 skills | 654 | **75** |
| A project with many hooks | 103 | 64 |
| Own connectors, a status line | 49 | 41 |
| Vercel, 9 skills | 32 | 21 |

- **Why two got longer:** findings now stand by kind, and every high or critical kind is shown. Before, only the first three were, then "and 197 more".
- Nothing that runs is left out without its number and place. On 1,733 real pieces all 333 commands are still found.
- **A trade-off you should know:** a bad line in a README or in the maker's tests is now only a note. When another text of the piece names that file, it stays a finding. An attacker who words this cleverly has a little more room.
- Two commands count as the same only when all that is known of them is the same, apart from the skill's own name.

# G. Faults found while checking

- **Old:** a piece with thousands of files lost all its commands when its time ran out. The report was too large for the channel between our two processes. Fixed, with a test.
- **Mine:** thousands of lists in one project kept the look busy for more than a minute. Now 0.2 seconds, with a test.
- **Mine:** I pushed one commit (`e551911`) with two failing tests. The next one repaired it.
- **Mine:** the test with the ordinary window failed once online, on `42360d9`, because a key press was lost. It presses again now.

# H. Tests

- **Here:** 207 tests pass, none fail, 8 are skipped. The test with Claude Code runs apart: 64 pass.
- **New tests on the old code:** when I ran the first 21 on `b65c5dc`, 19 failed. The other two guard the gaps that the review named. Four were added later; for three of them I checked that the fault shows without the fix.
- **Existing tests:** I changed eight places in four files, seven because the wording of the screen changed, and the one named in section B.
- **Damages:** of the review's 30, 22 are noticed, 6 are not, and 2 could no longer be applied. Of the 6, two are now covered by a second guard and four were already unnoticed in the review. Of my own 24, 22 were noticed at once and the other two after I had added tests.
- **Scripts of all four reviews:** no attack that was closed is open again. In `fires.mjs` two of 51 cases still say MISSING. One is the path of an address, now only in `--details`. The other is the YAML reference: the screen says that the header could not be read, and no longer a plain 0.
- **Not run:** the reviews' own scripts for Windows, which need a throw-away computer, and the scripts that measure large sets of publishers.
- **Type check:** strict, no errors.
- **Online, on `84b21f0`:** run 51742397057, all six jobs succeeded: Linux, Windows, macOS, the real SkillSpector on Linux and Windows, and Claude Code itself. The job with the newest version last ran on `fe30dc2`.

# What to know

- After this update some commands may show as "NEW" or pieces as "changed" once.
- The list of ways is still kept by hand. The weekly test notices when a *known* way changes. A wholly new way has to be added to `src/adapt/ways.ts` first.
- **Not tried:** packaged connectors, language servers, plug-ins from npm or as an archive from the web, anything from a signed-in account, the desktop app, a person's own Windows or Mac.
