# The search in Claude Code, on Windows

1. Install Node ("LTS" on <https://nodejs.org>) and Git for Windows. Press the Windows key, type `cmd`, press Enter. Type the lines below there, **not** inside Claude Code.
2. `npm install -g --allow-remote=root https://github.com/Kaide-LABS/harnessify/archive/refs/heads/main.tar.gz` (until this work is in `main`, write `feat/plugin-find` in place of `main`)
3. `hfy on search` and then `y`. This holds for all projects.
4. `cd "C:\path to\my project"` and then `hfy scout on`. This lets a cheap model help **in this project**; it says what is sent where, and at most $1 a day is spent. Without this line only plain code searches: free, but it finds clearly less.
5. Start Claude Code anew in the project and ask as always, for example: "Where do we check the password?"

**What you see:** Claude uses `find` before it reads files. The first time it asks for permission; choose "Yes, and don't ask again". `scout: off` in the answer means that line 4 was not typed here.
**Does it help?** `hfy log` shows today and the last seven days. `hfy log off` stops that.
**Stop:** `hfy scout off` in the project, `hfy off search` for everything. Remove it all: `hfy remove --data`.
