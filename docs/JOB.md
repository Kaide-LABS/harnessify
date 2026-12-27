# One job, counted

This command gives Claude Code one job and tells you at the end what it really used. It adds a short text to your request that asks for few tokens but for the whole job. Where your request asks for something else, such as a long answer, the text says that your request counts. **It sets no limit and stops nothing, and it has not been shown that the text saves money.** The count is the useful part for now.

## How to use it

You need Harnessify ([INSTALL.md](INSTALL.md)) and Claude Code, signed in. Write what you want into a file, for example `request.md`. Then, in the folder of your project:

```
hfy job run request.md
```

Without installing: `node /path/to/harnessify/src/job/cli.ts` in place of `hfy job`. The file has to be plain text in UTF-8 or UTF-16; anything else is refused before Claude Code is started.

Everything after `--` goes to Claude Code as it is:

```
hfy job run request.md -- --model sonnet --effort low --permission-mode acceptEdits
```

Nobody is asked anything while the job runs. What Claude may do without asking is decided by your own settings and these options. Only `--output-format` can not be given.

At the end you see Claude's last message and one line:

```
hfy-job: 14,200 output tokens (thinking 5,100), 21,300 written to the cache, 6 requests, effort medium. 0.29 dollars at list price.
```

- **Output tokens** is all that Claude wrote, helpers included. Thinking is a part of it.
- **Written to the cache** is what Claude read or wrote for the first time. It is often the larger part of the price.
- **Requests** are the answers in the records of Claude Code, those of helpers included. One that broke off is not among them, though its tokens are counted.
- **Dollars at list price** is what the job would cost without a subscription. Below half a cent it says `less than 0.01`.
- **Not known** means that Claude Code did not say it. It never means 0. (If the service does not report thinking, Claude Code itself says 0, and so does this line.)

If the job fails, is stopped by a cap of yours or breaks off, the command ends with an error code, still prints the line, and leaves the files as they are. At Ctrl-C it waits until Claude Code has ended and prints what was used until then. After a closed terminal the figures can be "not known". If this command itself is ended by force (`kill -9`, or the Task Manager), nothing is counted, and Claude Code can go on with the job by itself.

To work at the terminal instead, `text` prints your request with the text, ready to paste:

```
hfy job text request.md
```

## With a check: `--check`

```
hfy job run request.md --check "npm test"
```

**An option, not a recommendation: it has not been shown that it saves money or does more jobs right.** What happens:

1. The check runs once before the job. If it fails already, that is said, and it is used all the same. If its program is not found, nothing is started.
2. Claude Code starts at low effort.
3. The check runs again. If it passes, the job is done: `Check passed at low.`
4. If it fails, the same conversation is continued **once** at medium effort, with the last 4,000 bytes of what the check printed. Then the check runs a last time: `Check passed at medium.`, or `The check still fails` with an error code. The files stay as they are.

The line at the end counts both parts together. A check that passed before the job already shows at the end only that nothing it looks at was broken; the line then says so.

- **What the check prints goes to Claude** when it fails. Do not use a check that prints passwords.
- The check runs as npm runs its scripts: with `sh`, on Windows with `cmd.exe`, in the folder you are in. Exit code 0 is a pass, all else is not.
- **Only the exit code of the whole line counts.** `npm test | tail` and `npm test; echo done` pass although the tests fail, because the last command went well. Write `npm test` alone, and join several with `&&`.
- On Windows it is `cmd.exe` also if you type in PowerShell: `&&` and not `;`, `.\x` and not `./x`, and double quotes inside the check, not single ones. A check with `;` between two commands is refused, and so is a network folder (`\\server\...`) without a drive letter.
- A program that the check starts and leaves in the background can run on afterwards, as when you run the check by hand.
- It may take 10 minutes each time, then it is ended and counts as failed. `--check-minutes 20` changes that.
- **Your own effort wins**, given as `--effort` behind the `--` or in the variable `CLAUDE_CODE_EFFORT_LEVEL`. Then both parts run at it.
- If the job itself does not end well, the check still runs, but the conversation is not continued.
- `--max-budget-usd` holds for both parts together. `--max-turns` holds for each part.
- `--no-session-persistence` and `--worktree` (`-w`) do not go with a check.
- The cache of the service forgets a conversation after five minutes or an hour, as your sign-in has it. After a long check the continuation can be paid anew; the line then says so, with the number of tokens.
- After Ctrl-C nothing more is started, and the line says `Check not run.`

## With fewer tools: `--lean`

```
hfy job run request.md --lean
```

Claude Code describes all its tools in every start, and you pay for that. `--lean` leaves out 13 that a job seldom needs, for this run only; no file is written: CronCreate, CronDelete, CronList, EnterWorktree, ExitWorktree, Monitor, NotebookEdit, PushNotification, RemoteTrigger, ReportFindings, ScheduleWakeup, SendMessage, Workflow. Claude is not told that they are missing. A tool that you name behind the `--`, for example `--allowedTools NotebookEdit`, stays. Do that for a job in a notebook (`.ipynb`). How much it saves on a whole job has not been measured.

## What it keeps

One line for each job in `~/.local/state/hfy-job/history.jsonl`: the date, the model, the effort, the version of Claude Code, the figures, whether it ended well, whether the folder held fewer than 5 files that git knows, a code of 12 characters for the folder, and with `--check` how the check ended (`passed at low`, `failed`, `not run`) and whether it passed before the job, not the check itself. Not your request, no file names, no paths. Only your own user can read it (on Windows: as far as your user folder is private). Delete the file whenever you like. Claude Code itself keeps its own record of the session, with your request, as always.

## Good to know

- With `--resume` or `--continue` the figures are those of the whole session so far, not only of the new request.
- On Windows the command needs Claude Code as `claude.exe` on the path. The `claude.cmd` that npm makes can not be started this way.
- A request that begins with a word such as `/clear` is refused before Claude Code is started: it could run as a command in place of your request, and count as done well. That holds for every `/word`, also a skill of yours, because which of them are commands differs from one computer to the next. A path such as `/etc/hosts` is no such word. To send it as text, put a word in front.
- In a request of more than about 64 KB, Claude Code can damage single letters that are not plain English ones. It does the same without this command.
- `hfy remove --data` deletes the history too.

Why it is built like this: `docs/token-limit/SPEC.md`, section 1, on the branch `plan/token-limit`. The code is in `src/job/`.
