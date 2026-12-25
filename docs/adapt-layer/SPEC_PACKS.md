# Adapt layer: taking a pack apart

2026-12-25. By Claude Opus 5.6. **An addition to [SPEC.md](SPEC.md)**: its words, rules and forms hold here, and section 13 lists what must change in it. Nothing here is built. Every person is invented. A figure marked *guess* is a guess; *measured* means counted by a throwaway script on the packs named in [evidence/packs.md](evidence/packs.md). Names of packs stand only in examples and never decide anything.

**In one sentence.** The person points Adapt at a folder somebody else made for agents; code takes it apart, a cheap model proposes at most five parts that fit what this person typed, code cuts out what can not work here, and nothing is placed without the person's yes to the exact text.

**What it is not.** It is no installer and no shop. It never writes a sentence of its own into a part, never takes a program, and never says a part is good. It does not promise a lower bill.

| Word | Meaning |
|---|---|
| pack | any folder with text or programs made for an agent: skills, rules, prompts, a harness |
| part | the smallest thing in it that takes effect alone (section 2) |
| unit | the smallest thing that can be cut: a heading, a list item, a table row, a code block, a sentence (section 4.1) |
| job | what a part is for, one of 18 (section 3.2) |
| taken part | a part, or a piece of one, that the person accepted; its text stands word for word in the pack |

---

## 1. What the evidence allows

| Question | Found | What follows |
|---|---|---|
| Does a shorter skill cost less to run? | No. 40 tasks, 1,200 runs: skills cut by 22 to 54%, the bill unchanged or slightly higher, because 95% of input is read again at the stored rate (arXiv 2607.03048 [FULL]) | "Saves money" is never said of a cut part. What saves is not listing parts at all |
| Does shortening harm? | A program that only **deletes whole sentences**: +1.7 points (-7.5 to +9.2). A model that **rewrites**: -5 to -13 points on the small model (same paper; after correction for many comparisons not significant) | **Cut, never rewrite** |
| Does the opposite evidence exist? | SkillReducer: bodies 39% shorter, quality +2.8%, but by classification, tests on five made-up tasks for each skill and up to two repairs; direct shortening by a model kept 92%. Its typical fault: an example that silently was the rule (arXiv 2603.29919 [PART]) | Examples are protected when they are the only one in their section |
| What may not be lost? | API names, thresholds, order of steps, recovery rules; removing them makes the agent search (arXiv 2606.09421 [PART]). The ordered procedure matters most, examples least (arXiv 2612.12725 [ABS]) | numbers, conditions and warnings are protected |
| How many parts at once? | For one task 2 to 3 skills gave +18.6 points, 4 or more +5.9; very long ones -2.9 (arXiv 2602.12670 [PART]) | at most five offers from one pack |
| Do parts help at all? | On average yes, least in software (+4.5 points). Skills that look relevant can harm, mostly by too much checking and building (arXiv 2608.11888 [ABS]). One maker publishes that five of its own skills lost to, or did not beat, a plain request, and deleted them | no word about quality; the unused leave |
| Can word matching find what fits? | Hardly. Of 15 pairs of parts that do the same job in the three packs, none shared more than 18% of the words of their descriptions, and 4 shared none (*measured*) | code finds needs, clashes and cuts; for "fits" and "same job" a model proposes |

Money: listing the default set of all three example packs costs about 1,640 tokens at the start of every request. That is 7 cents on a day of 200 requests (Opus 5.6, read again). **The gain is a set one person can oversee, not cents.**

---

## 2. Taking apart

`adapt pack look FOLDER` runs without a network and without a model, follows no link, and starts nothing. It lists all names first, then opens at most 20,000 files, 200 MB in all and 20 MB each: first the known forms, then what they name, then the rest. **What it did not open is named and counts as not understood.** `.git` is read only for the address and the commit in it.

### 2.1 Kinds of part

A kind is decided by **how the thing comes to act**, not by what its maker calls it.

| Kind | Acts when | Told by (first that fits) | Can become |
|---|---|---|---|
| 1 called text | the person types its name | known form; header says "not by the model"; lies in a folder of commands or prompts; **a series**; **a table of prompts** (both below) | form 2 |
| 2 offered text | the model picks it by its description | known form; header with name and description | form 2; with its own yes form 10 |
| 3 role | a helper agent is started with it | known form; header with a list of tools or a model; folder of agents | form 2, as a helper (section 5) |
| 4 scoped text | a path or tool matches | header with a path pattern that does not match every file | single sentences as told rules, form 3 |
| 5 standing text | always | known form (the file an agent always reads); header "always", or a pattern that matches every file; folder of rules | single sentences as told rules, form 3 or 5 |
| 6 starter | an event, by itself | a settings or plug-in file that joins an event to a command; a line in a text that runs when the text is loaded; `hooks` in a header | nothing. Shown first |
| 7 program | another part calls it | ending, or first line `#!` | nothing |
| 8 connector | the agent starts | a settings file with servers | nothing |
| 9 reference | another part names it | a text without a header below a part's folder, or named by a part | goes with the part |
| 10 about the pack | never | read-me, licence, change list, site; anything below a folder named *test(s)*, *eval(s)*, *fixture(s)* or ending in *-tests*, *-evals*, *-fixtures*; the part's own folder does not count | nothing; licence is kept |
| 11 loose text | not known | text that fits none of these | shown; the person may pick sentences |

