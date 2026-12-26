# Adapt, step 0: the collector

**It is built and ready for the two-week run.** It records how one person works with Claude Code, on that person's own computer, and counts corrections. It sends nothing, asks no AI model, and changes nothing about how Claude Code behaves. Guide, with every stored field: [USE.md](USE.md).

**The most important find: the design is wrong about who wrote a prompt.** It takes the text that a hook receives as typed by the person. In the real Claude Code, a prompt that the assistant planned for later arrives there looking exactly the same. A planted file could so put words into the person's mouth. Only the session file says who wrote a prompt, so our hooks read its new lines and believe nothing else.

**Not known: how good the count is with a real person.** The rules were only tried on made-up prompts. The 100 hand labels will tell.

**Tests:** no failures. All 13 online jobs, Linux and Windows, are green on the last code commit, `fb98478`, with the type check and the tests in Claude Code itself.

## What it records

| Source | Records |
|---|---|
| `history` | From sessions already on this computer: short typed prompts, that Claude answered or was stopped, names of tools and skills with success or failure |
| `hooks` | The same from now on |
| `git` | An edit by Claude undone or more than half rewritten within 30 minutes: numbers only |
| `about` | Role, kinds of work and wishes, in the person's own words |

- **Never stored:** contents of files, results of tools, commands, Claude's answers, pasted blocks, prompts that nobody typed, and prompts over 1,000 characters or 6 lines.
- **The filter** comes before the store; if it fails, nothing is stored. It misses a password without a telling word near it, unlisted names, and home addresses.
- **On and off:** `adapt on SOURCE`, `adapt off`, one source at a time, for each project. `adapt forget` removes an event, a project or everything.
- **The list of signals is open:** a test adds a calendar as one new file, and no other file changes.

## The count

A turn is one answer of Claude to a typed prompt. It counts as corrected, once at most, if the person stopped it, if an edit was undone or mostly rewritten, or if the next prompt says so by plain rules ("no, …", "that's wrong", "undo that", nearly the same prompt again). What could be either is "unclear" and left out. `adapt count --list` names the event behind each one.

**Likely to be wrong:**

- **Too low:** polite corrections ("make it shorter") are unclear, and so is all that is not English.
- **Too high:** "no" as an answer to a question by Claude counts as a correction.
- **Undone edits are missed** if a sub-agent made them, if they only deleted lines, or if nobody came back within the half hour. In `history` only those show that were committed.

**A/A check:** on 300 made-up sets it found a difference in 13; chance alone gives about 15. A planted difference was found. With 48 made-up sessions, a real change had to exceed 8 to 12 corrections per 100 to show.

## Times

Middle of 15 calls in ms, online, lowest and highest of six runs:

| | Linux (goal 100) | Windows (goal 250) |
|---|---:|---:|
| End of a turn | 48–65 | 81–127 |
| Next prompt | 45–57 | 84–133 |
| End of a session, or a stop | 40–50 | 57–91 |
| A project that is off | 34–41 | 48–81 |

**The person waits for us only at the end of a session;** single calls there took up to 300 ms. The rest runs in the background, and nothing runs at a tool call.

## What differs from the design

| Design | Built | Why |
|---|---|---|
| Hooks tell the writer of a prompt | The session file does | See above |
| Session files are not read; a cheap model judges | `history` reads them; plain rules | Your points 2 and 4 |
| Every stop is a correction | Not before Claude has answered | Claude Code then gives the prompt back to be changed. Shown apart |
| SQLite | One file, a line for each event | Several hooks can add to it safely |
| KStack's filter, a phone library, the test sets of B15 | Own rules, a smaller test set | KStack is another repository; no new dependency |
| Labels the same within a session | Within one text | Otherwise a table of secrets would have to be kept |
| A source is any program | One TypeScript file | Smaller |

## Tried

- **Claude Code 2.1.358 itself,** in an empty home with a stand-in model. Linux, without a network: typing, pasting, stopping, undoing, a planned prompt. Windows: only a run without a window, with the way out closed by settings.
- **Older versions, by hand:** 2.1.328 works live. With 2.1.250 only `history` works.
- **Hostile and broken things:** all that you listed. The really full disk was tried only here, not online.
- **34 small damages:** all noticed in the end ([list](raw/damage.txt)). Five were missed at first and a sixth was caught by luck; the tests are stricter now. Six control runs without damage stayed clean.
- **Found on the way, and fixed:** with several sessions at once, a hook could give up for no reason. And the online job for Claude Code on Linux was green at first without running one test; now it fails if it can not run them.

## Not done, and weak points

- **Not tried:** macOS, the editor extensions, managed company settings, real session files.
- **A short paste looks typed.** Claude Code marks only longer ones, so a single pasted sentence is recorded as the person's words. Before a wish is ever used, the person has to confirm it.
- **Claude Code does not promise the form of its session files.** If it changes, events go missing, and `adapt status` says so only if none come at all.
- **The end of a turn can come late,** with the next hook or `adapt count`.
- **Sessions in a git worktree elsewhere** are not recorded.
- **A project's own settings** can switch off all hooks, also ours.

**Joining:** `feat/check-skills` and `feat/writing-limit-5` conflict with this branch in `package.json` and `.github/workflows/test.yml`. `check-skills` also has a command `adapt`: one program has to pass the other's commands on.

## The two weeks: what the person does

1. In the project: `adapt on history`, then `adapt show --last 200`. **Read it.** Put names that must not appear into `never-store.txt`; `adapt forget` what is wrong.
2. `adapt on hooks`, then `adapt on git`. Start Claude Code anew.
3. Work as usual. After two days, `adapt status`: events have come in, and no failure.
4. After each update of this repository: `adapt on hooks` once more.
5. At the end: `adapt count`, `adapt count --aa`, and `adapt count --label` for 100 prompts, in parts if you like.

**It passes** if the rules agree in at least 85 of 100 where both are clear, the A/A check shows no difference, and nobody noticed a delay. If they agree less often, count only stops and undone edits.
