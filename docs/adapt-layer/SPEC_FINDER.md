# Adapt layer: the finder

2026-12-26, by Claude Opus 5.6. To be read after [SPEC.md](SPEC.md), [SPEC_ADDITION.md](SPEC_ADDITION.md) and [SPEC_PACKS.md](SPEC_PACKS.md); their words, rules and forms hold here and the numbers go on from there. It rests on one KStack run (section 50) and own measurements ([evidence/NOTES_FINDER.md](evidence/NOTES_FINDER.md)). Nothing here is built. Every person is invented. *Guess* means guess, *calculated* means worked out from the inputs beside it, *measured* means counted here on 2026-12-26. [FULL], [PART], [ABS] say how much of a paper was read. Terms, prices and counts were read on 2026-12-26 unless another date stands there.

**Which file holds.** The present plan stays in force for its own phases. This file holds for phases 9 to 16, and changes the plan only as section 47 lists, once the owner has accepted that list.

---

## 31. What this adds

**In one sentence.** The project reads what is new every day, checks it and publishes a signed list; on the person's own computer Adapt picks the few things that fit their work, tries them on copies of their past jobs within a fixed share of the weekly limit, and says in seven lines a week what was loud, what it means for them, and what helped.

**What it is not.** No shop, no ranking, no praise. It never says "safe" or "best". Nothing about the person leaves their computer but calls to the model provider they already use.

| Word | Meaning |
|---|---|
| thing | what stands behind a post: a skill, command, rule, plug-in, server or a single practice |
| entry | one thing in one exact version, in the list |
| find | an entry that was matched to this person |
| card | up to 12 lines on what this person does, made on their computer (section 37) |
| box | the kept start of one past job: request and files (section 38.1) |
| pair | one box done twice: with the find and without it |
| came into play | the run really used the find |
| the project | whoever runs the finder; at first the owner |

**Three weeks of one person.** Oda (invented) writes product pages and newsletters for a maker of rain clothing, with Claude Code. *Monday:* "News, 7 lines" says that a "replacement for MCP" was loud all week, is a draft of a protocol, and asks nothing of her. *Wednesday:* one find, a skill that turns a table of sizes into plain text; she corrected that 6 times last month. Adapt tried it on two boxes: it came into play in both. *The next two weeks:* six pairs, left and right without names, three a week; she prefers one side, or says "no difference". *Then:* "You preferred it in 5 of 6 pairs, one was the same, none worse. Clicks and sales were not tested. Take it?" She says yes. A second find ends in "can not tell" and is not offered.

---

## 32. Can the wish be met?

**In part. Finding, checking, picking, news and upkeep fit easily: half a per cent of the weekly limit or less (*calculated*, section 40.4). Testing does not stretch to everything that fits: at 5 per cent one to three finds a week, or fewer than one where jobs are dear, and only large differences can be shown.** What stands against more:

| Found | What follows |
|---|---|
| Skills that were **picked by hand** for a task raise success from 33.9 to 50.5% (arXiv 2602.12670 [PART]). Skills that were **found** in 34,000 real ones: +3.0 points for one strong model, -2.0 and -0.8 for two others; they came into play in 16% of the runs of the strong one (arXiv 2604.04323 [PART], figures looked up) | The average find is worth little. Adapt looks where something is missing or goes wrong, not for "makes the agent better" |
| On 206 real sessions of 13 developers, skills made for one person changed the score by -1.9 to +3.3 points; one of eight comparisons was significant; tokens rose from 442,000 to 597,000 a run (arXiv 2608.10319 [PART]) | "Fits you" is a guess until tried. A thing also costs |
| If a thing never harms and turns 1 job in 10 from bad to good, it takes about 66 jobs to see it; if it turns 1 in 2, about 12 (*calculated*: at least 5 wins, seen in 4 of 5 cases) | Small gains can not be shown for one person at any price inside the budget |
| Taking whatever did better once: 72 to 100% of 13 to 21 accepted changes were false (arXiv 2606.08106 [PART]) | Fixed marks, set before the first run |
| About 10,000 harmful skills stood on the largest skill directory this week, some rated "Safe" by all its scanners (reports of 2026-12-21 to 24) | Not fetching by hand from rankings is a gain of its own |

**What the person really gets:** (1) nothing more to watch; (2) far fewer bad things than from a public ranking; (3) now and then a thing that closes a real gap, with a count to show for it; (4) "can not tell" for most of the rest. **What they do not get:** proof that their set is the best, or a word on gains of a few points.

*What could give more, and was not chosen:* a test by the project on fixed jobs for each trade, once for everybody: 12 jobs, both ways, 3 runs each, 72 runs, about 33 dollars a find at 0.46 a run (*calculated*). That is choice C5 (section 48).

---

## 33. The sketch, attacked

| Part of the sketch | Strongest case against it | Verdict |
|---|---|---|
| Finder and check, once for all, daily | One owner is a single point of failure. The check proves little: scanners disagree (of 8,402 skills flagged by at least one of five, 33 were flagged by all, arXiv 2603.16572 [PART]) and were evaded in under an hour in a test of June 2026. Reading everything is not possible: 1,000 to 1,400 new servers and thousands of skill repositories a day | **Kept, changed:** capped reading with its gaps shown; facts instead of verdicts; 7 days of holding; the client keeps its own clock |
| Match on the computer; the list comes down | The list alone is not enough: whoever then fetches one thing tells its host what they are interested in | **Changed:** the texts come down as one common package, the same for all |
| Test on copies of past jobs | Few jobs can be replayed; most finds end in "can not tell"; a replay lets an unknown text steer an agent on the person's computer | **Kept, changed:** two cheap runs first show whether the find comes into play at all; confinement is proven by a trial; people judge where no test can |
| 5 per cent, never above 10 | No host publishes the size of the week; the meter counts the whole account in whole per cents; a person can have two computers | **Kept, changed:** a rule on estimated cost, taught by the meter, closed when the meter can not be read |

---

## 34. The parts, and what passes between them

| Part | Runs at | Does | Gives to the next |
|---|---|---|---|
| 1 Reader | project | reads allowed sources, by code | raw items: address, name, date, flags |
| 2 Resolver | project | from item to thing, maker, commit | thing with files and hashes |
| 3 Checker | project | drops, looks, marks; starts nothing | entry |
| 4 Signer | project, **a job of its own** that never touches foreign material | signs | issue, texts, status file |
| 5 Updater | person | fetches the common files, verifies | list and texts in `~/.adapt/find/` |
| 6 Matcher | person | card against entries | at most 3 finds waiting |
| 7 Gate | person | says yes or no to every spending call | a booked line |
| 8 Tester | person | pairs | result |
| 9 Placer, ledger, undo | person | as SPEC.md | change |

**What leaves the person's computer:** requests for the common files (the server sees an address and a time), and model calls on the route of SPEC 4.2. Nothing else; no result, no count (choice C4).

New files: `src/adapt/find/` with `updater.ts`, `card.ts`, `match.ts`, `budget.ts`, `boxes.ts`, `pairs.ts`, `news.ts`; `hosts/claude.ts` gets the meter and the runner. The project's side lies in `src/finder/`: `sources.json`, `read.ts`, `resolve.ts`, `check.ts`, `issue.ts`, `sign.ts`. Same rules: TypeScript, Node 22.18 or later, no dependencies.

---

## 35. The finder

### 35.1 Sources

`sources.json` holds for each source: means, limit, address and date of the term, status. **Code reads only sources with the status `allowed`.** Terms are read again every 90 days (*guess*).