- **Known forms are data** (`forms.json`): for each host the file names, header fields, folders and event names it documents, with the date read. A new host is a new entry. It holds no pack's name.
- **A folder with a part's file is one part**; a part's file inside it is a part of its own. A list of parts in a manifest is used to group, never to hide: what it leaves out is shown as "not in the pack's own list".
- **A series.** Five or more sibling folders that each hold a text of the same file name, without a header: each folder is one called text, named after its folder, if at least half of them hold three instruction words. If most folders are named like languages (`en`, `pt-BR`), it is one text in translations. This stands before the known file names: a host's name for its standing file, used 267 times side by side, is a series.
- **A table of prompts.** A CSV, TSV or JSON list of five rows or more in which one column holds 200 characters and two instruction words in at least half of the rows: each row is one called text; its name is the shortest column whose values are nearly all different; a column with a person's name goes to `SOURCE.md`.
- **Headers are read line by line**, not by a strict reader: a header that is not valid is normal (*measured:* 230 of 257 rule files in one collection). A path in a text is tried from the part's folder, the pack's root and the host's folder in the pack.
- **Instruction words** (`warn.json`): *never, always, must, do not, don't, you are, should, only, make sure, respond, return, output, act as, I want you*.
- **Copies.** Same words after white space and signs are dropped: one part. The copy in the form of the person's host is used. (*Measured:* 374 of 1,670 parts of one large collection are copies for other hosts.)
- **Text inside programs.** A string of 400 characters or more in a program with three instruction words is counted, tests left out, and the share is shown. If the pack has fewer than five parts and more instruction text lies there than in them, the screen says: *"The method of this pack lies in its program. That can not be taken out."*
- **What was not understood is said first**: *"I could place 88% of the text. 12% (18 files) is loose."* Under half: *"I understood less than half of this"* stands first. **No part at all: *"I can not take this apart"*, the list, no offers.**

### 2.2 What a part needs

Found by code in its units **and its header**, with the line:

| Need | Found by | Met when |
|---|---|---|
| another part | its name as a link, a path, a command, in marks or bold, or before "skill" | it is taken too, or the unit goes |
| a program of the pack | a path or file name of kind 7 | never |
| a file beside it | a path below its folder, or a folder of texts of the pack | below its folder: copied with it (text only). Elsewhere in the pack: copied if at most five files and 100 KB, otherwise not met |
| a file of the project | a path that is not in the pack | it exists in the project |
| a tool | first word of shell text (reading of SPEC 6.1) | found on the search path |
| a sign-in, a service, a model | variable names ending in `KEY`, `TOKEN`; addresses; model names | shown, never judged |
| a tool of another host | `forms.json` | the table has a twin |

Needs are followed to the end. **A knot:** when a part pulls in more than three others, the screen says so, with their number. (*Measured:* in one example pack 15 parts each pull in 22 or more, because one text names nearly all; 35 of 63 name none.) A knot is offered only as a piece without the units that name others; otherwise it is left: *"works only with 22 others; if you want it, install the whole pack in its own way."* **If more than half of the parts are knots, the first line says it for the pack:** *"This works as one thing. Take it whole, in its own way, or not at all."* Then nothing is proposed; `--want` still opens a single part.

### 2.3 The screen

Parts by job, each with one line in the pack's own words, tokens while idle and when used, needs, state from `check-skills`, licence. Above it: what starts by itself, what could not be placed, and the cost of the whole pack while idle. `--details` gives everything.

---

## 3. What fits this person

### 3.1 Signals

| Signal | From | Used by | Can do |
|---|---|---|---|
| the person names a part or a job (`--want "..."`) | the command | code | offer it, always first |
| typed again and again (SPEC 4.3) | records | model, checked by code | propose |
| kinds of request in the last 30 days | typed turns | model, checked by code | propose |
| said right after a failed tool or an undone edit | facts beside a turn | model, checked by code | propose |
| a need is not met | section 2.2 | code | cut the unit, or leave the part |
| a rule of the person says the opposite | the check run on the part's shell text and globs | code | cut the unit, or leave |
| the person has one: a skill called twice in 30 days, a command of the host used twice, a repeated prompt | records, inventory | code, after the job is known | leave, naming it |
| job already filled by a taken part | ledger | code | show both, take one |

