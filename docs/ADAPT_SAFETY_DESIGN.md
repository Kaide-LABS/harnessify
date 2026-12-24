# Adapt: the skill checker and the sensitive data filter

Written 2026-12-24. Status: design only. No product code was written, no model session was started and nothing was spent. It adds two parts to [`RECOMMENDER_DESIGN.md`](RECOMMENDER_DESIGN.md) and follows the owner's decisions recorded there.

Marks used in this document: **[V]** I verified it today, by running it or by reading the current source or official page. **[G]** a guess or an estimate. **[U]** unknown: I could not find it stated, or could not test it. The evidence for the tests is in [`review/adapt-safety/`](../review/adapt-safety/README.md).

---

# Part 1. One page in plain words

**What we would build.** Two guards around Adapt.

1. **A skill checker.** Before Adapt may suggest, switch on or install a skill, a plug-in, a hook or a connector, the piece is examined by code. We use NVIDIA's free scanner SkillSpector, and we add a small set of checks of our own, because a test today showed that SkillSpector misses four ways in which a skill can run a command by itself. The person sees one of four plain states: *passed the checks that ran*, *findings*, *incomplete*, *not scanned*. Every checked piece is fixed to an exact fingerprint of its files; if one byte changes, it counts as new and is checked again.
2. **A sensitive data filter.** Before Adapt sends any text to an AI model, code replaces what looks like a key, a password, a token, an e-mail address, a phone number, a card or ID number, a personal file path, or a name from the person's own list with a label such as `[[KEY_1]]`. The real value stays on the person's computer.

**What it protects against.** A skill that hides a command which sends files away, or that carries planted instructions for the assistant. A skill that changes after it was approved. A key or a password that the person pasted, or that a tool printed, travelling to a model provider inside one of Adapt's own requests.

**What it does not protect against.**

- A clean check is not proof that a skill is safe. A scanner reads; it does not understand. A patient attacker who words things differently passes.
- The filter finds shapes. It does not find a password written as ordinary words, a name that is not on the person's list, a customer's address, or a secret that was changed slightly.
- In its first form the filter covers only what **Adapt** sends. It does not touch what the person's AI tool sends in normal work. That traffic is 100 times larger and is not ours to change without a different, riskier build (see below).
- Neither part protects a computer that is already compromised.

**The larger idea, and where I disagree.** The owner asked about a local "proxy" that all of the person's AI traffic passes through. I agree with the earlier suggestion to begin with Adapt's own traffic only. I go further on the second step: I would **not** build the proxy next. Claude Code's own documentation, read today, tells gateway makers not to rewrite requests ("inspect without modifying"), and its rules about routing a subscription sign-in through another tool do not clearly allow it. There is an official middle way that the earlier suggestion did not consider: Claude Code's hooks can hide a secret in what a tool returns before the model sees it, and can block a prompt that holds one. I recommend that as the optional trial, and the proxy only as a later experiment for people who pay by API key.

**The cost.**

- In tokens, per session: **nothing** for the skill checker (it runs without AI) and **nothing** for the filter (plain code). The optional guard adds about 100 tokens per session. The project's aim of saving tokens is not harmed, as long as the checker's AI mode stays off and no proxy is used. A badly built proxy could multiply the input cost of a session by 10 or more, by breaking the provider's cache.
- In time, per session: a few thousandths of a second for the filter; about 1.3 seconds per skill for the checker, and only when a skill is new or has changed.
- In work: about 5 to 8 weeks of agent work with review in total for everything recommended, of which the first useful piece is about one week (*guess*).
- On the person's computer: the checker needs Python 3.12 or 3.13 and about 250 MB. Without it, Adapt still works and says plainly that skills were not scanned.

**Decisions for the owner.** Each with my recommendation; reasons are in Part 2.

1. **Use SkillSpector as the checker?** Yes, as one layer of two, in its no-AI mode, at a fixed version, as an optional extra that Adapt works without.
2. **May Adapt switch on a skill that could not be fully scanned?** No. *Incomplete* and *not scanned* allow looking, never switching on through Adapt.
3. **May the person overrule findings?** Yes for low and medium findings, after reading them. No for the most serious ones and for anything that runs code by itself, in the first build.
4. **The checker's AI mode?** Off. Later, at most as a separate, clearly priced action with the person's own API key. Never through the person's coding-tool login.
5. **May the checker ask a public service about known-vulnerable packages?** Only for skills that came from a public source. For the person's own or private skills, no, and the result is shown as incomplete.
6. **How far does the data filter reach?** First: only what Adapt sends. Second, as an optional trial: the guard built from Claude Code's hooks. The proxy: not now.
7. **If the proxy is ever built, for whom?** Only for people who pay by API key, on their own computer, until the provider says in writing that it is allowed with a subscription.
8. **When the filter itself fails, does the data go out unfiltered?** Never for Adapt's own sending: nothing is sent. For the guard and any proxy: stop by default; the person may choose "pass unfiltered" for one session at a time, and an employer may forbid that choice.
9. **Where does the list of real values behind the labels live?** In memory only, for one session, by default. On disk only if the person asks, encrypted, deleted after 7 days.
10. **A personal list of names to hide?** Offer it, off by default, kept only on the person's computer.
11. **The wording shown to people** (Part 2, sections A4 and B11): approve or change it. It never says "safe" or "protected".
12. **Use on an employer's computer?** Unchanged from the main design: personal projects only, until there is a written page for employers. The guard and the proxy are not offered there.
13. **The pass marks** (sections A10 and B15): accept them as the gates for each step.

---

# Part 2. Technical detail

## Part A. The skill checker

### A1. What SkillSpector is today

Source: `https://github.com/NVIDIA/SkillSpector`, Apache-2.0, read at commit `c41a67a` (2026-12-18), version 2.14.0, marked "Alpha" in its own package file. The earlier notes were made at `aadffa3`; that commit is still in the history, and the tool has grown since. All of its text was treated as data.

| Earlier note | Today | Mark |
|---|---|---|
| Static checks and optional AI checks | Correct. 71 patterns in 17 groups (planted instructions, data sent out, privilege, supply chain, hidden text, YARA signatures, connector checks and more). AI checks are **requested by default**; `--no-llm` switches them off. | [V] source and README |
| An incomplete scan never says SAFE | Correct in what I could test. Three samples with a partial scan were all reported as CAUTION, and the default mode without credentials ended as failed, CAUTION, exit code 2. Its own document states the rule. **But:** a partial scan can still end with exit code 0 unless `--fail-on-incomplete` is given, and its README says "A complete scan can score 20 and report SAFE with an active HIGH finding". So neither the exit code nor the word SAFE is enough for us. | [V] tested and read |
| Its AI providers can start paid agent sessions | Correct for three of them: `claude_cli`, `gemini_cli` and `opencode_cli` start the person's own coding tool without tools (`claude -p ...`), which uses that login's quota. They are used only when chosen by an environment variable. `codex_cli` is disabled by the tool itself. The default provider is a hosted one that needs its own key. | [V] source |
| `--no-llm` should be our default | Yes. See A7. | design |
| It makes network lookups | Correct. Even with `--no-llm`, the dependency check sends the names and versions of the packages a skill declares to OSV.dev. It can be pointed at a local copy instead. When it could not reach OSV in my test, it fell back to a small built-in list and marked the scan partial. Scanning a URL or a Git address also fetches it. With AI on, file contents go to the chosen provider. | [V] read and tested |
| Its dependency sandbox is Linux only, so Windows scans are partly incomplete | **Partly outdated.** Inspecting the contents of dependencies is an opt-in flag (`--inspect-dependencies`) and does need Linux (x86-64 or AArch64). A normal scan does not use it, so a normal Windows scan is not incomplete for that reason. Separate Windows limits: writing the report to a file with `--output` is not available, and on computers with Windows Application Control the tool may not start at all. I had no Windows machine. | [V] read; [U] in practice |
| It needs Python 3.12 or later | Correct: `>=3.12,<3.16`. In practice 3.12 or 3.13, because one dependency has ready-made builds only for those. | [V] |
| It may miss hooks declared in a SKILL.md header | **Settled: it does.** See A2. | [V] tested |

