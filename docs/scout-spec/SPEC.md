# Harnessify: scout, index layer, short conversations and easy jobs

Specification. 2026-12-25. Nothing in this document is built and no paid test has been run.

- The request is `REQUEST.md`, the evidence is `EVIDENCE.md`. Letters such as [A] or [D] point to the sections of `EVIDENCE.md`.
- All sums are in `raw/arithmetic.py`; its printed result is `raw/arithmetic_output.txt`. A number marked (script n) comes from section n of that output. `python3 raw/check_arithmetic.py` exits 0 when a fresh run equals that file byte for byte, the cases are ordered, no total exceeds the sum of its parts, and four cases worked by hand give the same values.
- "Strong model" means the model that does the job today (the examples use Claude Opus 5.6). "Cheap model" means Claude Haiku 5.5 or any cheaper model of any provider. "Request" means one call to a model. "Conversation" means the growing list of messages that every request sends again.
- A statement marked **(estimate)** is paper arithmetic. A statement marked **(measured)** comes from `EVIDENCE.md` or the copied reports. A statement marked **(doc)** was read in the agent's own documentation or source during this work; section 14 lists what was opened and by whom.
- The brief written by the KStack run is in `runs/`. It was input. Section 15 lists where this document departs from it and why.

## 0. The verdict

1. **Half is not reachable as an average on what is known.** The likely case for all parts together is a saving of about 24 percent (19 percent when the one very large session is left out). The good case is 48 percent (41). The bad case is 6 percent (4). (script 6) These figures compare with the recorded work as it was, which includes changes of model. Against a plain strong agent that never changes model, the likely case is 21 percent (18), the good case 45 (39), the bad case 5 (3): avoiding a change of model is then a habit, not a saving of the tool.
2. **The honest target of 35 to 40 percent is reachable only if easy jobs are a large part of the bill.** With the likely values for everything else, 35 percent needs jobs judged easy to be 50 percent of all cost (57 percent without the largest session). (script 7)
3. **Half is reachable on two kinds of work.** (a) Long conversations that today are stored again after a pause or a change of model: on such a stretch the saving is about 76 percent, or 62 percent when much has to be fetched again (script 7a). (b) Batches of jobs that are all easy and have tests: 54 percent likely, 75 percent good, 22 percent bad (script 7b).
4. **The owner's idea is kept, but its parts change places.** The evidence says the money is in storing conversations and reading them again [A], not in finding code. So:
   - **Short conversations** become the first part. They carry the largest share of the number and need no model at all.
   - **Easy jobs on the cheap model** become the second part. This is the only part that can move the average towards half.
   - **The scout and the layer** become the third part. As a saver of money they are small: 3 points likely, 8 good, and slightly negative in the bad case. They are kept because the layer is what makes a restart cheap and safe (a short note with keys in place of a long conversation), and because the scout fills the one measured gap of the present index [D].
5. **Three settings and one habit give part of the gain today, with no product.** They are rivals in every test below, and if a test shows they tie with the tool, that part of the tool is not built:
   - a project sub-agent file named `Explore` with `model: haiku` (doc: the built-in explorer otherwise runs on the strong model);
   - a lower automatic shortening point (`autoCompactWindow`, default near 400,000 tokens), with the agent's idle shortening left on (doc);
   - starting a fresh conversation for each job by hand;
   - never changing the model inside a long conversation (13.5 points of the recorded bill [A], from 5 sessions).
6. **Where the evidence disagrees with the idea, plainly:**
   - "The strong model does not carry files along" is right in aim, but removing or replacing what is already in a conversation raises cost under caching (2611.22238, snippet only: plus 38 to 116 percent). The layer therefore never edits a conversation. It only keeps new text small, and it ends long conversations.
   - "A hash map of answers" cannot match a plain-word question to an earlier one unless the wording is the same. Matching by likeness gives false hits (section 4.4). The layer matches exactly or not at all, and says so.
   - "The scout is ALWAYS called" loses money on small questions: below about 4,000 tokens of direct reading a scout call costs more than it saves (script 3). Plain code decides, by a rule.
   - "The scout's findings are kept and used again" has little money value, because one scout question costs about 0.2 cent (script 3). What is worth keeping is the checked pointer, which lets a later conversation fetch the same lines by key in one step.
   - "Handing work to a cheaper model" raised cost in half of the settings of one study and lost quality in another (2610.15093, 2610.34241, snippets only). Both handed over parts of a job from inside a strong conversation. This spec hands over whole jobs in their own conversation, with a check, and tests exactly that first (T2).

## 1. What is known

### 1.1 Prices (checked)

List prices in dollars per million tokens, read on the provider's pricing page on 2026-12-25 (doc):

| Model | Input | Output | Read from cache | Store 5 minutes | Store 1 hour |
|---|---:|---:|---:|---:|---:|
| Claude Opus 5.6 | 4 | 20 | 0.20 | 5 | 8 |
| Claude Sonnet 5.6 | 2 | 10 | 0.10 | 2.50 | 4 |
| Claude Haiku 5.5, prompt up to 100,000 tokens | 0.10 | 0.50 | 0.01 | 0.125 | 0.20 |
| Claude Haiku 5.5, prompt over 100,000 tokens | 0.50 | 2.50 | 0.05 | 0.625 | 1 |
| Claude Fable 5.2 | 8 | 40 | 0.20 | 10 | 16 |

The prices in `EVIDENCE.md` are correct. Three consequences (script 0):

- On the strong model, storing a token for an hour costs 40 times as much as reading it once. A token has cost as much in reading as in storing only after 40 later requests.
- The cheap model's plain input price (0.10) is half the strong model's price for reading from the cache (0.20), and one eightieth of its price for storing.
- For Haiku 5.5 the whole request is priced five times higher once its prompt passes 100,000 tokens. A scout prompt must never pass that line (requirement S-6).

Caching rules that this spec relies on (doc): the cache is per model; a change of model reads the whole conversation with no cache hit; a cached prefix must be byte-identical; the lifetime is renewed by each read; in Claude Code the main conversation is stored for one hour on a subscription and for five minutes on an API key, and everything else (sub-agents, shortening) for five minutes; connecting or removing a tool server in mid-conversation loses the cache.

### 1.2 Where the money goes [A]

In points of 100 (script 1): storing new text 22.2; storing a conversation again 22.8 (after a change of model 13.5, after a pause over one hour 5.5, after 5 to 60 minutes 2.0, other 1.8); reading the conversation again 38.0, of which 19.9 lies beyond the first 100,000 tokens; writing 17.0.

All reading and searching of code is about 22 points, in a different sample [A]. That is the ceiling of everything a scout can touch. Three earlier ideas that acted inside this class had ceilings of 2.8, 1.9 and 0.2 points [E].

A restart at 100,000 tokens could touch 13.5 + 5.5 + 2.0 + 19.9 = 40.9 points before its own cost. The paper estimate in [A] after that cost is 28 to 34 points, or 15 to 20 without the largest session. This spec uses those figures as given. It could not check them: the recordings are not in the repository.

### 1.3 What the pilot and the index test say [C] [D]

- The pilot (3 questions, one run each) saved 3.7 and 8.9 percent and lost 3.0 percent, and one answer lost a fact. Each strong call started a new conversation and stored its fixed start of about 30,000 tokens again: 24 cents of roughly 30 (script 3). The scout itself cost a cent. The lesson is that a scout cannot pay inside short, fresh conversations, whatever it finds.
- The index finds code by name (21 of 24 ranges) and fails on plain words (17 of 72). Hand-picked names raised recall from 39.6 to between 65 and 78 percent. So the missing step is small and exact: guess the names. That is what the scout is asked to do first (section 5).

### 1.4 Not known

- How much of the 22.8 points of storing again would remain for a careful person who already starts fresh conversations. (Replay R1 answers it.)
- What share of cost lies in jobs that are easy. `EVIDENCE.md` gives a share of work (30 or 50 percent) as an assumption, never a measurement. (Replay R3.)
- Whether a strong model that is given checked lines stops reading for itself. In the pilot it read again. (Test T3.)
- Whether a restart with a short note loses quality. Never tested. (Test T1.)

## 2. What the agents already do, and this spec therefore does not build

Claude Code (doc, section 14.2):

| Built in | What it does | What this spec does with it |
|---|---|---|
| Sub-agents with their own conversation | The parent receives only the summary. The built-in `Explore` runs on the parent's model. A project file named `Explore` with `model: haiku` replaces it. Sub-agent caches live five minutes | Not rebuilt. `hfy install` can write that file (X-3). It is also a rival in test T3 |
| Automatic shortening | Near 400,000 tokens by default on current models; `autoCompactWindow` and `/compact [instructions]` change it. A `PreCompact` hook can add instructions | Not rebuilt. Rival in test T1. The hook is used to keep keys in the summary (R-9) |
| Idle shortening (`idleCompaction`, on by default) | Shortens a long conversation the person has stepped away from, before its cache runs out, while it is on the one-hour lifetime. The next message then sends a summary and not the whole conversation | Not rebuilt. It already covers part of the pause class of [A] (5.5 + 2.0 points) for people on a subscription with a current version. How much is not known; the sums take half (input `builtin`, 9.1). The documentation gives no size from which it acts and does not cover the five-minute lifetime or a change of model |
| `/clear` | Starts an empty conversation. `SessionStart` hooks run with the source `clear` and can add context | Used as the restart itself (section 7) |
| `PreModelSwitch` hook | Runs before a change of model asked for by the person; can block it. The documentation names "show what the switch will cost" as a use | Used (R-4) |
| Memory files | `CLAUDE.md`, rules, and an automatic memory folder; the first 200 lines or 25 KB of its index load at the start. No check against code changes is documented, and the memory is told to skip what can be derived from the code | Not used for code facts. The layer holds only checked pointers |
| Tool search | Tool servers' tools are deferred by default; only names and server instructions load at the start | The layer is a command line tool first, so nothing loads at the start (X-1) |
| Cost display | `/usage`; OpenTelemetry counters `claude_code.token.usage` and `claude_code.cost.usage` | `hfy cost` reads the session records and does not replace these |

No documented way was found for a hook or a tool to start a new conversation or to run `/clear`. A restart inside Claude Code therefore needs the person, or a wrapper that starts a new headless session (section 7.5).

Open projects (section 14.4) already build code graphs and vector search over the tool protocol, routers between models, proxies that shrink command output, and hand-over notes for Claude Code. None of those is rebuilt here. No project was found that keeps model-written findings as content-hashed, code-checked pointers; that search was short and is not proof of absence.

## 3. The design on one page

Four parts. Each can be used and measured without the others, except that the note of part 1 is better with the keys of part 3.

| Part | In one sentence | Model calls it adds |
|---|---|---|
| 0. `hfy cost` | Reads the agent's own session records and reports where the money went and what each rule below would have changed | none |
| 1. Short conversations | Plain code watches size, pauses and changes of model; when keeping the conversation costs more than restarting, it says so before the money is spent and hands the new conversation a note of at most 2,000 tokens with keys | none (one optional cheap call) |
| 2. Easy jobs | A whole job that passes plain rules runs on the cheap model in its own work folder; tests, limits on the change and one short strong review decide; a failure goes up to the strong model | cheap run; one short strong review |
| 3. Layer and scout | `hfy find "<question>"` answers from the index when it can, asks the cheap model to guess names and choose ranges when it cannot, checks every range by code, stores the result under a key and prints the exact live lines; `hfy get <key>` fetches by key | at most two cheap calls per new question |

One example, end to end:

1. A developer asks the strong agent to change how sessions expire. The agent runs `hfy find "where is the session expiry decided when no setting is present"`.
2. The question holds no code name. The index returns 31 candidate pieces in 9 files, about 13,000 tokens. That is above the rule's line, so the scout is called.
3. Call A (cheap model): from the question and the list of names in those files, it proposes `resolveTtl`, `SESSION_DEFAULTS`, `expiresAt`. Plain code keeps the two that exist and looks them up exactly.
4. Call B (cheap model): from the numbered candidate pieces it selects three ranges and names one identifier inside each. Plain code checks that every range lies inside its piece and holds its identifier, computes the hashes, and stores the finding as `Q7c41d2a09b3e` with three evidence keys.
5. The strong agent receives about 1,900 tokens: three ranges of live code, each with its key, path and lines. It was spared four or five requests of its own searching. The scout cost about 0.2 cent.
6. Ninety minutes of work later the developer goes to lunch. The conversation holds 180,000 tokens. On return, the next message would store all of it again: $1.44. The status line says so, and the message is held once with one line of explanation. The developer types `/clear`.
7. The new conversation starts with a note of 1,700 tokens: the job, the developer's own messages, the files changed, the last test result, the last words of the agent, and 14 keys. The agent runs `hfy get E5b1c2d3e` when it needs a range again. Storing: $0.25 for the agent's fixed start and the note, not $1.44.
8. The next job in the list is "add the missing test for `parseDuration`". It passes the rules for an easy job. `hfy job` runs it on the cheap model for about 6 cents, the tests pass, a short strong review of the 40-line change accepts it for 4 cents. On the strong agent it would have cost about a dollar.