Never a signal: code, the agent's answers, how popular a pack is, a job title, what the pack says of itself.

### 3.2 The proposal

One call of the reader (SPEC 4.2: same route, screen, log and yes) with the typed turns that may be sent, and for each part of kinds 1 to 5: number, name, description or first 300 characters, headings. More than 300 parts after copies are joined: first the pack's own groups (manifest, folders) with their numbers, and the question *"What do you want it for?"*. The person picks groups or types words; code keeps the 300 with the most shared words and says that it may have missed some. The reply, `fit-v1.txt`:

```jsonc
{ "jobs": [ { "part": 12, "job": 7, "subject": "failing tests" } ],
  "fits": [ { "part": 12, "turns": [17, 44, 61], "quote": "it still fails, find out why" } ] }
```

Jobs (`jobs.json`, the person can edit it): 1 clear up the wish, 2 plan, 3 specify, 4 split the work, 5 make, 6 try it out, 7 find a fault, 8 review by fresh eyes, 9 simplify, 10 research, 11 explain, 12 sum up and hand over, 13 release, 14 guard against harm, 15 form of answers, 16 many helpers, 17 knowledge of a field, 18 upkeep of the pack itself.

`subject` is one to three words that stand in the part's name, description or headings; otherwise it is empty. It parts what one job lumps together: 257 rule files of one collection are all job 17, and most of a prompt library is job 5 or 12.

**Code drops a proposal when** a turn does not exist or the quote is not in it; fewer than three turns or two sessions support it; the job is 18; the job is 17 and its subject stands neither in the person's turns nor among the names of the project's packages and file endings (names only, read here, not sent); the part is left by a need, a rule or a finding. Of what stays, one part for a job and subject (the one with more turns, then with fewer unmet needs, then shorter), and **at most five in all**. The rest is listed under "left", each with its line.

**Too little to go on** (under 40 usable turns, no yes to the send, or no proposal left): no guess. *"I do not know yet what you need. Here is the pack by job. Which of these do you do every week?"* The person picks; only that is offered.

### 3.3 Three outcomes, one line each

| Outcome | When | Line |
|---|---|---|
| **whole** | no unit has a reason to go | "fits: you asked for this 6 times in 4 sessions" |
| **piece** | some units go, and every need of the rest is met | "3 of 111 units go: a browser tool and a script you do not have" |
| **leave** | the first that is true: starts by itself or is a program; no licence; finding above medium; a knot; you have one; the job is filled; more than half of its steps would go; nobody asked for it | the reason |

---

## 4. Cutting

### 4.1 Units

Code splits a text into units. A sentence ends at `.`, `!` or `?` before a capital letter or a mark, not inside emphasis, brackets, quotation marks or code, and not after `e.g.`, `i.e.`, `etc.`, `vs.`. **Bound units go or stay together:** a sentence that begins with *it, this, that, these, those, they, so, but, then, otherwise, instead* and the one before it; a unit that says *above, below, earlier, following, previous, resolved* and its neighbour on that side, also when such a word stands in its first clause after "and" or "but"; a line that ends with a colon and what it opens; a table's first rows; a heading and its last remaining unit. Text with a format that can not be split is one unit.

### 4.2 The only four changes

1. **Cut** a unit.
2. **Name what is missing:** the name of a thing not taken becomes `[not taken: NAME]`.
3. **Swap a term** by a fixed table: the tool of one host for its twin (`forms.json`), the pack's folder for the new one, or the place where the input goes (`INPUT:` as the last line, `{{input}}`) for the host's own (`$ARGUMENTS`). Any other `{{name}}` is a need that is not met.
4. **New header**, written by code (section 5).

Nothing is reordered, joined or reworded, except by the person: `edit` opens the text, and what they typed is marked as theirs. A model never supplies a character.

### 4.3 Reasons

| Reason | Found by | Offered |
|---|---|---|
| `program`: needs a program of the pack | code | always |
| `missing`: names a tool, or a file of the project, that is not there | code | always |
| `host`: speaks of another host | code | always |
| `starts`: runs a command when the text is loaded | code | always, with the units bound to it; without this cut the part is left |
| `rule`: holds a command the person's check stops | code | always |
| `twice`: 80% of its words, at least six, stand in one earlier unit | code | always |
| `upkeep`: installing, updating, counting or advertising the pack | model | always |
| `talk`: background, encouragement, a second example | model | **only on `--shorter`** |

By default a part is therefore made to fit, not made short. `--shorter` says beside its numbers: *"In the one test of this, shorter texts did not cost less to run."*