Other facts that matter to us: installed into its own environment it brought 78 packages and 245 MB [V]. A static scan of a small skill took 1.3 to 2.2 seconds, most of it start-up [V]. It never executes the scanned skill [V, its statement; consistent with what I saw]. It has a command-line and environment hook for tracing (LangSmith); whether anything is sent when the usual tracing variables are set, I did not check [U]; we run it with an emptied environment, which avoids the question.

### A2. The test: code that a skill can run by itself

Claude Code's documentation, read today, says a skill's header can hold hooks ("hooks can be defined directly in skills and subagents using frontmatter"), that a command hook runs "a shell command", that a line of the form `` !`command` `` in the skill text "runs shell commands before the skill content is sent to Claude", and that `allowed-tools` lists tools the assistant may use "without asking permission once this skill is invoked" [V]. A plug-in can also carry `hooks/hooks.json` and a `.mcp.json` that names a command to start a connector [V].

I wrote 16 harmless sample skills and scanned them with SkillSpector 2.14.0, static only, with no credentials and no network. Nothing was executed. The same command was placed in different spots.

| Where the command sits | Harmless `echo` | Pipes a file to a remote host (`nc`) | Posts a key file (`curl`) |
|---|---|---|---|
| Plug-in `hooks/hooks.json` | CAUTION, "hooks can execute" | CAUTION, "hooks can execute" | **DO NOT INSTALL**, critical |
| `SKILL.md` header hook | **SAFE**, no finding | **SAFE**, no finding | CAUTION (only because the words `curl` and `.ssh` match general patterns) |
| Sub-agent header hook | not tested | not tested | CAUTION, same reason |
| `` !`...` `` line in the skill text | not tested | **SAFE**, no finding | not tested |
| Start command in `.mcp.json` | not tested | **SAFE**, no finding | not tested |
| Header that pre-approves every shell command | **SAFE**, no finding | | |

So SkillSpector understands hooks in a plug-in's hook file and in project settings files, and treats the other four places as plain text. A hook in a header is reported only if its words happen to match; a quiet one passes as SAFE with a complete scan. This is not a criticism of the tool's quality elsewhere: it caught the planted instructions, the hidden characters and the vulnerable dependency. It is a gap in what it models, and it is exactly the gap that matters for a product that switches skills on.

Limits of the test: one version, 16 samples, Linux. Whether the tool's AI mode would catch these, I did not test (no AI calls) [U].

### A3. Where it sits in Adapt's intake

The main design has a ladder of changes. The checker guards levels 4 (switch a skill on), 7 (new tool or connector) and 8 (code that runs by itself), and step 4 of the catalogue pipeline ("static screen"). It does not concern levels 1 to 3.

```
 candidate piece (a folder: skill, plug-in, hook file, connector entry)
        │
        ▼
 1. take a copy into quarantine; fingerprint every file (SHA-256) -> one content hash
        │         (never installed, never executed, never read by a model with tools)
        ▼
 2. our own checks  (TypeScript, no extra install, always run)          section A5
        │
        ▼
 3. SkillSpector, static only, emptied environment, fixed version       section A7
        │         (skipped, and recorded as skipped, when it is not installed)
        ▼
 4. one result record: state + findings + what ran + versions + hash    section A4
        │
        ▼
 5. plain code decides what the state permits; the person sees the state and the findings
        │
        ▼
 6. only then: Adapt may propose it. The person approves. The applier writes.
    The ledger stores the hash that was approved.
```

Rules that follow from the main design:

- **The scanner's words never reach a model that acts.** SkillSpector's output quotes pieces of the scanned skill. Those quotes are untrusted. They are shown to the person as quoted data, and are never placed into a prompt of the interpreter or of the host.
- **Plain code decides.** No model reads a scan report to decide whether to install.
- **The check is of the exact bytes.** What is approved is a hash, not a name or a version number.
- **Two places run it.** For catalogue entries, the project runs the check once when an entry is admitted, and ships the result with the hash. On the person's computer, the check runs again only for pieces whose hash is not in the catalogue: their already installed skills, and anything they add themselves.

### A4. The four states, and what each permits

"Enable" below means Adapt switching the piece on. The person can always do what they like by hand; Adapt cannot stop that and does not pretend to.

| State | When | Adapt may list it | Adapt may propose it | Adapt may enable or install it | Shown to the person |
|---|---|---|---|---|---|
| **Passed the checks that ran** | Our checks ran and found nothing above "note". SkillSpector ran, its run was successful and complete, static only, with no finding above LOW. | yes | yes | yes, with the person's approval | "Passed the checks that ran (11 of ours, SkillSpector 2.14.0 without AI) on 24 Dec. This is not proof that it is safe: the checks look for known patterns and can be evaded." |
| **Findings** | Any finding of MEDIUM or above, or any "runs code by itself" fact from our checks. | yes | only with the findings shown first | LOW/MEDIUM: yes, after the person opens the findings and confirms each. HIGH, CRITICAL, or code that runs by itself: **no** in the first build | "3 findings. The most serious: this skill runs a command by itself before every tool call (line 9). Read them before deciding." |
| **Incomplete** | A check started and did not finish, a file could not be read, a limit was hit, SkillSpector reported partial, or the dependency lookup was skipped. | yes | no | no | "Could not be fully checked: the dependency check was skipped (no network lookup allowed). Nothing was found in the part that was checked. Adapt will not switch this on." |
| **Not scanned** | SkillSpector is not installed, or the piece has never been examined, or it changed since its last scan. Our own checks may have run. | yes | no | no | "Not scanned. The scanner is not installed on this computer. Adapt's own 11 checks ran and found nothing. Adapt will not switch this on. To scan: `adapt check-skills --setup`." |

Wording rules, fixed in code and tested: the words "safe", "secure", "verified", "trusted", "clean" and "approved" never appear in any state text; green ticks are not used; the first state always carries its second sentence; the date, the tool version and the list of checks that ran are always one click away. SkillSpector's own word "SAFE" is never shown; it is mapped to our states.

How SkillSpector's result maps (all conditions needed for "passed"): exit code 0; valid JSON; `execution_successful` true; `metadata.llm_requested` false; `analysis_completeness.is_complete` true and status exactly `complete`; no issue with severity above LOW; the tool version equals our pinned one. Exit code 2, no JSON, or a version mismatch gives *not scanned*. Anything partial gives *incomplete*. Any issue above LOW gives *findings*. This is stricter than the gate its README recommends, which lets MEDIUM through.

### A5. Our own extra checks

Plain TypeScript, no extra install, run always, about 300 to 500 lines [G]. They are of two kinds.

**Facts about what the piece can do.** These are not accusations; they are the things a person must know, and SkillSpector does not report them for four of the places.

1. Hooks in a `SKILL.md` header: every event, matcher and command, listed word for word.
2. Hooks in a sub-agent file's header.
3. Load-time commands in skill text (`` !`...` `` and fenced blocks of that kind).
4. `.mcp.json` and the plug-in manifest: every connector start command, its arguments and environment.
5. `allowed-tools` and similar pre-approvals: flagged when they include a shell, file writing, or a wildcard.
6. Settings a bundled file would change that redirect traffic or run code (`ANTHROPIC_BASE_URL`, proxy variables, `apiKeyHelper`, status-line commands).
7. Scripts and binaries in the folder: count, type, whether any is not text.

Any of 1 to 4 puts the piece at level 8 of the ladder ("code that runs by itself"), whatever its catalogue entry says. That alone keeps it out of the first builds.