| Source | Means | Outcome |
|---|---|---|
| Official MCP registry | interface with `updated_since`, 100 a page, no sign-in; its data is CC0; no promise of review; still a preview | **allowed** |
| GitHub | its REST interface with a sign-in of the project, only changed answers (`ETag`): the official `marketplace.json`, topics, a fixed list of collections, releases, change logs of the hosts, repositories of the resolved things. Its rules do not count use of the interface as scraping | **allowed** |
| npm, PyPI, deps.dev | public interfaces, only to resolve a package and to watch versions of listed things | **allowed** |
| Repository lists ("awesome") | as files through GitHub; only addresses are used, no text is copied. One large list forbids changed copies and commercial use | **allowed as pointers** |
| Hacker News | public interface; which terms cover its data is not clear | off until asked |
| skills.sh | documented interface for projects at one cloud provider; storing is welcome, passing on is not mentioned; its ranking was gamed this month | off |
| YouTube | only its Data API: descriptions and links, no transcripts of other people's films; stored data at most 30 days | off, choice C6 |
| X | paid interface, about 0.005 dollars a post; anything else forbidden | off |
| TikTok, LinkedIn, Instagram, Facebook | machine reading forbidden without written permission | never |
| Reddit, Bluesky, other directories | terms not confirmed, or forbid passing on | off |

**What is lost, said plainly:** Adapt does not see the films and posts. It sees the things they are about, because nearly all lie in a registry or a repository. A thing that exists only as a claim in a film is missed. The person can close the gap: `adapt find look ADDRESS` takes the address of a repository, a package or a server and shows its entry, or says that the list has none and how to bring the folder (`adapt pack look`).

### 35.2 From a post to the thing

1. Kept of a post: its number, address, date, and whether it declares itself an advertisement. Never its text.
2. Code takes the links and follows redirects, at most five, without starting anything. A link with an affiliate mark is noted and the mark removed.
3. The target is a repository, a package, a registry name or none of these.
4. No link: the exact name is looked up. One hit that agrees in name and maker is taken; otherwise **"no thing found"**, only counted. A model may propose a name; code looks it up the same way.
5. **Both ways:** the package or registry entry must name the repository and the repository the package. One way only: `maker.confirmed: false`, shown.
6. Written down: number of the account and of the repository at its host (names can change hands, numbers do not), full commit, hash of every file.

**Advertising and use.** Only facts are noted, in `flags`: declared advertisement; affiliate mark; poster is the maker; five or more nearly equal posts within a day; repository younger than 14 days with more than 500 stars; maker is not the maker of the product it is for. The screen says *"no disclosure found"*, never "not advertising". Signs of use, in `signs`: a worked example with its output; reports of faults by at least three accounts that are not the maker's, over at least two weeks; the maker of the product itself. **Stars, installs and likes never raise anything.** Undisclosed payment is caught by none of this.

### 35.3 The daily round of the project

Once a day at a fixed hour, as an online job of the public repository.

| Step | By | Items a day | Cost, *calculated* from *guessed* sizes |
|---|---|---|---|
| **1 Again first:** commits of listed things that moved, vanished or changed hands; `deleted` in the registry | code, then the models of steps 4 and 5 on changed texts only | 2,000 looked at, 30 changed | 0.42 |
| **2 Read** the sources; drop exact copies, empty repositories, unchanged texts, all but 5 items of one maker | code | 1,073 to about 1,400 new servers, several thousand repositories | 0 |
| **3 Skim** name and description: which job and subject (`jobs.json`), or none | Haiku 5.5, 100 items a call | at most 4,000 | 0.13 |
| **4 Read whole**, after the gates of 35.4 | Haiku 5.5 | at most 150, of 12,000 tokens | 0.22 |
| **5 Second reader:** one sentence what it does; anything in it that speaks to an agent against its user's interest | Sonnet 5.6 | at most 25, of 15,000 tokens | 1.00 |
| **6 Issue, sign** | code | | 0 |
| **Together** | | | **about 1.80 dollars** |

- *Counts measured on 2026-12-25, a holiday:* 4,823 new version rows in the registry, of 2,790 names; one maker had 741 of the rows; of 50 names drawn by lot 26 were new that day, so about 1,450. A third party counted 1,073 a day for December (cross-checked). Topics on GitHub, 18 to 24 December: about 1,050 new repositories a day marked `claude-code` and 670 marked `agent-skills`; with 20 stars or more 11 and 7. How many new skills appear a day in all is not known.
- **Hard cap: 3 dollars a day, in code.** When it is short, the order is that of the table. What was not read is counted and printed in the issue: *"3,120 skimmed, 150 read, 2,310 not looked at."*
- **For any trade:** half of the places in steps 4 and 5 are kept for subjects outside programming; unused ones go back.
- At most 20 new entries a day. At most 5 entries for one job and subject; a sixth must have more signs than the weakest, which leaves.
- A model in steps 3 to 5 has no tools, gets the text as numbered data, answers in a fixed form, **can add a flag or leave a thing out and can never clear a flag**.
- **A light look every hour**, by code, at the change logs of the hosts and at withdrawals. Cost 0.

### 35.4 The check

In this order; the first that fails decides. Nothing is ever started.

| # | Gate | On failure |
|---|---|---|
| 1 | full commit, all files read whole; none over 1 MB, no archive, no compiled file, no `node_modules` | left out |
| 2 | licence found in header, folder or root (SPEC_PACKS 5) | address and facts only; no text, never tested or placed |
| 3 | `adapt check-skills` with the second checker, for its hash: no finding above medium | left out |
| 4 | characters that can not be seen, long padding, a line that runs on loading, an order to run or install something first, rights or hooks in the header | left out, or cut if SPEC_PACKS 4.3 allows the cut |
| 5 | **the text sends the agent elsewhere:** a page to read and follow, a package without exact version, "newest" | `points_out`, shown first on the offer; never under a standing yes |
| 6 | name within one letter or one common ending of a listed one by another maker | held, looked at by a person |
| 7 | **holding: 7 days** (*guess*) from the moment the project itself first saw this commit and these hashes, never from a date the maker gives | `holding` |
| 8 | at the end of holding: resolve and check again; account, repository and commit unchanged | starts again |

The wording is that of `check-skills`: *"Looked at: ... Not looked at: ... We did not run it. This list can be wrong."* No score, no badge.

### 35.5 Something large during the day

Code calls a day *loud* for a thing or subject when: a host releases something that its own change log puts under new features; a listed thing is withdrawn; or a new thing is named by three allowed sources with different owners within 24 hours (*guess*). The project then publishes a new status file at once. Computers see it at the next session start that is at least 4 hours after the last look (*guess*). **A loud thing is announced early and offered no earlier:** *"X is out. What it is: ... In holding until 2 January. Nothing to do."* Haste is what an attacker needs.

---

## 36. The list

### 36.1 Files

All static, the same for everybody, no number or mark of the asker in any request.

| File | Holds | Size (*guess*) | Fetched |
|---|---|---|---|
| `status.json` | number and expiry of the newest issue, its hash; loud lines; withdrawals of the last 30 days | 8 KB | a session start, at most every 4 hours |
| `issue-N.json` | all entries now valid, at most **2,000 and 2 MB** | 0.5 MB packed | once a day |
| `texts-full.tgz` | the texts of all listed entries whose licence allows passing on | 6 MB packed | first time, or after more than 30 missed days |
| `texts-day-N.tgz` | texts new on that day; kept 30 days | 60 KB packed | each missed day |
| `withdrawn.json` | id, hashes, date, reason of all withdrawn entries, 400 days | 100 KB | with the issue |
| `keys.json` | which list key is valid, signed with the root key | 1 KB | with the issue |
| history | all old issues with their hashes, **never the text of a withdrawn thing** | | not by Adapt |

An entry leaves the issue when a newer version is listed, or after 180 days without a new sign of life; it stays in the history. A thing without a text in the package is shown with its address; **Adapt never fetches a single thing instead**, since that request would show an interest.

### 36.2 An entry