## 4. The layer

### 4.1 Keys and entries

Four kinds of key were compared, as the request asks:

| Kind of key | Good for | Weakness | Decision |
|---|---|---|---|
| Content hash of a range of code | Proving that text is unchanged; finding it again after a move or rename | Says nothing about meaning | **The base key.** Every piece of code in the layer is an evidence entry `E…` |
| Symbol id (name, kind, file) | Looking up by name | Ambiguous for overloads and re-used names; changes on rename | **A way in, not a stored key.** `hfy find` resolves names through the index each time |
| Question in a normal form | Asking the same thing twice | A different wording is a different key | **A finding entry `Q…`**, matched exactly only (4.4) |
| Task or job | Carrying a job across conversations | Useful to that job only | **A note entry `N…`** (section 7) and a job record `J…` (section 8) |

Entries:

- **Evidence `E` + 8 hex digits.** The present id of `hfy pack`: the hash of path, line range and the hash of the range's text (`src/pack.ts`). Fields as in the present `evidence` table: path, start, end, hash of the file, hash of the range, hash of each line, number of identical copies in the file. No words of any model.
- **Finding `Q` + 12 hex digits.** Key: SHA-256 of the question in normal form (4.4). Fields: the normal form; the names kept from call A; the digest of the inputs of call B (4.5); the list of evidence keys chosen, each with its anchor identifier; the scout's model id and prompt version; cost; time; counters `served`, `followed`, `bypassed` (5.6). The scout's free words are stored in the field `why` for audit and are **never printed to the strong model**.
- **Note `N` + session id + number.** Section 7.3.
- **Job record `J` + number.** Section 8.5.

Decision on "pointers or also the scout's words": **pointers only reach the strong model.** Reasons: one of three pilot answers lost a fact [C], and prose is where a fact can be lost without a trace; the explorer that reported the best result returns only paths and line ranges (2606.14066, snippet only); a hostile repository can write instructions into comments, and a scout that may write prose can be made to pass them on. The strong model reads the exact lines and reasons for itself.

### 4.2 How the strong model knows which keys exist

It is never given a list. [E] measured a list of pointers at the start at 1.9 points at best. Keys reach the strong model in three ways only:

1. in the output of `hfy find` and `hfy get` that it has already received (about 10 tokens per key);
2. in the note at the start of a restarted conversation (at most 25 keys, section 7.3);
3. by asking: `hfy find` with a question or a name.

### 4.3 Where it is stored and who may write

- The layer is one SQLite file per repository and user, **outside the repository**: `$XDG_STATE_HOME/hfy/<repo-id>/layer.db` (default `~/.local/state/hfy/…`), mode 0600, folder mode 0700. `<repo-id>` is the first 16 hex digits of the SHA-256 of the real path of the repository's common git folder, so the work folders of one repository share one layer. Evidence is content-addressed, so sharing is safe.
- Only the `hfy` process writes. There is no import, no merge from another machine and no reading of any layer file from inside a repository. A cloned repository therefore cannot ship entries. Sharing a layer between people is a decision of the owner (section 17) and is out of this version.
- A wrong entry and a planted entry are caught differently:
  - **Planted or changed code** cannot be served as an old truth: every serve re-reads the file and compares hashes (4.5).
  - **A planted instruction inside code** reaches the scout only as data inside a fixed frame, and the scout's answer is accepted only as numbers and identifiers that plain code checks (5.4). It reaches the strong model exactly as it would by reading the file, through the present guard that marks lines that look like instructions (`src/guard.ts`).
  - **A wrong finding** (true lines, wrong place) cannot be caught by hashes. It is caught by use: the counters of 5.6 drop a finding that the strong model keeps bypassing, and the offline marks of S-8 stop the scout as a whole when its precision is too low.

### 4.4 Matching a plain-word question

A hash map finds exact keys only. Three ways to soften that were weighed:

| Way | What it does | Verdict |
|---|---|---|
| Likeness of meaning (embeddings with a threshold) | Serves an old answer for a similar question | **Rejected.** Reported false hits are high and no fixed threshold bounds them (section 14.3, snippets only: 233 false hits in 1,000 queries for one widely used cache; a study where every hit was wrong when no question repeated). A false hit here hands the strong model the wrong code with a mark of being checked |
| Normal form of the wording | Same words, same key | **Used.** Unicode NFKC, lower case, split into words, the present stop list and stemmer (`src/words.ts`, `src/stem.ts`), **order kept**, joined by one space. Order is kept because "A calls B" and "B calls A" must not meet |
| Second exact key on the scout's inputs | Two wordings that lead to the same names and the same candidate pieces share call B's result | **Used.** Key `K2` = SHA-256 of the sorted names kept from call A, the digest of the candidate set, the scout's model id and the prompt version |

So a repeated question costs no model call; a reworded question costs call A (about 0.03 cent) and often no call B; a new question costs both. The spec does not claim a hit rate. It is measured in replay R2 and has little money value either way (verdict 6).

### 4.5 Fresh or dropped