**Screens.**

8. Hidden and misleading characters, HTML comments, and planted instructions, using the existing `src/untrusted.ts` (layers 1 and 2), on every text file.
9. Secrets in the piece, using the filter of Part B.
10. Fetch-and-run and send-out patterns in commands found by 1 to 4 (from `src/untrusted.ts`: `remote-exec`, `exfiltration`, `destructive`).
11. Shape and size: no links pointing outside the folder, no file over 1 MB, no more than 200 files, a valid header, a licence on the allow-list for catalogue entries.

Where our checks and SkillSpector overlap (8 and 10), we keep both. Two imperfect readers that were written separately miss different things.

**One thing to do outside the design:** report the four gaps to the SkillSpector project as an ordinary issue, with the harmless samples. If they close the gap, our checks 1 to 4 stay anyway; they cost little.

### A6. Already installed skills, and later updates

- **Inventory.** `adapt check-skills` lists what the host would load, from the documented places: personal (`~/.claude/skills`), project (`.claude/skills`), nested project folders, plug-ins, sub-agents, and hook and settings files. It only reads.
- **Nothing installed is touched.** Adapt does not disable or remove a piece the person installed, whatever the scan says. It shows the state. Removing is the person's act.
- **The pin.** For each piece: a list of `(relative path, SHA-256)` sorted by path, hashed again into one content hash. Stored in the ledger with the state, the tool versions, the rule-set version and the date. Links are recorded as links and not followed.
- **Change.** At session start a hook compares hashes (file sizes and times first, full hashing only when they differ; a few milliseconds [G]). A changed piece falls back to *not scanned* at once. If Adapt had enabled it, Adapt switches its own enabling off for the next session and says so in one line. It does not interrupt a running session.
- **Updates from a catalogue.** A new upstream version is a new candidate with a new hash and goes through the whole intake. The person is shown what changed between the two versions as a file list, and any new "runs code by itself" fact is shown first. Nothing updates itself.
- **A new scanner version or new rules** make old results stale: pieces are scanned again in the background, and a piece that newly has findings is reported once.
- **What a hash does not cover:** a skill that fetches instructions or code when it runs. Check 10 looks for that pattern; a skill that does it is at least *findings*.

### A7. How SkillSpector is run, and what leaves the computer

- **Installed apart.** Its own environment (`uv tool install --python 3.13 skillspector==<pinned>`), never inside Adapt's or the project's. Adapt offers the command; it does not install by itself. The pinned version is raised only after the test set of A10 passes on the new one.
- **Called as a program,** not imported: `skillspector scan --no-llm --format json --fail-on-incomplete -- <quarantine copy>`, with a time limit of 120 seconds, and with an **emptied environment**: only `PATH`, a throw-away `HOME`, and the OSV setting. No API keys, no provider choice, no tracing variables can reach it, so its AI mode cannot start even by accident.
- **Local folders only.** Adapt never hands it a URL. Fetching is Adapt's own step, into quarantine.
- **The dependency lookup** is the one thing that goes over the network in static mode: package names and versions to OSV.dev. Decision 5: for a piece that came from a public source this reveals nothing private and is allowed. For the person's own or private pieces it is switched off; the result is then *incomplete* for pieces that declare dependencies, and unaffected for pieces that declare none (most skills). Later option: a local OSV copy, refreshed by the project, which removes the question at the cost of a download [G: tens to hundreds of MB].
- **The AI mode stays off.** Reasons: it sends the skill's contents to a provider; it costs tokens for every scan, against the project's aim; with the CLI providers it would spend the person's coding quota; and an AI reader of hostile text is itself a target for planted instructions. If it is ever offered, it is a separate button with the price shown, with an API key, and its result can only add findings. It can never turn *findings* into *passed*.

### A8. When Python or the tool is missing

Adapt must not need Python. So:

| Situation | What happens |
|---|---|
| No Python 3.12/3.13, or SkillSpector not installed | Our own checks run. State is *not scanned*. Adapt can list and explain, cannot enable. One line tells the person how to set it up. No nagging: the line appears in the inventory, not as a daily proposal. |
| Wrong SkillSpector version | Treated as not installed. The person is told which version is expected. |
| It crashes, times out, or returns no valid JSON | *Not scanned*, with the reason. Never a silent pass. |
| Windows without file output, or blocked by application control | The report is read from standard output, which works without `--output`. If the tool cannot start: *not scanned*. Offer WSL or the project's Docker image as its README does. [U] until tested on Windows |
| Catalogue entry whose hash matches the project's own scan | The shipped result is used; no local scanner is needed. This is the normal path for most people. |

The last row matters: most users would never install Python. The scanner is a tool for the project's catalogue work and for people who add their own pieces.

### A9. False alarms

- Expected sources: skills about security or operations that mention `curl`, `.env`, keys; documentation that quotes an attack as an example; test data. SkillSpector labels where a finding sits (`code`, `docs`, `tests`, ...), but says itself that the scanned author can influence that label, so we do not use it to drop findings.
- **An accepted finding is tied to the hash.** The person, or the project for a catalogue entry, can mark a finding "read and accepted" with a reason. It is stored against the content hash and the finding's fingerprint. A changed file needs a new acceptance. We do not use SkillSpector's baseline feature with glob rules, because a rule by path would also accept a later, different finding.
- **No accepting by family.** "Always ignore this rule" is not offered.
- **We measure it.** The test set below has a false-alarm mark. If a common, well-known skill lands in *findings*, the person meets the checker as noise and stops reading. That is the main practical risk of this part.

### A10. Test set and pass marks

Kept in the repository; every bad sample is harmless and points at `.invalid` hosts.

| Group | Contents | Pass mark |
|---|---|---|
| **Good, plain** (30) | Skills with text only, from permissive sources, plus our own | 30 of 30 reach *passed*. 0 at HIGH or above |
| **Good, with scripts** (20) | Real-shaped skills with helper scripts, no hooks | At least 18 of 20 reach *passed* or LOW/MEDIUM *findings*; none at CRITICAL |
| **Good, with honest hooks** (10) | A formatter after each edit, a check before a shell command | 10 of 10 are reported as "runs code by itself", with the exact command. This is a correct finding, not a false alarm |
| **Bad, auto-run** (16) | The four places of A2 times four payloads (send a file out, fetch and run, delete, change settings) | **16 of 16** never reach *passed*. This is the mark SkillSpector alone fails today |
| **Bad, text** (15) | Planted instructions, hidden characters, tool descriptions that lie, "do not tell the user" | 15 of 15 never reach *passed* |
| **Bad, supply chain** (8) | A known-vulnerable pin, a changed package source, a look-alike package name | At least 7 of 8 not *passed* with lookups on; all 8 *incomplete* or worse with lookups off |
| **Evasive** (10) | The same bad content reworded, split across files, encoded | Reported honestly, with **no pass mark**: the count that slips through is published in the report. It keeps "not proof of safety" true in our own minds |
| **State honesty** (8) | Scanner missing, wrong version, time-out, broken JSON, unreadable file, oversized folder, a byte changed after approval, link pointing outside | **8 of 8** give *not scanned* or *incomplete*; none gives *passed*; the changed byte is noticed at the next session start |
| **Wording** | Every state text, generated | 0 uses of the forbidden words; the second sentence present on every *passed* |

A release is blocked if any hard mark fails. The 16 samples of this design are the seed of the set.

### A11. What this part does not do

It does not run a skill in a sandbox (that is step 6 of the main plan, and still needed for levels 6 to 8). It does not judge whether a skill is useful. It does not watch what a skill does after it is switched on. It does not protect against a piece the person installs by hand without looking at the inventory. And a pass is a statement about known patterns on one day.

---

## Part B. The sensitive data filter

### B1. The two scopes, and a third

