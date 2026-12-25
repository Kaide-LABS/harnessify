# Adapt layer: critique

2026-12-25. One author, before the KStack run. It judges the first design (`docs/RECOMMENDER_DESIGN.md` on `plan/recommender`, with the safety design and the collector's review) against [EVIDENCE.md](EVIDENCE.md), answers the seven hardest questions, and says where an edge may lie. Every person is invented. Figures marked *guess* are guesses.

**The finding in four sentences.** The first design learns well and acts weakly: its heart is one more sentence in every request, and the evidence says that such a sentence costs about a fifth more, is broken on the day it is written in 18 of 100 cases, and is exactly what TellOnce and every agent's own memory already do. What the evidence supports is different: a check run by plain code after the answer, a rule that is loaded only where it applies, and taking away what does not earn its place. The design's main number, corrections per 100 turns, can not be counted and would not move in one person's month anyway. So Adapt should place each thing it learns in the cheapest form that works, keep a price for each, and remove by itself what costs more than it saves.

---

## 1. The first design against the evidence

### What stands

- **The record is the truth and everything else is rebuilt from it.** Deletion, repair and a change of format all rest on this. Nothing read speaks against it.
- **Only words the person typed are evidence, and code decides, not the model.** Planting works alarmingly well where a model writes its own memory: a published document got its "rule" into Claude Code's memory in 66.9% of trials. The first design's order (who wrote it is set by where it came from; a person approves the exact words) is the right defence. The collector showed that the place to read the writer from is the session file, not the hook.
- **Stated, seen and guessed are kept apart, and a guess may not stand on a guess.** The study of saved claims (failure from 35.6% to 68.1%, the note sounding surer than the person in 38.8% of runs) shows what happens without this.
- **Before-and-after proves nothing; say nothing by default; data stays where it lives.** All confirmed. The ten deployed systems add rules far better than they remove them, so silence and removal are the scarce goods.
- **For one person, context beats learning.** Bandits with 24 choices of one user reach under a third of the possible gain. The design said so.
- **The envelope for signals.** It is built and it took a new source as one new file.

### What falls

1. **The main number.** Plain code found 7 of 43 corrections. The largest real study finds that about half of what looks like a correction is a redirection, and that corrections did not fall even where failures did. A fall from 40 to 20 corrections in 100 needs about 160 tasks to be seen with fair certainty; a fall of a quarter needs far more. *Corrections per 100 turns, 25% fewer, in a hidden on-off trial* can not be the proof. It has to be replaced, not repaired.
2. **The standing instruction as the heart of the first build.** With all rules in the text, agents followed 55% of the preferences that applied; with a plain memory 42.5%. Context files raise cost by 20 to 23% and success by nothing that can be measured. A line is either always followed or never. So a sentence is the weakest lever and the dearest, and the one every rival has.
3. **Guesses made into instructions.** Notes that agents wrote for later sessions did not lift those sessions and made them 15% longer. A personal skill text did no better than another developer's or a generic one, except with six or more closely related sessions. The path "the cheap model infers a preference, Adapt proposes a sentence" is the path with the least evidence behind it.
4. **Confidence that halves with age.** Keeping the old and the new preference side by side halves accuracy. A preference does not fade; it is replaced. And a stale line is followed in 9 of 10 cases. Age is the wrong test: the test is whether the rule is still true (a probe) and whether the person said otherwise.
5. **"The filter" as a promise.** 71 of 150 made-up secrets came through, 27 after repair. The honest rule is not "filtered before it leaves" but "nothing goes anywhere the same words have not already gone".
6. **The published list of attributes.** It is a fixed short list under another name, against the owner's firm point, and it would need a new entry and a new rule for every new kind of signal.

### Where it was too timid for the owner's wish

- **Nothing changes for three days, then one sentence a day.** Thirty days of the person's sessions are already on the computer. The first hour can be built from them.
- **Everything that is not a sentence waits behind a proof that can not be had.** Effort and model, skills on and off, checks, the form of answers: all at "level 3 and above, after the trial".
- **Job title ranked seventh and used for little.** As a stated fact it is the only signal there is on the first day in a new field.
- **It never takes anything away.** The largest sure gain for a person today is a smaller start of each request: unused skills, stale lines, look-alikes. The design only adds.
- **The reader runs once a day on a list of attributes.** A cheap model reading single typed turns is right every time it says "correction" (100% precision, 69% found); it can do much more than fill a list.

### Where it was too bold

- **A trial the person is not told about** ("the person is not told which sessions are off"). A person who fears being watched will read that sentence and leave. It also needs months.
- **Position as a strong defence.** A paste of up to three lines looks typed; a prompt given by a script on the command line looks typed; names chosen by the model carried text. Position narrows the door; the person's approval of exact words closes it.
- **A hundred signals in fifteen families, a sandbox, shared rates across users, features from public repositories.** A catalogue larger than the proof.
- **Sending extracts of prompts to "the provider"** without the rule that it must be the provider those words already went to.
- **Model routing as a learned thing.** Two identical models show nearly 9 points of false routing gain at ten runs a task, and no learned router beat a fixed choice. And in Claude Code no hook can set the model at all.

---

## 2. The hardest questions

Each: the obvious answer, two others, my choice with its floor (what it still gives if the clever part fails), its sharpest risk and the cheapest check.

### a. How does any signal become something useful without a new program for each?

- **Obvious:** a cheap model reads everything and writes what it thinks of the person.
- **Other 1:** plain code, one detector for each kind of signal (the first design's "count first"). Exact and repeatable, but it reads corrections badly and each new signal needs a new program.
- **Other 2:** the working agent notes preferences itself while it works (what the agents' own memories do). No second program, but the writer is the model that can be planted on, and its notes do not help.
- **Choice: one reader with two passes, and a claim that is a rule for the agent.**
  - *What it may read:* single turns that the person typed, after the filter, each with a few facts of its turn (project, kind of task, tool that failed, whether an edit was undone). Never file contents, tool results, the agent's answers or other people's words. A new source needs no new program: its records come in the envelope with one line saying what they are, and the same reader reads them.
  - *Where:* a call without tools to a cheap model of **the provider those words already went to**, through the agent's own command, or a local model if the person names one. Never a third party.
  - *What it writes:* candidates in a small open grammar: *when* (a trigger), *do or do not* (free words, at most 200 characters), *where* (this path, this project, everywhere), **exact quotes** of the person with their record numbers, whether the person meant it to last, and whether one of the fixed kinds of check fits. No statement about what the person is.
  - *How a wrong reading is noticed:* (1) code checks that every quote stands word for word in a record the person typed; (2) a second pass, blind to the first's reasoning, must agree (in the one study this threw out 46% of the first pass's finds); (3) nothing takes effect before the person has seen the rule beside its quotes and pressed one key; (4) what takes effect is measured, and what never matters is removed; (5) twenty of the person's own settled answers are kept as a standing test of the reader, run at every change of model or prompt.
- **Floor:** with the reader off, `adapt tell "..."` and the plain counts still work: a tool for rules the person states.
- **Sharpest risk:** a sentence in a pasted block that looks typed becomes a candidate. The quote check passes it, because it is in the record. Only the person's key stops it, and people press keys.
- **Cheapest check:** run the reader over the 80 turns the reviewer labelled and over the owner's own settled answers. Pass: it agrees with the person in 85 of 100 where both are clear, and of 50 planted sentences in pastes, tool names and file names none becomes a candidate. Under one dollar.

### b. What can be changed that is not one more sentence in every request?

- **Obvious:** a better sentence.
- **The candidates, by what the person gets against the risk:**

| Change | What the person gets | Tokens while idle | Risk | Evidence |
|---|---|---|---|---|
| **A check by code after the answer** (the agent's diff, command or answer is tested against the rule before the person sees it; on a miss the agent is told and repairs) | The rule holds, not "is known" | none | Low if checks are data of a few fixed kinds read by Adapt's own program; high if a model writes code | The only step that moved compliance (54% to 70%); code checks 133 of 133 |
| **Taking away:** skills never used here switched to name-only or off, look-alikes shown, dead lines of the person's own rule files shown for removal | A smaller, cheaper start; better choice of skill | saves | Low, undone in one step | +20% cost of context files; look-alikes cost 7 to 30% |
| **The person's own repeated prompt as a command** | Less typing; their words | none until called | Lowest: no inference | Task skills help most |
| **A rule loaded only where it applies** (by path, tool or kind of task) | The rule, without paying for it elsewhere | small | Low | Instructions are followed when present |
| **Form and order of answers** (an output style: answer first, length, language) | Felt at once | replaces text, adds little | Low | Half of negative feedback is personal preference |
| **Effort and model by kind of task**, a fixed table, set at session start or in the header of a command or sub-agent | Money | none | Medium: worse work unseen | No learned router beats a fixed one; no hook can set the model |
| **A skill switched on**, only one that passed `check-skills` | A new ability | costs | Medium | Relevant is not useful |
| Tools, connectors, permissions | Convenience | - | High | Parked |

- **Choice:** the first four, in that order of trust: **check, take away, own command, scoped rule.** A sentence in every request is the last place, with a budget of 200 tokens for all such sentences together.
- **Floor:** if no rule of a person can be checked by code, taking away and the commands still pay.
- **Sharpest risk:** in TellOnce's own count only about a quarter of rules could be checked at all. Coding shows more to code than document work does (commands, diffs), but nobody has counted it. If the share is one in ten, the strongest lever is a small one.
- **Cheapest check:** take one person's repeated instructions from 30 days of history and count how many fit the fixed kinds of check. Free. Pass: one in three.

### c. When does a preference apply, when has it changed, and when is it noise?

- **Obvious:** scope by project, confidence that fades with age.
- **Other 1:** learn the scope from where the evidence came from and never ask.
- **Other 2:** ask the person every time.
- **Choice:**
  - *Applies:* a rule is born at the narrowest place its quotes support. The person sees the scope when they accept it and can widen it with one key. It widens by itself never; when the same rule is accepted in a second project, Adapt asks once whether it holds everywhere.
  - *Noise:* about 70% of events carry no preference. A candidate needs the person's own words of lasting ("always", "from now on", "never"), or the same wish in two sessions. One "shorter" is a redirection of that turn and is not stored as a rule.
  - *Changed:* a newer statement of the person **replaces** the older one; the old one is kept as history and is used for nothing. When the person does the opposite of a rule twice, the rule is set aside and Adapt asks once. A rule may carry a **probe** (for "use `uv run`": the file `uv.lock` exists); when the probe fails the rule is set aside and the person is told. No fading with age: a rule the person stated holds until they say otherwise; a rule that never fired in 60 days is offered for removal.
  - *Asking:* only when the answer is worth more than the question: the rule is costly to get wrong, or a check is waiting on it. At most one question in a session.
  - *A new job:* `adapt chapter` starts a new chapter: rules of the old one go to sleep, none is deleted. Adapt offers it when it sees three rules set aside in a week or only new projects for two weeks.
  - *Two people at one machine:* Adapt does not try to tell who is typing. A profile belongs to the user of the operating system. `adapt shared on` leaves only rules bound to a project.
- **Floor:** if nothing of this is built, every rule is bound to a project and holds until removed. That is what the agents do today.
- **Sharpest risk:** it asks too often and is switched off.
- **Cheapest check:** replay history and count how many questions it would have asked in a week. Pass: three or fewer.

### d. How does it earn its place in tokens and money?

- **Obvious:** a guardrail, "not more than 10% more tokens".
- **Other 1:** a fixed budget for standing text.
- **Other 2:** nothing standing at all.
- **Choice: a price on every change, and removal by itself.**
  - Each change has a line in a ledger with **exact** figures: tokens it adds to a request, the requests it rode in, the reader's calls. And exact counts of what it did: misses caught by its check, times a command was called, tokens taken away.
  - The order of places is the cost order: check (nothing while idle), command (nothing until called), scoped rule, standing sentence.
  - **A change that cost tokens for 30 days and has no count to show is switched off by Adapt and listed.** The person can pin it. A rule that the agent follows without help (its check never fires in 30 sessions) loses its sentence and keeps its check.
  - Adapt as a whole has a line too: reader calls plus added text, against tokens taken away. It begins by taking away, so that it starts below zero.
- **Floor:** the ledger alone tells a person what their own rule files and skills cost them per request. Nobody shows that today.
- **Sharpest risk:** the benefit of a rule that is simply followed is invisible; such a rule looks useless and is removed. Hence the pin, and the rule keeps its check.
- **Cheapest check:** from history, the tokens of the person's standing start (rule files, skill list) per request, times requests. Free. If under 3% of the bill, the "taking away" part is worth little for this person, and that is known on the first day.

### e. How can one person, with little data, see within two to four weeks that it helps?

- **Obvious:** corrections per 100 turns, on and off.
- **Other 1:** a weekly "how was it, 1 to 5". Honest, and too coarse to steer by.
- **Other 2:** on and off by session at random, many short blocks, analysed by re-shuffling. Sound, but with one person and a soft measure it needs a quarter of a year.
- **Choice: four counts that code can make exactly, one estimate, and a waiting list.**
  1. **Caught:** how often a check stopped a miss before the person saw it. Exact.
  2. **Said again:** for each rule the person accepted, how often they had to say it again. This is a closed question ("does this turn restate rule 7?"), far easier than "is this a correction?"; the person can settle each doubtful one. The baseline is the same question asked of their own 30 days before.
  3. **Cost:** tokens of the standing start, and tokens per request, before and after. Exact.
  4. **Undone:** the share of Adapt's changes the person removed. Exact.
  - **The waiting list.** A rule chosen because it was repeated often would fall by chance alone. So of the rules the person accepts in the first week, a third, drawn by lot, start two weeks later. The person sees which. "Said again" is compared between the rules at work and the rules waiting. Nothing is hidden and nobody's session is made worse in secret.
  - **Pass after four weeks:** said-again for rules at work at most half that of rules waiting and of the 30 days before; at least one catch a week; standing start not larger than before; fewer than one change in three undone. With fewer than six accepted rules the comparison is too small to mean anything, and the report says "too few rules to tell".
- **Floor:** counts 1, 3 and 4 need no model and no statistics.
- **Sharpest risk:** the person stops saying a thing because they gave up, not because it works. Silence is not success (90.67% of misalignments end unresolved). The catch count is the guard: a rule with no catches and no said-agains may be dead or perfect, and Adapt says "can not tell" for it.
- **Cheapest check:** ask the said-again question of 100 turns of history for five rules the owner names, and let the owner settle them. Pass: agreement in 85. Cents.

### f. How does it avoid flattering, narrowing and wrong pictures, and never infer sensitive traits?

- **Obvious:** a list of allowed attributes and a screen for forbidden words.
- **Other 1:** show the whole profile and let the person correct it.
- **Other 2:** a standing line telling the agent to stay critical. (It costs 13 to 21% of rightful personal use.)
- **Choice: there is no picture of the person. There are rules for the agent.**
  - **Form, not substance.** A rule may say how work is done and shown: commands, tools, format, length, language, order, what to check. It may never say what is true, what the person believes, how able they are, or that the agent should object less. "Stop warning me about X" is accepted only as a stated rule, bound to one project, with its consequence shown.
  - **Keep the instruction, drop the reason.** "I am dyslexic, keep it short" is stored as "keep answers short". The reader is told so; code screens every candidate for words of health, origin, belief, politics, sex life, union, money and mood, and drops a hit.
  - **The person's claims about facts are never stored as facts.** This is the ban at writing time that brought failure back from 68% to the level without memory.
  - **A rule never sounds surer than its quote,** and the quote goes with it.
  - **No dark profile.** What `adapt show` does not show has no effect. Test: remove the visible rules, and the agent's requests are byte for byte those of an agent without Adapt.
  - **Against narrowing:** Adapt changes the agent, not what the person is shown of the world; it ranks no content. Checks are never loosened by a guess. A job title picks a starting set of commands and skills to *offer* and is used for nothing else.
- **Floor:** even with the reader misbehaving, the screen and the person's key stand between a trait and the store.
- **Sharpest risk:** the record itself. Models infer personal attributes from plain text at up to 85%. Adapt does not infer them, but whoever gets the file can. So the record of typed words is short-lived (30 days), local, and can be switched off while rules stay.
- **Cheapest check:** 60 made-up turns that state a trait with a wish. Pass: 60 rules without the trait, or no rule. Cents.

### g. The first hour

- **Obvious:** a form with five questions, then three days of watching.
- **Other 1:** start from the job title and suggest a pack.
- **Other 2:** start from the project (languages, tests) and set things up.
- **Choice: a mirror of the person's own last 30 days, then one thing enforced before the hour is over.** Invented person: Ilse, who keeps the booking software of a small ferry line.
  - **Minute 0.** `adapt start`. One screen: what will be read (what she typed in this project, kept by Claude Code on this computer), what never (files, answers, pastes), that nothing leaves the computer unless she agrees in step 3, and how to remove everything.
  - **Minute 2, by plain code, nothing sent.** *"Each request of yours begins with 31,400 tokens before your first word. 6,200 are your rule files; 9 of their lines name files that no longer exist. 4,100 are the list of 23 skills; you used 4 of them here in 30 days, and two pairs look alike."* An offer: the 19 to name-only, the 9 lines shown for her to cut. One key each, one command to undo.
  - **Minute 5, her agreement.** *"To find what you keep repeating I would send 412 turns you typed, filtered, to the cheap model of the provider they already went to. About 3 cents. Show them first?"*
  - **Minute 8.** *"You said these more than once:"* five lines, each with her words and dates. *"'not python, uv run': 9 times in 6 sessions. I can check this by code: a `python` command is stopped and the agent is told. No text added to your requests."* *"'no comments in the code': 7 times. Checkable on what the agent adds."* *"'answer in Dutch when I write Dutch': 4 times. Not checkable; as an output style."* *"You typed nearly the same 60 words before every release, 11 times. Make it `/release`?"* She takes four, changes one wording, and leaves the fifth.
  - **Minute 40.** She works. The agent starts `python manage.py`; the check stops it; it runs `uv run`. One line under the answer: *"adapt: stopped 1 (python, your rule 2)."*
  - **Minute 60.** `adapt show`: four rules with her quotes, where each lives, what each cost (nothing, nothing, 40 tokens, nothing), one catch, and the start of each request now 26,900 tokens.
- **Honest means:** every line is a count or a quote of her own. Nothing is said about what she is. If there is little history: *"There is too little to go on; tell me a rule yourself with `adapt tell`."*
- **Floor:** minute 2 needs no model and no consent.
- **Sharpest risk:** the mirror is dull because her history holds no repeats. Then Adapt has nothing for her, says so, and that is the stop line of the first proof.
- **Cheapest check:** run minutes 2 to 8 on the owner's own history. Under 50 cents.

---

## 3. What nobody has built yet

Honestly: **little of the machinery is new.** Turning a correction into a scoped rule with exact quotes and a check is TellOnce's published idea. Memory with expiry and a citation check exists in Copilot; an approval inbox in Gemini CLI; ageing in Codex; a model router in Cursor. Reading single turns with a cheap model in the background is what TellOnce's plug-in does.

What is open, from the code and the documentation read:

1. **The check is in a paper, not in a product.** What TellOnce ships writes text rules and puts an index of up to 20 into every prompt; its checks run only in its experiments. No agent's memory checks anything by code. A small set of fixed checks that really run in the person's agent is unbuilt.
2. **Nobody takes away, and nobody prices.** The ten deployed systems add far better than they remove; evaluation was "universally desired but absent". TellOnce keeps no token count. A ledger in which each rule has a cost and a count, and leaves by itself, is unbuilt, and it is the part a vendor who sells tokens has least reason to build.
3. **Nobody changes anything but text because of what a person said.** Skills, the form of answers, effort, checks: no vendor documents it.
4. **Nobody asks first.** TellOnce learns by default with no approval; Claude Code's memory writes by itself. Given 66.9% planting, "the person's key on the exact words, stored outside the repository" is a real difference.
5. **Nobody starts from the history** that is already on the computer.
6. **One set of rules across agents and providers,** with the same check running in each. Rule files travel today (`AGENTS.md`); checks and the ledger do not.

What is **not** an edge and must not be sold as one: remembering preferences; a profile; learning from the crowd; routing by a learned model.

How long it lasts: point 1 lasts until TellOnce ships its checks or a vendor adds a "rule with check"; a guess is a year. Points 2 and 6 last longest. The honest size of the edge: a few thousand lines that someone else could write in a quarter. The lead would be in having the measured ledger of real people's rules first, and in being trusted.

## 4. The combined design, in one page

1. **One recorder** (the present collector, repaired) writes the envelope records. The writer of a turn is read from the session file.
2. **One reader**, two passes, cheap model of the same provider, single typed turns only. It writes candidate **rules for the agent** with exact quotes. Code checks the quotes and screens for traits.
3. **The person's key** on the exact words and the scope. Nothing takes effect without it. A newer statement replaces an older one.
4. **Placement in the cheapest form that works:** check by code, own command, rule loaded where it applies, output style, standing sentence (200 tokens for all), then settings: skills to name-only or off, effort and model by a fixed table at session start, a skill switched on only when `check-skills` says it passed.
5. **A ledger with a price and counts for every change,** undo in one step, and removal by itself.
6. **Four exact counts and the waiting list** as the measure.
7. **The first hour from history,** beginning with taking away.
8. **No picture of the person:** form not substance, the instruction without the reason, nothing that is not shown.
9. **One recorder and one format, two stores, one bridge** with the running note of the cost work: the person's rules go word for word into the note, so that a fresh conversation still has them; what the person rules inside a job comes back as a candidate. Work content never enters the person's store.