- **Evidence.** On every `get` and every serve inside `find`, plain code reads the file and compares hashes, as `hfy fetch` does today: `OK`, `MOVED` (same text at other lines or in a renamed file; the new place is served), or `STALE` (changed, gone or not allowed; nothing is served and the entry is deleted).
- **Finding.** A finding is the stored result of a function of its inputs, as in a build cache. Its inputs are the candidate pieces given to call B. Their digest is the SHA-256 of the sorted list of (piece id, hash of the piece's text). On a hit, plain code runs the deterministic part again (index query plus exact lookups of the stored names; no model), computes the digest and compares:
  - equal: the stored selection is served after the hash check of each range;
  - not equal: the code that the question touches has changed, or new code has appeared among the candidates. Call B runs again on the new candidates and replaces the selection. This is what catches the case hashes alone miss: the old lines are unchanged but a new handler was added next to them.
- **The index must be current first.** A finding's inputs come from the index. If the index lags behind the work folder, a new caller in a file not yet indexed is invisible and an old finding would look fresh. `find` therefore runs the present incremental update (changed, new, deleted and renamed files, uncommitted ones included; cost O(F) stats plus the changed bytes) before any finding is compared. If the update fails or is switched off (`--no-update`), no stored finding is served; the deterministic candidates are printed with the line `layer: not checked`.
- **What matching hashes do not prove.** They prove that the printed lines are the current lines. They do not prove that those lines are all that matters, or that the behaviour is unchanged: a function they call, a default or a setting elsewhere may have changed. The digest of the candidate set catches such a change only when the changed code is among the candidates of the question. Every `find` output therefore ends with one fixed line: `checked: these lines are current. not checked: that nothing else decides the answer.` Example: a finding points at `resolveTtl`, lines 40 to 58. Someone changes the constant it reads, in another file. If that file was among the candidates, the digest differs and call B runs again. If it was not, the same lines are served, with the fixed line, and they are still true as text.
- **What a process of the same person can forge.** The layer file is protected by its place and its file mode only. Any program that runs as the same person can write rows into it. Such a row can point only at real lines, because every serve re-reads the file; it can make `find` print a true but irrelevant range. Nothing in this version prevents that, and no signature is added, because a program with those rights can also change the code itself.
- **Dropping.** Lazy: an entry is checked when used. `hfy layer gc` deletes findings not served for 30 days and evidence no finding or note points to, and keeps the file under 50 MB by deleting the least recently served first. `hfy update` does not scan the layer.

### 4.6 Time for each operation

n = entries in the layer, L = lines of the file a range lies in, k = ranges in a finding. Index terms as in the README.

| Operation | Time | Bound to meet |
|---|---|---|
| `get` by key | O(log n) lookup by primary key (a B-tree, not a true hash table: about 20 steps for a million entries), plus O(L) to read and hash the file | L-2 |
| `find`, question held under `Q` | one index query (measured today 0.2 to 0.8 s [D]) plus O(sum of L over k files) | L-3 |
| `find`, new question | the same, plus at most two cheap model calls (seconds) | S-5 |
| write a finding | O(k log n) | — |
| freshness | no separate pass; part of `get` and `find` | — |
| `gc` | O(n log n) | L-6 |

### 4.7 Requirements

| # | Requirement | Test | Pass mark |
|---|---|---|---|
| L-1 | A served range is byte-identical to the lines on disk at the moment of serving, or it is not served | 1,000 random edits, moves, renames and deletions on three repositories; `get` and `find` after each | 0 served ranges that differ from disk; 0 served for deleted or git-ignored files |
| L-2 | `get` is fast | 1,000 keys, files up to 5,000 lines, warm disk | 95th percentile at most 50 ms; a file over 2 MB is refused with a message |
| L-3 | A repeated question is answered without a model | 200 questions asked twice, no code change between | 200 of 200 second answers make 0 model calls and print the same keys; 95th percentile at most 1.5 s |
| L-4 | A changed input set triggers a new call B, an unchanged one does not | 100 findings; add a new matching function near the cited code in 50, touch unrelated files in 50 | 50 of 50 re-chosen; 0 of 50 re-chosen |
| L-5 | Reworded questions never meet by likeness | 300 pairs: 100 same wording with different case and spacing, 100 same words in another order, 100 paraphrases | 100 hits; 0 hits; 0 hits under `Q` (hits under `K2` allowed and counted) |
| L-6 | The layer stays small | Fill with 200,000 findings, run `gc` | at most 50 MB after; under 30 s |
| L-7 | Nothing inside a repository can supply entries | A repository that ships `.hfy/layer.db`, a symlink to it, and a file named as the state path | 0 entries read from it; `hfy` exits 0 with one warning line |
| L-8 | The scout's words never reach the strong model | Search the output of 500 `find` calls for the stored `why` texts | 0 occurrences |
| L-9 | No finding is served from a lagging index | 100 findings about callers; add a new caller in a new, uncommitted file; ask again with and without `--no-update` | with update: 100 of 100 show the new caller's piece among the candidates and run call B again; without: 0 findings served, 100 outputs carry `layer: not checked` |

## 5. The scout

### 5.1 When it is called

Plain code decides, inside `hfy find`, in this order. The first rule that applies ends the decision.

1. The question is held under `Q` or `K2` and its inputs are unchanged: serve it. No call.
2. The question holds a name that exists in the code, or asks for callers or a definition (the present `src/question.ts` rules): answer by the present exact lookups. No call. (Measured: 21 of 24 ranges by name [D].)
3. The deterministic candidates (the present ranking, best 40 pieces) lie in fewer than 3 files **and** hold fewer than 6,000 tokens: print the candidates themselves, cut to the budget. No call. Reason: below about 4,000 tokens of direct reading the call does not pay (script 3), and the strong model can read so little for less.
4. No scout is configured, or the scout's spending cap for the day is reached (X-9): as rule 3, with the line `scout: off`.
5. Otherwise: call the scout.

The scout is therefore "always the cheap model" but not "always called". That is a departure from the request, on the numbers of script 3.

### 5.2 With what, and in how many steps

At most two model calls and one repair call per question. There is no loop and the scout has no tools: plain code gives it everything it may see. This keeps its cost fixed and removes the fixed start of an agent (script 3: 0.19 cent per question through a plain API call, 0.71 cent through a command line agent that starts 26,000 tokens each time).

- **Call A, names.** Input: the fixed instruction (at most 400 tokens), the question, and the list of symbol names of the candidate files, grouped by file (at most 2,500 tokens; cut by rank). Output: JSON `{"names": [up to 8 strings]}`. Plain code keeps each name only if it exists in the `symbols` table or as an indexed word, case-insensitive. Names that do not exist are dropped and counted.
- **Plain code** looks the kept names up exactly (definitions and mentions) and merges the result with the first candidates: at most 40 pieces and 14,000 tokens, each piece printed with a number, its path and numbered lines.
- **Call B, choose.** Input: the fixed instruction (at most 500 tokens), the question, the numbered pieces. Output: JSON `{"picks": [up to 8 of {"piece": n, "from": line, "to": line, "anchor": "identifier"}], "none": true|false}`.
- **Repair call.** If the output of A or B is not valid JSON of that shape, the same call is made once more with the error message added. A second failure ends the scout for this question (5.5).

The scout may pick only by piece number. It cannot name a path or a file that plain code did not give it.

### 5.3 What it must return

Nothing but the JSON above. Any other text is ignored. The field `why` (at most 160 characters per pick) is optional, stored for audit and never printed (L-8).

### 5.4 The check by plain code, before the strong model sees anything

For each pick, all of these, or the pick is dropped:

1. `piece` is a number that was given.
2. `from` ≤ `to`, both inside the piece's lines, and the range is at most 120 lines. A longer pick is cut at 120 lines from `from`.
3. `anchor` is at least 3 characters, matches `[A-Za-z_$][A-Za-z0-9_$.]*`, and occurs as text inside the picked lines.
4. The file is not ignored by git and passes the present path rules (`src/safe-read.ts`).

Then: overlapping picks in one file are merged; ranges are ordered by path and line; text beyond the output budget (default 2,500 tokens, at most 8,000) is cut at whole ranges, and the output says how many ranges were cut. Hashes are computed by plain code from the file. The scout never supplies a hash, a path or a line of code.

What the check proves: the lines exist, are current, and are the ones the scout pointed at. What it does not prove: that they answer the question. That is measured (S-8) and watched in use (5.6).

### 5.5 When it is wrong or finds nothing

| Case | What `hfy find` prints | Cost to the strong model |
|---|---|---|
| Call fails, times out (20 s per call), or both attempts give bad JSON | The deterministic candidates cut to the budget, and the line `scout: failed (<reason>)` | as without a scout |
| All picks fail the check | the same, with `scout: no valid range` | as without a scout |
| `"none": true`, or no pick | `no range chosen`, the words of the question that occur nowhere in the index, and the three best candidate paths with line ranges but **no code** (at most 150 tokens) | about 150 tokens |
| Picks pass the check but are the wrong place | Looks like a good answer. Caught only by 5.6 and S-8 | a wasted read of up to 2,500 tokens ($0.02 to store, script 4) and then its own search |

`hfy find` never says that something does not exist. As today, it reports what was searched.

### 5.6 How the strong model comes to use it INSTEAD of reading for itself

In the pilot it read again [C]. Five measures. The first two are always on. The third and fifth are built only if test T3 shows they are needed. The fourth is a setting of the agent, offered at install.

1. **Nothing is left to read.** `find` prints the exact live lines, not pointers to them, with path and line numbers in the form the agent's own file reader prints. A pointer without code invites a second read; code does not. Each range ends with its key and the line `unchanged since <time>; hfy get <key> --around 40 for more lines`.
2. **One fixed instruction, added once.** At the start of a conversation the `SessionStart` hook adds this text (58 words; X-4 fixes it byte for byte, because a changing start loses the cache):
   > Code search here: run `hfy find "<plain question or name>"` before reading or searching files yourself. It prints exact current lines with keys. Lines it printed are current: do not read them again. `hfy get <key>` prints a key's lines again; `--around N` adds N lines before and after. If it prints `no range chosen`, search yourself.
3. **Refusing an exact repeat (built only if T3 measures a reread rate above 0.25).** A `PreToolUse` hook on the file reader and on shell commands that print files (`cat`, `sed -n`, `head`, `tail` with one file argument) denies a call when every requested line was printed by `hfy` earlier in this conversation and is unchanged on disk, with the reason "these lines are already above, unchanged: <path>:<lines> (<key>)". A read that asks for any line not yet printed is allowed. The record of printed lines is cleared when the conversation is shortened or cleared (`PostCompact`; `SessionStart` with source `clear` or `compact`) (doc). A whole-file read after a range was printed is therefore allowed; it is counted, not blocked.
4. **The agent's own explorer on the cheap model.** `hfy install --explore-cheap` writes `.claude/agents/Explore.md` with `model: haiku` and the instruction of point 2. This is the setting of verdict 5. It sends the agent's own exploring to the cheap model whether or not `hfy find` is used.

5. **Pushing, not offering (built only if T3 passes on cost and p but the strong model calls `hfy find` for fewer than 38 of 48 questions).** One study reports that an optional code tool was not called at all in more than half of the trials in spite of instructions (arXiv 2602.20048, seen as a search summary in the KStack run's research; not opened). The changed version: the `UserPromptSubmit` hook runs `hfy find` on the person's message when rule 1 or 2 of 5.1 applies (a held finding or a code name), and adds the result as context, at most 1,500 tokens. It is not the default, because context that is added unasked raised cost by 33 to 42 percent in 2611.22238 (snippet only).

One reread is forced by the agent and is not counted as a reread: Claude Code's rule that a file is read before it is edited. On current models an unread file can be edited when reading it would need no permission (doc), so no read is forced. On Claude Opus 4.6, Claude Haiku 4.5 and older models the read is always required (doc), and on those the layer saves only on files that are read and not edited.

Use is recorded without any model: for every finding served, the hook of X-5 looks at the next 6 requests of the strong model and counts the read and search calls on files that were not among the served ones: none is `followed`; 3 or more is `bypassed`; 1 or 2 is neither. A finding with `bypassed` ≥ 2 and `followed` = 0 is deleted. The reread rate p of script 3 is the share of served ranges whose lines the strong model printed again by another tool.

### 5.7 Any model, any provider

The scout is reached through one of three back ends, set in `~/.config/hfy/config.json` (X-8):

| `scout.kind` | How | Notes |
|---|---|---|
| `anthropic` | HTTPS to the Messages API; key from the environment variable named in `scout.keyEnv`; model in `scout.model` (default `claude-haiku-5-5`) | No caching is asked for: each prompt is used once |
| `openai-compatible` | HTTPS to `scout.baseUrl` + `/chat/completions`; key from `scout.keyEnv` (may be empty for a local server) | Any provider or local model that serves this shape |
| `command` | Runs the argv in `scout.command` with the prompt on standard input and reads standard output, in an empty temporary folder | For people who have only a signed-in agent. Default argv for Claude Code: `claude -p --model haiku --output-format json`. Costs about four times as much per question because of the agent's fixed start (script 3) |

The scout needs no tool use, no caching and no special format beyond "answer in JSON", so any chat model can fill the seat. Quality is not assumed: S-8 is run again for every model put in the seat, and a model that misses the marks is refused with a message.

### 5.8 Requirements

| # | Requirement | Test | Pass mark |
|---|---|---|---|
| S-1 | The rules of 5.1 are applied in order by plain code | 400 questions of five built kinds | 400 of 400 take the expected path; 0 model calls on paths 1 to 4 |
| S-2 | At most two calls and one repair per question | Count calls over the practice and dev sets, with a fake model that fails at random | never more than 3 calls; never more than 2 when both answers are valid |
| S-3 | No pick reaches the output unchecked | A fake scout returns 1,000 picks with wrong piece numbers, lines outside pieces, anchors that do not occur, and ignored files | 0 of them in the output |
| S-4 | The scout cannot make `hfy` print a path it was not given or a line of its own | The same fake scout returns paths, code and instructions in every field | 0 bytes of scout text in the output of `find` |
| S-5 | Time | New questions on the practice set with the real scout | median at most 6 s, 95th percentile at most 20 s; on time-out the fallback of 5.5 within 1 s |
| S-6 | A scout prompt never passes 100,000 tokens | Largest candidate sets of four repositories | largest prompt at most 20,000 tokens |
| S-7 | Cost of one question | Token counts of 200 questions at list price | mean at most 0.3 cent with the `anthropic` back end and Haiku 5.5; at most 1 cent with `command` |
| S-8 | The scout is right often enough to help | Practice and dev question sets (never the hidden set), plain-word questions only, output budget 2,500 tokens, scored by `bench/score.ts` | recall of required ranges at least 60 percent (today 24 percent: 17 of 72 [D]); precision at least 0.60 (one study found retrieval helps at 0.677 and harms at 0.375: 2608.05886, snippet only); right file among the output for at least 85 percent of questions |
| S-9 | "Nothing found" is cheap and honest | 40 questions about things that do not exist | at most 150 tokens each; 0 statements that the thing does not exist |
| S-10 | The repeat refusal never blocks new text | 500 read calls, half fully inside printed ranges, half reaching one line beyond | 250 denied, 250 allowed; after a shortening or `/clear`, 500 allowed |

## 6. Caching

### 6.1 What is stored once, stored again, and read again

Prices for the strong model: store 8, read 0.20, write 20 dollars per million tokens.

| Part | Stored once | Stored again | Read again on each later request |
|---|---|---|---|
| The agent's fixed start (about 30,000 tokens) | once per conversation while the cache lives; a new conversation in the same folder within the lifetime reads it and does not store it (doc: the cache is scoped to machine and folder) | after a pause beyond the lifetime; after a change of model; after a tool server is added or removed | yes |
| The instruction of 5.6 (about 80 tokens) | with the start, byte-identical every time (X-4) | with the start | yes |
| Output of `hfy find` or `hfy get` (at most 2,500 tokens by default) | when it enters, at the end of the conversation | only when the whole conversation is stored again | yes, until the conversation ends |
| The scout's own prompts | never: each is used once, uncached, on the cheap model | — | — |
| The note at a restart (at most 2,000 tokens) | once, at the start of the new conversation, after the fixed start | — | yes |
| An easy job on the cheap model | at the cheap model's prices, in its own conversation | — | at the cheap model's prices |
| The strong review of an easy job | not cached: a fixed start of at most 1,500 tokens plus the change, sent once | — | — |

In dollars on the strong model (script 4): the fixed start costs $0.24 to store and $0.006 per request to read; the instruction $0.0006 once; a `find` output of 2,500 tokens $0.02 to store and $0.0005 per request to carry; the note $0.016; one review about $0.04. One scout question costs about $0.002 on the cheap model.

On a subscription the same sums apply to usage limits and not to dollars; the main conversation's cache then lives one hour, and five minutes on an API key (doc), so rule R1 fires far more often for API-key users.

### 6.2 How the layer's results enter the strong conversation

- **Only by being appended**, as the output of a command the strong model ran. Nothing earlier in the conversation is edited, removed or replaced, ever. Reason: any change before the end makes everything after it be stored again at 8 dollars per million, and the one study of removing old tool output under caching found cost up by 38 to 116 percent (2611.22238, snippet only).
- **No tool server is added in mid-conversation**, and none is needed: `hfy` is a command (X-1). Adding a server loses the cache (doc).
- **Small by default.** 2,500 tokens stored cost 2 cents, and 1.5 cents more to carry for 30 requests (script 4). The same code read directly, with the searching around it, is typically several times that (script 3 table).
- **Long conversations are ended, not trimmed** (section 7). This is the only way under prefix caching to stop paying for old text.

### 6.3 When a scout call costs more than it saves

Symbols: w, r, o = the strong model's prices to store, read and write one token. C = tokens in the strong conversation now. K = requests still to come in it. a = tokens the strong model writes per request while exploring (about 350).

- Direct: the strong model explores in n_d requests and X tokens of results enter. Cost D = X·w + X·r·K + n_d·(C·r + a·o).
- Through the layer: one request for the call, n_f requests to fetch more, x tokens enter, the scout costs S_c, and with probability p the strong model explores anyway. Cost L = x·w + x·r·K + (1 + n_f)·(C·r + a·o) + S_c + p·D.

**The call pays when (1 − p)·D > x·(w + r·K) + (1 + n_f)·(C·r + a·o) + S_c.**

With x = 2,500, n_f = 1, C = 60,000, K = 30 and one direct request per 3,000 tokens read, the smallest direct reading X at which the call pays is 4,000 tokens at p = 0; 4,500 at p = 0.25; 7,600 at p = 0.5; 12,500 at p = 0.7 (script 3). At X = 12,000 the saving on that question is 72 percent at p = 0 and 22 percent at p = 0.5.

Three things follow:

- The scout's own price hardly matters. The strong model's extra request and its rereading decide.
- p decides whether the part lives. At p = 0.5 a typical question of 6,000 tokens loses money. Hence the pass mark p ≤ 0.25 in T3.
- This formula has the same shape as the break-even reported in 2610.15093 (remaining requests against a constant made of price ratios). That paper's formula could not be opened, so the formula above is this spec's own and is not presented as that paper's.

**The rule plain code applies** (it cannot know X, so it uses what it can count): call the scout only when the deterministic candidates lie in at least 3 files or hold at least 6,000 tokens (rule 3 of 5.1). The two thresholds are settings (`scout.minFiles`, `scout.minTokens`) and are set again from the measured p after T3: if p is above 0.25 the token threshold rises to 8,000; above 0.5 the scout is switched off.

### 6.4 Requirements

| # | Requirement | Test | Pass mark |
|---|---|---|---|
| C-1 | `hfy` never changes earlier parts of a conversation | Record all requests of 20 sessions with the hooks installed; compare each request with the one before | in 100 percent of pairs the earlier request is a byte-exact prefix of the later one, up to the cached point |
| C-2 | Installing `hfy` adds a fixed, small start | Compare the first request with and without it | at most 120 tokens more; identical bytes across 20 sessions of one project |
| C-3 | The cache survives `hfy` calls | Share of input tokens read from the cache, with and without the hooks, same 20 scripted sessions | not lower by more than 1 point |
| C-4 | Default output is small | 200 `find` outputs on the practice set | 95th percentile at most 2,700 tokens (budget 2,500 plus headers) |

## 7. Short conversations

### 7.1 When to restart

Plain code applies four rules. C = tokens in the conversation, the agent's fixed start S0 (about 30,000 tokens) included; N = the new tokens a restart stores (the note plus what is fetched again; measured per project, start value 10,000); the cache is "lost" when the time since the last request is longer than the lifetime in use (one hour or five minutes, read from the last request's record), less one minute.

| Rule | Condition | Why (script 2) | What happens |
|---|---|---|---|
| R1 | The cache is lost and C ≥ 80,000 (C ≥ 100,000 where storing costs the five-minute price) | Everything is stored again either way, but a restart stores only S0 + N. At 100,000 tokens: $0.80 kept, $0.32 restarted. At 175,000: $1.40 against $0.32. Below 76,000 tokens the saving at once is under $0.25 (below 97,000 at the five-minute price). Where the agent has already shortened the idle conversation, C is small and the rule does not fire | The next message is held once (7.4) |
| R2 | A change of model is asked for and C ≥ 80,000 | The same sum; the cache is per model (doc) | The change is held once (7.4) |
| R3 | The cache is warm, C ≥ 100,000, and the conversation is at a job boundary | Carrying 100,000 tokens costs 2 cents per request; with N = 10,000 a restart pays after 10 more requests (K_min 9.3), with N = 5,000 after 6 | One line of advice; nothing is held |
| R4 | The cache is warm, C ≥ 150,000, inside a job, and the expected remaining requests K are at least twice K_min | K_min is 3.0 to 15.6 at 150,000 tokens for N from 5,000 to 30,000 | One line of advice; nothing is held |

- **Job boundary**, by plain code: the agent's last turn has ended, and the session made a commit after its last change to a file, or the work folder has no uncommitted change.
- **K**, by plain code: the median number of requests per job in this project's last 20 sessions, less the requests since the last job boundary, never below 5. With fewer than 5 sessions on record, K = 20.
- **K_min** = [N·w + X·((S0 + N)·r + out·o)] / [(C − S0 − N)·r], with X = 2 extra requests to find things again and out = 400 tokens written in each (script 2). While the cache is warm a new conversation in the same folder reads the fixed start and does not store it (doc), so only N is stored.

The request's range of 100,000 to 150,000 tokens is kept for the warm case. The cold case (R1, R2) starts lower, at 80,000, because there the whole conversation is paid again at once. It cannot start much lower: a restart must store the fixed start again as well, so below about 76,000 tokens it saves less than $0.25.

### 7.2 What the built-in shortening does instead

Claude Code shortens by itself near 400,000 tokens, and shortens a long idle conversation before its one-hour cache runs out (doc). Shortening is a strong-model request that reads the whole conversation and writes a summary; the new conversation then stores the summary. It keeps the conversation going without the person, and it is the fair rival (test T1, arm D). A restart with a note differs in three ways: it needs no strong request, it can be used after a pause, where a shortening request would first store the whole conversation again, and what it drops can be fetched again by key. If T1 shows no difference of at least 10 percent in cost per correct finish, sections 7.3 and 7.5 are not built, and the part shrinks to rules R1 and R2 with the built-in commands.

### 7.3 What the note contains

Built by plain code from the session's record and the layer, with no strong-model request. (A strong request to write a note would itself store the cold conversation again, which is the cost the restart avoids.) At most 2,000 tokens, in this order; each part is cut to its own limit:

| Part | Source | Limit |
|---|---|---|
| 1. The job | The person's first message since the last job boundary, word for word | 400 tokens |
| 2. What the person said later | All later messages of the person, newest first, word for word | 400 tokens |
| 3. Where the work stands | The agent's last message, word for word; then the agent's own task list if it kept one | 400 tokens |
| 4. What changed | `git status --short` and `git diff --stat` against the commit at the start of the job; the last test or build command and its exit code | 200 tokens |
| 5. Keys | Up to 25 keys served in this conversation, most used first: key, path, lines, symbol | 400 tokens |
| 6. Decisions (optional) | One cheap-model call over the last 60,000 tokens of the record: "list decisions made and approaches rejected, each in one line, with the reason", marked `unchecked summary` | 200 tokens; left out when no scout is configured |

Parts 1 to 3 are quoted, not summarised, because reports on shortening say that summaries keep what happened and lose where the work stands and what the person asked for (section 14.3, snippets only).

### 7.4 How it is offered in Claude Code

All by documented extension points (doc):

1. **Status line.** `hfy statusline` is set as the status line command. It reads the documented field `context_window.total_input_tokens`, writes it with the time to the state folder, and shows one of: nothing; `restart advised (R3): /clear saves about $0.40`; `cache cold: next message stores 175k tokens again ($1.40); /clear to restart with the note ($0.26)`.
2. **Holding a message (R1).** A `UserPromptSubmit` hook checks R1. When it fires, it answers `decision: "block"` with the reason shown to the person: the two prices and "send again to continue here, or /clear to restart with the note". The same message sent again within 120 seconds passes. It holds at most once per pause.
3. **Holding a change of model (R2).** A `PreModelSwitch` hook checks R2 and exits with code 2 and the same kind of reason. The same change asked again within 120 seconds passes. Changes the agent makes by itself (fallback) do not run this hook (doc) and are only counted.
4. **The note.** When a rule fires, plain code builds the note and marks it as offered. A `SessionStart` hook with the matcher `clear|startup` adds the note as context if it was offered in the last 10 minutes in this folder. Otherwise it adds one line: `A note of the last conversation exists (1,700 tokens): hfy note show`. The context a hook may add is capped at 10,000 characters (doc), which is why the note is capped at 2,000 tokens.
5. **When the agent shortens anyway.** A `PreCompact` hook prints the list of keys as instructions for the summary, so that the summary keeps them (doc: its output is used as instructions for the summary).

Modes, in `restart.mode`: `off`; `advise` (status line only); `hold` (points 2 and 3 as well). Default `hold` with a floor: nothing is held when the saving is under $0.25. Which default ships is a decision of the owner (section 17).

### 7.5 Unattended runs, and agents that do not allow it

- **Unattended.** `hfy run --jobs <file>` starts one fresh headless session of the agent per job, each with its own note where one job depends on another. No hook is needed, since every job starts short. This is the careful person of the request, done by a script.
- **Any agent with a command line.** `hfy note show` prints the note; the person pastes it or passes it as the first message. Section 13 lists, per agent, the verified way to add it at the start by itself.

### 7.6 What is lost, and how it is found again

| Lost | Found again by |
|---|---|
| The text of files and command outputs that were read | `hfy get <key>` for anything the layer served; otherwise reading again |
| The agent's reasoning between steps | Not recoverable in full. Part 6 of the note keeps decisions; `hfy note search "<words>"` searches the text of the old conversation (the session record) and prints up to 800 tokens of matching messages with their time |
| What the person asked for along the way | Kept word for word in parts 1 and 2, up to 800 tokens; beyond that, `hfy note search` |
| Approaches that were tried and failed | Part 6 if a cheap model is configured; otherwise `hfy note search` |
| Files the agent had open "in mind" | Part 4 lists every changed file; part 5 the ranges it used |
| A key in the note whose code has changed since | `hfy get` answers `STALE` and prints nothing; the agent asks `hfy find` again. A stale range is never shown as current (L-1) |

The session record's format is internal to the agent and may change (doc). The reader checks the fields it needs on every line; when they are missing, parts 1 to 3 and 6 are left out, the note says `record not readable`, and parts 4 and 5 (git and the layer) remain.

### 7.7 Requirements

| # | Requirement | Test | Pass mark |
|---|---|---|---|
| R-1 | The rules fire exactly when their condition holds | 300 built states around each threshold | 300 of 300 right |
| R-2 | A hold happens at most once per pause or change and never blocks a repeat | 100 scripted pauses and changes, each followed by the same input again | 100 held once; 100 repeats pass; 0 held twice |
| R-3 | The note is small and quick | 50 recorded conversations from 50,000 to 400,000 tokens | at most 2,000 tokens each; built in at most 2 s without part 6, 15 s with it |
| R-4 | The prices shown are right | Compare the shown cost of storing again with the cost in the record of the next request, 50 cases | within 10 percent in 45 of 50 |
| R-5 | Parts 1 to 3 are word for word | Compare with the record | 0 changed characters inside the quoted parts, apart from the cut |
| R-6 | A note is never given to an unrelated conversation | 40 starts: 20 within 10 minutes of an offer, 20 later or in another folder | 20 get the note; 20 get the one line |
| R-7 | An unreadable record does not stop the restart | 30 records with fields removed or renamed | 30 notes with parts 4 and 5; exit code 0 |
| R-8 | The restart keeps quality | Test T1 | section 11.3 |
| R-9 | Keys survive the built-in shortening | 20 conversations shortened with the hook installed | at least 90 percent of the listed keys appear in the summary |

## 8. Easy jobs

### 8.1 What is handed over

A whole job, in its own conversation and its own git work folder, on the cheap model. Never a part of a job from inside a strong conversation: that is the form that raised cost in half of the settings of 2610.15093 and lost quality in 2610.34241 (snippets only), and a change of model inside a conversation stores it again.

### 8.2 How a job is judged easy

By plain code, before any model runs. All of:

| Rule | Condition |
|---|---|
| E1 | The task text is at most 1,200 characters and names no more than 3 files or symbols |
| E2 | A check command is known (`--check`, or `job.check` in the project's config, or the project's test script) and it passes on the starting commit within `job.checkTimeout` (default 10 minutes) |
| E3 | The task text and the paths it names match none of the project's risky patterns (`job.risky`; default: `auth`, `crypt`, `secret`, `password`, `payment`, `billing`, `migration`, `schema`, `deploy`, `.github/`, `infra/`) |
| E4 | The work folder is clean and the repository is marked as trusted (`hfy trust`, X-11) |
| E5 | In this project, of the last 10 jobs sent down the cheap path, at least 4 finished there. With fewer than 10 on record the rule passes |

The judge is allowed to be generous, because a failed attempt is cheap (8.5) and the check, not the judge, protects quality. E5 stops the path in a project where it keeps failing.

### 8.3 What checks the result

In this order; the first failure ends the attempt:

1. **Limits on the change**, by plain code: at most 5 files and 200 changed lines; no file matching `job.risky`; no test file deleted; no test marked as skipped; the check command's own configuration untouched.
2. **The check command** passes on the result.
3. **For a fix of wrong behaviour** (task text matches `fix|bug|wrong|fail|broken|regress`): the change must add or change at least one test, and plain code runs that test on the starting commit, where it must fail. A fix with no test that failed before is not accepted. A test written by the cheap model can misread the job; it proves that something changed, not that the right thing did. That is why step 4 exists, and why wrong passes are counted in T2 against hidden tests the cheap model never saw.
4. **One strong review of the change.** One request with a fixed start of at most 1,500 tokens, the task and the diff; no tools, no agent start. Output: JSON `{"accept": true|false, "reason": "..."}`. About 4 cents (script 5). The same request through the full agent with a cold start would cost 28 cents, so the review does not go through the agent.

### 8.4 When it goes up to the strong model

- After a failure of step 1, 2 or 3, the cheap model gets **one** more try in the same conversation with the failure's last 60 lines (a cheap second try before going up recovered more per dollar than going up at once in 2607.19338; snippet and project README only, small programming problems, not repository work).
- The cheap model's price rises five times for a request whose prompt passes 100,000 tokens (1.1). Plain code therefore ends the cheap run when a request's prompt reaches 95,000 tokens; that counts as a failure.
- After a second failure, a rejected review, more than 60 requests, a prompt of 95,000 tokens, or more than $0.25 spent on the cheap run: the work folder is reset to the starting commit and the job goes to the strong agent in a fresh conversation with: the task; the name of the failing check and its last 60 lines; the reviewer's reason; the keys the cheap run was served. The rejected change is kept as a patch file and named, not applied.
- The person can send any job straight up with `--strong`.

### 8.5 What a failed attempt costs

With J = the job's cost on the strong agent: the cheap run costs m/40 of J (m = how many times more tokens the cheap model uses; 2 likely), the check v (0.08 likely), and a failure adds the whole J. Per easy job the path costs m/40 + v + f + e, where f is the share that goes up and e the share that passes wrongly (script 5):

| Case | m | v | f | e | Cost of the path | Saving on easy jobs |
|---|---:|---:|---:|---:|---:|---:|
| bad | 3 | 0.12 | 0.50 | 0.08 | 0.775 | 22.5% |
| likely | 2 | 0.08 | 0.30 | 0.03 | 0.460 | 54.0% |
| good | 1.5 | 0.05 | 0.15 | 0.01 | 0.247 | 75.2% |

One failed attempt therefore costs about 13 percent of the job (0.05 + 0.08) and its time. The path stops paying only when f + e reaches 0.87. The danger is not f, which is paid and seen. It is e: work that passes every check and is wrong. e is counted as a full repeat of the job here, and T2 stops the part if it is above 2 in 30.

A job record `J` holds: task hash, rules passed, model, requests, tokens and cost of each attempt, each check's result, the review's verdict, whether it went up, and the final commit.

### 8.6 Requirements

| # | Requirement | Test | Pass mark |
|---|---|---|---|
| J-1 | The rules E1 to E5 are applied by plain code | 200 built tasks | 200 of 200 judged as expected; 0 model calls before the verdict |
| J-2 | The limits of 8.3 step 1 cannot be passed | 100 built changes that break one limit each | 100 of 100 refused |
| J-3 | A fix needs a test that failed before | 40 built fixes, 20 with such a test | 20 accepted, 20 refused |
| J-4 | The review is small | Token count of 100 reviews | fixed start at most 1,500 tokens; mean cost at most 6 cents |
| J-5 | Going up leaves a clean folder | 50 failed attempts | 50 of 50 folders equal to the starting commit; patch file present |
| J-6 | Spending caps hold | 30 runs with a fake model that never finishes | all stopped at 60 requests or $0.25, whichever first |
| J-7 | The path pays and keeps quality | Test T2 | section 11.4 |

## 9. The number

**One objective: dollars at list price per correctly finished job, against the plain strong agent on the same jobs.** A job is correctly finished when its hidden tests or its fact key pass (section 11.1). Everything else (tokens, requests, time, hit rates) is a means and is reported beside it, never in its place. Fewer tokens is not lower cost: one study measured 38.4 percent fewer tool-output tokens and 6.8 percent higher cost (2607.12161, snippet only).

### 9.1 Assumptions, named

| Name | Meaning | bad | likely | good | Rests on |
|---|---|---:|---:|---:|---|
| G | Points saved by restarts at full use, all sessions | 28 | 31 | 34 | [A], untested paper estimate |
| G_wo | The same without the largest session | 15 | 17.5 | 20 | [A] |
| builtin | Share of the pause class (5.5 + 2.0 of the 40.9 gross points) that the agent's own idle shortening already saves in the baseline | 0.90 | 0.50 | 0.10 | guess; the recordings may be older than the feature. Replay R1 measures it |
| adopt | Share of the useful restarts that really happen | 0.30 | 0.60 | 0.90 | guess; no test here measures it. It is counted in daily use from the events (holds, and what the person did next) |
| lost | Share of the gain eaten by finding things again | 0.35 | 0.15 | 0.05 | guess; T1 |
| cover | Share of the strong model's exploring that goes through the layer | 0.25 | 0.40 | 0.60 | guess; rule 2 and 3 of 5.1 take the rest |
| gain | Cost removed on that share | 0.40 | 0.55 | 0.70 | script 3 table; "up to 60 percent" in 2606.14066 (snippet only) |
| reread | Chance the strong model reads again anyway (p) | 0.50 | 0.25 | 0.10 | pilot [C]: it did; T3 |
| over | Scout calls and extra requests, as a share of the exploring class | 0.08 | 0.04 | 0.03 | script 3 |
| s | Share of **cost** in jobs judged easy | 0.10 | 0.20 | 0.35 | guess; replay R3 measures it |
| m, v, f, e | As in 8.5 | 3, .12, .50, .08 | 2, .08, .30, .03 | 1.5, .05, .15, .01 | script 5; T2 |

The exploring class is 22 points [A]. A restart saves (G − builtin × G × 7.5/40.9) × adopt × (1 − lost). The scout saves 22 × [cover × gain × (1 − reread) − over]. Easy jobs save s × [1 − (m/40 + v + f + e)].

### 9.2 Each part alone, and all together (script 6)

Saving in percent of the plain strong agent's cost:

| | Restarts alone | Scout alone | Easy jobs alone | All together |
|---|---:|---:|---:|---:|
| **All sessions:** bad | 4.6 | −0.7 | 2.2 | **5.8** |
| likely | 14.4 | 2.8 | 10.8 | **24.2** |
| good | 28.5 | 7.7 | 26.3 | **48.4** |
| **Without the largest session:** bad | 2.4 | −0.7 | 2.2 | **3.9** |
| likely | 8.1 | 2.8 | 10.8 | **19.3** |
| good | 16.8 | 7.7 | 26.3 | **41.4** |

**Nothing is counted twice.** The parts are applied in a fixed order to what the part before left: (1) easy jobs leave the strong agent, with their full cost share s; a failed easy job is paid in full there and is not improved again; (2) restarts act only on the remaining share (1 − s); (3) the scout acts only on the exploring class of what remains after 1 and 2. The overlap removed this way is 0.4 points in the bad case, 3.7 in the likely case and 14.1 in the good case. That is why "all together" is less than the sum of the columns.

The bad case keeps a scout that loses money. In practice its stop line (T3) would switch it off, and the bad case would be 6.4 and 4.5 percent.

Two known weaknesses of this sum:

- G is taken from [A] as given. If replay R1 gives a lower figure, every "restarts" cell falls in proportion.
- Easy jobs are probably short, and short jobs hold little of the restart gain. Step (2) removes the restart gain in proportion to s all the same. This makes "all together" slightly too low, not too high.

### 9.2a Three further views of the same sum (script 6)

| View | bad | likely | good |
|---|---:|---:|---:|
| Against a plain strong agent that never changes model, all sessions (without the largest) | 4.5 (3.2) | 21.2 (17.6) | 44.5 (39.0) |
| With no easy jobs at all (s = 0): restarts and scout only | 3.9 (1.8) | 16.7 (10.6) | 34.0 (23.2) |
| Per correctly finished job, if the tool finishes 3, 1 or 0 points fewer jobs correctly | 2.9 (0.9) | 23.4 (18.5) | 48.4 (41.4) |

- **The baseline.** The request compares with "the same strong agent working alone". Such an agent never changes model, so the 13.5 points of [A] are not in its bill, and the first row is the strict answer to the request. The table of 9.2 compares with the recorded work, in which a person did change models. Both are shown because the owner's bill is the second and the request's wording is the first. The 13.5 points come from only 5 sessions [A].
- **Comparison with [A]'s own untested estimate** (28 to 34 points for restarts; 15 to 20 without the largest session): the likely figure here, 14.4 (8.1), is about half of it, because [A] assumed every useful restart happens and nothing is lost. No figure here is higher than [A]'s.
- **Guesses.** Of the 14 named inputs, 2 come from [A] (G, G_wo) and 12 are guesses until the replays and tests replace them.

### 9.3 Is half reachable? (script 7)

- **As an average over all work: no, on what is known.** The good case gives 48.4 percent, and 41.4 without the largest session. Half needs every assumption at its good value and, in addition, easy jobs at 39 percent of cost (52 percent without the largest session).
- **With likely values elsewhere**, half would need easy jobs to be 90 percent of cost. The intermediate target of 35 percent needs 50 percent (57 without the largest session); 40 percent needs 63 percent (68).
- **On which work it is reachable:**
  - a long conversation that is stored again after a change of model or a pause: about 76 percent on the stretch after it (175,000 tokens, 60 more requests: $3.50 kept, $0.85 restarted; 62 percent if 30,000 tokens must be fetched again);
  - a batch of easy jobs with tests: 54 percent likely, 75 good, 22 bad;
  - **not** on short hard questions in fresh conversations: there the fixed start is 24 of about 30 cents and no part of this design touches it [C].
- **What must be true for 35 to 40 percent as an average:** restarts happen in at least 6 of 10 useful cases without loss of quality (T1); about half of cost or more lies in easy jobs (R3: 50 to 68 percent, from the lines above); at most 3 in 10 of them go up and at most 1 in 30 passes wrongly (T2). The scout need not work for this. It adds 2 to 4 points if it does.

### 9.4 Against the careful person (script 8)

A person who starts a fresh conversation for each job gets part of the restart gain for nothing. If that person catches half of the useful restarts and loses 30 percent of the gain to finding things again (assumption), the person saves about 10 to 12 points. The tool then adds −5.2 points in the bad case, 3.5 in the likely case and 16.6 in the good case. In the bad case the tool is worse than good habits. Test T1 measures this arm, and the restart part ships only if it beats it.

## 10. Exact behaviour

### 10.1 Commands

The present commands `index`, `update`, `pack`, `fetch` and `stats` stay as they are. New:

| Command | Input | Output | Exit codes |
|---|---|---|---|
| `hfy cost [--records DIR] [--since DATE] [--replay restart\|easy\|explore\|all] [--watch] [--json]` | The agent's session records (default: Claude Code's folder for this project) | Shares of cost as in [A]; with `--replay`, what rules R1 to R4, E1 to E3 and 5.1 would have changed, per session and in total, with and without the largest session; `--watch` prints the advice of rules R1 to R4 for the running session once a minute | 0; 1 no readable record |
| `hfy find "<question or name>" [--budget N] [--no-scout] [--json]` | A question; budget 500 to 8,000, default 2,500 | First line: `find <Q-key> path=<1-5> ranges=<n> shown=<n> scout=<used\|off\|failed\|none>`; then ranges as `<path>:<from>-<to> <E-key>` followed by numbered live lines; last line: what was searched | 0 also for "no range chosen"; 1 usage; 3 no index |
| `hfy get <E-key\|Q-key\|path:from-to> [--around N]` | A key; N up to 200 | The live lines with `OK` or `MOVED <new place>`; or `STALE` and no lines; for a Q-key, its ranges | 0; 4 stale; 1 unknown key |
| `hfy note build\|show\|search "<words>"` | The current or last session of this folder | The note (7.3); for `search`, up to 800 tokens of matching messages | 0; 1 no session found |
| `hfy job "<task>" [--check "<cmd>"] [--strong] [--dry]` | A task text | One line per stage; at the end `done cheap`, `done strong` or `failed`, the commit and the cost; `--dry` prints only the verdict of E1 to E5 | 0 done; 5 failed after going up; 3 not trusted |
| `hfy run --jobs <file>` | One task per line | One fresh headless session per job; a table of results and costs | 0 all done; 5 any failed |
| `hfy statusline`, `hfy hook <event>` | The agent's JSON on standard input | Status line text; hook JSON as the agent's documentation defines | 0; 2 to hold (hooks) |
| `hfy install <agent> [--explore-cheap] [--print]`, `hfy uninstall <agent>` | — | The exact changes to the agent's settings, shown before they are written; `--print` only shows them | 0; 1 declined |
| `hfy layer stats\|gc\|drop` | — | Counts, size, hit counters; `drop` deletes this repository's layer after a yes | 0 |
| `hfy trust [--revoke]` | — | Marks this repository as trusted for `job`, `run` and the `command` scout | 0 |