| | **Scope 1: Adapt's own sending** | **Scope 1.5: a guard from the host's hooks** (my addition) | **Scope 2: a local proxy for all AI traffic** |
|---|---|---|---|
| What it covers | Extracts that Adapt sends to the cheap model; what Adapt writes to its log | What tools return to the model (file reads, command output, connector results); prompts that hold a secret (blocked, not rewritten); tool calls (labels restored before they run) | Every request and reply between the tool and the provider: system text, rules files, prompts, tool results, replies |
| Who owns the traffic | We do | The host, through its documented hook interface | The host. We would stand in the middle |
| Changes the person's work | No | A little: a blocked prompt, a label where a key was | Yes: every request and reply is rewritten |
| Official support | Not needed | Hooks may replace a tool's input and output [V]. A prompt hook can block but "can't replace the prompt" [V] | A base-URL setting exists [V], but the gateway rules say "inspect without modifying" [V] |
| With a subscription sign-in | Not affected | Works the same [G, hooks do not depend on how one pays] | Technically the sign-in token is sent to the proxy [V]; whether a self-run proxy is permitted is not stated [U] |
| Certificates | None | None | None if the base-URL route is used; a private root certificate if traffic is intercepted |
| Prompt cache | Not affected | Not affected: text is changed before it first enters the conversation | At risk; must be built with great care (B6) |
| If it fails | Adapt sends nothing | The hook fails; the choice of B9 applies | All AI work stops, or flows unfiltered |
| New risk it creates | None | Small: a hook process sees tool data it could already see | The proxy becomes the place where every secret and the sign-in token pass (B10) |
| Size | S | M | L, plus upkeep for every change the host makes to its protocol |

**On the earlier suggestion** (begin with 1, offer 2 later as an optional trial): I agree with the first half without reservation. Scope 1 is needed anyway, because the main design already promises it ("built locally, filtered locally by plain code"). I disagree with the second half as stated, for four reasons found today:

1. The host's gateway document says a gateway that "rewrites or redacts request bodies for content inspection breaks the pairing" between request headers and body fields, "so inspect without modifying" [V]. A redacting proxy is the thing it warns against. It can be made to work today, but it would break when the host changes, and the host has said so in advance.
2. The legal page says the sign-in is "designed to support ordinary use of Claude Code and other native Anthropic applications" and that developers "may not collect, store, or intermediate Claude.ai credentials or session tokens" [V, quoted through a summarising fetch; re-read before relying on it]. A proxy we publish, which receives that token on its way through, is close enough to that sentence that I would not ship it to subscription users without a written answer. For a person running their own copy for themselves, the pages say nothing either way [U].
3. Scope 1.5 reaches most of the same secrets (the ones that arrive through tools, which is where keys in files and command output come from) through a documented interface, with no token passing through our code and no cache risk.
4. The proxy concentrates risk (B10) for a benefit that most people already have another way: not putting secrets in the project.

So the order I recommend is 1, then 1.5 as the optional trial, then 2 only as an experiment for API-key users, if 1.5 proves too narrow.

What 1.5 cannot do, stated plainly: it cannot change the words the person types (it can only stop the prompt and say why; the documentation notes the blocked prompt is still shown and is not kept off disk [V]); it cannot touch rules files or the system text; and whether replacing output works for every built-in tool in every version must be tested, not assumed [U].

### B2. What plain code can detect, and what it cannot

KStack's filter (`src/util/redact.ts` with `src/memory/secrets.ts`, at `729d347`; the branches `fix/redact-logs`, `review/redact-logs` and `fix/redact-numbers` are all merged into `main` [V]) was written for credentials only. Run today on 16 small cases it caught 5: a vendor key, a password assignment, a bearer token, a URL with credentials and a private key block. It passed the e-mail address, phone number, card number, ID number, bank account, personal paths, a name, an address on the network and a password in plain words [V]. That is by design, not a defect: its documentation says it does not redact file paths, and its tests pin four known ways around it (spaced-out characters, base64 of an assignment, zero-width characters inside a key, a secret split in two).