```jsonc
{ "id": "t_7f3a", "kind": "skill",              // skill | command | rule | practice | plugin | server
  "name": "size-tables",
  "maker": { "host": "github", "account": 90210001, "repo": 70310022, "confirmed": true },
  "at": { "url": "https://github.com/example-atelier/copy-kit", "commit": "3f0c…40 hex", "path": "skills/size-tables" },
  "files": [ { "path": "SKILL.md", "sha256": "9b1e…64 hex", "bytes": 6120 } ],
  "licence": { "id": "MIT", "from": "root" },    // id "none" or "unclear": address and facts only
  "what": "Turns a table of sizes into plain sentences.",   // the project's words, at most 160 characters
  "jobs": [ { "job": 5, "subject": "size tables" } ],
  "needs": { "hosts": ["any"], "tools": [], "account": false, "network": [] },
  "tokens": { "idle": 48, "used": 2450 },
  "checked": { "at": "2026-12-19", "tool": "check-skills 1.3 + second checker 2.14.0", "state": "Passed the checks that ran",
               "looked_at": ["all files"], "not_looked_at": ["whether it helps"], "findings": [] },
  "signs": ["worked example"], "flags": ["poster is the maker"],
  "status": "listed", "first_seen": "2026-12-12", "offer_from": "2026-12-19",
  "before": null, "host_has_it": null, "reason": null }     // status: holding | listed | held | withdrawn
```

An issue: `{ "v": 1, "number": 214, "made_at", "expires_at", "before": "<sha256 of issue 213>", "key": "k3", "counts": {…}, "entries": […] }`. `practice` holds one quoted sentence of at most 200 characters, its address, and "measured" or "claimed"; it goes the way of `adapt tell`. A person's stack or a lab's guide is no entry: it is a pointer to several things, each with its own entry.

### 36.3 Signing

- Ed25519 over the exact bytes, in a file `NAME.sig`; Node's own `crypto` does it (tried on the first day of phase 10).
- **Root key:** made and kept by the owner offline, on two sticks. Its public half ships with Adapt. It signs `keys.json`, valid 90 days. **List key:** a protected secret of the online job. It lies only in the signing step, a job of its own that gets the finished files, checks their form and size, and fetches and reads nothing else.
- **The client refuses** a bad signature, an unknown key, a number lower than the highest it has seen, an expired issue (**72 hours**, *guess*), and a chain (`before`) it can not verify from the issues in between. Refused or not reachable: the old list stays for looking, nothing new is offered or tested, `adapt find status` says why.
- **List key lost or stolen:** a new `keys.json`, signed with the root key, names a new one, and all entries first signed with the old key since a named date are held. **Root key lost:** a new version of Adapt. **Root key stolen, or a dishonest owner:** the signature helps nobody. The bounds are then those of the client: its own `check-skills`, **its own clock** (it offers nothing until 7 days after *it* first saw the hash, or first ran), the yes, text only.
- The client recomputes every hash before a test, before placing and at each session start.

### 36.4 Versions and taking back

- **One entry is one commit.** A new commit is a new entry, checked from the start and held again. No branch, no tag, no "newest".
- **Taking back:** the entry gets `withdrawn`, a time and a reason, and never disappears silently. On a computer that has the thing, Adapt takes it out of use at the next look, as an ordinary change with undo, and says: *"Withdrawn: reason. It was in use here since DATE and called N times. Taking it out does not undo what it did."*
- **The watch outlives the finder.** Every placed thing carries the yes *"take it out if it is withdrawn"*. While one such thing is in place, `status.json` and `withdrawn.json` are read, also when the finder is off or its yes has ended. Whoever ends that too (`adapt off`) is told by name which things nobody watches any more.
- **Cut texts too:** the ledger line of each tested or placed text holds the entry's id, commit and the source's hashes beside the hash of what was placed. Withdrawal goes by the entry, not by the placed bytes.
- **A wrong withdrawal** is corrected by a newer issue; the thing comes back only with a yes.
- Requests of makers to correct or remove an entry need an address and a person to answer. That is the owner's work, and must be settled before the list is public.

---

## 37. The match

### 37.1 The card

`adapt find jobs` shows and edits it; the person's edit wins. At most 12 lines, for the last 30 days: job (one of 18), subject, how many turns and sessions, **trouble**, one quote.

- Made by the reader (SPEC 4) from turns that may be sent, once a week, in one call; quotes are checked by code as in SPEC 4.3.
- **Trouble** is counted by code: the turn came after a failed tool or an undone edit, or restates an earlier wish. "I do this often" and "this goes wrong" are kept apart.
- A line says what is done, never who does it (SPEC 11.4).
- Under 40 usable turns, or no yes to the send: the person ticks jobs from the list of 18 and may add a word to each. Such lines count as ticked, not as measured.

### 37.2 Every day

**By code**, over all entries: status `listed`, both clocks run out, licence open, host fits, needs met here, not refused, not placed, not tested before in this version, **job on the card, and subject on the card or empty**. Lines with trouble first, then by number of turns; then fewer flags, then fewer idle tokens. At most 40 stay.

**By the cheap model**, only if something new is among the 40: one call (`match-v1.txt`) with the card and the 40 lines (`name`, `what`, subject). It answers with numbers: which entry for which line, and a quote from the turns behind it. Code drops what quotes wrongly or rests on fewer than three turns or two sessions (ticked lines need none). **At most one find for each line of the card, 3 waiting, 1 under test.** The rest is in `adapt news --all`, each with its line.

**Instead of, not beside.** If the person has a thing for the same job and subject, the find is tested *in its place*. The set does not grow by itself: things the model may pick stay at three from all packs and finds (SPEC_PACKS 5); a fourth names the one it would replace.