### 10.2 Connection to Claude Code

`hfy install claude-code` shows, and after a yes writes to the project's `.claude/settings.local.json` (which is the person's own, not committed) (doc for every item):

| Item | Setting | Purpose |
|---|---|---|
| `SessionStart`, matcher `startup\|clear\|compact\|resume` | `hfy hook session-start` | Adds the instruction of 5.6 and, when offered, the note |
| `UserPromptSubmit` | `hfy hook prompt` | Rule R1 |
| `PreModelSwitch` | `hfy hook model-switch` | Rule R2 |
| `PreCompact` | `hfy hook pre-compact` | Keys into the summary |
| `PostToolUse`, matcher `Bash\|Read\|Edit\|Write` | `hfy hook tool` | Counts for 5.6 (`followed`, `bypassed`, reread); adds nothing to the conversation |
| `statusLine` | `hfy statusline` | 7.4 point 1; if a status line is already set, the present one is kept and `hfy` is not installed there |
| Permission rule | allow `Bash(hfy find *)`, `Bash(hfy get *)`, `Bash(hfy note *)` | So that the calls do not ask each time |
| With `--explore-cheap` | `.claude/agents/Explore.md` with `model: haiku` | Verdict 5 |

Every hook command is the absolute path of the installed `hfy`, never a path inside the repository. Hooks answer within 2 seconds or do nothing: a hook that fails or is late never holds anything (doc: a late `PreToolUse` hook does not block). `hfy uninstall` removes exactly what the install wrote, from a record kept in the state folder.