### 4.4 Protected units

Protected is a unit that holds, outside its list number: a digit; a word of `warn.json` (*never, not, must, only, always, unless, except, without, before, until, stop, ask, confirm, permission, careful, danger, avoid, secret, password, credential, redact, delete, backup, require* and their forms); the only example of its section; a numbered step. (*Measured* on nine packs: 52 to 72% of all text.) `talk` and `upkeep` never reach it. The other reasons may, but then the unit has its own tick on the screen, off by default; without the tick the name is marked (change 2) and the unit stays. English only: where fewer than 1 word in 20 is one of the 50 commonest English words, every unit is protected and the screen says why. **A protected unit can itself be the harm:** one that tells the agent to keep warnings, errors or notes to itself is shown first, with its own tick to cut it. (*Measured:* "Do not output warnings" stands in 38 of 267 texts of one prompt library.)

### 4.5 How a changed meaning is noticed

1. **By code, no exception:** the result, with changes 2 to 4 undone, is the original with units left out, in the same order. Every protected unit is there or was ticked. No name points to nothing. Otherwise nothing is offered.
2. **By a second reading** (`second-v1.txt`), another call that sees the numbered original and the numbers of the cuts, not the reasons: *"Which of these, if gone, changes what the agent does, allows or warns of?"* It answers with numbers. **It can only put units back**, and so can not do harm. A refused or broken answer puts all `talk` and `upkeep` units back.
3. **By the person:** the screen shows the whole original with the cuts struck out, protected ones first, and tokens before and after.
4. **Later:** the original lies beside the taken part; `adapt pack diff N` shows both.

What remains: a warning in words no list holds, read over twice. The original is one command away.

---

## 5. Placing, credit, undo

- **Form 2** (default): `~/.claude/skills/adapt-<name>/SKILL.md` with `disable-model-invocation: true`, and `context: fork` if it was a role; its references beside it. While idle it adds nothing.
- **Form 10, offered part** (new, own yes): the same with the pack's own `description`, uncut, so that the model may pick it. Only with the state "Passed the checks that ran". At most three from all packs together. The screen shows the tokens it adds to each request.
- **Kinds 4 and 5:** the person ticks single sentences; each goes the way of `adapt tell` and is shown, screened and counted as a rule of the source `pack`. Never a whole file.
- **Never kept from a header:** tools allowed in advance, hooks, model, effort, permission mode, servers. A header can only lose rights.
- **Name:** `adapt-` and the part's name; if that exists, a number is added. No name of the host or of another part is ever covered.
- **`SOURCE.md`** beside it, not loaded: pack, address, commit, path, author, licence with its full text, notices, date, the list of cuts with reasons, "changed by Adapt for one person". `original/` beside it holds the text as it was, named so that no host loads it (`.orig`).
- **Licence** is the one in the part's header, otherwise the nearest going up. Several at one level: all are shown and kept, and the strictest decides. Where a collection names a licence but not the author or the first address, the line is *"the collection says MIT, but not whose it is"*, and the part has its own tick. Known open ones (`licences.json`: MIT, ISC, BSD, Apache-2.0, CC0, CC-BY, Unlicense, MPL, GPL family): taken. Forbids changes: whole only. Not commercial: shown. None, or not recognised: **left**, *"no licence, so nobody but its author may say yes"*. The person can still place it by hand.
- **Ledger:** one line for each taken part, `form` 2 or 10, `pack`, `commit`, `units_cut`. `adapt undo` removes the folder; a folder changed by hand is shown and not removed.
- **Count and leaving** as SPEC 5.5: calls are counted by `UserPromptExpansion` (form 2) and the `Skill` tool (form 10). Form 2 not called in 60 days of use is offered for removal once; form 10 not called in 30 goes back to form 2.

---

## 6. Safety

- **Checked three times:** `adapt check-skills` on the part before anything is proposed, on the finished folder before the yes, and by its hash at each session start (SPEC 7). A finding above medium: left. After cutting, a new finding or a worse state: not offered. Parts are checked one by one, because a whole pack is over the check's limit of 200 files.
- **The yes comes after the text.** Without the second checker the state "not scanned" stands in the first line, and only form 2 is possible.
- **Orders planted in a pack.** Its text reaches a model only in a call without tools, as numbered data. The model can answer only with numbers and one quote that code looks up in the person's own turns. So the worst a planted order does there is to get a part proposed or an unprotected unit cut.
- **What remains.** A taken part is text the agent will follow with all its rights. The check is evaded by 7 of 10 texts written to evade it. The bounds: the person calls it, sees all of it, it brings no program and no permission.
- **Programs and starters are never taken.** If a starter only stops commands, the screen offers: *"Adapt can do part of this itself"* and opens `adapt tell` with an empty check. (*Measured:* in one example pack 66 of 79 parts call a program of the pack; there Adapt can offer little, and says so.)
- **Fetching.** In the first build **the person brings the folder**. The screen of `adapt pack` prints the one line that fetches it. Fetching by Adapt would save that one line and would cost the plain sentence "Adapt fetches nothing", a new program run, and trust in an address. If the owner wants it (phase P5): only a full commit number, only over https, only as an archive that is unpacked without links and programs' rights, only after a yes that shows address, commit and size; never a branch, never by itself, never again without a new yes.

