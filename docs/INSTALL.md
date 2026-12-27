# Install, switch on, switch off, remove

Harnessify is a small set of tools for people who let an AI write code. You type a few lines into a terminal; you do not need to program. What works and what is not proven stands at the top of the [README](../README.md).

## What you need

- **Node 22.18 or newer** (not 23.0 to 23.4). Node is the program that runs Harnessify.
- No git and no compiler to install it. The writing limit needs git when you use it; on Windows that is Git for Windows.

## Install

The command is the same on every system:

```
npm install -g --allow-remote=root https://github.com/Kaide-LABS/harnessify/archive/refs/heads/main.tar.gz
```

It downloads the `main` branch. We tried it on Linux with npm 10, 11 and 12, with the same kind of address for the branch this was built on. After the install **everything is off**.

### Windows

1. Get Node: the "LTS" button on <https://nodejs.org>, or nvm for Windows.
2. Open a terminal: press the Windows key, type `powershell`, press Enter.
3. Type the install command. If PowerShell refuses to run `npm`, type `npm.cmd` in place of `npm`.
4. Look: `hfy features`.
5. Switch on what you want (see below).

### macOS

1. Get Node from <https://nodejs.org> or with nvm.
2. Open the program "Terminal".
3. Type the install command.
4. Look: `hfy features`.
5. Switch on what you want.

### Linux

1. Get Node from <https://nodejs.org> or with nvm. The Node of your distribution may be too old; `node --version` tells.
2. Open a terminal.
3. Type the install command.
4. Look: `hfy features`.
5. Switch on what you want.

If npm says that it needs administrator rights, do not force it. Use Node from nodejs.org or nvm instead.

## See, switch on, switch off

| Type this | What happens |
|---|---|
| `hfy features` | lists what there is and whether it is on |
| `hfy on limit` | the writing limit for Claude Code, **for the folder you are in** |
| `hfy on search` | the search for Claude Code, **for every project** |
| `hfy on lean` | a smaller start for Claude Code, **for the folder you are in** ([LEAN.md](LEAN.md)) |
| `hfy off limit` or `hfy off search` or `hfy off lean` | switches it off |

`on`, `off` and `remove` first show every file they will make, change or delete, and ask. `--yes` skips the question. Sessions of Claude Code that are already open have to be started anew.

**The limit can be switched off only in an ordinary terminal**, or by a program that has the host key. This is so that the AI cannot switch it off for itself. How the limit works: [USE.md](writing-limit/USE.md).

## Remove

```
hfy remove
hfy remove --data
```

`hfy remove` switches everything off and uninstalls. If the scout is on in a project, it stops and names the folder: type `hfy scout off` there first. If the recorder of `adapt` is on, it stops too: type `adapt off` in the folders it names first. `--data` deletes the saved data too. Without `--data` these stay:

- the settings of the writing limit and their copies, which can hold the host key;
- the records of the writing limit, which can hold copies of project files;
- the search index, which holds words and names from your projects;
- the log of the search, which holds numbers only;
- the history of `hfy job`, which holds figures only;
- what the scout keeps: your questions, pointers into your projects, outputs of checks;
- the record of `adapt check-skills`.

What `adapt` recorded stays with `--data` too. `adapt forget everything` deletes it; type that **before** `hfy remove`. If `adapt start` changed a settings file, type `adapt undo` before both.

`.hfy` folders inside your projects (made by `hfy index` or `hfy pack`) are not tracked; delete them yourself if you want them gone.

**Use `hfy remove`, not `npm uninstall` alone.** npm runs nothing of ours at an uninstall, so our plugins would stay in Claude Code, and the recorder of `adapt` would go on recording. If you have already done that, clean up in one of two ways:

- install again and run `hfy remove`; or
- delete the folders `skills/hfy-limit`, `skills/hfy-search` and `skills/harnessify-adapt` in the Claude folder (`~/.claude`, or the folder that `CLAUDE_CONFIG_DIR` names).

## After an update

After an update of Node or Harnessify type `hfy on` again for each feature that is on (for the limit and lean: in each folder), also when `hfy features` still says on.

If the recorder of `adapt` was on, type `adapt status` once: before that, the earlier recorder can go on storing what you type (see [adapt/USE.md](adapt/USE.md)).

## What was tried

On Linux: the install from GitHub, `on`, `off` and `remove`, by hand and by automatic tests. On Windows and macOS: automatic tests only, with a packed copy instead of the download; nobody has tried it there by hand. `hfy on search` was tried in Claude Code 2.1.358 on Linux; see [MCP.md](MCP.md). Only the search, for Windows, in a few lines: [START_SEARCH.md](START_SEARCH.md).