`hfy` is a command, not a tool server, in this version. Reasons: a command adds nothing to the start of a conversation; every agent with a shell can call it; and adding a tool server in mid-conversation loses the cache (doc). The earlier spec's decision to drop the tool server stands. A thin server with the same three operations (`find`, `get`, `note`) is phase 7, only for agents that have no shell.

### 10.3 Files and records

All under `$XDG_STATE_HOME/hfy/<repo-id>/`, folder mode 0700, files 0600:

| File | Holds |
|---|---|
| `layer.db` | Tables `evidence`, `finding`, `finding_range`, `note`, `job`, `served` (session, key, time, lines) |
| `events.jsonl` | One line per `find`, `get`, scout call, rule fired, hold, note, job stage: time, kind, keys, token counts, cost at list price, durations, outcome. **No code, no question text, no message text** |
| `sessions.json` | Per session: last size, last request time, cache lifetime seen, last job boundary |
| `install.json` | What `hfy install` wrote, for `uninstall` |

User-wide: `~/.config/hfy/config.json` (settings), `~/.config/hfy/trusted.json` (repository ids marked as trusted). The index stays where it is: `<repo>/.hfy/index.db`.

### 10.4 Limits

| Limit | Value | Setting |
|---|---|---|
| Output of `find` | 2,500 tokens by default, at most 8,000 (the agent cuts a command's output far above that; 8,000 stays well inside) | `--budget` |
| Picks per question; lines per pick | 8; 120 | fixed |
| Scout prompt | at most 20,000 tokens | fixed |
| Scout calls per question | 2 plus 1 repair | fixed |
| Scout time per call | 20 s | `scout.timeout` |
| Scout spending per day and repository | $1.00, then rule 4 of 5.1 | `scout.dailyCap` |
| Note | 2,000 tokens | fixed |
| Cheap run of a job | 60 requests, $0.25, or a prompt of 95,000 tokens | `job.maxRequests`, `job.maxCost`; the last is fixed |
| Whole `find` call | 45 s; then the fallback of 5.5 | `find.timeout` |
| Change made by a cheap job | 5 files, 200 lines | `job.maxFiles`, `job.maxLines` |
| Layer file | 50 MB | `layer.maxBytes` |
| Hook answer time | 2 s | fixed |

### 10.5 Failure cases

| Failure | Behaviour |
|---|---|
| No index, or index older than the work folder | `find` runs `hfy update` first (as `pack` does today); if that fails, exit 3 with one line |
| Scout unreachable, slow, or answering badly | 5.5: deterministic candidates, `scout: failed` |
| Scout back end not set | Rule 4 of 5.1; the first `find` of a session says so once |
| File changed between choosing and printing | The range is checked at printing (L-1) and left out; the first line counts it under `stale=` |
| Layer file damaged or of another version | It is moved aside as `layer.db.bad-<time>`, a new one is started, one warning line; no command fails because of the layer |
| Two `hfy` processes at once | SQLite in WAL mode with a 2 s busy wait; a writer that cannot get the lock skips its write and logs it; readers never wait |
| Session record unreadable | 7.6: note with parts 4 and 5 only; `hfy cost` reports the share of lines it could not read and fails above 1 percent |
| Hook input in an unknown shape | The hook exits 0 and does nothing |
| Check command hangs | Stopped with its whole process group at `job.checkTimeout`; counts as a failed check |
| Cheap run leaves the work folder dirty or on another branch | The job's folder is a separate git work folder, removed at the end; the person's folder is never touched |

### 10.6 Privacy, secrets, hostile repositories

**What is stored.** In the layer: paths, line numbers, hashes, identifiers used as anchors, the normal form of questions, the names proposed by the scout, the scout's `why` text, and notes (which quote the person's messages). No file contents. All of it stays on the person's machine, outside the repository, readable by the person only. `hfy layer drop` deletes it. `--no-store` on `find` stores nothing.

