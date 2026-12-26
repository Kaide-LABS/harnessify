# Messages typed in VS Code count as yours

**What was wrong.** VS Code writes `promptSource: "sdk"` also for what you type. `collect/transcript.ts` took every `sdk` message for a script's; only messages queued while Claude worked
counted. So `count` found nothing in a session with about a thousand typed messages.

**The rule now** (`byPerson`, used by the recorder, `count`, `read` and `sizes`; `show` prints what the recorder stored). A message is yours if it has `origin.kind: "human"`, is not the
program's (`isMeta`, compaction, `promptSource: "system"`) and is not marked scheduled (`turnOrigin: "scheduled"`, `scheduledTaskId`, `scheduledFireId`). If it is marked `sdk`, its
`entrypoint` must also be `claude-vscode`, `claude-desktop` or `claude-desktop-3p`. Program blocks beside your words (`<ide_selection>`, `<system-reminder>`) are cut off as before, and
names, passwords and keys are hidden as before.

- A long prompt (40 characters or more) that came three times or more word for word counts as no correction; `count` says how many. Prompts too long to keep are compared by their lengths.
- A project recorded by the old rule: the next `on history` or `count` rewrites those records in place, under the same numbers. With `history` and `hooks` both off, `count` says to type
  `adapt on history`. If the installed hook is the old copy, `count` says to type `adapt on hooks`.
- Sessions read but no message of yours recognized: `count` says so, with the number left out.

**How shown.** `src/adapt/collect/vscode.test.ts`, made-up session files of the terminal, VS Code, the desktop app, the SDK and `claude -p`: 9 tests, all 9 fail on the code before. The
full suite and the tests with the real Claude Code (no network) passed here. Claude Code 2.1.358, run against a local stand-in for the model, showed: a script's message has no `origin`,
also when it inherits `claude-vscode` from VS Code.

**Not solved, not confirmed.**
- The desktop app's two names are from [Claude Code's documentation](https://code.claude.com/docs/en/monitoring-usage); no session file of it was seen. JetBrains needs no name: by its
  [documentation](https://code.claude.com/docs/en/jetbrains) the plugin runs `claude` in the IDE's terminal. Left out: cloud, remote and Slack names, and other makers' plugins that drive the SDK.
- A script that itself writes `origin: human` and names itself `claude-vscode` would count.
- The scheduled marks were found in the program, not in a real VS Code file. How a scheduled task of the desktop app marks its prompt is not confirmed. An unmarked scheduled prompt that is
  short, changes each time or came only twice counts as yours; answers to it count as answers even when three copies stop it counting as a correction.
- Three identical long requests of your own do not count as corrections either. `read` can still offer an unmarked repeated prompt as something you often type.
- A record whose session file Claude Code has deleted (about 30 days) stays as it was.
- A message with neither `origin` nor `promptSource` is not recorded, so it is not in the number left out.

**Code commit:** `3652cfd8df41a3294d11323bf7df9c2671d85adf`. **Online runs, all green, macOS included:**
[unit tests](https://github.com/Kaide-LABS/harnessify/actions/runs/51974186793), [mirror](https://github.com/Kaide-LABS/harnessify/actions/runs/51974186646).
