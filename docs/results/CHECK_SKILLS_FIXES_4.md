# Fourth round of corrections to `adapt check-skills`

Branch `feat/check-skills`. Answers the third review (`docs/results/CHECK_SKILLS_REVIEW_3.md` on branch `review/check-skills-3`). Last code commit: `1936dd6`. Date: 25 December 2026 (UTC).

# Summary in plain words

- **The three blockers are closed**, each by one general rule instead of a list of cases.
- **I compared our screen with Claude Code itself.** In 518 sessions with random hooks and connectors, 1,364 things fired. Our screen named every one of them. On the last commit I repeated a smaller run: 27 sessions, 73 things, no difference.
- **There were more faults of the same kind.** I found some, and a second attacker with fresh eyes found nine more in my corrections. All of these are fixed; section D lists them. That each new look found something means a further review is worthwhile.
- **No command that runs by itself was lost** on the real pieces that I measured.
- **False alarms fell less than I hoped.** For NVIDIA, 325 of 739 skills are still incomplete (before: 362).
- **All five online jobs passed** on the last code commit: Linux, Windows, macOS, and the real SkillSpector on Linux and Windows.

# A. The three blockers

**1. The screen shows what runs.** The type of an entry decides, as in Claude Code. Every other field stands beside the command. An unknown type or field is shown as it stands and marked. A variable that a settings file or the entry sets is shown beside the command that uses it.

**2. A label never covers a program.** A new file, `shell.ts`, reads a command as a shell does and says which words must stay readable: every program, and behind a program that starts others every word up to the name of what is started. `npx --token abc` can mean a secret or a package. There showing wins. Commands are compared as written. Where a part is hidden, the screen names file and line.

- I gave thousands of commands with random options to `npx`, `npm exec`, `pnpm dlx`, `bunx`, `uvx`, `uv tool run` and `go run`, with a package list on this computer. They asked for 3,927 packages, and our screen showed all of them (last commit: 444 of 444). The old code hid 25 of 181.
- Everyday secrets stay hidden: of 38,618 made-up commands whose secret the old code hid, none shows it now.
- For `docker`, `podman`, `pipx`, `deno`, `cargo`, `python -m`, `env`, `sudo` and `sh -c` there are tests of ours, but no comparison with the real programs. `yarn dlx` was started and asked for nothing here.

**3. A named folder is judged by where its links lead.** Every step goes through the guard in `place.ts` before anything is asked for. The same holds for `--project`, for folders below a link, and for a settings folder inside the project. A computer counts as the person's choice when it stands in the typed text, or when their home or current folder already lies on it. The short screen says where a link leads and names that place, not the link.

# B. Which field wins

Tested with Claude Code 2.1.358 in empty homes, with a listener on the same computer.

| Entry | What Claude Code does | How I know |
|---|---|---|
| Hook, any type | goes by `type`; other fields are ignored | tested, all five types |
| Hook without a type, with an unknown one, or `HTTP` in capitals | does not run | tested |
| Hook with a filter on an event that has none (such as `UserPromptSubmit`) | runs every time; the filter is ignored | tested, documented |
| Hook with `disabled: true` | runs all the same | tested |
| Hook in the header of a skill or sub-agent | goes by `type` | tested: command, http; prompt in a skill |
| `initialPrompt` of a sub-agent | is sent by itself when it leads a session | tested |
| Connector with `type` | goes by `type` | tested: stdio, http, sse, ws |
| Connector without a type | runs `command`; an address alone is skipped | tested, documented |
| Connector with `disabled: true` | starts all the same | tested |
| `headersHelper` | runs for http and ws, not for stdio | tested |
| Status line | `command`; another type makes the whole file invalid | tested |
| `policyHelper` | `path`; `command` is ignored | tested |
| `apiKeyHelper` | only as text | tested |
| `fileSuggestion` | an entry with `command`; as text the file is invalid | documented; the second half tested |
| Marketplace and plug-in sources | by `source` | documented; checked with `claude plugin validate` |
| Language servers, monitors | `command`; an unknown field makes them invalid | checked with `claude plugin validate` |
| Preview servers (`launch.json`) | `runtimeExecutable` or `program` | not known when both are given: both are shown |
| `sshHostCommands`, sandbox programs | `command` or the path | documented only |

Where Claude Code ignores an entry, we show it all the same and say what is not known.

# C. The other findings

| Finding | State |
|---|---|
| **4** Short Windows names | fixed: Windows itself says which folder is meant |
| **5** `OUT=$(bash x.sh)` | fixed. All 23 forms of `assign.mjs` are noticed. Of the 99 of `scripts3.mjs`, 74 are noticed, 20 say NOT CHECKED, 5 are silent. By the review, those 5 would not really start the script |
| **6** Padded files | fixed: files up to 48 MB are read for commands. Beyond that the first lines say so |
| **7** Limit for scripts | fixed: 1 GB for each piece |
| **8** False alarms | partly, see section E |
| **9** `node` in `cmd.exe` | the instructions now say not to start from inside the project |
| **10** Long or many commands | the gravest comes first; the end of a long command is shown; long blanks are counted. **Left:** something harmless-looking in the middle of a very long command stands only in `--details`, and the screen says that signs were left out |
| **11** "0 have findings" beside "Findings" | fixed |
| **12** `/opt/shared/fmt` | fixed after words like "run"; **left** in other wordings |

# D. Thinking like someone who wants the screen to lie