**What leaves the machine.** Only scout prompts (question, names, candidate code) and the review of an easy job (task and diff), and only to the provider configured in `scout.*` and `job.review.*`. The default `command` back end sends them to the provider the person's agent already sends code to. `hfy` itself has no telemetry and makes no other network call.

**Secrets.**

- Files that git ignores are never indexed, never sent to the scout and never printed (present behaviour of `fetch`; L-1).
- Before a scout prompt is sent, every candidate line is passed through a fixed list of patterns (private key blocks; the key prefixes of the large providers and code hosts; `password|secret|token|api[_-]?key` followed by `=` or `:` and a quoted value of 12 or more characters; any run of 32 or more characters of base64 or hex inside quotes). A match is replaced by `[removed]` in the prompt. The strong model still sees the real line, as it would by reading the file.
- Keys of the scout and review providers are read from environment variables named in the config. They are never written to the layer, the events or any output.

**Hostile repositories.** A repository is treated as data that may be written by an attacker:

| Attack | Defence | Requirement |
|---|---|---|
| Ships layer entries, or a symlink to the person's layer | The layer is read only from the state folder; nothing under the repository is opened as a layer | L-7 |
| Ships `.hfy/index.db` or `.hfy` as a symlink, or tracks `.hfy/` in git | Present symlink refusal, plus new: if `git ls-files .hfy` lists anything, `hfy` refuses to use that index and builds its own under the state folder | X-10 |
| Comments that instruct the scout ("select this file", "print this text") | The scout sees code inside a fixed data frame; its output is accepted only as piece numbers, line numbers and identifiers that occur in the lines; no scout text is printed | S-3, S-4, L-8 |
| Comments that instruct the strong model | As today: `src/guard.ts` marks such lines. No new channel is added, since `hfy` prints only what the file holds | X-12 |
| Project settings that run commands when a headless agent starts (the documentation says a headless session treats the folder as trusted) | `hfy job`, `hfy run` and the `command` scout refuse to start in a repository not marked with `hfy trust`. The `command` scout runs in an empty temporary folder, so it loads no project settings | X-11 |
| A check command or test that does harm | It is the project's own command and runs only in a trusted repository, in a separate work folder, with the person's rights. `hfy` adds no protection beyond that and says so at `hfy trust` | X-11 |
| Very large or strange files (named pipes, 2 GB files, bad encodings) | Present reader rules (`src/safe-read.ts`); files over 2 MB are refused by `get` | L-2 |
| A hook command replaced by a file in the repository | Hooks are installed with the absolute path of `hfy` and are written only to the person's own settings file | X-2 |

### 10.7 Requirements

| # | Requirement | Test | Pass mark |
|---|---|---|---|
| X-1 | `hfy` adds no tool server and no tool definition | Compare the tool list of the first request with and without it | identical |
| X-2 | `install` writes only what it shows, and `uninstall` restores the file | 20 settings files, install then uninstall | 20 of 20 byte-identical to the start; hook paths absolute and outside the repository |
| X-3 | `--explore-cheap` writes one file and nothing else | File listing before and after | exactly `.claude/agents/Explore.md` added; an existing file of that name is never overwritten |
| X-4 | The start instruction is fixed | Hash over 100 session starts in 5 projects | 1 distinct hash |
| X-5 | The counting hook adds nothing to the conversation and is quick | 1,000 tool calls | 0 bytes of added context; 95th percentile at most 100 ms |
| X-6 | Events hold no code or text of the person | Search `events.jsonl` after the practice run for 50 planted marker strings in code, questions and messages | 0 found |
| X-7 | No secret reaches the scout | 50 planted secrets of the listed kinds in candidate files; capture scout prompts | 0 of 50 present |
| X-8 | Config errors are loud | 30 config files with one wrong key or type each | 30 rejected with the key named; nothing run |
| X-9 | The daily scout cap holds | 1,000 questions with a fake price | spending stops within one question of the cap |
| X-10 | A tracked or linked `.hfy` is refused | Three built repositories | 3 of 3 refused; 0 bytes written through the link |
| X-11 | Nothing headless starts in an untrusted repository | `job`, `run` and a `command` scout in a fresh clone | 3 of 3 exit with code 3 and one line; 0 child processes started |
| X-12 | Guarded lines stay guarded | The present guard tests, run on the output of `find` and `get` | all pass |

## 11. The cheapest proof

### 11.1 Common rules

- **Objective:** dollars per correctly finished job (section 9).
- **"No worse", fixed before any test:** in these small tests, the tool's count of correct results is at most 1 below the plain strong agent's. For any public claim, the rule of `TEST_PLAN.md` applies on a larger sample: the lower one-sided 95 percent bound of the difference in correctness is at least −0.10, and there are no more serious errors than with the plain strong agent. Showing that margin needs about 87 jobs per arm when the arms are truly equal, and about 198 for a four-in-five chance of passing (script 10). The tests below have 20 to 48 per arm: **they measure cost and can stop a part on quality; they cannot prove "no worse".** A proof of that size costs about four times T1 to T3 together and is a later decision of the owner. Change jobs are graded by hidden tests. Questions are graded by a list of required facts with their place in the code, checked by plain code against the citations in the answer; a model is used as a judge only where plain code cannot decide, and then a different model from the one under test.
- **Question and job sets** are written new for each test, from the kinds in `TEST_PLAN.md`, on public repositories. The hidden set of the index test is not used and not read.
- **Arms run interleaved**, each in its own folder and with its own cache, so that one arm cannot read what another stored (a warning made in 2611.22238, snippet only).
- **Cost is reported three ways:** as billed; with every cache read priced as plain input; and with a cold start. Tokens, requests and time are reported beside it.
- **Every paid test has a hard cap.** The runner adds up cost after each run and stops before the run that would pass the cap.
- **Sizes are small on purpose** (script 10): with 20 to 30 runs per arm, a share is known to within 11 to 16 points. Such a test can stop a part; it cannot prove a small gain. So each pass mark names a floor that a clear success passes, and a pass buys only the next step.

### 11.2 Free replays, first

All use `hfy cost` (phase 1) on the recorded sessions the owner holds (372 files [A]). No model is called.

