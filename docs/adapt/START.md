# Adapt: start here (Windows)

Adapt shows you how you work with Claude Code. **Everything is off until you switch it on. The recorder keeps labels such as "fix, python, short", never your words. Only one command, `read`, sends what you typed, and only after you have seen the text and typed yes.** Another one, `check-skills`, may look up names of packages on the internet, but only if you have installed its second checker.

**Used Adapt before and just updated?** Type `node --no-warnings src\adapt\main.ts status` once. Until you type a command, the earlier recorder goes on storing your words.

## Once, to get ready

1. Install **Node.js**, version 22.18 or newer, from <https://nodejs.org> (the "LTS" button).
2. Download this repository (on GitHub: **Code**, then **Download ZIP**), right-click the file and choose **Extract All**.
3. Open the extracted folder until you see the file `package.json`. Click in the address bar at the top, type `powershell` and press Enter. All lines below are typed in the window that opens, one at a time.

In each line, put the folder of your own project in place of `C:\my project`. Where a screen says `adapt something`, type `node --no-warnings src\adapt\main.ts something`.

## The five parts

### 1. Recorder: how often do you correct Claude?

```
node --no-warnings src\adapt\main.ts on history --project "C:\my project"
```

- **Does:** goes through the sessions that Claude Code has kept of this project (about 30 days), reads each of your messages in memory, and stores only labels from fixed lists on this computer: what kind of task, whether you corrected Claude, which well-known tools. A message that seems private gets no label. Your words are not stored.
- **Then type** the same line with `count` in place of `on history`. **It shows** how many answers in 100 you corrected at least. With `show` you see what was understood. With `off` it stops.
- **If an earlier version recorded here,** its records still hold words, and every command says so. Type `node --no-warnings src\adapt\main.ts rebuild`: it makes labels of them and removes the words. It says first what will be lost, and asks.
- **Names that part 3 must never send:** no name is stored in any case, but you can make a list for the reader. A message with such a name stays here, and gets no label. Put your own names between the quotes, as many as you like, with commas between them:

  ```
  $d = "$env:USERPROFILE\.adapt\collect"; New-Item -ItemType Directory -Force $d | Out-Null; Set-Content -Encoding utf8 "$d\never-store.txt" "Zoë Winter", "Acme"
  ```

  The line writes the whole list anew each time. To change it later, open it with `notepad "$env:USERPROFILE\.adapt\collect\never-store.txt"`: one name in a line. `on history` and `read` say how many words are on your list and, in your own terminal, how the first five were understood. **If that is not your number, or not your names, stop** (`off`, then `forget project`) and look at the file. If the list can not be read, they stop by themselves and say why.
- **Leaves the computer:** nothing. **Costs:** nothing.

### 2. Mirror: what does each request cost before your first word?

```
node --no-warnings src\adapt\main.ts start --numbers --project "C:\my project"
```

- **Does:** looks at the sizes in Claude Code's own files. It only reads and changes nothing.
- **Shows:** how many tokens (pieces of words, the unit you pay for) each request begins with, and how much of the list of skills could go. No names, so you can share it.
- Without `--numbers` it also offers to shorten that list. It changes one settings file, only after your yes, and `undo` puts it back.
- **Leaves the computer:** nothing. **Costs:** nothing.

### 3. Reader: what do you keep telling Claude?

```
node --no-warnings src\adapt\main.ts read --once
```

- **Does:** asks a small AI model (Claude Haiku) which wishes you have typed again and again in the last 30 days. You pick the projects.
- **Shows first:** how many of your messages would go, what is left out, where they go, and the likely cost. Private messages are left out as far as word lists can tell. **Some can still be among them**, so type `p` and look at the exact text. Then come the wishes it found. It changes nothing, and keeps your words only if you type `keep` at the end.
- **Leaves the computer:** the messages shown, to Anthropic, through your own Claude Code. Only if you type `yes` with the number on the screen. Any other answer sends nothing.
- **Costs:** the estimate on the screen, through your Claude account. Never more than 0.50 dollars at a time and 1.00 dollar in all.

### 4. Sizes: how big are the jobs you give?

```
node --no-warnings src\adapt\main.ts sizes
```

- **Does:** counts the files and lines that Claude changed in each job of the last 30 days. You pick the projects.
- **Shows:** numbers only: how many jobs, how many large ones, and whether the size could have been guessed before.
- **Leaves the computer:** nothing. **Costs:** nothing. It stores nothing.

### 5. Servers: what is connected, and what can go?

```
node --no-warnings src\adapt\main.ts servers --project "C:\my project"
```

- **Does:** lists the MCP servers and claude.ai connectors of this project from Claude Code's own files: where each comes from, what it starts, what it costs in every session and whether it was used in 30 days. It starts none of them.
- **In groups:** *connected here*; *not known* whether they are on, with the reason; *seen in sessions only*: an earlier session here had them, but no file that Adapt reads sets them up now, so whether they are on now is not known (type `/mcp` in Claude Code to see); *started by the desktop app*; and *off here*, with the reason. Off are also servers of `.mcp.json` that you have not approved yet (a run by a program, `claude -p`, starts these without asking), claude.ai connectors that a setting switches off, and servers that a list of allowed ones (`allowedMcpServers`) leaves out. If you once agreed to a session that bypasses permissions, a server without your approval stands under *not known*, because such a session starts it without asking. In a subfolder, a server is *not known* if a session begun there and one begun at the top would differ in it. A settings file with a value of a wrong kind is left out whole by Claude Code; the list does the same, and takes nothing away through such a file. Off are also servers denied by address or command, and all but your organisation's own where it has put a `managed-mcp.json` on the computer. A `.mcp.json` in a subfolder counts only if you stand in that folder (or below it).
- **Offers** to take some away: one entry each in one settings file of the project, only after your yes; `undo` brings it back. The desktop app and claude.ai itself are not touched; the screen says where to switch off there.
- With `--numbers` in place of `--project ...` (or beside it) it prints numbers without any name, to share. `check-servers` in place of `servers` shows what was found about each, and with a name the texts it sends to Claude: `check-servers "claude.ai Some Name"`.
- **Leaves the computer:** nothing. **Costs:** nothing.

## Delete everything

```
node --no-warnings src\adapt\main.ts forget everything
```

It asks once more, then removes all records, your list of names, what `check-skills` noted, and all switches. If you let part 2 change a settings file, type the line with `undo` first: it can not be put back afterwards. Two small notes without your words stay in the folder `.adapt` in your user folder: when you did this, so that `read` never sends what you typed before, and what `read` has cost. You can delete that folder too. Then delete the folder you extracted. (If you have used `hfy` or `hfy-limit` from it as well: they keep files of their own, see the end of "forget" in [USE.md](USE.md).)

Claude Code's own files are not touched. They still hold what you typed, and so does Anthropic for what `read` sent.

More: [USE.md](USE.md) (all commands, everything that is stored, what the rules miss).