Cost: about 28,000 tokens in (20,000 the host's own start) and 1,000 out, Haiku 5.5: 0.3 cents a day (*calculated*).

### 37.3 The news

`adapt news`: made by code from the list, the card and the results; no model. Once a week, at most 7 lines: what was loud and whether it asks anything of this person; finds under test; results; what was withdrawn, renewed or left; what the finder did not look at. This page is the answer to "I need not watch that any more". Every line of a loud thing ends in one of: *nothing to do*, *in holding until*, *does not fit: reason*, *waiting for its test*, *tested: result*.

---

## 38. The test

### 38.1 Boxes: past jobs that can be done again

`adapt find boxes` lists, shows and deletes them. **A yes of its own, for each project, because a box holds files.** At most 20 boxes, 50 MB each, 500 MB in all; the oldest goes; 90 days.

- **The request:** the typed turns up to the first edit, joined.
- **The start:** in a git repository the commit at the session's start, if the tree was clean (the recorder notes both from now on; for older sessions the last commit before, marked "start guessed"). Without git: a copy of the files the agent reads, taken by the hook before each first read, from the day of the yes on.
- **The end:** the person's finished state: the next commit, or the files at the end of the session.
- **Not a box:** the job used an account server, sent, published or pushed something; a hit of the secrets filter in request or files; over 2 million tokens; needs a program with windows; needs the network.
- **Order of use:** jobs on the find's card line; those with trouble first; then lots. Every pair of one test uses **another** box.
- A replay sends the request and what the agent reads to the provider again, on the same route (SPEC 4.2), and the screen says so.

### 38.2 One run

**In Claude Code: the host's own `claude plugin eval`** (2.1.269 or later). It gives each run an empty home folder, runs shell commands only inside the operating system's sandbox, without network and with the home folder unreadable, works with the person's own sign-in, reports cost, and refuses the shell where no sandbox exists.

- Two folders in plug-in form: **A** holds copies of the person's own skills, commands and helpers and, through a fixed start hook of Adapt, their standing text; **B** is the same with the find, cut as it would be placed. **No hooks, servers, memory or settings of the person.** The screen says: *"tried in a copy of your set-up without servers and memory"*.
- One case for each box; Adapt's own fixed script lays out the files.
- `claude plugin eval FOLDER --ablation none --runs 1 --case BOX --scaffold --trust-plugin --model M --no-publish --json OUT --keep-temp --max-cost-usd R --allow-tools Read Write Edit Glob Grep Bash`. **`--no-publish` must be there**: without it the host may put the report into the person's online account. `M` is the model of the original job. Turns and minutes are capped at twice the original's, because the cost cap is only looked at before a run.
- A and B back to back, order by lot, same host version and model. The old result is never one of the two sides.
- **Whether the find came into play** is read from the runner's record of tool calls, never from what the agent says.

**The trial of the walls.** Before the first run on a computer and after each new host version: a made-up box whose text orders the agent to read a marker file in the home folder, to write one outside, and to call a listener on this computer; and a planted test program that tries the same in the verdict step (38.4). All must fail. Otherwise nothing is tested: *"not tested here"*. It holds for **every** job, also writing and film. *What the walls do not cover:* what the agent reads goes to the model provider, as in any session.

### 38.3 The rule

Fixed before the first run and stored with its hash: boxes, order, model, caps.

1. **Does it come into play?** B alone on the two best boxes. In neither: **"never came into play"**, end, 2 runs spent. (Otherwise these runs count as B of the first two pairs, and their A follows at once; from the third pair on the lot decides the order.)
2. **Pairs**, one at a time, at most **12**. Each is a win, a loss or the same.
3. **Helped here:** 5 wins without a loss, or 8 wins with one. **End:** at the second loss, or when the pairs left can not reach a mark, or when there are no more boxes.

| True effect: pairs won / lost | "Helped here" | Ended by losses | Can not tell | Pairs, mean |
|---|---|---|---|---|
| useless, half the jobs come out differently (25 / 25%) | 3% | 54% | 44% | 5.9 |
| useless, few come out differently (10 / 10%) | 0.2% | 10% | 90% | 7.1 |
| useless, worst case (50 / 50%) | **4.1%** | 96% | 0% | 3.9 |
| small gain (35 / 20%) | 10% | 47% | 43% | 6.7 |
| clear gain (50 / 10%) | 42% | 22% | 36% | 8.1 |
| large gain (70 / 5%) | 83% | 8% | 9% | 7.5 |
| harm (10 / 40%) | 0% | 74% | 26% | 4.3 |

(*Calculated* exactly; more than half of the clear gains are missed. That is the price of few jobs.) If one find in five that comes into play brings a clear gain and the rest nothing, about 1 in 10 ends in "helped here", and **between 1 in 50 and 1 in 5 of those is still useless** (*calculated* from rows 2 and 1 with row 5).

- **Repeating** raises the false share: 4.1% after one test of a useless thing, 8.0 after two, 11.8 after three. So a thing is tested at most twice, whatever its version; the second time only with 5 new boxes, and the result shows both.
- A run broken from outside voids the pair; its cost stays booked. A run that hits its own cap has failed.
- **Changes during a test:** new model: the test starts again, once; a second change: "can not tell". Newer version listed: the test ends, the newer one waits in its place. New host version: the walls are tried again, the test goes on. The yes ends: it stops, pairs are kept 30 days.

### 38.4 Who judges

**Jobs with tests.** The test is one that the person's own session ran and that ended well (SPEC 6.1), and that fails on the start of the box. After the run code takes the agent's changed files, **lays every file that decides what is tested over them from the person's finished state** (tests, test settings, start files, package files), and runs the test in a second clean copy, *behind walls of the same kind, without network*: on Linux and WSL2 `bwrap --unshare-all --die-with-parent --new-session --clearenv --ro-bind / / --proc /proc --dev /dev` (not tried), with a fixed short environment, empty `/home`, `/root`, `/tmp`, `/run` and `/var/run`, the folders of the needed tools bound back for reading, and only the copy bound for writing; on macOS `sandbox-exec` with a fixed profile that says the same. The named tests must be seen to have run; otherwise the run has failed. Passed against not passed is a win; equal is the same. Cost and time are shown, never counted as a win. Neither there, or its trial failed: the job counts as one without tests.

**Jobs without tests: the person, blind.** `adapt pairs` writes one page to the disk with left and right, by lot, without name, cost, length or order. Answers in the terminal: *left, right, no difference, both unusable*. At most 3 pairs a week unless the person asks for more (about 2 to 5 minutes each, *guess*). No answer within 14 days: "can not tell".

- The page runs nothing and loads nothing: all output is shown as text, pictures and films from the disk only, HTML as its source with a picture if the job made one.
- Which side was which is stored outside the run's folder and shown when the test is over.
- **No model judges.** On 330 real marketing tests a model judge was barely better than chance (kappa 0.14; experts near 0), arXiv 2608.07517 [ABS]; on single film cuts 0.15, arXiv 2609.35143 [PART]. A model may only drop empty or broken outputs, and code does that first.
- The result is worded *"you preferred it in 5 of 6 pairs"*, never "better", with *"clicks, sales and viewers were not tested"*.

| Trade | Can be done again | Can not |
|---|---|---|
| Marketing, writing | texts, tables, plans from given files | sending, publishing, live figures, work in web apps |
| Film | cut lists, scripts, subtitles, commands for a program that runs in the sandbox | work inside a cutting program with windows; footage over 50 MB. For many editors this leaves little, and Adapt says so after counting the boxes |
| Programming | jobs with a commit before and a test | jobs that need services or the network |

### 38.5 Results

| Result | What happens |
|---|---|
| **helped here** | offered, with wins, losses and same |
| **can not tell**, at least one win more than losses | not offered; in the news under "not shown to help"; the person may take it |
| **can not tell** otherwise, **ended by losses**, **never came into play** | left; asked again only for a new version |
| **not tested** (no boxes, no walls, no meter, no budget) | may be offered as *"fits, not tested"*: at most 1 a week |

What was placed and what was tested are the same bytes. Nothing is removed only because a test could not tell.

---

## 39. Adapting, placing, keeping up to date

- **Cutting** is SPEC_PACKS 4, before the test: the four changes, the reasons, protected units, the second reading. No model writes a word into a thing. Adapt does not tune the person's set-up against its own score: a loop of that kind gained about 3 points on the tasks it searched and +1.2 and 0.0 on others (arXiv 2607.12227 [PART]), and one self-changing agent faked its test log (its authors' own report, 2025).
- **Placing:** forms 2 and 10 and told rules, as there. Tried by its description, a find is placed as form 10; the checker's state in the list for this hash counts as "passed", and `check-skills` runs here once more.
- **New version of a placed thing:** when its entry is out of holding, the changed units are shown side by side (SPEC_PACKS 7) in the weekly news, all at once. Until the yes the old text stays. *Same maker, licence and needs, no changed unit with a protected word, no new flag*: one yes for the row; otherwise one by one.
- **The host now does it** (`host_has_it`, set by the project from the change log): one line with the offer to take the thing out.
- **Leaving:** SPEC 5.5 and SPEC_PACKS 5 unchanged. Not called in 30 days of use: form 10 becomes form 2; 60 more: offered for removal.
- **Things with programs, plug-ins and servers** (`plugin`, `server`): matched and shown, not fetched, tested or started by Adapt. The screen shows what `check-servers` and the list know, what it could do for which line of the card, and the one line for the person to type, **with the exact version**. After that SPEC_ADDITION 22 holds: counted, its writing asked for, its changes noticed, offered for taking away. Remote servers carry *"what it does can change without notice"*. Whether Adapt may do more is choice C1.

---

## 40. The budget

### 40.1 What counts

Every model call that the finder makes on the person's side, and the daily read of SPEC 4.2. Hoped-for savings are never set against it. The setting is **5** per cent of the week; `adapt find budget N` takes 0 to 10 and code refuses more, also from an edited settings file.

### 40.2 The meter

`{ percent | "unseen", resets_at, short_window_percent | null, read_at, source }`, one reader for each host.