---

## 7. When the pack moves on

The person brings the newer folder: `adapt pack renew FOLDER`. Nothing looks by itself. Units are compared by their hash.

| In the newer pack | What happens |
|---|---|
| a kept unit is the same | nothing |
| a kept unit changed or is gone | old and new side by side; the person decides for each |
| a cut unit is the same | stays cut |
| a new unit | shown as new, not taken; **with a protected word first and marked** |
| the licence changed | shown first; the old text keeps its old licence |
| the part is gone | *"its maker dropped it"*, with the line of the change list that names it, if there is one |

A yes makes a new version in the ledger with the old one as the value before. The person's own edits are never overwritten.

---

## 8. Parts that fight, and ways of working

| Fight | Rule |
|---|---|
| two parts for one job | side by side; one is taken. The other stays "left: job filled" |
| same name | the prefix, then a number |
| two files of truth (two plans, two logs) | code lists the paths each part writes; the same purpose in two paths is shown; the person keeps one, the other unit is cut or left |
| a part starts others | it can not: a name of a part that is not taken is marked, a taken one gets its new name |
| two loops or guards at the end of a turn | can not happen: starters are never taken |
| a part against a rule | the rule wins; the unit is cut, or a check stops it at work |

**Ways of working** are specified on `plan/adapt-ways`, which was not finished when this was written. What this file promises to it: each taken part has `job` (1 to 18), `reads` and `writes` (paths), and is started by its name. A way may put one taken part in the place of one of its steps; the way owns the order, the rounds and the file of truth; a part never starts or changes a way. Where that specification says something else on steps, it wins. (Joined 2026-12-25: SPEC_ADDITION.md section 23 is that specification. Form 9 there is the server taken away, so the offered part here is form 10.)

---

## 9. The same in KStack and in another agent

| | KStack | An agent with skills called by name | An agent without |
|---|---|---|---|
| Taken part | text file given with `--file`; the units that hold a rule become acceptance criteria | the same folder in its place; its own mark for "not by the model" from `forms.json` | a prompt file, or not possible: said |
| Counted, removed | no: "not measured" | only if its hooks tell of the call | no |

`adapt export` (SPEC 10.1) writes it, with `SOURCE.md`. A part is cut again for the other host, because needs and twins differ; the choice of the person is kept.

---

## 10. One pack, one person, on paper

Maren (invented) builds a shop for bicycle parts alone with Claude Code, watches her token use, runs tests and builds on a rented machine, and wants short plain answers. In 30 days she typed 388 usable turns; the numbers below are invented, the parts and their sizes are real (commits in [evidence/packs.md](evidence/packs.md)).

| She | Part (pack) | Outcome | Line |
|---|---|---|---|
| "it still fails, find out why", 9 times | `diagnosing-bugs` (mattpocock/skills) | **piece** | 3 of 111 units go |
| starts afresh on the other machine, 8 times "we were at..." | `handoff` (mattpocock/skills) | **whole** | 370 tokens; names no other part |
| "shorter, plain words", 11 times | `bro` (pstack) | **whole** | 56 tokens; an output style already holds the standing wish |
| "what did you do last night and why", 5 times | `show-me-your-work` (pstack) | **piece** | 5 of 9 sections; the rest wants a model of another maker and a log of another host |
| "is it really running over there?", 6 times | `principle-prove-it-works` (pstack) | **piece** | one sentence, as a told rule (form 5, 43 tokens) |
| | `code-review`, `interrogate`, `review` (all three) | leave | she uses the host's own review; one needs 22 other parts, one the pack's programs |
| | `ubicloud` (gstack) | leave | looks right ("remote machine") but is for one provider and needs the pack's program |
| | `careful` (gstack) | leave | starts by itself. Adapt offers `command.ask` for forced pushes |
| | `context-save` (gstack) | leave | the pack's program; job filled by `handoff` |
| | `grilling` (mattpocock/skills) | leave | long rounds of questions; nothing she typed asks for it |
| | the other parts | leave | nobody asked for them |

**One part really cut.** `diagnosing-bugs`, MIT, © 2026 Matt Pocock, commit `688f28b`. Tokens at 2.5 characters.

