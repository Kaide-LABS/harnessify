# Adapt: start here (Windows)

Adapt shows you how you work with Claude Code. **Everything is off until you switch it on. Only one command, `read`, ever sends anything, and only after you have seen the text and typed yes.**

## Once, to get ready

1. Install **Node.js**, version 22.18 or newer, from <https://nodejs.org> (the "LTS" button).
2. Download this repository (on GitHub: **Code**, then **Download ZIP**), right-click the file and choose **Extract All**.
3. Open the extracted folder until you see the file `package.json`. Click in the address bar at the top, type `powershell` and press Enter. All lines below are typed in the window that opens, one at a time.

In each line, put the folder of your own project in place of `C:\my project`. Where a screen says `adapt something`, type `node --no-warnings src\adapt\main.ts something`.

## The four parts

### 1. Recorder: how often do you correct Claude?

```
node --no-warnings src\adapt\main.ts on history --project "C:\my project"
```

- **Does:** reads the sessions that Claude Code has kept of this project (about 30 days) and stores your short prompts and a few facts on this computer. Names, passwords and keys that it recognizes are hidden first. It does not recognize all of them.
- **Then type** the same line with `count` in place of `on history`. **It shows** how many answers in 100 you corrected at least. With `show` you see what is stored. With `off` it stops.
- **Names it must never store:** write them in the file `never-store.txt`, one in a line, before you switch it on. It belongs in the folder `.adapt\collect` in your user folder; make both if they are not there.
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
- **Shows first:** how many of your messages would go, what is left out and why, where they go, and the likely cost. Type `p` to see the exact text. Then come the wishes it found. It changes nothing.
- **Leaves the computer:** the messages shown, to Anthropic, through your own Claude Code. Only if you type `yes` with the number on the screen. Any other answer sends nothing.
- **Costs:** the estimate on the screen, through your Claude account. Never more than 0.50 dollars at a time and 1.00 dollar in all.

### 4. Sizes: how big are the jobs you give?

```
node --no-warnings src\adapt\main.ts sizes
```

- **Does:** counts the files and lines that Claude changed in each job of the last 30 days. You pick the projects.
- **Shows:** numbers only: how many jobs, how many large ones, and whether the size could have been guessed before.
- **Leaves the computer:** nothing. **Costs:** nothing. It stores nothing.

## Delete everything

```
node --no-warnings src\adapt\main.ts forget everything
```

It asks once more, then removes all records, your list of names and all switches. If you let part 2 change a settings file, type the line with `undo` first: it can not be put back afterwards. Two small notes without your words stay in the folder `.adapt` in your user folder: when you did this, so that `read` never sends what you typed before, and what `read` has cost. You can delete that folder too. Then delete the folder you extracted.

Claude Code's own files are not touched. They still hold what you typed, and so does Anthropic for what `read` sent.

More: [USE.md](USE.md) (all commands, everything that is stored, what the hiding misses).