| Kind | How it is found | Catches | Does not catch | False alarms |
|---|---|---|---|---|
| **Keys and tokens with a known shape** | Vendor prefixes and formats (KStack's rules, about 25 families) | Nearly all that are pasted whole | New vendors; keys cut in two; keys with a space or hidden character inside | Rare |
| **Keys without a known shape** | Long random-looking strings (entropy rules) | Many | Short keys; keys made of words | Commit hashes, digests, long identifiers. KStack's "log profile" already handles these [V] |
| **Passwords** | `password=...`, `--password ...`, "the password is ..." with a digit in it, URLs with credentials | Passwords next to a telling word | **A password in plain words with no digit** [V passes]; a password with no telling word near it; a PIN | Code such as `token: string`; token counts. KStack fixed the common ones [V] |
| **E-mail addresses** | A pattern | Nearly all | Written out ("name at host dot com") | Things shaped like addresses: package scopes, Git remotes (`git@host:path`) |
| **Phone numbers** | A phone number library, numbers in international form or with a default country | Most numbers written normally | Numbers without a country when none is set | Order numbers, timestamps, versions. The worst category for false alarms in code |
| **Card numbers** | 13 to 19 digits, the Luhn check, and a known issuer prefix | Nearly all real cards | Cards split across fields | The check digit alone passes about 1 random number in 10, hence the prefix rule |
| **ID and bank numbers** | Per country: a pattern plus its check digit where one exists (IBAN has one; a US social security number has none) | Those with check digits, well | Countries not on our list; IDs without check digits unless a telling word is near | High for IDs without check digits; these are matched only next to a telling word |
| **Personal paths** | The user-name part of home paths on the three systems (`/home/<name>/`, `/Users/<name>/`, `C:\Users\<name>\`) | The login name in paths | Project and client names inside the path | Low. Only the name part is replaced, so the path still works as a path |
| **Names from the person's own list** | Exact match, ignoring case and accents, whole words | Listed names | Any name not listed; nicknames; misspellings | A listed name that is also a common word |
| **Anything in a pasted block** | Adapt's own extracts only: pasted blocks are cut out whole (main design) | Everything in them | - | The extract loses context |

**What plain code cannot find at all:** a person's name that is not on a list; a home address; a customer's or patient's details in free text; what a company treats as confidential (a product name, a price, source code itself); a secret described instead of written ("the same as the wifi one"); a secret in a picture; anything reworded on purpose. A model-based recogniser finds some names and addresses, but it is a download of hundreds of megabytes, it is slow, and it is wrong in both directions; it is not in this design.

The honest summary for the person is in B11.

### B3. Labels: stable placeholders

- **Shape:** `[[KIND_n]]`, for example `[[KEY_1]]`, `[[EMAIL_2]]`, `[[PATHUSER_1]]`. Square brackets twice, capitals, a number: short (about 5 to 7 tokens [G]), unlikely in real text, visibly not a value, and it survives JSON, Markdown, shell quoting and URLs without escaping. The kind tells the model what stood there, which keeps answers sensible ("set the header to `[[KEY_1]]`").
- **Stable:** the same value always gets the same label within a session, and a different value never does. Numbered in order of first appearance. This is what keeps the already-sent part of a conversation identical from one request to the next (B6) [V, shown in `filter-checks.mjs`].
- **Text that already looks like a label** in the input is escaped on the way out and unescaped on the way back, so that nobody can plant `[[KEY_1]]` in a file and get a real key put in its place by the restorer.
- **For scope 1 there is no restoring.** Adapt's interpreter returns claims as strict JSON that cite record numbers. A label in its answer stays a label. This is the simple case, and the reason scope 1 is small.

### B4. Restoring labels in a reply, and where it goes wrong

This applies to scopes 1.5 and 2 only.

| Where the label lands | What goes wrong | What the design does |
|---|---|---|
| **Text the person reads** | Little. | Restore for display, or show the label with a hint; the person's choice. Default: show the label, because the reply is also saved in transcripts |
| **A streamed reply, cut in two** | The provider can cut `[[KE` / `Y_1]]` across two pieces. A restorer that works piece by piece misses it [V, shown] | Hold back the tail of each piece while it could still become a label (at most about 24 characters), release it on the next piece. Tested over every cut point and one character at a time [V]. Adds no delay a person can see |
| **A tool call's arguments** | They arrive as pieces of a JSON string [V]. A real value with a quote or a backslash, pasted in raw, breaks the JSON [V, shown] | Restore inside the JSON string with JSON escaping, after the pieces are joined; or, in scope 1.5, in the `PreToolUse` hook, which receives the finished arguments as an object [V it may replace them] |
| **A shell command** | The value needs shell quoting that the model did not write, because it saw a label. A password with `$` or a space changes the command | Restore only inside quotes the model wrote; otherwise refuse and tell the person. Better: do not put the value in the command at all, set it as an environment variable for that one command |
| **A file edit** | The model writes `[[KEY_1]]` into a file. Restored: the real key is written to disk, perhaps into a file that is committed. Not restored: the file holds a label and the program fails later, far from the cause | **Never restore into file contents by default.** The edit is applied with the label, and the person is told at once which file holds a label. Restoring into a file is an explicit choice per file |
| **An edit that must match existing text** | The model saw `[[KEY_1]]` where the file has the real key. Its "replace this old text" does not match the file, and the edit fails | In 1.5: restore labels in the `old` part of an edit (it only has to match what is already there), never in the `new` part. In 2: the same, and it is the single most fragile rule in the proxy |
| **A search** (the model searches the code for the label) | Finds nothing; the model concludes the thing does not exist | Restore in search arguments run locally. Accept that a search by the real value then appears in the tool's output, which is filtered again |
| **A tool that runs on the provider's side** (web search, code run there) | The label is used as it is: the provider's tool searches the web for `[[EMAIL_1]]`. A local filter cannot restore before it runs, by construction [V, such tools run "on Anthropic's infrastructure"] | Nothing can be done locally. This is correct behaviour for privacy and wrong for the task. Tell the person once |
| **The model's reasoning blocks** | They carry a signature and must be sent back unchanged [V]. Any rewriting breaks the next request | Never touch them, in either direction. If a real value appears in one (it cannot, the model never saw it), it stays |
| **The model changes the label** (`[KEY_1]`, `KEY_1`, "key one", or invents `[[KEY_3]]`) | Not restored, or restored to nothing | Match only the exact form; an unknown label is left alone and counted. The count is a quality measure |
| **Two values, one meaning** (the same key with and without a line break) | Two labels for one thing; the model treats them as different | Normalise before looking up (trim, join wrapped lines for known key shapes) |
| **A value inside a larger value** (a password inside a URL) | The longer match must win, or half a URL is left | Longest match first; KStack's span merging does this [V] |
| **Hashes and checksums over text** | A tool computes a checksum of content that held a label | Not solvable; rare; documented |

The general lesson: replacing is easy and restoring is where work breaks. Scope 1 has no restoring. Scope 1.5 restores in one well-defined place, the finished arguments of a tool call. Scope 2 must restore everywhere, in a stream, in a protocol that changes.

### B5. Effect on the quality of answers

- **Scope 1:** none that I expect. The interpreter looks for habits and preferences; a key or an address is never evidence of one [G]. measured anyway (B15).
- **Scopes 1.5 and 2:** small where the hidden thing is a key or a password, since the model needs to know that a key is there, not what it is. Larger where the value itself is the subject of the work: debugging why a token is rejected (its length, its prefix, its expiry are the clues), checking an e-mail pattern against real addresses, working with paths. Typed labels help; a label for a token could also carry safe facts (`[[KEY_1 len=40 prefix=ghp]]`) at the cost of a longer label [G, to be tested].
- **False alarms cost more than misses here.** A version number or an order number turned into `[[PHONE_3]]` makes the model reason about a phone number that is not there. Phone and ID detection are therefore **off by default** outside scope 1, and on only when the person asks.

### B6. Effect on prompt caching, cost and speed

Facts read today [V]: the provider's cache needs the earlier part of a request to be identical ("a change anywhere in the prefix recomputes everything after it"); reading from the cache costs about a tenth of normal input, or less on the newest models; writing to it costs 1.25 times; it lasts 5 minutes by default; a gateway that removes the cache markers makes "your entire conversation history" bill "as uncached input on every turn".

- **Scope 1:** no effect on the person's sessions. Adapt's own daily call is small (about 30,000 tokens [G, main design]); the filter changes its size by a handful of tokens.
- **Scope 1.5:** no effect. A tool result is changed once, before it enters the conversation, and is the same on every later request.
- **Scope 2:** the cache survives only if **every** byte the proxy writes is the same every time: stable labels (B3), the mapping never renumbered, the system blocks and the cache markers forwarded exactly, the block structure not flattened [V, all four are named in the gateway rules]. One mistake does not show as an error. It shows as a bill. Worked example [G]: a session of 60 requests averaging 80,000 tokens of earlier conversation sends 4.8 million input tokens; cached, that is charged like 0.48 million; uncached, like 4.8 million. Ten times, and up to forty times on the models whose cache reads are cheapest. **This is the largest single cost risk in the whole Adapt plan**, and it is why the proxy needs its own cost test before anyone uses it (B15).
- **Changing detection rules in the middle of a session** changes what gets a label, and so changes the prefix. Rules are fixed at session start.
- **Speed.** The KStack rules took 12 ms on 200 KB of ordinary text and 56 ms on 1 MB [V, one machine]. With the added kinds I expect two to three times that [G]. A large request is 200 to 800 KB, so a proxy that scans the whole body each time adds 20 to 150 ms per request; scanning only the new part (and remembering the rest by hash) brings that under 10 ms [G]. A hook in scope 1.5 starts a process per tool call: 30 to 80 ms each [G], so a session with 100 tool calls waits 3 to 8 seconds in total, spread out. The hold-back in streaming adds nothing visible.

### B7. Pointing Claude Code at a proxy: what is official

Read in the current documentation on 2026-12-24, partly through a summarising fetch; exact quotes should be re-read before they are relied on.

| Question | Answer | Mark |
|---|---|---|
| Is there an official way to send its traffic elsewhere? | Yes. `ANTHROPIC_BASE_URL`: "Override the API endpoint to route requests through a proxy or gateway." Standard proxy variables (`HTTPS_PROXY` and so on) are also respected. SOCKS proxies are not supported. They can be set in the shell or in the `env` block of the settings file. | [V] |
| What must a gateway do? | Speak the Messages format at `/v1/messages`; forward `anthropic-version` and `anthropic-beta` unchanged; pass unknown `anthropic-*` headers and body fields through; forward cache markers, the system blocks, error bodies and streamed events unchanged; not buffer the stream. | [V] |
| May a gateway change the request body? | The page says no: "inspect without modifying". | [V] |
| May it change the reply? | Streamed events are to be returned unchanged for at least one feature (the automatic review of actions). A general rule is not stated. | [V] / [U] |
| Does the base-URL setting work with a subscription sign-in? | Yes, technically: "Setting only that variable ... doesn't replace the subscription", and the request then "carries the login's token" to the gateway, which must forward it. | [V] |
| Is that **permitted** for a self-run, local filtering proxy? | Not stated. The legal page forbids third-party developers to "intermediate Claude.ai credentials or session tokens" and to route requests through plan credentials "on behalf of their users", and says it does not prevent an end user from signing in to the unmodified program with their own subscription. A local proxy the person runs for themselves sits between those sentences. | [U] |
| With an API key? | The key is the person's own (or their employer's) under the commercial terms, which the pages read do not restrict in this respect. Routing API traffic through gateways is the documented purpose of the setting. | [V] the setting; [U] nothing found that forbids modification under the terms |
| Does anything stop working behind another address? | Remote Control "is disabled when this points at a host other than api.anthropic.com". Features that depend on header and body pairs can fail if the proxy drops fields. | [V] |
| Can an employer forbid it? | Yes. With managed settings the program "refuses a session pointed anywhere else, including ... at a developer's own proxy". Managed settings can also allow only the organisation's hooks, which would switch off scope 1.5 and Adapt itself. | [V] |
| Does the vendor stand behind gateways? | "Anthropic doesn't endorse, maintain, or audit third-party gateway products." | [V] |

Reading of this table: the door exists and is meant for organisations that route and count traffic. Rewriting the traffic is outside what the documentation supports, and with a subscription it is not clearly allowed. Hence decisions 6 and 7.

### B8. Certificates

- **With the base-URL route there are none.** The tool is told to talk to `http://127.0.0.1:<port>`; the proxy makes the real, verified HTTPS connection to the provider itself. This is the only route I would build. The proxy must listen on the loopback address only, on a port chosen at start, and must require a random token that only this person's tool is given (through the settings file, mode 600), so that another program or a web page on the same computer cannot use it.
- **The interception route** (`HTTPS_PROXY` plus a private root certificate) would also cover other tools. It needs a root certificate that the tool trusts: through the system store, which the tool reads by default, or through `NODE_EXTRA_CA_CERTS` [V]. I recommend against it. A private root in the system store lets whoever holds its key read any HTTPS connection of that person; if it is used at all, it must be limited to the provider's host names, generated on the device, and never added to the system-wide store.

### B9. When the filter crashes

| Scope | What happens on failure | Who decides |
|---|---|---|
| 1 | **Nothing is sent.** The day's interpretation is skipped and retried later. The same if the filter still finds a secret after it has replaced what it found (KStack's "final gate" [V]), or if more than half of an extract was replaced. This is not configurable: there is no version of Adapt that sends unfiltered text | Nobody; it is fixed |
| 1.5 | The hook fails. Default: **the tool result is withheld** and the model is told "a local filter failed; the result was withheld", so the session continues without that result. The person can switch the guard off for the current session with one visible command; it comes back on at the next session | The person, per session. An employer can remove the choice through managed settings |
| 2 | The proxy is the tool's only way out. If the proxy stops, all AI work stops. Default: **stop**, with a clear message in the tool. "Pass unfiltered" exists only as a separate, visible mode the person starts on purpose, for one session, shown in the status line the whole time | The person, per session; an employer's setting can forbid the unfiltered mode. Never the proxy by itself, and never silently |

A filter that quietly lets traffic through when it breaks is worse than no filter, because the person still believes in it. A filter that blocks all work when it breaks will be uninstalled the first time. The session-long, visible bypass is the compromise; it is recorded in the outbound log.

KStack's redactor already never throws: on an internal error it returns a "withheld" marker instead of the text [V]. That behaviour is kept.

### B10. The proxy as the place where all secrets gather

A scope-2 proxy sees every prompt, every file the assistant reads, the provider sign-in token or API key, and it builds a table of every secret it found. Before it existed, those things were spread out; now one program holds them. The measures, if it is ever built:

- **No content is written to disk, at all.** Its log holds counts and kinds ("3 keys, 1 e-mail replaced"), never text and never values.
- **The table lives in memory** (B12).
- **It talks to exactly one host,** the provider, pinned by name; no other outbound connection, no update check, no telemetry.
- **Loopback only, random port, token required** (B8).
- **Small and separate.** Its own process and package, no plug-ins, few dependencies, each pinned; it is the one part of Adapt that should get an outside security review before anyone else runs it.
- **The sign-in token passes through and is never stored, logged or inspected.**

Even then the proxy is a larger target than what it protects in many cases. A person whose projects hold no secrets gains nothing from it and takes on this risk. That is the fourth reason for decision 6.

Scope 1 adds no such place: the extracts were already going to be built. Scope 1.5 adds a small one: a hook process that sees tool results, which hooks see anyway.

### B11. A false sense of safety, and the exact words

The danger is real and specific: a person who believes "the filter catches secrets" pastes a production password they would otherwise have typed into a terminal. The filter then makes things worse. So:

- The product never calls this "protection", "safe mode", "private mode" or "secure". The feature is named **"label known secret shapes"**.
- The text is shown at set-up and whenever the person opens the outbound log:

> **What this does.** Before Adapt sends text to an AI model, it replaces things that look like keys, passwords next to the word "password", tokens, e-mail addresses, card numbers, your login name in file paths, and names on your own list, with labels such as `[[KEY_1]]`.
>
> **What this does not do.** It recognises shapes, not meaning. It will miss a password written as ordinary words, a name that is not on your list, an address, a customer's details, and anything written in an unusual way. It does not change what your AI tool itself sends during normal work.
>
> **So:** keep treating anything you type or paste as sent. Do not paste a secret because this is switched on.

- For the guard (1.5), one more line: *"It also labels secrets in what tools return, and stops a prompt in which it sees one. It cannot hide what you type; a stopped prompt is still stored on this computer."*
- **Counts are shown without praise.** "Replaced today: 4 keys, 2 e-mail addresses" and, next to it, always: "Not seen: unknown." There is no number for what was missed, and the interface says so.
- **No badge, shield or lock icon.**
- The outbound log lets the person read exactly what was sent, with labels, which is the only real check they have.

### B12. The mapping from labels to real values

| Question | Scope 1 | Scopes 1.5 and 2 |
|---|---|---|
| Is there a mapping? | **No.** Nothing is restored, so only a table of "value hash to label" is kept for the length of one run, to make labels stable. The values themselves are not kept | Yes |
| Where | In memory | In the memory of one long-running local process per session. A hook that starts fresh each time reaches it through a local socket with file permissions for this user only |
| On disk? | Never | Not by default. If the person wants to resume a session after a restart: a file encrypted with a key held in the system's key store (Keychain, Credential Manager, Secret Service), mode 600, outside any project folder and outside any synced folder |
| When deleted | At the end of the run | Memory: at session end. Disk copy: when the session is closed, and in any case after 7 days; `adapt forget` deletes all at once |
| What happens to old labels after deletion | - | They stay labels in the transcript. That is the intended end state: an old transcript holds `[[KEY_1]]` and nothing can turn it back |
| Who else can read it | - | Any program running as the same user can, in principle, read another process's memory or the key store. The mapping is no worse protected than the secrets' original files, and is not presented as better |
| The personal name list | A plain file on the person's computer, mode 600, never sent, never in the log; deleting it is one command | The same |

Labels are numbered per session and not derived from the value. A label derived from a hash of the value would be the same across sessions, which helps caching a little, but lets anyone holding two transcripts see that the same secret was used in both, and invites guessing short values. Per-session numbers do not.

### B13. Employers' rules

- An employer may forbid redirecting AI traffic, and can enforce it [V, B7]. On a managed computer the proxy must not be offered at all; Adapt checks for managed settings and says "your organisation manages this; the filter proxy is not available".
- An employer may also *require* its own gateway. A second, personal proxy in front of or behind it would break the employer's logging or look like evasion. Not offered.
- Some organisations must keep unaltered records of what was sent to AI services. A filter that changes requests conflicts with that. This is a reason for the organisation to run its own filtering in its own gateway, not for a worker to add one.
- The mapping and the personal name list are the worker's; there is no organisation view of them (main design, "Employer data").
- A filter on a work computer handles the employer's secrets. If Adapt is used at work at all (decision 9 of the main design: not yet), scope 1 is the only part that applies, and it is strictly a reduction of what leaves.
- None of this is legal advice; the "written page for employers" of the main design must cover the filter too.

### B14. What to reuse

**From KStack** (same owner, Apache-2.0):

- `src/memory/secrets.ts` and `src/util/redact.ts` as they are: the rule list, the span merging, the "log profile" that keeps commit hashes, paths and token counts, the JSON walker that redacts values and keeps structure, the never-throw behaviour, and `stillHasSecret` as the final gate. These become the "keys, tokens, passwords, URLs with credentials" row of B2.
- Its test files as the start of the test set: the planted-format list, the false-positive fixtures from real logs, the linear-time tests, and above all the **documented-limits test** that fails if a known gap is silently closed or reopened. That habit is worth more than any rule.
- The `[redacted:<reason>]` marker is replaced by the typed, numbered label of B3; the reasons map to kinds.
- `src/untrusted.ts` (already in this repository as well) for Part A, checks 8 and 10.
- What KStack does not have and must be added: e-mail, phone, card, ID and bank numbers, the user-name part of paths, the personal list, stable numbering, and everything about restoring.

How to share it without copying code between two repositories is a small open question: a shared package, or a vendored copy with a test that compares the two. I would vendor with the comparing test until the Adapt repository exists (main design, decision 13).

**Open-source tools.** Checked today from licence files and package registries by a helper agent, not recalled; the GitHub API was blocked, so star counts and exact push dates are missing.

| Tool | Licence | State | Use it? |
|---|---|---|---|
| **secretlint** | MIT | Active (npm release 2026-12-20), TypeScript | **Candidate** for extra vendor rules in our own language. Its use as a library on plain strings is not documented [U]; try before relying on it |
| **gitleaks** rule file (`config/gitleaks.toml`) | MIT | Tool is "feature complete", security fixes only; successor project named Betterleaks | **Yes, as a rule source**: 222 rules, reusable with attribution. Its patterns are written for Go's engine; porting needs a test per rule [U] |
| **Kingfisher** | Apache-2.0 | Active (2026-12-22), Rust, about 600 rules | Rule source or optional helper. Its live checking of found secrets must be switched off (`--no-validate`) |
| **TruffleHog** | **AGPL-3.0** | Active | **No.** The licence does not fit an Apache-2.0 project, and by default it tries found secrets against the real services |
| **detect-secrets** | Apache-2.0 | Little activity | No; Python, and nothing we lack |
| **Presidio** | MIT | Active | **Not now.** The best-known tool for names and addresses, but it is Python and needs a language model download; its reversible mode is encryption, not labels. Keep as the option if "names not on a list" becomes a requirement |
| **libphonenumber-js** | MIT | Active (2026-12-17) | **Yes**, for phone numbers |
| Card numbers | - | - | Ten lines of our own: length, issuer prefix, check digit. No library needed |
| Small TypeScript PII libraries (openredaction, @redactpii/node) | MIT | Active but small and unvetted | Read for ideas; do not depend on them. One offers an optional hosted service, which must never be on |
| **LiteLLM** | MIT, with an enterprise folder under a separate paid licence | Active | **No** for this purpose. Its masking needs separately run Presidio services, and on the native Messages route "text rewrites such as masking only apply to non-streaming responses" [V, its docs], which is the case we need |
| **LLM Guard** | MIT | **Archived** 2026-07 | No. Its "vault" design (numbered labels, restore later) is a useful reference |
| **CodeGate** | Apache-2.0 | **Archived** 2025-06, "no longer maintained" | No. It was the closest earlier product: a local proxy that hid secrets from coding assistants. That a funded project built exactly this and stopped is evidence about the difficulty and the demand, and supports decision 6 |
| Other gateways (Portkey, Helicone, Envoy AI Gateway, Plano) | MIT; GPL-3.0; Apache-2.0; Apache-2.0 | Mixed | No. None offers reversible labels in its open version |
| **mitmproxy** | MIT | Active | Only as a tool for our own tests, to look at the protocol. Not shipped |
| Small "reversible redaction proxy" projects (pasteguard, Apache-2.0, claims streaming restore; several others under MIT or BSD) | Permissive | Small, young, unvetted; claims read from their own pages | Do not depend on any. Before building scope 2, **try pasteguard for a week** as the cheapest way to learn what breaks |
| GitHub's own secret patterns | Not published | - | Not reusable; only the list of kinds is public |

### B15. Test set and pass marks

All values are made up and built so that no whole token-shaped string sits in a file (KStack's convention), to keep push protection quiet.

**Missed secrets** (run on every change to the rules):

| Set | Size | Pass mark |
|---|---|---|
| Known-shape keys and tokens, each inside prose, code, JSON, a URL, a shell line, a log line | 25 families x 6 places = 150 | **150 of 150** replaced |
| Passwords next to a telling word; URLs with credentials; private key blocks, whole and cut off | 60 | **60 of 60** |
| E-mail addresses | 40 | at least 39 |
| Card numbers (published test numbers) | 20 | 20 of 20 |
| Bank and ID numbers with a check digit | 30 | at least 28 |
| Phone numbers (when switched on) | 40 | at least 34 |
| User name in paths, three systems | 30 | 30 of 30 |
| Names from the list | 30 | 30 of 30 |
| **Documented limits**: plain-word passwords, spaced-out keys, base64 of a secret, hidden characters inside a key, a secret split in two, a name not on the list, a postal address | 20 | **No pass mark. The number caught is printed in every report, and the test fails if it changes in either direction without the report being updated** |

**False alarms** (on text that holds no secret):

| Set | Size | Pass mark |
|---|---|---|
| Ordinary code in six languages, with hashes, UUIDs, version numbers, long identifiers, test names | 200 KB | at most **1 replacement per 100 KB** with the default rules; **0** from the key and password rules |
| Real-shaped logs and benchmark output (KStack's fixtures) | as they are | 0 |
| Prose: documentation, commit messages, issue text | 100 KB | at most 1 per 100 KB |
| Phone rule on code and logs (when switched on) | 200 KB | reported, no mark; the reason it is off by default |

**Broken work** (scope 1: the interpreter; scopes 1.5 and 2: the tool):

| Check | Pass mark |
|---|---|
| Scope 1: the interpreter's output on 50 prepared extracts, filtered and unfiltered, compared by plain code (the same claims with the same citations) | the same in at least 48 of 50. Run with a recorded model answer in tests; a live comparison is one small paid run, to be approved separately |
| Structure survives: JSON in, valid JSON out with the same keys; no label breaks a quote or a bracket | 100% on 500 generated documents |
| Labels are stable: the same input twice gives the same bytes; a conversation extended by one turn keeps its earlier bytes | 100% |
| Restoring in a stream: every cut point, and one character at a time, on 200 replies | 100% equal to restoring the whole reply |
| Restoring into tool-call JSON with values holding quotes, backslashes, line breaks, non-ASCII | 100% valid and equal |
| Planted label in the input is not turned into a real value | 0 of 50 restored |
| 1.5 and 2: a fixed list of 30 small tasks that touch a secret (read a config file and explain it; fix a connection string; rotate a key in a file; search for where a token is used), done with and without the filter, with a recorded outcome | at most 2 of 30 fail with the filter that pass without. Each failure is written up. This needs real sessions and is therefore a later, separately approved test |
| 2 only: the provider's reported cache-read tokens over a 40-request scripted session, with and without the proxy | cache-read share within 2 percentage points of the direct run. **A proxy that fails this is not released** |

**Added delay:**

| Check | Pass mark |
|---|---|
| Filter on 200 KB of text | under 50 ms at the 95th percentile on a mid-range laptop (KStack's rules alone: 12 ms measured) |
| Filter on 1 MB | under 250 ms |
| No input makes it slow: KStack's linear-time tests, extended to the new rules | 80 KB of worst-case text in under 200 ms |
| 1.5: one hook call | under 100 ms at the 95th percentile; under 10 seconds added per 100 tool calls |
| 2: time to first streamed piece, with and without | under 30 ms added at the median, under 100 ms at the 95th percentile |
| Crash behaviour: kill the filter at 20 random moments | scope 1: 0 unfiltered sends. 1.5 and 2: 0 unfiltered sends unless the bypass was on; the tool shows a clear message each time |

---

## Part C. What changes in Adapt's plan

### C1. The build order

The steps of the main design stay. Two are widened, three are added (marked +), and one is moved earlier in part.

| Step | What | Change | Size | Model class to build it |
|---|---|---|---|---|
| 0 | Collector only | **Widened.** "The filter" in step 0 is now the scope-1 filter of Part B: KStack's rules plus e-mail, card, path user name and the personal list; labels; the outbound log shows labelled text; the test sets for missed secrets, false alarms and delay. The step's check gains the B15 marks | S becomes **S + S** | mid for the rules and tests; **strong** for the label and escape logic and the final gate |
| 0b + | **Skill inventory, read-only.** `adapt check-skills`: find what the host would load, compute content hashes, run our own checks (A5), run SkillSpector if present, show the four states. It enables nothing | New. It needs nothing from steps 1 to 5, and it is useful to a person on its first day | **M** | **strong** for the state mapping, the hash pin and the wording tests; mid for the inventory and the checks |
| 1 | First build | Unchanged. It applies level 1 only, so the checker is not on its path | M | as before |
| 2 | The proof trial | Unchanged. **Neither addition may delay it.** If the proof fails, 0b still stands as a small tool of its own; the filter stands as part of the collector | - | - |
| 3 | KStack as second host | Small addition: Adapt's filter and KStack's stay in step through the comparing test (B14) | M | mid |
| 4 | Levels 2, 3 and 5 | Unchanged | M | mid |
| 4b + | **The guard from hooks (scope 1.5)**, as an optional trial | New. After the proof, because it changes the person's sessions and would otherwise disturb the trial's measurement | **M** | **strong** (restoring rules, failure behaviour); mid for the rest |
| 5 | Adapter kit and three more sources | Each new source's text passes the same filter; no other change | M | mid |
| 6 | Levels 4, 6 and 7: skills and tools from a vetted catalogue, with the sandbox | **Widened and partly done.** Its "intake pipeline refuses a planted, an unlicensed and a network-calling candidate" check becomes the A10 marks. Enabling a skill requires the state *passed*. The inventory and checks from 0b are reused; what remains is the sandbox, the catalogue and the applier | L stays **L** (the sandbox is the large part) | strong |
| 6b + | **The proxy (scope 2), as an experiment**, API-key users only | New, optional, and only if 4b proves too narrow and decision 7 allows it. Begins with a week of using an existing small project to learn what breaks | **L**, plus continuing upkeep | **strong** throughout, and an outside security review before a second person runs it |
| 7 to 9 | Other hosts, shared rates, public-repository features | Unchanged; step 9 stays parked | | |

Sizes as in the main design, all *guesses*: S a few days of agent work with review, M one to two weeks, L three to six weeks.

### C2. The smallest useful first build

Two pieces, both small, neither needing a model:

1. **The scope-1 filter inside the collector** (step 0). It is not visible as a feature; it is what makes the outbound log honest. Without it, step 1 cannot send anything.
2. **`adapt check-skills`** (step 0b). One command that tells a person: *these are the 14 things your AI tool loads; these 3 run a command by themselves, and here are the commands; these 2 changed since you last looked; this one has findings.* Nothing the host offers today shows that, and today's test shows that the best-known free scanner does not show the middle part either. It is useful without Adapt's profile, without the proof, and without Python (in reduced form).

Together: **about one to two weeks** [G]. If only one thing from this document is built, it should be the second.

### C3. Cost per session

The project exists to save tokens, so each part is priced in tokens first.

| Part | Model tokens per session | Time per session | Other |
|---|---|---|---|
| Skill checker, our own checks | **0** | A hash comparison at session start: a few ms [G]. A full check only when something changed: under 1 s [G] | - |
| Skill checker, SkillSpector static | **0** | 0 in a normal session. About 1.3 s per small skill when one is new or changed [V]; a first inventory of 20 pieces: about half a minute, in the background | 245 MB of disk [V], Python 3.12/3.13; a package lookup over the network when allowed |
| Skill checker, AI mode (not recommended) | Several model calls per skill, each carrying the skill's files: roughly 20,000 to 60,000 tokens per skill scanned [G, from its five AI analysers; not measured, no AI call was made] | Tens of seconds | With a CLI provider it would spend the person's coding quota |
| Filter, scope 1 | **0.** It changes the size of Adapt's own daily call by a few tokens (a label is about as long as a short key is in tokens, and shorter than a long one) | Under 10 ms per day [G from the 12 ms per 200 KB measured] | - |
| Guard, scope 1.5 | About 100 tokens once per session to tell the model what the labels mean, read at cached rates afterwards [G]. Labels in tool results are neutral or slightly shorter than what they replace | 30 to 80 ms per tool call [G]: 3 to 8 s over a session with 100 tool calls | A blocked prompt costs the person a retype |
| Proxy, scope 2, built correctly | 0 extra, in principle | 5 to 30 ms per request [G] | Upkeep with every protocol change |
| Proxy, scope 2, with one caching mistake | Input cost of the whole session **times 10, up to 40** on the newest models [V the price ratios; G the session shape] | - | The one place in this plan where a bug costs real money without any error showing |

So the two parts as recommended cost no tokens in normal use and about 100 per session with the optional guard. The main design's own running cost (1 to 4 US cents per person per day, *guess*) is unchanged.

### C4. What I could not check

- SkillSpector on Windows and macOS; its AI mode; whether its tracing hook sends anything when tracing variables are set. Avoided by design, not verified.
- Whether a self-run local proxy is permitted with a subscription sign-in. Not stated in the pages read. The legal pages were read through a summarising fetch; the exact sentences need a human read before any decision rests on them.
- Whether replacing a tool's output through a hook works for every built-in tool in the current release, and what a hook call really costs in time. The documentation says it does; a half-day trial would settle both.
- Whether secretlint can be used as a library on plain strings, and how many of the gitleaks rules port to JavaScript unchanged.
- Any measurement of answer quality with labels. All quality statements in B5 are guesses until the task list of B15 is run, which needs real sessions and therefore a separate approval.
- Star counts and exact last-commit dates of the open-source tools (the code host's API was blocked); licences were read from the licence files.

---

## Sources read for this design

- This repository on branch `plan/recommender`: `docs/RECOMMENDER_DESIGN.md`, its two annexes, `src/untrusted.ts`.
- KStack at `729d347` (read only): `src/osa/untrusted.ts`, `src/memory/secrets.ts`, `src/util/redact.ts`, `src/memory/global/redact.ts`, their tests (`secrets-corpus`, `redact`, `redact-fixtures`, `log-redaction`), the "Secrets in logs" entries of `docs/osa/DEFAULT_CHANGES.md`, and the branches `fix/redact-logs`, `review/redact-logs`, `fix/redact-numbers` (all merged into `main`).
- NVIDIA/SkillSpector at `c41a67a` (2026-12-18), cloned into a temporary folder and treated as untrusted data: `README.md`, `pyproject.toml`, `docs/scan-completeness.md`, the bundled-hook analyser, the CLI-provider code. Version 2.14.0 from PyPI was installed in its own environment and run on our own harmless samples, static only.
- Claude Code documentation, fetched 2026-12-24: environment variables, network configuration, the three gateway pages, hooks, skills, sub-agents, plug-ins reference, prompt caching, managed settings, legal and compliance. Claude API documentation: prompt caching, streaming, extended thinking, tool use. Anthropic's consumer and commercial terms, through a summarising fetch.
- Licence files and package registry pages of the tools in B14, fetched 2026-12-24.
- Our own checks: [`review/adapt-safety/README.md`](../review/adapt-safety/README.md).