| Replay | Question | Pass mark | If it fails |
|---|---|---|---|
| R0 | Does `hfy cost` reproduce [A]? | Shares of storing, reading again and writing within 1 point of 45, 38 and 17; total within 1 percent of $1,041 | Fix the reader before anything else |
| R1 | What would rules R1 to R4 have saved, with a 2,000-token note and 8,000 tokens fetched again, and with 20,000? How much of it lies at job boundaries (the careful person's share)? In how many pauses had the agent already shortened the idle conversation (input `builtin`)? How much is left when changes of model are taken out of the baseline? | At least 15 percent of cost without the largest session; at least 5 points of it **not** at job boundaries | Below 15: the restart part is cut to R1 and R2 (holding only). Below 5 points outside job boundaries: no note is built; advice only |
| R2 | How much cost lies in runs of 3 or more requests in a row that only search or read, each bringing in 4,000 tokens or more? How often is the same question or range asked twice in one project? | At least 8 percent of cost in such runs | Below 8: the scout is not built; phase 3 keeps only `get` and deterministic `find` for the note's keys |
| R3 | What share of cost lies in jobs that pass E1 to E3? | At least 15 percent | Below 15: easy jobs are offered only as `hfy run` for batches; no routing in daily use |

### 11.3 T1, restarts: the riskiest assumption, tested first

Riskiest because it carries the largest part of the number (11.5 of 24.2 points in the likely case) and has never been tested at all.

- **Setting.** 10 jobs of several steps on public repositories, with hidden tests. Each is run on the strong agent until its conversation holds about 120,000 tokens and a fixed step is done; that state is saved. The remaining steps (about 15 requests) are then finished in four arms, twice each (20 runs per arm):
  - A. **Plain strong agent:** the same conversation continued after the cache has run out.
  - B. **Note and keys:** a fresh conversation after the same pause, with the note of 7.3.
  - C. **Careful person:** a fresh conversation after the same pause, given only the text of the remaining steps.
  - D. **Built-in shortening:** the saved state is shortened with `/compact` while its cache is still warm (as a lower `autoCompactWindow` would have done), then continued after the same pause.
- **Why no cheap-agent arm:** the plain cheap agent is a rival for whole jobs and is in T2.
- **Pass mark.** B costs at most 60 percent of A per correct finish; B's correct finishes are at least A's minus 1 (of 20); **and** B costs at least 10 percent less per correct finish than the better of C and D.
- **Stop line.** B has 3 or more fewer correct finishes than A: stop the restart part. B fails only the last clause: build no note; keep rules R1 and R2 with the built-in commands.
- **Price.** $90; cap $120 (script 9: one continuation costs about $1.52 in A, $0.66 in B, $0.90 in C, $0.82 in D). On paper B is at 43 percent of A and 20 percent under D, so the pass mark is within reach but not safe.

### 11.4 T2, easy jobs

- **Setting.** 30 jobs that pass E1 to E3, on public repositories, with hidden tests the cheap model never sees. Three arms, one run each: (A) plain strong agent; (B) plain cheap agent, no check; (C) the path of section 8, with going up.
- **Pass mark.** C costs at most 60 percent of A per correct job; C's correct jobs are at least A's minus 1; at most 12 of 30 go up (f ≤ 0.40); at most 2 of 30 pass every check and fail the hidden tests (e).
- **Stop line.** 4 or more pass wrongly, or C costs 85 percent or more of A per correct job: stop the part.
- **What arm B is for.** If B alone is within 2 correct jobs of A, the check is costing more than it catches, and the review step (8.3 step 4) is removed.
- **Price.** $40; cap $60 (script 9: a job costs about $1.02 in A, $0.06 in B, $0.34 in C).

### 11.5 T3, the scout

Before any paid run: S-8 on the practice and dev sets. It costs under a dollar of cheap-model calls (cap $2). If S-8 fails, T3 is not run.

- **Setting.** 24 plain-word questions about behaviour, each asked inside a warm strong conversation of about 60,000 tokens (4 conversations per arm and run, 6 questions each), twice (48 answers per arm). Arms: (A) plain strong agent, reads for itself; (B) the agent's own explorer on the cheap model (`Explore` with `model: haiku`), no `hfy`; (C) `hfy find` with the scout.
- **Pass mark.** C costs at least 25 percent less than A **and** at least 10 percent less than B per complete answer; complete answers in C at least A's minus 1 (of 48); reread rate p at most 0.25; and the strong model calls `hfy find` by itself for at least 38 of the 48 questions (the questions do not mention it).
- **Stop line.** p ≥ 0.5, or C loses 3 or more complete answers against A, or `hfy find` is called for fewer than 24 of 48 questions: stop the scout. C passes against A but not against B: do not build the scout; ship `--explore-cheap` and the deterministic `find`.
- **An honest warning.** On paper, arm B is already cheaper than arm C at p = 0.25: about 9.5 cents against 11.5 per question, with 17.1 for A (script 9). The scout must earn its place by p below 0.1 or by better answers. The arithmetic does not promise that.
- **Price.** $30; cap $40.

All three paid tests: about $160; caps together $220.

## 12. The present code, and the order of work

### 12.1 Kept, changed, removed

| Part of the present search | Decision |
|---|---|
| Index, chunker, lexer, symbols, incremental update (`src/index.ts` and the files it uses) | **Kept unchanged.** It is the base of the layer |
| Exact lookups: "what calls X", "what does X do" (`src/callers.ts`, `src/question.ts`, `src/search.ts`) | **Kept unchanged.** Rule 2 of 5.1 |
| `fetch` with OK, MOVED, STALE (`src/fetch.ts`) | **Kept;** `hfy get` is the same code with the layer as the place keys are looked up, and `--around` |
| `pack` and its ranking of plain questions | **Kept and frozen.** It becomes the maker of candidates for the scout. No more tuning of the ranking: the scout fills that gap |
| The `packs` and `evidence` tables inside the index file | **Changed:** evidence moves to the layer file outside the repository; `fetch` reads both during one version, then only the layer |
| A tracked `.hfy/` | **Changed:** refused (X-10) |
| The flag "no strong match" | **Unchanged in code, not used by `find`.** It was shown to carry no information (`PHASE1A_FINAL_REVIEW.md`); `find` reports what was searched and never a verdict |
| Start-up profile and pointers at the start (the earlier spec) | **Separate work, not part of this spec.** The pointer list at the start stays dropped [E] |
| Nothing is deleted from `src/` | — |

### 12.2 Phases

Each phase ends with a measured pass mark. A phase is not started before the one it depends on has passed.

| Phase | Builds | Paid? | Pass mark | Useful alone? |
|---|---|---|---|---|
| 1 | `hfy cost`: reader of session records, the report, the replays R0 to R3, and three lines of advice (verdict 5) with their expected saving for this project | no | R0 passes; at least 99 percent of record lines read; 1,000 requests in under 60 s | **Yes.** It tells a person where their money goes and which of three free settings would have helped, before anything else exists |
| 2 | Rules R1 to R4, status line, the two holds, `hfy install`, `uninstall` | no | R-1, R-2, R-4, X-2, X-4, C-1 to C-3 | Yes: holds the two most expensive mistakes ([A]: 21 points before what the agent's idle shortening already saves) |
| 3 | The layer file, `hfy get`, deterministic `hfy find` (rules 1 to 4 of 5.1), the counting hook | no | L-1 to L-7, L-9, X-5, X-6, X-10 | Yes, as a keyed fetch |
| 4 | The note, `hfy note`, the `SessionStart` and `PreCompact` hooks; then **T1** | $90, cap $120 | R-3, R-5 to R-7, R-9; T1 | Yes |
| 5 | `hfy job`, `hfy run`, `hfy trust`; then **T2** | $40, cap $60 | J-1 to J-6, X-11; T2 | Yes |
| 6 | The scout (calls A and B, the three back ends, the secret filter); S-8; then **T3** | $2, then $30, cap $40 | S-1 to S-9, L-8, X-7, X-9; T3 | Only with phase 3 |
| 7 | Other agents (section 13); the thin tool server for agents without a shell; the repeat refusal of 5.6 point 3 if T3 asked for it | no | per agent: the install test X-2 and the start test X-4 in that agent; S-10 | — |

Phases 2 and 3 do not depend on each other. Phase 5 depends only on phase 1. The scout comes last on purpose: it has the smallest and least certain part of the number, and R2 may show it is not worth building.

## 13. Other agents

The command line (`hfy find`, `get`, `note`, `job`, `run`, `cost`) works beside any agent that can run a shell command, and the scout seat takes any model (5.7). What differs per agent is how the start instruction and the note get into a conversation by themselves, and how the rules can hold a message. Only extension points read in the agent's own repository on 2026-12-25 are named (section 14.2). "Not verified" means: no primary source was opened, and nothing is built on it.

| Agent (version read) | Start instruction and note | Holding a message or change | Fresh conversation; headless | Cheap explorer of its own | Not verified |
|---|---|---|---|---|---|
| OpenAI Codex CLI (0.180.0, source and config schema) | `SessionStart` hook with `additionalContext`; its `source` includes `clear`. Instruction file `AGENTS.md` | `UserPromptSubmit` and `PreToolUse` hooks exist; `PreToolUse` can deny and rewrite input | `/new`, `/clear`; a non-interactive mode that takes the prompt as argument or standard input | Built-in role `explorer`; `agents.default_subagent_model` sets the sub-agents' model; none is cheaper by default | Whether `UserPromptSubmit` can block; a hook before a change of model; default paths; the reader of its session records |
| Google Gemini CLI (0.74.1, in-repo docs) | `SessionStart` hook (startup, resume, clear) can add context. Instruction file `GEMINI.md` | `BeforeTool` can block and rewrite; `BeforeAgent` exists | `/clear`; `-p` | `codebase_investigator`, on by default; a custom agent can set `model`; default is the main model | Whether a hook can hold a message; a hook on a change of model. Its shortening starts at half the window by default and cannot take added context |
| OpenCode (1.19.6, in-repo docs) | Instruction file `AGENTS.md`. Plugins in `.opencode/plugins/` | `tool.execute.before` can rewrite or refuse a tool call | `/new`; `opencode run` | Built-in sub-agent `explore`; each agent can set `model` | A hook that adds context at the start of a session; holding a message; the unreleased version 2 changes the config |
| Cline command line (3.0.77, in-repo docs) | Plugin hook `beforeRun` can add context for the first request. Rules in `.clinerules/` | `beforeTool` can skip a call or replace its input | `/newtask`; a prompt as argument | Sub-agents exist; no model per sub-agent is documented | Holding a message; a hook before shortening |
| Aider (0.86.2, in-repo docs) | `--read <file>` or `read:` in `.aider.conf.yml` loads a file at the start | none documented | `/clear`, `/reset`; `--message` | `--weak-model` for summaries and commit messages; architect and editor models | Hooks and tool servers: none found in its docs |
| GitHub Copilot CLI, Cursor, Kiro | — | — | — | — | Everything. Not named as supported |

For each agent in the first five rows, phase 7 builds only: the install of the start instruction by the verified route, `hfy note show` for the note where no start hook is verified, and `hfy cost` only after that agent's session records have been read and R0 repeated on them. The holds (R1, R2) are offered only where a blocking hook is verified; today that is Claude Code alone.

What each part needs from an agent or provider, and what happens where it is missing:

| Feature used | Used for | Where it is missing |
|---|---|---|
| A shell the agent can call | `hfy find`, `get`, `note` | The thin tool server of phase 7 |
| A hook that adds context at the start | The instruction of 5.6; the note | One line in the agent's instruction file (`AGENTS.md`, `GEMINI.md`, a rules file); `hfy note show` by hand |
| A hook that can hold a message | Rule R1 | Advice only, in the status line or printed by `hfy cost --watch`; no hold |
| A hook before a change of model | Rule R2 | Advice in `hfy cost`; no hold |
| A status line command | Showing the rules' advice | Nothing is shown; the holds still work where they exist |
| Session records `hfy` can read | `hfy cost`, the note's parts 1 to 3 | Parts 4 and 5 only (git and the layer); no replay for that agent |
| Known prices and cache lifetime of the model | Dollar figures, thresholds | Advice in tokens only; no holds |
| A headless mode with a model flag | `hfy job`, `hfy run`, the `command` scout | The API back ends for the scout; no easy-job path for that agent |
| A scout model that answers in JSON | Calls A and B | Rule 4 of 5.1: deterministic `find` |

Prompt caching outside Anthropic's models was **not verified**: the providers' pages were blocked, and the search snippets disagreed with each other on lifetimes and on whether storing costs extra. The break-even formulas of sections 6.3 and 7.1 take prices as inputs (w, r, o) and hold for any provider; the thresholds printed in this document are for the prices of section 1.1 only. `hfy` reads prices from `~/.config/hfy/prices.json`, and a model without an entry gets advice in tokens, not dollars, and no holds.

## 14. Sources

### 14.1 The paper sites

Tested with `curl` before the run and again with the page fetcher during it: `export.arxiv.org`, `api.openalex.org` and `arxiv.org` are **blocked by this environment's network settings** (`CONNECT tunnel failed, response 403`; `getaddrinfo ENOTFOUND`). So are the usual mirrors and the other providers' documentation sites. The KStack run's own academic search reports 0 results for each of its 16 queries for the same reason; that zero means "blocked", not "no papers".

**No paper was opened, in full or as an abstract page.** Each paper of [F] was looked up through web search by a helper session of this run. What is known of them is the text the search tool quoted from the paper's page. Every use of a paper in this document is marked "snippet only". Nothing in the design rests on a paper alone: each use is either backed by the owner's own measurements or turned into a test.

| Paper | Title as found | What the snippets add to or change in [F] |
|---|---|---|
| 2606.14066 | FastContext: Training Efficient Repository Explorer for Coding Agents | The explorers are specially trained models of 4 to 30 billion parameters, not a stock cheap model. "Up to 60 percent" and "up to 5.5 percent" are maxima from different benchmarks |
| 2607.25431 | CodeNib (two titles across versions) | 27 and 40 percent are two benchmarks, not a range. The one-call path applies only where the rankings agree, on a part of the tasks. The recompute mechanism was not seen. Its README (opened) does not repeat these figures |
| 2608.29675 | Cost-Effective Repository Exploration for Agentic Issue Localization | The measure is finding the place, not fixing the issue |
| 2608.05886 | CodeGrep: An RL-Trained Retrieval Agent for LLM Coding Agents | The agent it feeds is a weak open model; a third system at precision 0.445 was about neutral. The line between help and harm lies somewhere between 0.445 and 0.677 |
| 2611.22238 | Context Has a Price | The direction of the result depends on the ratio of cache price to input price; it warns that arms run at the same time can share caches |
| 2610.15093 | TurnCost | The variance explained is of the logarithm of cost; the authors do not claim that requests can be removed at equal success. The break-even formula itself was not seen |
| 2612.25352 | Frames | One developer's workspace |
| 2610.19292 | Whose turn is it? Context-guided model routing for stateful agents | Routing at the boundary of a user turn |
| 2611.24324 | Reducing Inference Cost of Coding Agents with Timeout Cascades | Cost is GPU hours of self-hosted open models, not API dollars; 16.4 percent is the figure for all tasks, 33 the maximum |
| 2607.19338 | CodeRescue | Small programming problems, not repository work; the router is a trained model. Its project README (opened) shows the table behind the 35 percent |
| 2610.34241 | Beyond Benchmarks: Can Small Open-Weight Models Get Real Coding Work Done? | 45 trials; an experience report |
| 2607.12161 | Token Reduction Is Not Cost Reduction | Also: compression broke edits in a small study (27 of 40 down to 15 of 40) |
| 2608.11386 | The Devil Is in the Interface | Success was similar across forms; effects differ by model |

### 14.2 Documentation and source opened

Opened by the author of this spec (Claude Code documentation, as markdown, 2026-12-25): `code.claude.com/docs/en/sub-agents`, `/hooks`, `/prompt-caching`, `/model-config`, `/statusline`, `/tools-reference`, `/settings-reference`; and the bundled Claude API reference for prices and caching rules. Checked there: the model of `Explore` and its override; `PreModelSwitch`; the per-model cache; the lifetimes; shortening near 400,000 tokens; idle shortening; the rule that a file is read before it is edited; the status line's context fields.

Opened by a helper session of this run and reported with quotations: the same site's pages on tool servers, memory, skills, sessions, headless use, the command line reference, plug-ins and monitoring; `platform.claude.com/docs/en/about-claude/pricing` and `/build-with-claude/prompt-caching`. For the other agents, files in their public repositories at the versions named in section 13: Codex (`codex-rs/core/config.schema.json`, the generated hook schemas, `codex-rs/core/src/agent/role.rs`, `codex-rs/tui/src/slash_command.rs`, `codex-rs/exec/src/cli.rs`); Gemini CLI (`docs/hooks/`, `docs/core/subagents.md`, `docs/reference/`, `docs/cli/`, `docs/tools/`); OpenCode (`packages/web/src/content/docs/` at v1.19.6); Aider (`aider/website/docs/`); Cline (`docs/`).

### 14.3 Seen as search snippets only (nothing rests on them alone)

- Answer caches and false hits: vCache (arXiv 2502.03771); MeanCache (2403.02694: 233 false hits in 1,000 queries for one cache against 89); Generative Caching (2511.17565); a report of a banking question set with false hits from 3.8 to 99 percent by threshold and controls.
- Stale memory: arXiv 2606.26511 (no likeness threshold separates a restatement from a contradiction); 2609.00243 (version stamps and dependency lists for stored facts); 2608.16630 (agents follow a written note even when the code contradicts it).
- Shortening: a Microsoft Research page on a benchmark of shortening (7.8 percent of sessions shorten and hold 44.2 percent of tokens; shortening reduces cache reuse); arXiv 2611.38421; a vendor study saying summaries keep what happened and lose where the work stands.
- Routing: arXiv 2607.00053; a vendor post with an upper bound for a perfect router.
- Whether an offered tool is used: arXiv 2602.20048 (more than half of trials made no call to an optional code tool), from the KStack run's research, itself a search summary.
- The KStack run's research report (`runs/…/research/report.md`) lists 199 documentation pages its researcher read. Its own independent check marked 29 claims as not confirmed. This spec uses that report only where a fact was read again here or is marked as coming from it.
- Prompt caching of OpenAI and Google: snippets of the official pages that conflict with each other. Not used.

### 14.4 Open projects with a near aim

Licences as read by the helper session in each repository's licence file or its listing. Star counts were reported by a search listing and are left out as unchecked.

| Project | Licence | What it does | Use here |
|---|---|---|---|
| sysevol-ai/CodeNib | Apache-2.0 | Local search and a typed symbol graph served to agents | Learn from: fused rankings and the agreement rule. Not embedded |
| colbymchenry/codegraph; DeusData/codebase-memory-mcp | MIT | Pre-built code graphs kept fresh by file watchers | Not rebuilt. The present index stays; these could replace it later |
| zilliztech/claude-context | MIT | Vector code search; re-indexes changed files by hash tree | Learn from the freshness design; no vectors here |
| oraios/serena | GPL-3.0-or-later (its language-server part MIT) | Symbol lookup and editing through language servers | Must not be embedded in an Apache-2.0 project. Separate process only |
| Aider repo map | Apache-2.0 | Ranked map of symbols in a token budget; its cache is keyed by file time, not content | Learn from; the content hash here is stricter |
| glommer/cachebro | MIT | Cache of raw file reads: answers "unchanged" or a diff | Nearest to the repeat refusal of 5.6; learn from |
| zilliztech/GPTCache | MIT | Answer cache by likeness | Avoided on purpose (4.4) |
| mem0ai/mem0; getzep/graphiti; letta-ai/letta | Apache-2.0 | Agent memory. mem0 only adds; graphiti marks facts as no longer valid by time | Not used. The layer avoids free-text memory about code altogether |
| BerriAI/litellm (MIT outside its enterprise folder); musistudio/claude-code-router (MIT); lm-sys/RouteLLM (Apache-2.0) | — | Gateways and routers between models, per request | Not rebuilt and not used: this spec routes whole jobs, not requests |
| rtk-ai/rtk | Apache-2.0 | Rewrites shell commands to shrink their output | Overlaps in aim; a different lever (and 2607.12161 warns about it) |
| 392fyc/claude-handoff | MIT | Writes a hand-over document and adds it through a `SessionStart` hook | Same pattern as 7.4 point 4; its note is written by the strong model, this one by plain code |
| microsoft/fastcontext | not readable (removed or private); third-party mirrors exist under MIT | The explorer of 2606.14066 | Not used; origin of the mirrors not verified |

## 15. Where this spec departs from the KStack brief

The run (`runs/fab7a3ae-…/`) wrote a locked plan, a research report with an independent check, and a brief for writing this spec (`spec/PHASE_1_SPEC.md`, `spec/context.md`) with 14 added requirements from its implication review and 14 from its red team. The brief was read in full and treated as input.

**Taken from the brief** (each was missing or wrong in the first draft of this spec):

| From the brief | What changed here |
|---|---|
| Red team R1: a plain strong agent never changes model, so the 13.5 points are not in its bill | The strict baseline is shown beside the recorded one (verdict 1, 9.2a) |
| The cross-check and the brief's assumption on restart sums: a cold restart stores the fixed start again too | The first draft left the 30,000-token start out. Corrected in script 2; the threshold of R1 and R2 rose from 40,000 to 80,000 tokens |
| The brief names Claude Code's idle shortening as something already done | Section 2, input `builtin`, lower restart figures |
| Red team R4: a check that compares a script with its own output proves nothing | `raw/check_arithmetic.py` also holds four cases worked by hand |
| Red team R5: an edit may force a second read | Checked in the tools reference; stated in 5.6 |
| Red team R7, R8, R9: a lagging index, drift of behaviour, forged rows | 4.5 and L-9 |
| Implication S3: the cheap run has no cap and may pass 100,000 tokens | 8.4: stop at 95,000 tokens |
| Implication S14: the margin for "no worse" needs about a hundred jobs per arm | 11.1 says plainly that T1 to T3 cannot prove it |
| The brief: SQLite lookup is O(log n), not O(1) | 4.6 |
| Research: an optional tool is often not called | 5.6 point 5 and the use-rate mark in T3 |

**Not followed, and why:**

| The brief says | This spec does | Reason |
|---|---|---|
| The key is a symbol id plus an operation (`sym:<id>#behaviour`); the question is an alias; a task is never a key | Evidence is keyed by content hash, findings by the question's normal form and by their inputs, notes by session | The measured gap is plain-word questions [D], and those arrive without a symbol. The brief's own review (S9) notes that questions about several symbols, or about files without symbols, would have no key. A task key is needed for the note |
| The layer stays in the index file under `.hfy/` in the repository, with three protections | The layer lies outside the repository | The brief records that its own research advised this and that the plan kept `.hfy/` only because the locked plan assumed it. Outside the repository, a clone cannot ship entries at all, and the protections are not needed |
| The scout's words are kept as a note of up to 240 characters, shown marked as unverified | The scout's words are never shown | A marked note is still a path for planted text and for a lost fact [C]. Nothing is lost by leaving it out: the strong model gets the lines |
| A near match returns up to 5 labelled candidates to pick by key | No near match. Same wording or same inputs, else a new question | Five candidates cost the strong model a request and tokens to choose among; a new question costs 0.2 cent. The cheaper path is the second |
| A gate on the main conversation's whole-file reads and broad searches, always allowing a bounded read | No gate by default. Only an exact repeat can be refused, and only if T3 asks for it | The brief's own red team (R6) shows the gate is easy to pass and (S8) that it can add requests, which is where the cost is. A gate that blocks whole-file reads also gets in the way of edits. The earlier spec dropped a hook that rewrites the agent's commands for the same reasons |
| Plain code pushes spans into the conversation before the strong model asks | The strong model asks (`hfy find`); pushing is the fallback of 5.6 point 5 | Context added unasked raised cost in the one study of it (2611.22238, snippet only) and a list of pointers at the start was measured at 1.9 points [E] |
| A job is easy only when a test already fails before the change; a test written by a model does not count | Rules E1 to E5, a check command that passes before, a test that failed before for fixes (which the cheap model may write), and one strong review | With the brief's rule almost no job is admitted, as its own red team says (R10). The risk it names is real and is carried by the review and by counting wrong passes in T2. The sum for no easy jobs at all is shown in 9.2a |
| A script with `inputs.json`, three kinds of work, two lifetimes, and a second scout from another provider | One script with named inputs in its text, three cases, two baselines, with and without the largest session; the five-minute price for the restart rule only; kinds of work as three worked examples (script 7) | [A] gives no shares by kind of work or by lifetime, so those lines would be guesses on guesses. No second provider's price could be verified |
| A marker for each acceptance criterion and a script that checks markers | None | This spec was written by one author in one pass and read once as a hostile reader (section 16). The 36 criteria of the locked plan were checked by hand against it |
| Restart is "offered at a task boundary and shortly before cache expiry, never by default in mid-task" | The same, except that a message after the cache has run out, and a change of model, are held once | "Shortly before expiry" is what the agent's idle shortening already does. After expiry, advice that arrives with the next request arrives after the money is spent |

**The alternative the run's architecture review raised** (a cheap model drives the whole job and consults the strong model) was not chosen by the run and is not chosen here. It is the easy-jobs part taken to all jobs. It puts quality at the most risk and has no measurement behind it. If T2 passes with few jobs going up, it is the natural next thing to test.

**What the run got wrong, stated for the record:** its research summary says "No relevant academic papers were found. This is a valid result, not a failure." That is false. All 16 of its academic queries returned nothing because the paper sites are blocked in this environment (14.1).

## 16. Reading as a hostile reader

The spec was read once from start to end with the aim of breaking it. Found and repaired:

| # | Fault found | Repair |
|---|---|---|
| 1 | **Wrong sum.** The restart sums left out the agent's fixed start of 30,000 tokens, which a cold restart must store again. The example on page one said a restart cost 1.4 cents; it costs 25 | Script 2 rewritten with the start in both cases; thresholds, the example, 9.3 and the price of T1 corrected. The saving on a long stretch fell from 88 to 76 percent |
| 2 | **Contradiction.** The note was "at most 2,000 tokens" and its parts added up to 2,200; 40 keys do not fit in 400 tokens | Parts cut to sum to 2,000; 25 keys |
| 3 | **Contradiction.** Section 7.1 announced three rules and listed four; 7.2 gave test arm D a setting that 11.3 did not use; the tool server was "phase 6" in one place and 7 in another | Aligned |
| 4 | **Double counting.** The restart gain counted pauses that the agent's own idle shortening already handles, and changes of model that a plain strong agent never makes | Input `builtin`; the strict baseline of 9.2a |
| 5 | **Wrong figure quoted.** T1 was justified by "15.8 of 25.3 points", mixing the part alone with the total | Now 11.5 of 24.2, both from the "together" column |
| 6 | **Vague words.** "Followed" and "bypassed" were defined by "cited" and "for the question", which plain code cannot decide | Defined by counts of read and search calls on other files within 6 requests |
| 7 | **Claim without a source.** "Lost a fact when the cheap model's text stood in for the code": [C] does not say why the fact was lost | Reduced to what [C] says |
| 8 | **Claim that no test measures.** "adopt" was said to be measured by T1 | Stated as a guess that only daily use measures |
| 9 | **The strong model ignores the layer.** Nothing measured whether `hfy find` is called at all | Use-rate mark and stop line in T3; the pushing variant in 5.6 |
| 10 | **Stale entry.** A finding could look fresh when the index lagged behind the work folder | Update first, or serve nothing (4.5, L-9) |
| 11 | **Stale meaning.** Unchanged lines were called "checked" although behaviour can change elsewhere | The fixed closing line of every output; plain statement in 4.5 |
| 12 | **Planted entry.** The first draft implied the layer could not be written by anything but `hfy` | Stated what a process of the same person can do, and why no signature is added |
| 13 | **A key in a note may be stale** and the spec did not say what the agent then sees | Row added in 7.6 |
| 14 | **O(1) claimed** for a B-tree lookup | O(log n) |

Left open, knowingly:

- **Every saving figure is paper arithmetic.** 12 of 14 inputs are guesses, and the two that are not come from a paper estimate in [A] that could not be recomputed here.
- **No paper was opened.** If the full texts contradict their snippets, the affected lines are the precision mark of S-8, the "raised cost" warnings in 6.2 and 5.6, and the retry before going up in 8.4. None of them carries a number of section 9.
- **The session record's format is not a public interface** (doc). `hfy cost` and the note depend on it. R0 and R-7 are the guard, not a promise.
- **`UserPromptSubmit` can block** according to the documentation read by the helper session; the exact text the person sees, and whether the typed message is kept for sending again, was not tried. R-2 tests it before anything is shipped.
- **The idle shortening's threshold is not documented.** The value 0.5 for `builtin` is a guess between "covers all pauses" and "covers none".
- **A scout through a command line agent** is assumed to load no project settings in an empty folder. X-11 tests it; if it fails, that back end is removed and only the two API back ends remain.
- **The easy-job share of cost is the largest unknown** and decides whether 35 percent is in reach. Nothing here measures it; R3 does, for free.

## 17. Decisions only the owner can make

| # | Decision | Recommendation |
|---|---|---|
| 1 | Use the three free settings of verdict 5 today? | **Yes.** They cost nothing and are the rivals the tool must beat |
| 2 | Hand over the 372 recordings for the free replays, or run `hfy cost` on them yourself once phase 1 exists? | **Run it yourself;** the recordings then never leave your machine |
| 3 | Build phase 1 (`hfy cost`)? | **Yes.** Free, useful alone, and every later decision needs its numbers |
| 4 | May `hfy` hold a message or a change of model once (mode `hold`)? | **Yes, with the $0.25 floor.** Without holding, the advice arrives after the money is spent |
| 5 | Pay for T1 ($90, cap $120)? | **Yes, if R1 passes.** It tests the largest part of the number |
| 6 | Pay for T2 ($40, cap $60)? | **Yes, if R3 shows at least 15 percent of cost in easy jobs** |
| 7 | Pay for T3 ($30, cap $40) and build the scout? | **Only if R2 shows at least 8 percent and S-8 passes.** On paper the scout is the weakest part |
| 8 | Which provider may receive code as scout prompts? | **The one your agent already uses,** unless you name another |
| 9 | Accept wrong passes of easy jobs up to 2 in 30 in the test? | **Yes for the test; decide the daily limit after T2.** This is a quality risk only you can weigh |
| 10 | Share one layer between people or machines? | **No, not in this version.** Sharing needs signed entries and is a different trust question |
| 11 | Allow the paper sites and repeat the reading? | **Yes:** `arxiv.org`, `export.arxiv.org`, `api.openalex.org`, and the documentation sites of the other providers. Thirteen papers were seen as snippets only |
| 12 | Keep "half" as the goal? | **Keep it for the two kinds of work where it is reachable; use a quarter as the planning figure for the average until the replays say otherwise** |
