# The new search inside Claude Code

Branch `feat/plugin-find`: `feat/install` (`cfa1659`) with `main` (`a6249b8`). The old search is gone from the plugin. **Nothing here shows a saving.**

**A session now.** After `hfy on search` Claude has two tools: `find` (a question in, exact current lines out) and `get` (lines of a key again). Plain code answers and says in one line that the scout is off, until a person types `hfy scout on` in the project. `hfy log` shows today and seven days in numbers. How to start: [START_SEARCH.md](../START_SEARCH.md).

## Form, and tokens in every session

| form (first request, Haiku, fresh settings) | tokens | |
|---|---:|---|
| Claude Code's usual way: only the tools' names | 42 | **used in 0 of 4 sessions** |
| **tool description, loaded at the start (chosen)** | **295** | used, see below |
| the same and a skill / and a line from a start hook | +38 / +43 | not needed: the tool was already called first; a hook also starts a program each time |

With the scout on its own start text is added, as before (about 415 tokens or fewer); it now names the tool, not a shell command.

## Real sessions: Sonnet 5.6 on django, fastify, flask, express (Claude Code 2.1.358, Linux)

| wording | finding tasks | `find` first | whole file read afterwards | parts read / Grep afterwards | path given: tool left alone |
|---|---:|---:|---:|---:|---:|
| first | 9 | 8 | 0 | 3 / 7 | 3 of 5 |
| **final** | 9 | **9** | 0 | 3 / 6 | 2 of 5 |
| final, scout on | 4 | 4 | 0 | 0 / 1 | not run |
| two others, dropped | 10 | 9 | 0 | 4 / 8 | 3 of 5 |

The wordings differ by no more than chance. With one trial and the 4 sessions above: 52 sessions, $3.94; nine size checks with Haiku $0.03; the scout $0.005. **Together $3.98 of $4.** They ran before the repair for Windows named below; the tools and their wording are the same.

- **"Leave it alone when the path is known" does not hold.** Given a file *and* a function in it, Claude asked `find` in 7 of 9 tasks and got just that function. A clearer sentence changed nothing. Given only a file, it read the file (6 of 6).
- **The scout was asked once in the four sessions with it on.** Claude writes guessed code names into its question, and such a question is looked up by plain code. This should be looked at next.

## Time

Handshake 0.1 to 0.3 s on Linux, Windows and macOS. First question: django 3.6 s, a made-up project of 4 million lines 19.5 s. Every call ends within 50 s; Claude Code allows 30 s for the start and moves a call to the background after 2 minutes. An index that is not ready is said in one sentence and finished in the background. Server and running scout end with the session.

## Decided

- `hfy scout on` refuses in a shell that an AI tool started. It stops an AI from doing it by the way, not one that sets out to get around it.
- `hfy remove` stops while the scout is on somewhere, since its hooks there would fail. `--data` also deletes the log and what the scout kept.
- One log for all projects, without project names; `hfy find` typed by hand counts too. No budget argument: fewer tokens, and `get` gives more.
- `feat/install` got one more commit meanwhile (a report, no code); it is not merged.

## Tests

- Full suite on Linux, on the last code commit `ae1976e`, with Claude Code 2.1.358 and a local stand-in for the model: 991 tests, 980 passed, 0 failed, 11 skipped. Types of `src/limit`, `src/scout`, `src/mcp`: no errors.
- Online run 51952245305 on the same commit: all 18 jobs green. One (`setup-and-mcp`, macOS) got no machine at first and was run again.
- A whole day's use (install, on, scout on, question, status, log, off, remove) runs with spaces in every path, on Windows with Node 22 and 24, with a made-up scout.
- The first online run found a real fault: on Windows the server did not find git, so no ignore list counted, nor would it have found `claude`. Repaired, with tests; an answer now also says when nothing tells which files are private.
- The tests of the two old tools were rewritten for the new ones; the old answers' format is no longer tested through the server.

## Not tried, known limits

- Windows by hand; OpenCode with a question; Cursor; a session with a person at the screen, where the question for permission comes.
- Long work, and whether any of this pays.
- The scout's helper `reader` still uses the older `hfy pack`.
- If the server is killed hard on Linux or macOS, a scout running just then ends by itself seconds later.