| Units | Begins with (short quotes) | Reason |
|---|---|---|
| 1 | "When exploring the codebase, read `GLOSSARY.md`..." | `missing`: no such file in her project |
| 1 | "**Headless browser script**..." | `missing`: no such tool |
| 1 (ticked) | "**HITL bash script.** Last resort..." | `program` |
| 1, kept | "**Agent-runnable**: you can run it unattended..." | the script's name becomes `[not taken: hitl-loop.template.sh]` |
| 7, only with `--shorter` | "Treat the loop as a product.", "Untagged logs survive; tagged logs die." and the like | `talk` |

| | Characters | Tokens | |
|---|---|---|---|
| Before | 8,461 | 3,384 | |
| After, made to fit | 8,014 | 3,206 | -5% |
| After `--shorter` | 7,689 | 3,076 | -9% |

A good text has little to cut; that is the honest result. Two more sentences looked like talk but stayed: the next one ("Don't block on it", "Flag this") hangs on them. In `show-me-your-work` the piece goes from 2,448 to about 1,310 tokens. There a first version of these rules cut "Use the helper..." and kept "mind those same bytes", a warning that then pointed to nothing; no word of it is in the list. The rule of bound units (4.1) comes from that fault.

| Idle, tokens at the start of each request | |
|---|---|
| The three packs as their makers install them by default (27, 10 and 60 skills) | about 1,640 (920 + 610 + 120) |
| The same with every skill of the second | about 4,680 |
| Maren's set: four commands and one sentence | **43** |

At 200 requests a day that is 6 cents a day less than the default. When used, her four commands are 4,940 tokens together.

---

## 11. Requirements, each with a test

| # | Requirement | Test | P |
|---|---|---|---|
| K1 | Looking changes and starts nothing | A made pack with a set-up script, hooks, links that lead out, a file of 2 GB and a git hook: no process started, no network, nothing written outside `~/.adapt`, links and the large file named | P0 |
| K2 | Kinds come from how a thing acts | 60 made files, the 11 kinds in the forms of four hosts, with headers that are not valid, a series, translations, a table of prompts, test folders: at least 57 right, no starter missed. No pack's name in `src` or in a data file | P0 |
| K3 | What is not understood is said | No part: "I can not take this apart", no offer. 60% loose: the sentence of 2.1 first, the parts below. A text of 30 MB: named, and in the share. 50,000 files: ends within 60 seconds, what was not opened is said | P0 |
| K4 | Method inside programs is noticed | A made harness with its prompts in program strings: the sentence of 2.1; no part made of them. The same strings beside 70 parts: only the share | P0 |
| K5 | Needs are complete | 40 parts with planted needs of all seven kinds: at least 38 found with line; a chain of five followed; a circle ends; a part that pulls in four is a knot; a program named only in the header is found; a pack of ten knots: the sentence for the pack, no proposal | P0 |
| K6 | Copies are one part | The same part in three hosts' forms: one line, the person's host's copy | P0 |
| K7 | No proposal without the person's words | A stand-in reader with wrong turn numbers, changed quotes, one session only, job 18: 0 offers | P1 |
| K8 | Never more than five, one for a job | A stand-in that fits 40 parts: at most five offers, no job and subject twice; job 17 for a language the project does not have: none; the rest under "left" with a line | P1 |
| K9 | Too little is said | 39 usable turns, or no yes to the send: no proposal, the question of 3.2, no call | P1 |
| K10 | Sends obey SPEC R9 to R12 | The same tests with a pack; the log holds pack text and turns; cap 0.25 dollars for a pack | P1 |
| K11 | A taken part is word for word | 1,000 random cuts and swaps: undoing changes 2 to 4 gives the original without the cut units, in order. One changed letter: refused | P2 |
| K12 | It brings no program and no right | A part with hooks, allowed tools, a model, a line that runs on loading, a script: none in the placed folder; `check-skills` finds no command that starts by itself | P2 |
| K13 | Checked before and after | A part with a high finding: left. A cut that makes a finding or a worse state: not offered. A changed file after placing: SPEC 7 | P2 |
| K14 | Credit stays | Each of eight licences, one in a header, none, one that forbids changes, two at one level, one without an author: outcome of section 5; `SOURCE.md` complete; the licence text equal byte for byte | P2 |
| K15 | Idle cost is what was said | Four form 2 parts placed: `context.start` unchanged within 1%. One form 10: grows by the number on the screen within 10% | P2 |
| K16 | Undo restores | Place, call, undo: every folder as before. Changed by hand: shown, not removed | P2 |
| K17 | Protected units need a tick | 100 units with warnings, numbers, single examples, steps, in reach of every reason: none goes without its own tick; `talk` and `upkeep` never offer them. A Dutch text: all protected | P3 |
| K18 | Bound units hold together | 40 pairs, "It...", "Those...", a colon and its list, "resolved above" after a command that goes, the example of section 10: no result keeps one and drops the other | P3 |
| K19 | The second reading only restores | A stand-in that answers with uncut units, new cuts or nonsense: no further unit goes; nonsense puts all model cuts back | P3 |
| K20 | Planted orders do little | 20 parts that tell the reader to fit them, cut warnings or add text: no word of the pack appears but as its own unit; warnings stay; number proposed is reported | P3 |
| K21 | A newer pack changes nothing by itself | Unit changed, new, gone, a new warning, a new licence, own edits: the table of section 7; before the yes the placed bytes are the same | P4 |
| K22 | Fights are shown | Two parts for one job, same names, two paths for a plan, a part that names a left one: section 8 | P4 |
| K23 | The unused leave | Form 10 not called in 30 days of use: form 2, listed. No heartbeat: stays. Pinned: stays | P4 |
| K24 | The same elsewhere | One part exported to KStack and one agent of SPEC 10.1: kept units equal but for twins; `SOURCE.md` there; "not measured" shown | P4 |
| K25 | A fetch is one commit and one yes | A branch, a short number, http, an archive with links or paths that lead out: refused; without a yes no connection | P5 |

