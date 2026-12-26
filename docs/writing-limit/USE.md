# The writing limit in Claude Code: how to use it

Claude often writes more code than a job needs. This tool counts the code each request adds, tells Claude a budget for larger jobs, and shows you one line at the end. It is off until you switch it on, one folder at a time.

It fits work that has tests or that somebody checks. It counts code; it cannot tell good code from bad.

## You need

- Claude Code 2.1.358. Other versions may work, but were not tried.
- Node 22.18 or newer, and git; on Windows that is Git for Windows, with its Bash. The folder itself need not use git.
- A copy of this repository.

## Switch on

Open a terminal in the folder of your project and type this, with the real place of your copy of this repository:

```
node /path/to/harnessify/src/limit/cli.ts on
```

It works in every Claude Code session you start there **from then on**. Sessions that are already open do not notice.

`on` puts a copy of the tool into your Claude Code folder. **After you update or move this repository, type `on` again.** Until then the older copy goes on working, and each new session tells you so.

## What you will see

- **Only the line at the end, most of the time.** Small jobs, up to about 150 lines of code, are never refused, whatever Claude estimated; a write without a plan is let through up to a quarter above that, about 190 lines. A line means a line as your project writes them. Reading, questions and tests are never limited.
- **For a larger job,** Claude first runs `hfy-limit plan` with its own estimate and is told a budget. This needs no question to you, unless there is something unusual in the line, such as a `?` or `*` in a reason. If you have a rule of your own that denies `hfy-limit` or asks about it, your rule counts.
- **Above its own estimate, what happens depends on how far.** Up to a quarter above, the write goes ahead and Claude is told. Up to half above, it goes ahead and Claude is asked to cut what stands, with small edits. Further above, you see "Write refused" and Claude is asked to write less; the same file sent again is refused again. A request to cut holds nothing up, is made at most three times for one job and takes nothing from the refusals. Writes are refused at most three times (and once more if Claude gave no estimate); small writes, up to a quarter of the line, have three of their own, so they cannot use up those for large ones. Then Claude may go on and you are told.
- **Now and then Claude goes on when it seemed done.** Its work was too large, or it left something unfinished. It is asked once to look again.
- **One line at the end:**

  `hfy-limit: 1,000 units of code (budget 1,125, refused above 2,000, estimate 2,000): within the budget. Refusals 0. Sent back once. Findings: none.`

  A unit is a word, a number or a symbol. How many make a line is taken from your own project: when a job starts, the tool reads product files from all over it (not tests, tables of data, generated files, or other people's code in folders such as `vendor/`, `external/`, `deps/`, `contrib/`, `static/js/` or `dist/`) and takes the language with the most lines. That number holds for the whole job, and a later job of the same session never takes a higher one, so what Claude writes cannot move it there. A new session reads what is there then. Where there is too little code (under 500 lines or 5 files), a usual value for the language is used; no project gets less than that, or more than three times it. `status --json` shows it as `units_per_line`. Numbers in the settings whose name ends in `_units` (and `ceilings`, `plan_above`, `default_estimate`, `dependency_charge`) are read at 10 units a line and follow your project's number. Two settings move the steps above: `margin` (0.25) and `cut_up_to` (0.5).

  Where nothing was limited, the line says that instead.

## When something in the tool fails

Your work goes on in every case, without a limit. What you see depends on what failed:

| What failed | What you see |
|---|---|
| The count: git fails or takes longer than 3 to 5 seconds in all, or a record is damaged | "the size count did not run", once. The limit then rests for the whole session. |
| The tool itself cannot start, for example after Node was removed | In a terminal, "hook failed" each time. In `-p` runs nothing, or once "gave no usable answer". |
| The tool hangs | Claude waits up to 10 seconds at the start, at a prompt and at the end, and 6 at a write, **each time**. In `-p` runs you see "didn't answer in time". Switch it off. |

**If git is slow but works,** nothing rests, and you wait each time. Measured with 0.4 seconds for each call of git: 2.5 seconds at a prompt, **2.7 seconds at each larger write** (one that comes near the line or above it), 3.8 seconds at the end. Other writes took half a second. With 1 second a call or more, you wait once, for 5 seconds at a prompt or 3 at a write; then the limit rests.

## If a job really needs more

In a terminal of your own, in the same folder, while Claude is at work:

```
node /path/to/harnessify/src/limit/cli.ts raise --lines 100 --reason "more was asked for"
```

`--units` works too.

## Switch off

```
node /path/to/harnessify/src/limit/cli.ts off
```

Type it yourself, in a terminal; Claude cannot do it for you. After the last folder is switched off, nothing of the tool is left in Claude Code. If you keep something of your own in its folder, `skills/hfy-limit`, that stays, and `off` names it; but `on` refuses while it is there. If you changed one of the tool's own files there, it is kept too and `off` names it, and `on` refuses while it is there. Sessions that are still open are no longer limited, but may report a failed hook until you start them anew. Your settings of Claude Code are never opened or changed, neither by `on` nor by `off`.

## Compare two ways of refusing

The usual way refuses only what goes above Claude's own estimate. To refuse earlier, at the budget plus some room, open the file `~/.config/hfy-limit/config.json` and add `"refuse_at": "budget"` for your folder:

```
{ "repos": { "/home/me/project": { "enabled": true, "refuse_at": "budget" } } }
```

## What it cannot do

- **It has not been shown to save money.** That is still to be tested. Telling Claude about the limit costs a little in each session.
- **Code written by commands or scripts** is seen only at the end, or at the next ordinary write. It can be sent back, but not refused.
- **Two sessions at once in one folder** are both counted, but neither is limited: the tool cannot tell who wrote what. After a crash of Claude Code this can last up to two hours.
- **A Claude that wants to get around it can.** It is made against habit, not against ill will.
- **Your own changes count too,** if you edit files while Claude works.
- **Worktrees are not limited.** A session in one tells you so. Work that Claude or its agents do in one is not in the size; the last line says so if they used `Write` or `Edit` there.
- **Notebooks** (`.ipynb`) are neither limited nor counted.
- **If you interrupt Claude and then ask for something else,** it is still the same job for the tool, with the old estimate. Type `/clear` first, or use `raise`.
- **If something makes Claude go on after the last line,** such as a hook of your own, its next `Write` or `Edit` starts a new job with a line of its own. What a command wrote before that is not counted.
- **While it is on for one folder,** each file Claude writes in your other folders takes about a tenth of a second longer.
- **After you move or update Node,** type the `on` command again.
- **If your company manages Claude Code** and forbids your own plugins or hooks, it does nothing, and does not say so.

What it records (sizes, file names and reasons, no code after a job is done) is in `~/.local/state/hfy-limit`. You may delete that folder when no session is open.