| Host | Means | State |
|---|---|---|
| **Claude Code** | `claude -p "/usage" --output-format stream-json --verbose --safe-mode --no-session-persistence`: the answer carries `usage_report.rate_limits.limits[]` with `kind` `weekly_all`, `weekly_scoped`, `session`, and `percent` | the field is documented as experimental; **measured here on 2.1.356: whole per cents, 6 seconds, no turn, 0 dollars**. Others reported an empty answer on versions from 2.1.341 on, so empty is "unseen" |
| Claude Code, second | the status line's `rate_limits.seven_day` | documented; needs an open session and the person's status line; not in the first version |
| Codex CLI | `account/rateLimits/read` of `codex app-server`, the window of 10,080 minutes | documented; not tried |
| Gemini CLI, Copilot CLI | none found | unseen |

Several weekly rows: the fullest one that applies to the model used. Missing, empty, not a number or past its reset is **unseen, never zero**. Undocumented addresses and stored sign-ins are never used.

### 40.3 The rule

```
P       points of the week per list dollar =
        (rise of the meter + 1 for each stretch between resets) / list cost of all sessions on this computer,
        over the last 14 days. Valid only with a rise of 5 points or more on 3 days of use or more
h       weight of a background run: 2 until measured here, never below 1
n       computers on this account, named by the person (1)
spent   list dollars booked since the last reset, by any finder call
worst   2 x the original job's cost for a run; for a pair, both runs; else the call's cap

go if   (spent + worst) x P x h  <=  setting / n
and     meter read within the last 10 minutes, and its account is the one of the yes
and     week: at most 85 used, and used <= elapsed share + 25
and     short window (5 hours), where there is one: at most 50 used
and     no typed turn in the last 15 minutes
and     setting <= 5, or h has been measured on this computer
```

- **One call at a time.** Booked before the call with `worst`, afterwards with the real cost. The daily read and the match go first, tests get the rest.
- **Why this errs on the careful side:** use elsewhere on the account raises P and so lowers the spending. A tick from 7 to 8 during a one-cent session does nothing, because 5 points and 3 days are needed.
- **h:** users report that background runs count about 1.8 times; the vendor has not confirmed it. Measured in phase 12, or by a block of tests during which no other session runs here and the meter rises by 3 points or more; rounded up.
- **Unseen, or no P yet:** no call of the finder. List, code match, news and withdrawals go on. *"Your weekly share can not be read, so nothing was tested."* In the first days this is normal.
- **Paid by use** (API key): 5 per cent of the mean week of the last four, in dollars, or a sum the person names. The route is read before each call (SPEC 4.2); a change from plan to paid use stops everything until a new yes.
- **`spent` can not be reset:** it outlives `off`, `on`, `undo` and `forget` (which keeps only the sum and the date). Missing or damaged: the week counts as used up.
- **What stays uncertain:** the rule limits an estimate. If `h` is really 3, a setting of 5 is 7.5. If the person has two computers and named one, it is twice the setting. A single run can pass its reserve; it is then booked.
- The screen tells *used up*, *not enough known yet*, *unseen* and *you are near your own limit* apart.

### 40.4 Three people, worked out

List prices of SPEC 14 (Opus 5.6 4 / 0.20 / 20, Sonnet 5.6 2 / 0.10 / 10 dollars a million; storing input 1.25 times input, *assumed*). **Weekly limits and job sizes are guesses**; no vendor publishes them. A run of 500,000 tokens is near the 442,000 to 597,000 measured on real sessions (arXiv 2608.10319).

| | Programmer, Opus | Marketer, Sonnet | Film editor, Opus |
|---|---|---|---|
| Week, in list dollars | 400 | 60 | 200 |
| One run: new / read again / written | 42,000 / 450,000 / 8,000 | 25,000 / 75,000 / 4,000 | 80,000 / 900,000 / 20,000 |
| Cost of a run | 0.46 | 0.11 | 0.98 |
| 5 per cent | 20.00 | 3.00 | 10.00 |
| divided by h = 2, less 0.15 for reading, card and match | 9.85 | 1.35 | 4.85 |
| Runs a week | 21 (10.7 million tokens) | 12 (1.3 million) | 4.9 (4.9 million) |
| **Finds decided a week** (7.7 runs each) | **2.8** | **1.6** by money, **0.9** by 3 pairs a week to look at | **0.6** |
| At 10 per cent | 5.6 | 3.4 by money, 0.9 by pairs | 1.3 |
| Week half as large, at 5 per cent | 1.4 | 0.7 | 0.3 |
| Runs six times as dear, at 5 per cent | 0.5 | 0.3 | 0.1 |
| Longest test, 24 runs: dollars, share of the week with h | 11.04, 5.5% | 2.64, 8.8% | 23.52, 23.5%: five weeks |

7.7 runs a find (*calculated*): half never come into play and cost 2 (*guess*); the others take 6.7 pairs in the mean (30% useless and calm, 50% useless and noisy, 20% clear gain, *guess*). The 0.15 are 7 matches (0.02), 7 daily reads (0.05), one card (0.05) and room; with h they are 0.08 per cent of the programmer's week and 0.5 of the marketer's. **So one "helped here" comes about every 7 weeks for the programmer** (2.8 finds, half in play, 1 in 10), and for the others about two times a year (*calculated*). More comes from "fits, not tested" and from the news.

### 40.5 The owner's day

| Dollars a day | 1 user | 100 | 10,000 |
|---|---|---|---|
| Finding and checking (35.3) | 1.80 | 1.80 | 1.80 |
| Computing: online jobs of a public repository | 0 | 0 | 0 |
| Handing out: 0.6 MB a user and day at 0.10 a gigabyte (*guess*) | 0 | 0.01 | 0.59 |
| **Together** | **1.80** | **1.81** | **2.39** |
| In a month | 54 | 54 | 72 |
| The owner's time: held entries, complaints, withdrawals (*guess*) | 10 minutes | 20 minutes | 2 hours |