This took about an hour, from 03:44 to 04:50 (UTC), with the repairs in between. I tried about 120 made-up entries, the two comparisons above, and 40,000 random entries to see whether a field gets lost. After that a second agent of mine attacked the result without knowing my list.

**Found and fixed**

- A plug-in looked "switched off" when the project switched off the name of its *folder*. Claude Code goes by the name in its description, and the hook ran.
- Settings in UTF-16, and files with one broken sign, were not shown. Claude Code reads them.
- A settings file that is a link: Claude Code follows it. The first lines said "0 run a command".
- `npx $PKG` with `PKG` set in another settings file.
- A filter such as "switched off by you", or a name with a quote in it, could pass for our own words.
- `curl --anyauth HOST` hid the computer.
- Two connectors of one name in `.claude.json`: the second was dropped.
- Over 2,000 pieces, or a search that ended early: the first lines now say that something was not looked at.
- Entries of an unknown form were only called unknown. Now they are shown as well.
- 300,000 connectors made the look very slow for a while, through my own change.

**Found by the second attacker in my corrections, and fixed**

- Naming the folder `.claude` itself could say "Passed" although a hook in it runs. The same for a shared folder of commands.
- A `.mcp.json` in a folder *above* the project was not seen. Claude Code reads it.
- A dead `.git` link hid the settings of the real repository.
- `Type` with a capital T made us name the address, while Claude Code ran the command.
- A connector looked switched off through an entry that Claude Code does not use.
- The address of a connector could come from a variable that was not shown.
- A few more targets were hidden (`npx sk-learn-...`, `curl --anyauth 127.0.0.1:99`, `make auth:build`).
- Some everyday secrets were shown (`uvx --refresh pkg --token X`, `--key X`, `Bearer X` in a variable).
- A very long text in `.claude.json` broke the look off.

**Tried without success:** backspaces, line ends, right-to-left signs, double keys, `__proto__` and `constructor` as a type, our own label written into a command, plug-in entries in capitals, commands in tables and in very long files.

**Still open**

- The value of a header and of an unused connector variable is not shown, only its name.
- Rare secrets can still be shown: `-k X`, a password that begins with `-` or `$`, a key in the middle of an address. Rare targets can still be hidden, such as `mise exec --auth NAME`. Then the screen says that something is hidden, and where.
- Addresses of plug-in sources, sign-in addresses of connectors, and values of variables such as `PATH` stand only in `--details`. A variable known to be dangerous is named on the short screen.
- `eval` with a name put together from pieces is shown as written, not worked out.

# E. Real skills, before and after

Own checks only, read only. "Before" is `2cc5243`.

| Set | Pieces | Incomplete | Says a program is not there | To read | Commands that run by themselves |
|---|---|---|---|---|---|
| 15 publishers of the reviews, skills | 1,623 | 292 → 281 | 290 → 179 | 133 → 133 | 0 |
| the same, plug-ins | 148 | 63 → 49 | 63 → 49 | 45 → 45 | 15 → 15 |
| NVIDIA, skills | 739 | 362 → **325** | 362 → 255 | 285 → 285 | 0 |
| Two repositories of Anthropic, plug-ins | 64 | 22 → 21 | 16 → 14 | 16 → 16 | 87 → 88 |
| Single settings, hook, connector, command and sub-agent files | 1,251 | 2 → 2 | 0 | 86 → 86 | 72 → 72 |

- **Nothing was lost:** every command and every finding of the old code is there. The one new command is a sub-agent's first message.
- A program elsewhere in the same repository is now named with its place, but the skill stays incomplete, because nobody looked at that file. That is why "incomplete" fell less than "not there".
- I compare by the name of the file. The file found can be another one of the same name, and the text says "a file of the same name".
- The sets differ a little from those of the reviews: one single author is not named there, and I did not fetch the 20 publishers of the last round again.

# F. Tests

- **Here:** 182 tests pass, none fail, 7 are skipped: 5 need Windows, 2 need the real SkillSpector.
- **Samples:** same results as before. The plain mark stays missed at 27 of 30.
- **New tests on the old code:** 29 of 34 fail there, as they should. Four of the other five guard gaps in the tests, not faults in the code. The fifth guards a fault that I made and repaired in this round (the very long text in `.claude.json`). The two new Windows tests I did not run on the old code.
- **The seven damages nobody noticed:** all are noticed now, first the relative and empty entries of PATH. I repeated all 22 damages of the review and made 32 of my own. Four are not noticed in the end: two because a second guard now covers them, one because it matters only on Windows, one because it only makes a limit looser.
- **Scripts of all three reviews**, run on both versions: no attack that was closed is open again. Two samples of `misstate.mjs` still keep their mark off the short screen: the sixth of six ordinary hooks ("and 1 more command"), and a word that is only printed by `echo`.
- **Online:** run 51725069522 on `1936dd6`: all five jobs succeeded. No macOS job was cancelled this time. On Windows the new tests really ran, with a network share and with a short folder name.
- **On the way:** the first online run of this round failed on Windows, on the test "no text takes long to mask". The cause was an old slow pattern, not the new code. It is fixed.
- **Existing tests:** none changed or removed.
- **Type check:** strict, no errors.

# What to know

- After this update some pieces may show as "changed" or "new" once.
- `shell.ts` holds lists of programs and options. A new package runner has to be added there by hand.
- `npx --token abc` now shows `abc`. If it was a secret, it stands on the person's own screen and in `--json`.
- Not tried: a person's own Windows or Mac, a real foreign computer, the desktop app, and the reviewer's own script for Windows (`windows.mjs`), which changes the settings of the computer it runs on.