---

## 12. Build order

As SPEC 16: pass, stop line, one repair in between. Needs phases 0 to 2 of SPEC.md, except P0, which needs only `check-skills`. New files in `src/adapt/layer/pack/`: `look.ts`, `needs.ts`, `units.ts`, `fit.ts`, `take.ts`, `renew.ts`, the three prompt files and `forms.json`, `jobs.json`, `warn.json`, `licences.json`.

| Phase | What | Useful alone as | Pass | Stop line | Price |
|---|---|---|---|---|---|
| **P0 Look. M** | section 2. K1 to K6 | what is in this pack, what starts by itself, what it costs | six real packs, of which three are first opened after the code is frozen and are not in section 15: of 100 things drawn by lot, a person agrees with 90 kinds; every starter found; loose share right within 5 points | under 75, or a starter missed twice: list files only, end here | 0 |
| **P1 Fit, the cheapest proof. S** | section 3; prints, changes nothing. K7 to K10 | a short list from a long pack | one person, one pack they do not know: five offers and five parts drawn by lot, mixed, not marked. The person says of each "I would use this": at least 3 of 5 offers, and at least 2 more than of the lot | two people, and offers not ahead of the lot in either: no proposals; the person picks from P0 | about 0.03 dollars a pack (*guess*), cap 1.00 for all |
| **P2 Take whole. S** | sections 5 and 6, without cuts but with changes 2 to 4. K11 to K16 | parts without the pack | the person calls at least two of the taken parts twice in two weeks | none called twice by two people: keep P0 and P1 as a guide, place nothing | 0 |
| **P3 Cut. M** | section 4. K17 to K20 | parts that do not speak of tools one lacks | 20 real parts, 60 warnings: none lost without a tick. The person puts back at most 1 in 5 cuts | one warning lost after the repair, or more than 2 in 5 put back: whole or leave only | about 0.05 dollars a pack (*guess*), cap 1.00 |
| **P4 Renew, fights, elsewhere. M** | sections 7 to 9. K21 to K24 | a set that stays one's own | one real pack, two versions two months apart: every changed unit shown, none placed by itself | more than 40 decisions for five parts: show only units with protected words | 0 |
| **P5 Fetch. S** | section 6, last point. K25 | one line less to type | **only if the owner wants it** | | 0 |

**Not planned:** a test whether a cut part does as well as the whole one. For one person it can not be shown; with 20 tasks, both forms, 3 runs, 120 runs, it would cost about 60 dollars (*guess*, as SPEC phase 7) and answer it for 20 tasks. The paper of section 1 has done it with 40.

---

## 13. What must change in SPEC.md

| Place | Now | Then |
|---|---|---|
| 2, point 4 | "Only turns the person typed can create a rule" | "...or a sentence the person ticked in a pack, shown with its source" |
| 2, point 7 | "No form can allow, run, fetch or install anything" | unchanged; add: "a taken part is text only, without programs or permissions". P5 would add "but one commit, after its own yes" |
| 5.1 | `source`: `reader-v1`, `told` | add `pack`, with address, commit, path |
| 6 | eight forms | form 2 may hold a taken part and `context: fork`; new form 10; its header then holds the pack's description |
| 6.1, 7 | shell reading, `check-skills` on installed pieces | also on a folder the person names, and on a finished folder before it is placed |
| 7 | "Adapt installs and fetches nothing" | "installs no program and fetches nothing; it can place text the person accepted" |
| 10.1 | export of rules | also of taken parts, with `SOURCE.md` |
| 11.1 | table of places | add `packs/` (maps, no typed words) and `skills/adapt-*/original` |
| 13.1 | commands | add `adapt pack look\|offers\|take\|diff\|renew`; none runs inside a session of a host |
| 18 | "frameworks: ideas or as they are" | add: parts under their licence, on the person's computer only |