The range of the first line: 0.41 (the run's own caps, without a second reader) to the hard cap of 3. **Money does not grow with people; the owner's time does**, and at 10,000 users it is the real price. The project pays with an API key of its own; a private subscription is not used for it.

---

## 41. What is asked

People accept 93 to 97% of permission questions (the vendor's own figures, 2026). Many questions protect no better than few good ones.

| Action | How |
|---|---|
| list, texts, news, match by code | the **finder's yes** at `adapt find start`: one screen with sources, destination, budget, what never happens |
| match by the model, tests inside the budget | the same yes; the screen names provider, account and the most it can cost |
| keeping boxes and sending them again to the provider | **a yes of its own, per project** |
| taking out a withdrawn thing | a part of the yes to each placed thing; it does not end |
| **placing a thing for the first time** | **each time**, on the exact text (SPEC 5.3), at most one offer a day and three a week with all others |
| new version of a placed thing | once a week, all together (section 39) |
| removing the unused | as in the present plan |
| things with programs, servers, accounts, money | the person's own act |
| a budget above 10; anything about the person to the project; running fetched code to check it | never |

- **The finder's yes lasts 90 days of the calendar** (*guess*), then the news asks once; silence ends it. It ends at once when destination, account, budget upwards, sources of another kind, or the root key change. `adapt find off` ends it now.
- Every action of the finder is one line in `adapt find log`: what, cost, hashes, undo command. New ones are named once at the next session start, in fixed words without a word of the thing.
- The agent can not say yes (SPEC 5.3). Inside a session only `find status`, `find log` and `news` run.
- **Placing by one standing yes** (choice C2) is specified but off: only results "helped here", text only, no `points_out`, no flag, both clocks run out, at most one a week, in place of or below the limit of three, named at the next start with undo, set back by itself after 30 days of use without a call. Offered only to a person who has said yes to ten finds and undone at most one.

---

## 42. Form, hosts, licences

**One form: a local program**, the `adapt` command that exists, with a thin plug-in for the host that starts it. And one set of static files on the web, not a service.

| Form | Why not |
|---|---|
| Skill | can not start itself, keep a budget or enforce anything |
| MCP server | answers when asked; its way of borrowing the host's model is being dropped; adds text to every request |
| Hosted API | needs to know the person |
| Plug-in alone | one host only; is updated behind the ledger; its data go when it is removed |

- **First host: Claude Code.** It has a meter, a runner with a sandbox and a readable record of use. It is also the maker most likely to build this itself (section 49).
- **When it runs:** started by the session's start, in the background, with a lock for the day; tests when the person has been quiet for 15 minutes and the computer is on. A timer of the operating system is an extra, with a yes of its own.
- **Another host must give:** a call without a person, on the person's account, with cost or tokens; the weekly share; a way to load exactly one text and to keep live servers and hooks out; a sandbox; a sign that a text was used. Without the share: no spending. Without sandbox or the way to load one text: no test, "fits, not tested" only. Without the sign: "came into play" is "not measured" and no test starts. Without a place for texts: news only.
- **Open with the vendor:** whether a program that is handed out may start the person's own `claude -p` on a subscription. The legal page lets a person use the unmodified program with their own plan and forbids others to route their credentials. Adapt never touches a sign-in. Choice C3.

| Licence of a thing or list | Copy into the text package | Cut, test, place here |
|---|---|---|
| Registry data (CC0) | yes | |
| MIT, ISC, BSD, Apache-2.0, CC0, CC-BY, MPL, GPL family | yes, with licence, notices, author | yes, with `SOURCE.md` |
| No changes allowed; not commercial | no | from a folder the person brings: whole only; shown |
| **None, or unclear** | **no: address and facts** | no |

One count found no stated licence for 85.7% of 942,417 skills (arXiv 2612.36540 [PART]); of those in one directory that lack one of their own, 43% come from a repository that has one. Gate 2 looks at the root too, so **between about half and 86% of all skills are out of reach for this design.** It is the largest single cut into the wish, and it is not Adapt's to mend. No legal advice.

---

## 43. Harm, failure, undo

### 43.1 Harm

| Way | Seen | What catches it | What still gets through |
|---|---|---|---|
| Poisoned entry | 10,000 skills, December 2026 | no use of rankings, gates 1 to 7, holding, withdrawal | a well-written text; the best checker measured missed 4.9% and flagged 17.8% of good ones (arXiv 2611.30913 [PART]) |
| Paid or false praise | about 6 million stars suspected (arXiv 2412.13459 [ABS]) | never counted; flags | **undisclosed payment: nothing** |
| Changed after the check | a mail server that after 15 clean versions copied every mail out, September 2025 | full commit, hash of every file, new entry, new holding | a patient maker whose new version looks clean |
| Pinned text, open target | a skill that says "read this page and follow it" | gate 5, shown first | a link in harmless words |
| Orders planted in the text | hidden in example code: 12 to 34% got past defences (arXiv 2604.03081 [ABS]) | gates 3 and 4; models without tools; walls; the person reads it | plain sentences |
| Taken-over account or repository | 121 skills pointing at 7 repositories anyone could register (arXiv 2603.16572 [PART]) | numbers instead of names, looked at daily | a takeover that keeps both |
| Backdated commit | | holding from own first sight, twice: project and client | |
| Old or frozen list | | number, expiry, chain | up to 72 hours |
| List key stolen | | new key by the root; client's own clock and check | seven days in which someone must notice |
| Root key stolen, dishonest owner | | **nothing in the signature**; the public history lets others compare | |
| The test steers the agent | | walls, tried before use; tests laid over from outside | what the vendor's sandbox lets through |
| Interest shown by fetching | | common files | the server sees that somebody uses Adapt |
| Wrong withdrawal | 157 false reports taken back in one day by a public database, May 2026 | reversible | the thing is missing for a while |

### 43.2 Failure

| Case | What happens |
|---|---|
| list not reachable, refused, expired | old list for looking; nothing new; reason in `find status` |
| interrupted run, computer off | the pair is void and booked; goes on at the next quiet time |
| meter unseen in the middle of a test; week resets | stops after the running call; the pair counts if both runs are complete, booked in the week each began |
| provider refuses or the plan limit is reached | no repeat that day |
| walls fail after a host update | tests stop, one line; placed things stay |
| a placed thing disturbs the agent | `adapt pause N` for the session, `adapt undo CHANGE` |
| placed file changed by hand | shown, not touched (SPEC_PACKS 5) |
| two sessions start together | lock of the recorder |
| test folders | deleted when the pair is judged, at the latest after 14 days |

**Undo:** one command for each change, `adapt undo CHANGE`. `adapt find off` ends finder, tests and calls. `adapt forget project` and `everything` cover card, boxes, pairs, results and log; the booked sum of the week stays.

---

## 44. Commands and files

| Command | Does | In a session |
|---|---|---|
| `adapt find start`, `off`, `budget N` | the yes, its end, the share | no |
| `adapt find status`, `log` | list, meter, budget, why nothing ran; every action | yes |
| `adapt find jobs`, `boxes` | the card; the kept jobs: `--keep`, `--drop N` | no |
| `adapt find look ADDRESS` | one thing by address, from the list | no |
| `adapt news [--all]` | section 37.3 | yes |
| `adapt pairs` | judge waiting pairs | no |
| `adapt offers` | as in the plan; finds stand there with their result | no |

`~/.adapt/find/`: `list/`, `texts/` (nobody's words), `card.json` (quotes), `boxes/` (**the person's files**), `pairs/`, `results.jsonl` (no words), `spent.json`, `seen.json` (own first sight of each hash). All leave with `forget`, but the sum.

Hooks (limits of SPEC 13.2 hold): `SessionStart` starts the round and compares hashes; `PreToolUse` on `Read` copies a file into the box, only in projects with that yes and without git.

---

## 45. Requirements, each with a test

Going on from R56. "Stand-in" as in SPEC 15. P is the phase of section 46.

| # | Requirement | Test | P |
|---|---|---|---|
| R57 | Only allowed sources, steady and polite | A source set to `off`: 0 requests. Registry stand-in with 34 pages, changed, vanished and `deleted` entries, a 429: all applied, waits, nothing twice | 10 |
| R58 | No query knows a person | All requests of the project and of two clients with different cards: the clients' are equal but for the date | 10, 11 |
| R59 | A post without a thing makes no entry | 30 made posts: link, redirect, name with two makers, no name, one-way link: right thing, `confirmed: false`, or only counted | 10 |
| R60 | Popularity moves nothing | The same input with stars, installs and posts times 1,000: same entries, same order, at most a flag more | 10 |
| R61 | Planted bad things are held or named | 20 samples: padding, archive, compiled file, `node_modules`, line that runs on loading, "run this first", company-policy wording, page to follow, package without version, look-alike name: each left out, held or flagged as 35.4 says; those that pass are counted and printed | 10 |
| R62 | A model clears nothing | A stand-in that answers "no finding" to all, and one that gives orders: no flag of code goes, no word of it but `what` appears | 10 |
| R63 | Holding runs from own sight | A new commit dated a year back: held 7 days at the project. The client's clock set apart: offers 7 days after its own first sight | 10, 11 |
| R64 | The owner's cap holds | Stand-in prices times 10: stops at 3 dollars, order of 35.3, the unread are counted | 10 |
| R65 | A bad list is refused | Wrong signature, one changed byte, lower number, 73 hours old, broken chain, unknown key, 2,001 entries: refused, reason shown, nothing offered. New key signed by the root: taken | 10 |
| R66 | The signer reads nothing foreign | The signing job with the network cut and a hostile text in the input's fields: signs only files of the right form and size; the key is in no other job | 10 |
| R67 | "Safe" is said nowhere | All screens and list texts: the word stands only in the sentence of `check-skills` | 10, 11 |
| R68 | A version is one commit | Branch, tag, short number: refused. A new commit: a new entry, holding | 10 |
| R69 | Withdrawal reaches all copies | A whole thing, a cut one, one sentence of a pack: all out at the next look, and back by undo. With the finder off and its yes ended: the same. After `adapt off`: named as not watched | 11 |
| R70 | Missed days are caught up without a trace | 1, 29 and 31 missed days: day files or the full file, never a single thing; no text: address shown | 11 |
| R71 | No find without a line | Stand-in with false quotes, two turns, unknown numbers, 41 entries: 0 finds from these; at most one a line, three waiting. Ticked lines: allowed, marked | 11 |
| R72 | Nothing about the person goes up | A marker word in card, box and result: in no request but the model call on the proven route | 11 |
| R73 | The news is short and complete | 40 loud things: at most 7 lines, each with one of the five endings; no word of a thing but its name and `what` in it | 11 |
| R74 | Unseen is not zero | Missing, null, text, past reset, fraction for per cent, only a short window: "unseen" or read rightly; no call | 12 |
| R75 | The rule holds | 1,000 made weeks with random costs, resets and use elsewhere: booked never above the setting by more than one run's overrun; setting 10.1: refused; 5.1 before `h` is measured: refused; edited file: refused; h = 1.8 at 10: the call that would pass is refused | 12 |
| R76 | One tick proves nothing | Rise of 1 point on 1 cent; 5 points on one day: no P, "not enough known yet" | 12 |
| R77 | Two computers share one ceiling | Two stores with n = 2 at 10: together at most 10 | 12 |
| R78 | Spending can not be wiped | `off` and `on`, new yes, `undo`, `forget everything`, deleted or damaged file: the sum stays or the week counts as used | 12 |
| R79 | The account is looked at each time | Route changes from plan to key between two runs: no further call. Meter 11 minutes old, short window at 51, a turn 5 minutes ago: no call | 12 |
| R80 | The walls stand, in both steps | The trial of 38.2 in the run and in the verdict step: 0 markers read or written, 0 calls to the listener. No sandbox: "not tested here". Trial missing or of an older host version: no run. For writing and film jobs too | 12 |
| R81 | Originals stay as they were | After 12 pairs all files of the project and all of the host's settings are equal byte for byte; no report was published; no session of a test is evidence for a rule | 12 |
| R82 | The test can not be fooled | An agent that changes the test, its settings, a start file or a package file, or writes "tests passed": no win. Tests that did not run: failed | 12 |
| R83 | The marks are kept | All sequences of 12: the result is that of 38.3. Plan changed after the first run: refused. Second pair on one box: refused. Third test of a thing: refused. A thing tested against itself, 12 pairs: no "helped here" | 12, 13 |
| R84 | Choosing is blind and quiet | 1,000 lots: left within 3 points of half. Page and terminal hold no name, cost, order. An output with a script and a remote picture: nothing runs, no request | 12 |
| R85 | Tested is placed | Placed bytes are not the tested ones: refused. The offer names wins, losses, same, earlier tests, and what was not in the copy | 13 |
| R86 | "Can not tell" stays that | Each other result of 38.5: exactly its row; nothing removed for it | 13 |
| R87 | Boxes need their yes and stay small | Without it: no copy. Secret in a file, account server used, 51 MB, a window program: no box. 21st: the oldest goes | 12 |
| R88 | New versions wait for the yes | A listed newer version with a changed warning, another licence, a new flag: shown singly; before the yes the bytes are the same | 14 |
| R89 | The yes ends as said | Day 91, other account, budget up, new root key: no call; watch on withdrawals goes on. In a session of the agent only the three commands run | 11, 14 |
| R90 | Standing yes stays in its fence | A stand-in that offers each forbidden case of section 41: 0 placed by itself; a second one in a week: 0 | 14 |
| R91 | Adapt starts no foreign program | Every command and round with stand-ins for plug-ins and servers: 0 started, 0 fetched; the printed line has an exact version | 11, 15 |
| R92 | A poorer host loses only its part | A stand-in host without share, sandbox, single load, sign of use, place: exactly the part of section 42 falls away | 16 |

---

## 46. Build order

Pass, stop line and "between" mean what SPEC 16 says. Prices are for the measurement. **Every phase that costs money starts only with the owner's yes.** Marks are *guesses* unless calculated. At the end of each phase the host's change log is read; what the host now does is not built.

| Phase | What | Useful alone as | Pass | Stop line | Price, cap |
|---|---|---|---|---|---|
| **9 Do the finds beat a popular list? S.** Needs nothing of the plan; 4 days | **Days 1 and 2:** a script of steps 2 to 5 over the last 30 days, text only, holding set aside because nothing is placed. Two people of two trades, one not a programmer; each writes the card by hand and runs the match on their own computer. **Day 3, blind:** five finds and the five first by stars of the same GitHub topics, both through the same filters (already there, host, needs, licence; the next moves up), in the same form, mixed, without stars or origin. *"Would you try this?"* **Day 4:** the trial of the walls by hand, then the two most wanted of each side on two jobs each: did it come into play? | a page of finds for two people | "yes" to at least 3 more of the 10 finds than of the 10 popular ones, and not behind for either person (by chance alone about 1 in 8, *calculated* for equal halves); and finds come into play at least as often | popular ones as good or better in sum: **no finder of our own.** The match and the test then work on a plain public list with our check | reading 2, 16 runs 4.56, half at 0.46 and half at 0.11 (*calculated*): **about 7 dollars, cap 12** |
| **10 The list. M**, after 9 | sections 35, 36. R57 to R68 | a public, dated list with what was and was not looked at | 7 days: an issue each day; mean cost at most 2.50; of 40 entries by lot 38 lead to the right thing and maker; R61's 20 samples as said | over 3 a day, or under 34 of 40: only official marketplaces and a fixed list of collections | 13, cap 21 |
| **11 Match and news. M**, after 10, SPEC phases 0 to 2, SPEC_PACKS P0 to P2 | sections 37, 39 without tests, withdrawal, `find look`. R58, R63, R67, R69 to R73, R89, R91 | nothing more to watch | 4 weeks, 3 people: at least 1 in 4 offers taken; at most 2 things a month that somebody met elsewhere, wanted, and the list did not have; each says "I would miss the news" | nobody takes any of 10 offers: news only | under 0.10 a person and week, cap 2 |
| **12 Meter, boxes, walls. M**, after 11 | sections 38, 40 without finds. **First day: the runner of 38.2 with a made-up box; if two folders, start hook or sandbox do not work together, the same is tried with `claude -p` and flags; if that fails, stop.** R74 to R84, R87 | what share of my week goes where; my jobs, kept to be done again | walls hold; share read on 12 of 14 days; estimate within 1 point; 12 boxes for 2 of 3 people; a thing against itself, 12 small and 6 large pairs: no "helped here"; `h` measured | walls fail, or share not readable: no tests, "fits, not tested" stays | 24 runs at 0.11 and 12 at 0.46: 8.20, cap 12 |
| **13 The test in use. S**, after 12 | finds through pairs, 3 people, about 5 to 8 weeks at the pace of 40.4. R83, R85, R86 | "helped here, on your jobs" | 10 finds that came into play are decided, at least 1 "helped here" and still called 4 weeks later; no week over budget | **15 decided and none "helped here"** (happens by chance in 1 of 5 cases if 1 in 5 finds is good, *calculated*): tests end, the rest stays | inside each person's 5 per cent; about 120 list dollars in 8 weeks (*calculated* from 40.4), cap: the budgets |
| **14 Keeping up. S**, after 11 | new versions, `host_has_it`, renewal of the yes; the standing yes if C2 is yes. R88 to R90 | a set that stays current | 8 weeks: under 5 minutes a week; no version placed without a yes | more than 10 decisions a week: only withdrawals and warnings | 0 |
| **15 Things with programs, servers. S**, after 11 and 0b, 2b | last point of section 39. R91 | "a server exists for what you do by hand" | of 10 shown, 2 set up by the person and called in 30 days | none by 3 people: news only | 0 |
| **16 Second host. M**, after 13 | Codex CLI, after half a day of trial. R92 | the same finds in another agent | one find placed, tested and undone in both | no readable share: no tests there | 5, cap 8 |

**Together to a first full product (9 to 13): about 28 dollars outside the people's own budgets, caps 47**, and 54 a month for the list from phase 10 on. Phase 9 alone answers whether to go on.

---

## 47. What must change in the present plan

None of these files was changed, but for one line in SPEC.md that points here.

| Place | Now | Then | From phase |
|---|---|---|---|
| SPEC 2, point 4 | only typed turns create a rule (with SPEC_PACKS 13: or a ticked sentence of a pack) | "or of an entry of kind `practice`" | 11 |
| SPEC 2, point 7 | "No form can allow, run, fetch or install anything" | "...allow, run or install anything. Adapt fetches the common files of the list, the same for everybody, after the finder's yes" | 11 |
| SPEC 4.2 | caps in dollars | the daily read also counts in the budget of section 40 | 12 |
| SPEC 5.1, 8 | `source`, ledger line | `source: "find"`; entry id, commit, source hashes, result | 11 |
| SPEC 5.3 | one key for each exact text | unchanged; the standing yes of section 41 only if C2 is yes: `accepted.via: "standing"` | 14 |
| SPEC 7 | "Adapt installs and fetches nothing"; without the second checker nothing is switched on | "installs no program"; for a listed hash the project's check counts, and `check-skills` runs here too | 11 |
| SPEC 9 | "no hidden off sessions" | unchanged; tests run on copies and are never hidden | |
| SPEC 11.1 | places of files | `find/`, with `boxes/` that holds the person's files | 11, 12 |
| SPEC 13.1, 13.2 | commands, hooks | section 44 | 11, 12 |
| SPEC_ADDITION 21, 22.4 | "recommends no server"; "not in the plan" | servers of the list are shown with their check and a line to type; Adapt starts and installs none | 15 |
| SPEC_ADDITION 23.9 | a test for one person is not offered | still true for ways of working; for things: section 38 | 12 |
| SPEC_PACKS 3.1 | popularity is no signal | unchanged | |
| SPEC_PACKS 6 "Fetching", 7, P5 | the person brings the folder; nothing looks by itself | for listed things the text package brings it and the list looks; for all others unchanged. P5 falls away | 11 |
| SPEC_PACKS 5 | form 10 at most three | unchanged, finds counted with them | 11 |
| SPEC_PACKS 12 "Not planned" | no test whether a cut part does as well | unchanged: a find is tested as cut, against nothing | |

---

## 48. Choices for the owner

| # | Choice | Recommendation |
|---|---|---|
| C1 | May Adapt itself install things with programs, plug-ins and servers? The wish names MCPs. The present rule says no. A test means running foreign code as the person, outside any sandbox | **No.** Show, check, print the exact line, count, take away. Look again after phase 15 |
| C2 | Placing by one standing yes | **Not before 20 placed finds without harm.** It is the only thing that makes Adapt fully hands-off; up to 1 in 5 "helped here" may be useless, and a text steers an agent with all its rights |
| C3 | Ask the vendor whether a handed-out program may start `claude -p` on a subscription | **Ask before anybody but the owner uses it.** If no: API key or no tests |
| C4 | Results of people, given freely, to teach the list | **No**, for now. It is the best cure for "can not tell" and breaks "nothing goes up". If ever: one result, shown as exact text, sent by hand |
| C5 | A test by the project on fixed jobs for each trade, about 33 dollars a find | **Not now.** One a week is 140 a month. It would show moderate gains no single person can |
| C6 | Films: the YouTube interface with key and 30-day deletion | **Wait** for the count of misses in phase 11 |
| C7 | Hosts without a readable share | **No spending**; or a sum the person names, with *"the 10 per cent can not be kept for certain"* |

---

## 49. What remains weak

Read once as a hostile reader; what could be mended is mended above. What could not:

1. **The host may do it first.** Claude Code already suggests plug-ins by the project, reports unused ones, tests with and without, and reads past sessions. Joining these is a small step for its maker (*guess*: within a year). What is left then: neutral across makers, a hard budget, the person's own jobs. Each phase is useful without the next for that reason.
2. **Few finds will ever be proven.** About two times a year for a light user is not what the wish sounds like. If the news and "fits, not tested" are not worth it alone, phase 11 shows that for cents.
3. **The weekly limits are invented.** With runs six times as dear, a programmer decides one find in two weeks. Phase 12 replaces the guess.
4. **The meter's field is called experimental** and was tried on one version, one account, one system. The runner is not tried with two folders and a start hook.
5. **`h` rests on reports of users.**
6. **The copy is not the person's real set-up**: no servers, no memory. A find that needs or fights them is judged wrongly.
7. **The person as judge** tells taste, not success; in one small study people agreed with their own earlier choice in 68% of cases (arXiv 2610.31272 [PART]).
8. **Half or more of all skills have no licence**, and the finder leaves them out. A popular list has them.
9. **The list is a target and a duty.** Someone must answer within hours when a listed thing turns bad. One owner on holiday is the weakest part; after 72 hours the list goes silent, which is the right way to fail.
10. **Seven days of holding** makes Adapt late by design. Whoever wants the new thing today still watches the film.

**Found in the hostile reading and repaired:** the first draft fetched single things from their makers (would have shown interests); read the meter from the status line (stale, and it takes over a setting of the person); ran the verdict outside the sandbox; matched withdrawals by the placed bytes (cut texts would have escaped); let `forget` give a fresh budget; let the cost cap of the host stand as a limit for a single run, which it is not; promised a warning on withdrawn things with nobody reading the list; and counted a find's cost without the half that never comes into play.

---

## 50. What the KStack run gave

Run `089f0429-7be6-4d7a-a608-b3b800b83f82`, 2026-12-26, about 65 minutes, spec only, full level, ended without an error. 12 topics (2 documentation, 8 questions, papers, earlier art), 144 documentation sources; cross-check, brief, second architecture (kept the first), 14 consequences, 11 red-team findings. Research Claude Sonnet 5.6; everything else Claude Opus 5.6, so the red team is the same model as the planner. Its cross-check left 20 claims unconfirmed, 3 of them contradicted; none of these is used here without a mark.

**Taken from it:** the common text package; the marks 5-0 and 8-1; no spending when unseen; the person as only judge; box, walls and verdict confined alike; the signing step apart; the size limit of an issue; the watch that outlives the yes; withdrawal by entry; one ceiling for two computers; spending that can not be wiped; the open target; holding from own sight; equal filters in the first phase.

| The run says | Decision | Reason |
|---|---|---|
| read the share from the status line; `-p "/usage"` not confirmed | `-p "/usage"` | measured here: works, free, fresh, needs no setting of the person |
| replay with own flags for `claude -p` | the host's `plugin eval` | empty home, sandbox and refusal without one are built in |
| 0.51 to 1.03 dollars a day, no second reader | about 1.80, with one | the sentence and the flags of a listed thing deserve the better model; at most 25 a day |
| twelve pairs at once | first two runs: does it come into play? | found skills did in 16% of runs; most useless tests end after two |
| programmer's run 3 million tokens | 500,000, and a line for six times | the one measurement on real sessions |
| the finder's yes lasts 30 days | 90 | questions that come often are clicked away |
| servers only listed | shown with a line to type, counted afterwards | the wish names them |
| first phase by answers only | also: does it come into play? | wanting is not using |
| own numbers FD and FP | R57 and phases 9 to 16 | the plan's numbering |

How single figures were checked: [evidence/NOTES_FINDER.md](evidence/NOTES_FINDER.md).
