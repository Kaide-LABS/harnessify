# The search in Claude Code, on Windows

1. Install Node ("LTS" on <https://nodejs.org>) and Git for Windows. Press the Windows key, type `cmd`, press Enter. Type the lines below there, one at a time, with Enter after each, **not** inside Claude Code. Open this window only after both are installed, else it does not know them yet.
2. `npm install -g --allow-remote=root https://github.com/Kaide-LABS/harnessify/archive/refs/heads/main.tar.gz` (it is done when it says `added 1 package` or `changed 1 package`). Lines with `npm notice` do not matter.
3. `hfy on search` and then `y` and Enter. This holds for all projects.
4. `cd /d "C:\path to\my project"`, with the folder of your own project between the quotes, and then `hfy scout on` and then `y`. This lets a cheap model help **in this project**; before the `y` it shows what it writes and what is sent where. At most $1 a day is spent on questions to `find`. It also gives Claude two helpers on the cheap model; what they cost is not counted and not limited. Without this line only plain code searches: free, but it finds clearly less.
5. Start Claude Code anew in the project and ask as always, for example: "Where do we check the password?"

**No saving has been shown.** The first question in a project may take about 20 seconds on Windows.

**What you see:** Claude uses `find` before it reads files. The first time it asks for permission; choose "Yes, and don't ask again". `scout: off` in the answer means that line 4 was not typed here. `scout: failed (...)` says why the cheap model did not answer, for example an old `ANTHROPIC_API_KEY` in your environment; the answer then comes from plain code alone.
**Does it help?** `hfy log` cannot tell. It shows, for today and the last seven days, how many questions there were, how they were answered, how long they took, how much text they gave and what the cheap model cost for them (not for the helpers). `hfy log off` stops that.
**Stop:** `hfy scout off` in the project, `hfy off search` for everything. Remove it all: `hfy remove --data`; if something is still on that has to be switched off first, it says what and changes nothing.