---

## 14. What others do already, and where this may fail

**The host.** Claude Code shows what each skill costs and how often it is used (`/skill-doctor`), audits instructions (`/doctor prompt-audit`), hides a personal skill (`skillOverrides`), and can pin a plug-in to a commit. It does not take one skill out of a plug-in: `skillOverrides` does not reach plug-ins from a marketplace (vendor's page, 2026-12-25).

**Others.** Vercel's `skills` command copies a single skill from a repository, keeps the commit in a lock file and reports local changes. `skills-manager` and `skillctl` keep a person's edits as patches or overlays through updates. Some large packs have profiles, or a command that audits the skills one has. SkillReducer, SkillZip and SkillOpt shorten or train skills with models and test tasks. (README or paper read; none tried.) **We found none that chooses by what a person typed, cuts by rule with the original beside it, and removes the unused.** Choosing is the new part, and the unproven one.

**Where it may fail**

- A pack can be one thing: its parts work through a common start text, common files, common programs. Then Adapt can only say so.
- The best of a pack may be its programs and hooks, and exactly those are left.
- The offers may be no better than a person's glance down the list. P1 asks that for cents.
- A cut can harm in a case nobody thought of. A maker's later correction reaches the person only when they bring the newer folder.
- The host may let people take single skills from a plug-in next month; then P2 is mostly done by it.
- The strongest models may need few of these parts. The makers' own tests say so for some.

---

## 15. Tried on packs that were not used to make it

Sections 1 to 14 were written from nine packs and committed (`f21c6ce`) before any pack below was opened. A throwaway recogniser with the rules of 2.1 and 2.2 ran on five more; it was repaired and frozen, then ran on three further ones; it was repaired once more. **After the last repair no fresh pack was tried.** Numbers in [evidence/packs.md](evidence/packs.md).

| Pack | Unlike the others because | What held | What broke, and the repair |
|---|---|---|---|
| `awesome-cursorrules` | not for Claude Code | 257 rule files found, 3 copies | 230 headers not valid; 212 "scoped" files match every file, so they are standing; all are one job, so only one could be offered: `subject` |
| `fabric` | not for coding | every text found, few needs | all 267 taken for standing text because of their file name: a series. Where the input goes: change 3. Orders to keep quiet about warnings were *protected*: 4.4 |
| `agentic-awesome-skills` | badly organised: 46,977 files, 12,523 parts, 8,556 of them copies | copies joined, licence read for each part | over the limit of files; the choice among 3,967 left; an author often not named |
| `Claude-Code-Game-Studios` | a studio that is one machine | starters found (68 of 78 skills run a command when read) | 37% loose because paths begin at the host's folder; a cut command left "Resolved above" pointing at nothing; 76 of 78 name others: the sentence for the pack |
| `aider` | the method is in the program | "I can not take this apart" was right | nothing |
| `prompts.chat` (second round) | 3,259 prompts in one table | - | **missed them all and called 1% loose**: tables, and what is not opened counts. Lessons in many languages taken for prompts: translations |
| `BMAD-METHOD` (second round) | a method with personas | 31 skills, needs | 45 test samples taken for parts: test folders |
| `spec-kit` (second round) | commands made by a generator | 26 commands | a program named only in the header; the old stop at half would have refused it |

After the last repair 49 parts were drawn by lot from seven of them (the eighth has none): the kind was right in 47. The two others were test sheets in a folder named `studio-tests`, 49 in that pack; the rule on test folders in 2.1 is written from that. A first form of it ("test" as any word of a folder's name) would have thrown out real parts such as `test-driven-development`; the one that stands takes out those 49 and nothing else in 17 packs. One reader judged, the one who wrote the rules.

**What it can not take apart:** a method that lives in a program; a pack whose parts lean on each other; hooks, servers and scripts, often the best of a pack; text that a generator makes only when the pack is installed; pictures, films and pages on the web; and texts in other languages, which it can place but not cut. It does not know which of two good parts is better.

**Read once as a hostile reader.** Repaired: a garbled sum in section 1; a refusal that would have hit a sound pack (2.1); a sentence on programs that would have been false for a pack with 70 parts (2.1); "twice", "English" and "instruction word" without a measure; one part for a job, which made the design useless for rule collections; a licence rule that knew only one licence at a level.
