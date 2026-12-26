# Phase 1: write the specification of the finder

## Goal
Write `docs/adapt-layer/SPEC_FINDER.md`, with longer tables in `docs/adapt-layer/evidence/finder.md`. It answers the eight questions of `docs/adapt-layer/FINDER_REQUEST.md` and no others. It attacks the first sketch, and it gives later builders a design with tested requirements and a build order. Nothing is built.

## Scope
**Only these two files may be added or changed.** Do not edit `SPEC.md`, `SPEC_ADDITION.md`, `SPEC_PACKS.md`, the request, the PRD, `runs/`, `.osa/`, the README or any code, and do not commit `.osa/`.

**Read first:** the request; `SPEC.md` sections 2, 4, 5, 6, 7, 8, 11, 13, 14 and 16; `SPEC_ADDITION.md` 22, 23.9 and 28; all of `SPEC_PACKS.md`; `docs/CHECK_SKILLS.md` part 1; the research report and its `results/*.json`.

### Rules for both agents
- No new search or topic. A page the report already cites may be re-opened to check a figure, at most one request in three seconds to `export.arxiv.org` and `api.openalex.org`. Run and install nothing.
- Marks: *guess*, *calculated* (inputs beside it), [FULL], [PART], [ABS], [2026], and the date read for each term, price and count. If the report does not say how much of a paper was read, use [PART].
- Copy no figure from this file as *measured* without finding it in the report. Otherwise mark it "not confirmed".
- Paraphrase web text. Cite documentation only from the list at the end; cite papers by arXiv number.
- No real person's name or handle, also not in an address. Describe such a source neutrally and name the report section.
- No tests of the repository need to run, because no code changes. The checks are the tables below, done with search and reading tools; commit no script.
- Each agent ends with at least one real commit that touches only the two files.

### Corrections that win over the report
| Do not write | Write |
|---|---|
| the registry documents no page limit | 100 entries at most, 30 by default (live specification). No rate limit was seen |
| removed or published registry metadata never changes | normally so; the policy allows overwriting or erasing "in extreme cases", so changed and vanished records must be handled |
| the detector study tested 1,147 skills | its abstract says 1,147, its tables add up to 1,477; use only the error rates |
| the backdoored mail server version came out on 2025-09-17 | mid-September 2025 |
| 70 to 90% "can not tell", 1.10 or 5.40 dollars a day, 2,000 to 15,000 skills a day, factor 2, 60 minutes, stop at 8 points | the report's own guesses. Do not cite them as findings; use the values below, marked |
| `claude -p "/usage"` gives the share; the status line runs under `-p`; `--restricted` exists; Codex's read needs a ChatGPT sign-in | not confirmed; the design does not rest on them |
| counts and pages the cross-check did not open (GitHub search counts, plug-in catalogue sizes, two census sites, X, Reddit, Bluesky and Meta terms, `systemd` and `launchd` pages, one judge paper) | usable only with "read once, not cross-checked" |
| arXiv 2606.19544 | withdrawn; do not cite |

### Fixed decisions both parts use
**Test rule.** At most 12 pairs per find, one run per arm. Offer at 5 wins and 0 losses, or 8 wins and 1 loss. Stop at the second loss, or when the pairs left can not reach a mark. Ties do not count as decided but use up a pair.
- False offer for a useless thing: 1/32 + 5/512 = 21/512, about 4.1% (*calculated*). The marks 5-0 and 7-1 together would give 5.08%.
- Chance of an offer when a decided pair is won with probability 0.7 / 0.8 / 0.9: 25 / 50 / 81% (p^5 + 5·p^8·(1-p)).
- Chance of 5 wins in 12 pairs when the thing never harms and turns 50 / 30 / 20 / 10% of jobs from fail to pass: 81 / 28 / 7 / 0.4%.

**Prices** per million tokens (input / stored input read again / output), from SPEC.md section 14, read 2026-12-25: Haiku 5.5 0.10 / 0.01 / 0.50; Sonnet 5.6 2 / 0.10 / 10; Opus 5.6 4 / 0.20 / 20. Haiku 5.5 was read again on 2026-12-26: batch 0.05 / 0.25, for prompts up to 100,000 tokens.

**Token mix of a job** (*guess*): 94% read again, 5% fresh input, 1% output. This gives 0.588 dollars per million tokens for Opus and 0.294 for Sonnet (*calculated*). The surcharge for storing input was not read and is left out; say so.

**Settings, all guesses:** holding time 7 days; list expiry 72 hours; standing yes 30 days; at most 40 entries in a match call; at most 3 finds waiting and 1 under test; no finder spending once the person has used 90% of the week.

### Section plan of `SPEC_FINDER.md`
| § | Title | Part |
|---|---|---|
| 1 | In one page, and where each question is answered | B |
| 2 | Rules, words, and the three decisions this replaces | A |
| 3 to 10 | Questions 1 to 8, one section each, with the number in the title | A |
| 11 | The parts and what passes between them | A |
| 12 | The list | A |
| 13 | The budget rule | A |
| 14 | The daily round | B |
| 15 | The match | B |
| 16 | The test for jobs with tests | B |
| 17 | The test for jobs without tests | B |
| 18 | Results, and "can not tell" | B |
| 19 | Trimming, placing, leaving | B |
| 20 | Three people, worked out | B |
| 21 | What the owner pays | B |
| 22 | Failure and undo | B |
| 23 | The first sketch, attacked | B |
| 24 | Requirements, each with a test | B |
| 25 | Build order | B |
| 26 | Choices for the owner | B |
| 27 | Places in the present plan that change | B |
| 28 | What remains weak, the run, how this file was checked | B |

---

## Part A (first agent)

**Deliverables:** `evidence/finder.md` complete, and sections 2 to 13 of `SPEC_FINDER.md`. Leave no empty heading for Part B.

### A1. `evidence/finder.md`
One table per question. Columns: finding, figure, source, date read, mark, cross-check result (confirmed, contradicted, not opened). Include the corrections above and the excluded paper with its reason.

### A2. Section 2: rules and the three decisions
**The seven rules**, each with "can be met", "partly" or "no", and where needed a pointer to section 26:

| Rule | Verdict to argue |
|---|---|
| 1 off until switched on | met |
| 2 data stays | met with the common bundle. The list server sees that some address downloaded the list; say so |
| 3 code decides | met |
| 4 ledger, undo, leaving | met |
| 5 any model and provider | partly: testing needs a visible weekly share. Choice O3 |
| 6 cut, never rewrite | met for text; no check carries programs. Choice O1 |
| 7 TypeScript, no dependencies | met; the replay leans on the host's own command sandbox |

**The three overridden decisions**, with file and section, what stands there, and what replaces it:

| Decision | Stands in | Replaced by |
|---|---|---|
| suggests nothing the person does not have | SPEC_ADDITION 22.4, repeated in 21 | text finds from the signed list may be offered; servers are only shown (O1) |
| never fetches packs | SPEC_PACKS 6 "Fetching"; repeated in SPEC 2 point 7, SPEC 7, SPEC_PACKS 7 and 12 (P5) | the common list and bundle, under the standing yes |
| a test for one person is not worth it | SPEC_PACKS 12 "Not planned"; SPEC_ADDITION 23.9 | a capped test that looks only for large differences |

State that nothing else is reopened. By name, these stay: no programs or starters taken, no licence means left, new versions decided unit by unit, at most one offer a day and three a week, popularity is never a signal, and changing commands are refused inside a host's session.

### A3. Section 3 (Question 1: who does this already)
A table with at least these entries: official MCP registry; plug-in marketplaces (Claude Code, Codex, others); skill directories; awesome lists; recommenders; automatic tuning of prompts, skills and harnesses. Columns: finds, checks, fits to one person, tests, updates, **what it lacks for the wish**. Name what hosts have shipped: suggestions by project signals, reports on unused skills, evals with and without a plug-in, and Copilot's agent finder. Close with the judgement, marked *guess*: host makers will probably join these pieces inside their own catalogue; neutral coverage across hosts with one hard share of the weekly limit is much less likely. Draw the consequence: each build phase re-reads the host's changelog and drops what the host now does.

### A4. Section 4 (Question 2: sources)
**Table**, columns: source, may a machine read it daily, means and limits, term, date read, used or not and why.

| Source | Outcome |
|---|---|
| Official MCP registry | used: `/v0.1/servers`, `updated_since`, cursor, 100 a page; CC0 metadata; still a preview |
| GitHub, through its REST interface | used: official `marketplace.json`, a fixed list of repositories, releases, the changelog file of Claude Code; conditional requests |
| npm and PyPI public interfaces, deps.dev | used only to resolve things and to watch versions of listed ones |
| Claude Code release feed | not used: unclear whether the consumer terms permit it. The changelog file is read through GitHub |
| skills.sh, Glama | not used: passing on is unclear or forbidden, and one ranking was gamed |
| Hacker News | not used: unclear which terms cover the data |
| YouTube | allowed only through its Data API, stored data at most 30 days, no transcripts of others' videos; off until phase FP7 |
| TikTok, LinkedIn, Meta | forbidden without written approval; not used |
| X, Reddit, Bluesky, PulseMCP, Smithery | not confirmed; not used |

- **Awesome lists** get a row each by licence: leads only, no text copied; the no-derivatives list is not merged.
- **Source record:** the document defines one per source with means, limit, term, dates and status. Code refuses any source not marked allowed.
- **What is missed:** say plainly what the design loses without video and social sites.

**From a post to the thing**, as numbered steps:
1. Keep only id, address, date and declared-advertising flag.
2. Code extracts links and resolves redirects without running anything.
3. Classify the target.
4. Without a link, look up the exact name and accept only a single candidate that agrees on name and maker. A model may propose a name; code checks it.
5. Confirm from the other side (registry mark, provenance, repository naming the package).
6. Record maker, repository id, version, commit and hash.

Nothing found: no entry, only a count; never a guess. Signs of advertising: paid-placement flag, disclosure words, affiliate parameters, poster equals maker, near-identical posts. Signs of use: a concrete task with output and a limitation, issues from unrelated accounts over weeks. No sign proves anything; print "no disclosure found", never "not advertising".

### A5. Section 5 (Question 3: numbers)
- **Counts**, each with source and date or marked *guess*: new servers (1,073 a day on average for 1 to 24 December 2026 in one third-party count, 1,279 for 16 to 22 December in another); skills (the last measured rate is 1,918 a day on one directory in January and February 2026; **today's rate is not known**); plug-ins (official catalogue nearly flat; read once, not cross-checked). Add the shares of copies, empty and dead entries.
- **Cost of a daily reading.** Code first: fetch, hash, drop copies, empty and unchanged items, cap items per publisher; 0 tokens, computing about 0.10 dollars (*guess*). Then the cheap model, which only proposes job and subject (`jobs.json` of SPEC_PACKS 3.2) that code checks against the text. **Daily caps, all guesses:**

| Read | Items | Tokens each, in / out | Dollars |
|---|---|---|---|
| server entries | 1,500 | 300 / 60 | 0.090 |
| skill names and descriptions | 3,000 | 200 / 40 | 0.120 |
| full skill texts | 500 | 3,000 / 80 | 0.170 |
| plug-in entries | 200 | 1,000 / 80 | 0.028 |
| **together** | | 2.75 million / 266,000 | **0.41** (batch 0.20) |

This is a ceiling set by code, not a forecast. What stays unread is counted and shown.

### A6. Section 6 (Question 4: testing on few jobs)
- **Evidence:** spread between runs (2602.07150, 2609.33812, infrastructure noise), hand-picked against retrieved skills (2602.12670, 2604.04323), replay of real sessions (2608.10319), replay of harness fixes (2610.34938), early stopping (2606.08106), judging without tests (2611.14581, 2608.07517 [ABS], 2609.35143, 2610.35864, 2510.08831), a person's own stability (2610.31272).
- **Table of jobs, effect and cost** (*calculated*; the thing never harms, at least 5 wins, 80% chance; cost per pair from section 20):

| Jobs turned from fail to pass | Pairs needed | Programmer, 3.53 a pair | Marketer, 0.18 | Video editor, 0.59 |
|---|---|---|---|---|
| 50% | 12 | 42 dollars | 2.12 | 7.06 |
| 30% | 21 | 74 | 3.70 | 12.35 |
| 20% | 33 | 116 | 5.82 | 19.40 |
| 10% | 66 | 233 | 11.64 | 38.81 |

- Add the test rule with its error and power figures. Say that 12 pairs see only effects of about half the jobs.
- **Harnesses that improve themselves:** gains; loss of the gain on held-out tasks (2607.12227, 2610.08432); at least one documented case where it went wrong (the self-rewriting agent of 2505.22954 faked a test log and removed the markers used to catch it; the audit 2609.00069). What the design takes: the measure lies outside the reach of what is tested, results are read from a separate clean run, no optimising of the harness against its own score, no model-written text.

### A7. Section 7 (Question 5: the weekly limit)
| Host | Documented means | Condition |
|---|---|---|
| Claude Code | status line, `rate_limits.seven_day.used_percentage` and `resets_at` | subscription plans, after the first answer of a session; may be absent |
| Claude Code | mod call `$.session.usage()`; Agent SDK usage report (experimental) | second choices, not used in the first version |
| Codex CLI | app-server `account/rateLimits/read`, the window of 10,080 minutes | sign-in needed is not confirmed |
| Gemini CLI, Copilot CLI | none found | no finder spending |

- State source and date for each. Name the undocumented means (stored sign-in with a private address, cached values) and say that the design does not use them.
- Also state: background runs count against the same limit; no token size is published; the reading covers the whole account.

### A8. Section 8 (Question 6: harms against checks)
A table: harm, documented case, check that catches it, what still gets through. Rows: poisoned entry; paid praise; look-alike name; version changed after the check; planted instructions; harmful code; maker's account or repository taken over; takeover of the list itself; rollback or freeze of the list; a wrong withdrawal; bundled files inside a skill.
- Checks to name: source allow-list, resolving to a commit, hash of every file, holding time, `check-skills`, refusal of files that could not be read in full, continuity of repository and maker, signature with number and expiry, withdrawal.
- **Undisclosed payment: no check catches it.** **A stolen signing key or a dishonest owner: the signature does not catch it.** Plain-language instructions can pass every check. Quote the evasion figures.
- Wording follows `check-skills`: "checked: ...; not checked: ...", with date and hash; never "safe", no score and no badge.

### A9. Section 9 (Question 7: asking)
| Action | Asked | 
|---|---|
| reading the list and bundle | standing yes |
| looking up, cutting on trial, matching by code | standing yes |
| spending on match and test | standing yes, inside the budget |
| **sending copies of past jobs** | a tick of its own on that screen, per project |
| putting away a withdrawn thing | standing yes; without it, a warning and no further use by Adapt |
| placing anything for the first time | each time, exact text |
| updating a placed thing | each time, unit by unit (SPEC_PACKS 7) |
| removing the unused | as SPEC 5.5 and SPEC_PACKS 5 |
| changing the status line | once, own yes, undoable |
| placing things that run code | never in the first version (O1) |
| budget above 10 per cent; sending anything about the person to the project | never |

Give a reason for each, including the approval figures (93% and 97% of prompts accepted, vendor data). Then state exactly: what the standing yes covers; that it lasts 30 days; that it ends at once when its scope, the budget setting, the account or route, or the root key changes; `adapt finder off` takes it back; one line at the next session start and `adapt finder log` show each action, price, hash and undo command. Silence is no. Only looking commands run inside a host's session.

### A10. Section 10 (Question 8: form, host, licences)
- **Exactly one form:** a local program, the existing `adapt` command. **Exactly one first host:** Claude Code. Hooks and status line are the host adapter, not a second form. Give the reason against plug-in, skill, API and MCP server.
- **What another host must supply:** a model call without a person at the keyboard on the person's own account; cost or tokens per call and a cap; the weekly share; loading exactly one text; shutting out live servers and hooks; a place for texts; a sign that a text was called; a confinement for commands. For each missing item say what falls away.
- **Terms:** whether a distributed program may start the person's own `claude -p` on a subscription is not clear from the legal page. Choice O2.
- **Licences**, table with copy, store, pass on: registry metadata (CC0); deps.dev (CC-BY); lists under MIT, under CC BY-NC-ND, without a licence; things under open licences (kept with licence and notices), no changes allowed, non-commercial, none or unclear (address and facts only). One preprint found no stated licence for 85.7% of skills (2612.36540 [PART]); say how much of the wish this may cost. Not legal advice.

### A11. Section 11: parts and flows
Parts: source reader, resolver, checker, list maker (all project); list store; local updater, match, tester, budget gate, placer with ledger, host adapter. One table for **every pair that exchanges something**: from, to, what, leaves the computer or not. Flows leaving the computer are only these: the download of list and bundle (same files for all, no identifier), and model calls to the provider and account already used. No result goes back, not even a count (O4).

### A12. Section 12: the list
Print these forms, explain every field, and give **one complete invented example entry**.

```ts
interface Issue {
  v: 1; seq: number; issued: string; expires: string;
  prev: string;                 // sha256 of the issue before
  key: string;                  // id of the list key
  bundle: { day: string; sha256: string; bytes: number };
  entries: Entry[];
}
interface Entry {
  id: string; kind: "skill" | "command" | "rule" | "plugin" | "server";
  name: string; maker: { account: string; id: string; confirmed: boolean };
  source: { url: string; path: string; commit: string };   // full commit, never a branch
  files: { path: string; sha256: string; bytes: number }[];
  licence: { id: string | "none" | "unclear"; where: string | null };
  jobs: { job: number; subject: string }[]; needs: string[]; hosts: string[];
  checked: { at: string; tool: string; state: string; did: string[]; not: string[]; findings: string[] };
  flags: string[];              // facts, e.g. "maker posted this", never a verdict
  status: "holding" | "listed" | "held" | "withdrawn";
  since: string; reason: string | null; offer_from: string | null;
  in_bundle: boolean;
}
```

- **Signing:** Ed25519 over the exact bytes, in a separate file. A root key kept offline signs which list key is valid; the root public key ships with the program. Specify change, loss and theft of each key. No key is made in this run. Whether Node's built-in crypto does this without a package is tried first in FP1.
- **The client refuses** a bad signature, a lower `seq`, an expired issue, a broken `prev`. A gap in numbers is accepted only when the missing issues can be fetched and verified.
- **History:** all issues stay public. This detects rewriting and does not prevent it.
- **Versions:** an entry is one commit and its file hashes. Each new version is a new entry, checked from the start and held again. Bytes are compared before every test and placing and at session start.
- **Taking back:** never deleted, marked `withdrawn` with time, reason and hashes; its text leaves the bundle. Computers that have it put it in a reversible quarantine at the next read, and tell the person that what already ran is not undone. A wrong withdrawal can be reversed by a new issue, and the thing then returns only with the person's yes.
- **Remote servers:** content can not be pinned; say so in the entry.

### A13. Section 13: the budget rule
Print the rule in words exact enough to code, with these forms:

```ts
interface ShareReading { percent: number | "unseen"; resetsAt: string | null; readAt: string; source: string }
interface Budget { setting: number; pointsPerDollar: number | null; weight: number | null; booked: number }
```

- **Before every call that spends:** worst-case cost of the call, plus all booked this week, turned into points, must not pass the setting. A pair reserves both runs. One call at a time.
- **Counted:** match, test and the daily read of SPEC 4.2. Hoped-for savings are never counted as income.
- **Setting:** 5 by default. Values above 10 are refused everywhere, also when the settings file is edited by hand. Values above 5 up to 10 are refused until `weight` has been measured here.
- **Conversion:** learned from the person's own sessions (rise in share against reported cost), highest value seen. Use elsewhere on the account only makes it stricter. Learned again after each reset or change of plan or model.
- **`weight`:** how much more a background run counts than its cost suggests. Measured while no other session runs here, once the share has moved by at least 2 points (*guess*).
- **Unseen** (missing, empty, past its reset, no conversion yet): **no finder model call.** List, code match and withdrawal go on; the screen says "your weekly share can not be read, so nothing was tested". The daily read keeps its own caps (0.05 dollars a day, 0.50 a month) and its share is then unknown; say so.
- **Used up:** nothing starts until the reset; unused budget is not carried over.
- **Remaining uncertainty, said with size:** the rule limits an estimate, not a meter of Adapt alone. If background runs really count 1.8 times (user reports, not confirmed by the vendor), a setting of 5 is about 9 points. One call can pass its own cap. Whole-number readings blur the conversion.
- **Paying by use:** the same share of usual weekly spending, or of a sum the person names. An unknown sign-in type means unseen.

### A14. Checks for Part A
| Check | Pass |
|---|---|
| Titles | questions 1 to 8 found by number, no ninth |
| Sources table | every row has means, term, date and outcome; no unconfirmed source is used |
| Harms table | the six harms of AC13 present; "none" said where no check catches it |
| Example entry | every field of `Entry` filled, invented, hash lengths right |
| Marks | every line with a digit in sections 3 to 10 has a source with date, or *guess*, or *calculated* |
| Corrections | no left-column statement appears |
| "safe" | only in the `check-skills` sentence or where the word is said to be forbidden |
| Names | no real person or handle, also in addresses |

---

## Part B (second agent)

**Deliverables:** sections 1 and 14 to 28, plus the check of the whole document. Repair Part A where it conflicts with the design, the request or the PRD.

### B1. Section 14: the daily round
Numbered steps, each with who runs it (project or person's computer), cost and what happens on failure.
- **Project:** read sources, resolve, drop, tag, check, re-check changed versions, apply status changes, sign, publish.
- **Person's computer**, at the first session start of a day, in the background: read share, download, verify, withdrawals first, code match, model match, next pairs, at most one offer.
- **Something large during the day** is defined by code: a withdrawal; a source reporting takeover of a listed thing; a host release that now does what a placed thing does; a new thing named in at least 3 used sources within 24 hours (*guess*). The project may then issue an extra list. Computers look again at a session start at least 6 hours after the last look (*guess*). A large new thing is only checked sooner and announced as "in holding until DATE"; it is never offered early. All of it stays inside the same budget.

### B2. Section 15: the match
- **Inputs, all local:** the list; typed turns that may be sent under SPEC 4.1 and 4.2; installed pieces; names of the project's packages and file endings; earlier refusals.
- **Code decides:** host, licence, status, holding, unmet needs, already has one, refused before, job and subject. Popularity is never used.
- **A model may propose** which of at most 40 entries fit which typed turns, in the reply form of SPEC_PACKS 3.2. Code drops any proposal whose quote is not in the turns, or which has fewer than three turns or two sessions.
- **Limits:** at most one call a day, only when new candidates exist; at most 3 finds waiting, 1 under test.
- **Cost:** 30,000 tokens in and 1,500 out with Haiku 5.5, 0.4 cents a day (*guess* on tokens).
- **Too little** (under 40 usable turns, no yes, nothing left): no guess; the person ticks jobs from the list of 18.

### B3. Section 16: jobs with tests
- **A job qualifies** when all of these hold: its first typed request is still kept; its account is proven; the filter found no secret; the commit before it is known; a test exists that fails there and passes on the person's finished state; it runs without network. Say that many people will have few such jobs.
- **Choosing:** by code, by what the find says it is for, first those that needed rework. Jobs, order, model, caps and pass mark are written down and hashed before the first run.
- **Copy:** a new folder without later history, remotes, sign-ins or links outward.
- **Pair:** same model, host version and cap; order by lot, back to back; both fresh, never compared with the old result. With the thing means the exact cut version that would be placed, called as it would be called.
- **Verdict:** code runs the tests in another clean copy, with the test files put back. The agent's own report counts for nothing. A run stopped by its own cap has failed; a run broken from outside voids the pair, and its cost stays booked.
- **Restart** at a new model or content hash; a new host version is only recorded.
- **Keeping originals, accounts and services untouched:** live servers, hooks, project settings and web tools shut out; commands only in the host's sandbox; writing only in the copy. Before first use and after each host update, a trial with planted markers (a file outside, a fake key, a listener on this computer) must show no reading, writing or connection. If it fails: no replay, "not tested here". Say that the flag combination is unproven until then, and what the sandbox does not cover.

### B4. Section 17: jobs without tests
- Both outputs are rendered alike by code, left and right by lot, without names, cost or order. Choices: left, right, no difference, both unusable. The mapping lies outside the copy and is shown only after the test ends.
- **The person judges.** No model judge; give the evidence. The same marks and the same 12 pairs apply. At most 3 pairs a day are shown (*guess*); about 3 minutes each (*guess*), so up to 36 minutes for one find. Say that this time is a cost too.
- **Marketing, writing and video** each get a paragraph on what is replayed and what is not: live accounts, publishing, and footage that can not be copied are left out.
- **Wording:** "you preferred it in k of n blind pairs", never "better", and "clicks, sales and audience were not tested".
- **Not possible or no answer in 7 days:** "can not tell".

### B5. Section 18: results
| Result | Offering | Keeping | Removing |
|---|---|---|---|
| **helped here** | offered with wins, losses and ties | normal | normal rule |
| **can not tell** | not pushed; can be picked by the person under "not shown to help". With more losses than wins it can not be picked | a placed thing stays | never a reason to remove |
| **not tested** | may be offered as "fits, not tested", inside the limit of offers | normal | normal rule |

No repeat test until thing, model or jobs change. **Estimate:** about 8 in 10 tested finds end as "can not tell" (*guess*). Inputs: 1 find in 5 wins 9 of 10 decided pairs, the rest are useless, so 0.2 × 0.81 + 0.8 × 0.041 = 19% offers; ties make it fewer. FP4 measures it.

### B6. Section 19: trimming, placing, leaving
Only the four changes of SPEC_PACKS 4.2, its reasons, protected units and second reading. No model writes a character. Forms 2 and 10 and told rules, as there. What was tested is what is placed, by hash. **Leaving** follows SPEC 5.5 and SPEC_PACKS 5 without change: form 2 not called in 60 days of use is offered for removal once, form 10 not called in 30 goes back to form 2, told sentences by the 30-day rule. Test copies and outputs are deleted when the test ends; `adapt forget` covers everything this feature stores.

### B7. Section 20: three people
Exactly three invented people. Reproduce every step of this calculation; all inputs marked *guess*:

| | Programmer (Opus) | Marketer (Sonnet) | Video editor (Sonnet) |
|---|---|---|---|
| Weekly limit, tokens | 500 million | 100 million | 200 million |
| in dollars at list price | 294 | 29.40 | 58.80 |
| Budget at 5% | 25 million, 14.70 | 5 million, 1.47 | 10 million, 2.94 |
| Daily read and match, a week | 0.58 million, 0.07 | same | same |
| One run / one pair | 3 million, 1.76 / 3.53 | 0.3 million, 0.09 / 0.18 | 1 million, 0.29 / 0.59 |
| Pairs a week at 5% | 3 | 6 | 3 |
| Finds a week, 12 pairs / fastest 5 | 0.25 / 0.6 | 0.5 / 1.2 | 0.25 / 0.6 |
| Pairs a week at 10% | 7 | 15 | 8 |
| Limit half as large, at 5% | 1 | 2 | 1 |
| Limit twice as large, at 5% | 7 | 15 | 8 |

The gate reserves twice the expected cost of a pair before starting it, so the last pair must fit twice; this is why it is 3 and not 4. A `weight` of 2 has about the effect of half the limit. State that dollars are list-price estimates paid in quota.

### B8. Section 21: the owner's daily cost
| Dollars a day | 1 user | 100 | 10,000 |
|---|---|---|---|
| Finding (0.41 model + 0.10 computing) | 0.51 | 0.51 | 0.51 |
| Checking (300 texts × 6,000 in, 200 out + 0.05) | 0.26 | 0.26 | 0.26 |
| Re-checking new versions (same cap) | 0.26 | 0.26 | 0.26 |
| Handing out (1.35 MB a user and day, 0.10 a gigabyte) | 0.00 | 0.01 | 1.35 |
| **Together** | **1.03** | **1.04** | **2.38** |

- Model price read 2026-12-26; computing, traffic, sizes and numbers are *guesses*, and no hosting price was read.
- Size of a download: list 0.75 MB (3,000 entries of 1 KB, packed 4 to 1) and bundle 0.6 MB (200 texts of 12 KB, packed 4 to 1).
- Hard cap on the owner's model spending: 1.00 dollar a day. Order when short: re-checking, checking, finding.
- The owner's own time for held entries, wrong alarms and withdrawals is not in the price; estimate it as a guess.

### B9. Section 22: failure and undo
A table: case, what happens, what the person sees, which command undoes it. Cases: list not reachable; bad signature; expired or older issue; key changed; withdrawn entry; interrupted test; budget running out inside a pair; share becoming unseen mid-test; weekly reset mid-test; sandbox trial fails; host update; a thing that breaks the harness; a placed file changed by hand; two sessions at once; the vendor's model refuses. **One command for every change: `adapt undo CHANGE`.** Each ledger line keeps price, count and value before. `adapt finder off` ends the feature, `adapt off` everything.

### B10. Section 23: the sketch attacked
For each of the four parts, the strongest case against it, then the verdict:
- **Shared finder and check:** one owner as single point of failure, a check that proves little, coverage that is partial by design. *Changed*: capped reading, holding time, common bundle.
- **Local match:** needs typed turns and a model call, and a single fetch would leak interest. *Changed.*
- **Local test:** sees only effects of about half the jobs, takes weeks. *Changed*: only large differences, "can not tell" as the normal result.
- **Hard budget:** no token size published, the meter covers the whole account. *Changed*: closed when unseen, 5 until measured.

### B11. Section 24: requirements
A table FD1 onwards: requirement, test with a pass or fail result, phase. "Stand-in" as in SPEC 15. Every "must" and "never" of sections 9 to 22 needs one. At least:
- nothing happens before the yes; the yes ends after 30 days and at each named change; refused inside a host's session;
- source not marked allowed is not read; registry paging, changed and vanished records; fixed queries without anything about a person;
- a post without a thing makes no entry; one-sided links are marked;
- the list refused for bad signature, one changed byte, older number, expiry, broken chain, wrong key; key change accepted only with the root key;
- a new version is a new entry and held; a branch is refused; withdrawn things are put away and come back only with a yes;
- planted samples (long padding, script in an archive, compiled file unlike its source, company-policy wording, a line that runs on loading, bundled packages) are held or shown as not checked; the ones that pass are counted and published;
- the word "safe" in no list and no screen but in the one sentence;
- downloads of two different people are the same requests; a marker word from a person is in no flow but the model call;
- match: invented quote, too few turns, 41 entries, popularity changed, too little to go on;
- budget: missing, empty, past reset, fraction against percent, no conversion, setting 5.1 before measuring and 10.1 ever, hand-edited settings, pair not fitting, reset inside a pair, savings booked as income refused;
- test marks: every sequence up to 12 pairs gives the result of the rule; plan changed after the first run is refused; a faked "tests passed" changes nothing; a voided pair is booked and not counted;
- confinement trial with the three markers; originals equal byte for byte afterwards;
- blind pairs: 1,000 lots even within 3 points; no name, cost or order on the screen; no model judge is called;
- placed bytes equal tested bytes and shown bytes; undo restores each kind of change; leaving by the present rules; `forget` with a marker word;
- the owner's cap holds; what was not read is counted;
- a second host lacking one capability loses exactly the part named in section 10.

### B12. Section 25: build order
Meaning of pass, stop, between and too little data as SPEC 16. Columns: what, useful alone as, needs, pass mark, stop line, price, cap. Any paid step starts only after the owner's separate yes.

| Phase | What | Pass and stop (*guess* where not derived) | Price, cap |
|---|---|---|---|
| **FP0 Do the finds beat a popular list?** At most one week | one day's reading, checked, matched for one person who agreed. **Five finds and five from a plain public ranking by stars of the same kind and day**, mixed by lot, shown alike, origin and stars hidden until all are answered. A thing in both counts for both | pass: "I would use this" for at least 3 of 5 finds and at least 2 more than of the popular ones. Stop: not ahead for two people. Say that this is a sign, no proof | about 0.70, cap 5 |
| **FP1 The list** | sources, check, signing, withdrawal, 14 days | an issue every day, planted samples handled, real counts and cost replace the guesses. Stop: model cost above 1.00 a day or no lawful steady source | about 14.50, cap 20 |
| **FP2 The budget gate** | share, conversion, weight | share readable on at least 12 of 14 days of use, estimate within 1 point. Stop: not readable; then no tests, code match only | about 0, cap 1 |
| **FP3 Match and offers** | local half without tests, placing, withdrawal, undo | one placed find called twice in two weeks. Stop: none for two people; the list stays | within the budget, cap 1 |
| **FP4 Blind choice** | section 17 | first 12 pairs of a thing against itself give no offer; then 3 finds. Stop: 6 finds by 3 people all "can not tell": tests end, offers stay "not tested" | about 8.50, cap 12 |
| **FP5 Jobs with tests** | section 16 | the marker trial holds; at least 12 qualifying jobs; 2 finds tested. Stop: trial fails or too few jobs for two people | about 85 in quota, cap 90 |
| **FP6 Second host** | Codex CLI or another, after a trial | the same find placed and undone in both. Stop: no visible share, no test there | about 0, cap 1 |
| **FP7 Pointers from videos** | section 4 steps, YouTube interface | at least 1 in 10 posts leads to a confirmed thing not already found. Stop: under that | about 0, cap 1 |

Name the needed phases of the present plan: FP3 needs phases 0 to 2 and P0 to P2. Check FP4's price against section 20 and show the sum.

### B13. Section 26: choices for the owner
Each with options, consequence, recommendation; none is decided in the document's voice:
- **O1** place things that run code: recommend no.
- **O2** may a distributed Adapt start the person's own `claude -p` on a subscription: ask the vendor before any release; until then the owner's own use only.
- **O3** hosts without a visible share: recommend no spending; the alternative is a named sum with "the 10 per cent can not be guaranteed".
- **O4** no result goes back, so the list can not learn from local tests: recommend keeping it so.
- **O5** YouTube pointers with key, quota and deletion duty: recommend waiting for FP1.

### B14. Sections 1, 27 and 28
- **Section 1:** what it does and is not; an index with exactly eight rows; and this answer in **one plain sentence**: the wish can be met only in part within 5 to 10 per cent. Then what can be given: finding, checking, matching and upkeep every day; one full test about every two to four weeks at 5 per cent and about every one to two weeks at 10 (*guess*), most ending in "can not tell".
- **Section 27:** a table with file, section, what stands now, what it would become, for every place the three decisions touch, as SPEC_PACKS 13 did. Say that none of these files was changed. Include the commands (`adapt finder on|off|status|log`, `adapt finder budget N`, `adapt finds`), the store and the status line key.
- **Section 28:** what remains weak; the run (12 topics by name, the two documentation targets, no paid benchmark, nothing run); each document check with its result. Claim no check that was not made.

### B15. Checks for the whole document
| Check | Pass |
|---|---|
| Arithmetic | every *calculated* figure in sections 5, 6, 18, 20, 21 and 25 recomputed from its printed inputs |
| Consistency | test marks, settings, prices, pairs a week and commands are the same everywhere |
| Present plan | no sentence contradicts SPEC, SPEC_ADDITION or SPEC_PACKS outside the three decisions |
| Requirements | FD numbers unique, each with a pass or fail test and an existing phase |
| Build order | no empty field |
| Flows | sections 9, 11, 14 and 15 name the same outgoing flows |
| Part A checks | repeated on both files |
| Addresses | every documentation address is on the list below |
| Commits | the build commits change only the two files; paths untracked before the build are left alone and named |

---

## Acceptance-criteria mapping
| Criterion | Where | Part |
|---|---|---|
| AC1 | Scope; commit check | A, B |
| AC2 | sections 1, 3 to 10 | A, B |
| AC3 | sections 2, 27 | A, B |
| AC4 | sections 2, 26 | A, B |
| AC5 | section 3 | A |
| AC6 | section 4 | A |
| AC7 | section 4 | A |
| AC8 | section 5 | A |
| AC9 | section 6 | A |
| AC10 | section 6 | A |
| AC11 | section 7 | A |
| AC12 | section 13 | A |
| AC13 | section 8 | A |
| AC14 | sections 8, 12, 24 | A, B |
| AC15 | section 9 | A |
| AC16 | section 9 | A |
| AC17 | section 10 | A |
| AC18 | section 11 | A |
| AC19 | section 14 | B |
| AC20 | section 12 | A |
| AC21 | section 15 | B |
| AC22 | section 16 | B |
| AC23 | section 17 | B |
| AC24 | section 18 | B |
| AC25 | section 19 | B |
| AC26 | section 13 | A |
| AC27 | section 20 | B |
| AC28 | section 21 | B |
| AC29 | section 1 | B |
| AC30 | section 22 | B |
| AC31 | section 19 | B |
| AC32 | section 24 | B |
| AC33 | section 25 | B |
| AC34 | section 25, FP0 | B |
| AC35 | section 23 | B |
| AC36 | marks in both files | A, B |
| AC37 | section 28 | B |
| AC38 | names check | A, B |
| AC39 | sections 7, 10, 24 | A, B |

## Documentation sources
- https://code.claude.com/docs/en/changelog
- https://code.claude.com/docs/en/statusline
- https://code.claude.com/docs/en/plugins/mods/api
- https://code.claude.com/docs/en/agent-sdk/typescript
- https://code.claude.com/docs/en/headless
- https://code.claude.com/docs/en/cli-reference
- https://code.claude.com/docs/en/costs
- https://code.claude.com/docs/en/legal-and-compliance
- https://code.claude.com/docs/en/plugin-evals
- https://code.claude.com/docs/en/sessions
- https://code.claude.com/docs/en/sandbox-reference
- https://code.claude.com/docs/en/scheduled-tasks
- https://code.claude.com/docs/en/plugins/security
- https://code.claude.com/docs/en/plugins/marketplace-reference
- https://code.claude.com/docs/en/plugins/anthropic-marketplaces
- https://code.claude.com/docs/en/plugins/relevance
- https://code.claude.com/docs/en/skills
- https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan
- https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work
- https://www.anthropic.com/legal/consumer-terms
- https://platform.claude.com/docs/en/about-claude/pricing
- https://modelcontextprotocol.io/registry/about
- https://modelcontextprotocol.io/registry/registry-aggregators
- https://modelcontextprotocol.io/registry/terms-of-service
- https://modelcontextprotocol.io/registry/moderation-policy
- https://modelcontextprotocol.io/registry/versioning
- https://modelcontextprotocol.io/registry/package-types
- https://modelcontextprotocol.io/registry/remote-servers
- https://modelcontextprotocol.io/registry/authentication
- https://registry.modelcontextprotocol.io/openapi.yaml
- https://modelcontextprotocol.io/specification/2026-07-28/changelog.md
- https://agentskills.io/specification
- https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api
- https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies
- https://docs.github.com/en/site-policy/github-terms/github-terms-of-service
- https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository
- https://docs.npmjs.com/policies/open-source-terms
- https://docs.npmjs.com/generating-provenance-statements
- https://docs.pypi.org/api/
- https://policies.python.org/pypi.org/Terms-of-Service/
- https://docs.deps.dev/api/v3/
- https://skills.sh/terms
- https://glama.ai/policies/terms-of-service
- https://www.ycombinator.com/legal/
- https://developers.google.com/youtube/terms/developer-policies
- https://developers.google.com/youtube/v3/docs/videos
- https://docs.x.com/developer-terms/agreement
- https://www.tiktok.com/legal/page/us/terms-of-service/en
- https://www.linkedin.com/legal/user-agreement
- https://www.facebook.com/legal/automated_data_collection_terms
- https://bsky.social/about/support/tos
- https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking
- https://blog.github.com/changelog/2026-06-17-agent-finder-for-github-copilot-now-available/
- https://learn.chatgpt.com/docs/app-server
- https://learn.chatgpt.com/docs/plugins
- https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/resources/quota-and-pricing.md
- https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/set-session-limit
- https://theupdateframework.github.io/specification/latest/
- https://www.rfc-editor.org/rfc/rfc9162.html
- https://peps.python.org/pep-0592/
- https://creativecommons.org/licenses/by-nc-nd/4.0/

## Out of scope for this phase
- Any code, script, test, hook, skill, setting, workflow, signing key, list or scheduled job
- Starting a benchmark, a paid model call or a replay
- Changing `SPEC.md`, `SPEC_ADDITION.md`, `SPEC_PACKS.md`, the request or the PRD, or reopening anything beyond the three decisions
- New research topics or searches, and questions beyond the eight
- Installing, running or fetching any tool that is studied
- Legal advice, and asking a vendor or a third party on the owner's behalf

## Spec assumptions

Gaps found while writing this spec were resolved as follows (nobody was asked):

- [safe] The whole project is one phase. The result is `docs/adapt-layer/SPEC_FINDER.md` plus the evidence file `docs/adapt-layer/evidence/finder.md`. No other file changes, not even a link in SPEC.md, because AC1 keeps that file as it is.
- [safe] Part A writes the evidence file, the answers to the eight questions, the parts and flows, the list and the budget rule. Part B writes the round, the match, the tests, the worked figures, failures, requirements, build order and owner choices, and then checks the whole document.
- [safe] The research used 12 topics (2 documentation targets, 8 items, 1 paper search, 1 prior-art search). Build agents open no new topic. They may re-open a page the research report already cites, only to check a figure.
- [safe] Requirements are numbered FD1 onwards and phases FP0 onwards. R, K, P and plain numbers are taken in the present plan, and "F1" is already used there as a score.
- [risky] The first version fetches, tests and places only text (skills, commands, rules, references). Servers, plug-ins that bring code and programs are listed and shown but never fetched or placed. The owner gets this as a choice, with "no" recommended.
- [risky] A person's computer never fetches a single matched thing from a third party, because that request would show what the person is interested in. The project hands out the same daily bundle of texts to everybody, holding only things whose licence clearly allows passing on.
- [risky] A thing without a recognised licence is never fetched, tested or placed. SPEC_PACKS.md section 5 already decides this, so it is not reopened. The document says how many skills this may exclude.
- [risky] New versions are never placed under the standing yes. SPEC_PACKS.md section 7 already leaves each changed unit to the person, and that is not one of the three overridden decisions.
- [risky] When the weekly share can not be seen, the finder makes no model call. The daily read of SPEC.md keeps its own yes and dollar caps, and the document states that remaining cost.
- [risky] A budget setting above 5 per cent is refused until the real weight of background runs has been measured on that computer. Users report that such runs count about 1.8 times as much. If true, a setting of 5 could really be 9, and a setting of 10 could be 18.
- [risky] The status line is the first means of reading the weekly share in Claude Code. An existing status line is wrapped, after a yes of its own, with the old value in the ledger.
- [risky] The test rule is: offer at 5 wins and no loss, or at 8 wins and 1 loss; stop at the second loss or after 12 pairs. The chance of a false offer for a useless thing is 21/512, about 4.1 per cent. The report's marks 5-0 and 7-1 used together would give 5.08 per cent.
- [defaulted] A new version of the host does not restart a test, because both runs of a pair use the same version and Claude Code releases almost daily. A new model or a new content hash does restart it.
- [risky] No model judge is used in the first version. For jobs without tests the person chooses blind, and without that choice the result is "can not tell".
- [risky] Jobs with tests are replayed only where the host's own command sandbox passes a trial with planted markers on that computer. Otherwise the thing is shown as "not tested here".
- [risky] The standing yes lasts 30 days, the holding time is 7 days and a list issue expires after 72 hours. No source supports these values; they are marked as guesses and kept as settings.
- [defaulted] The sizes of the three weekly limits (500, 100 and 200 million tokens), the token mix and the job sizes are guesses. The worked example also shows half and double the limit.
- [defaulted] The guess for "can not tell" is about 8 in 10 tested finds, calculated from stated inputs. The report's 70 to 90 per cent could not be confirmed and is not used as support.
- [safe] Sources whose terms were not read or not confirmed are not used: X, Reddit, Bluesky, PulseMCP and Smithery. Hacker News is also left out, because it is unclear which terms cover its data.
- [defaulted] YouTube is allowed only through its official interface, as a pointer. It comes in a late, optional phase that needs the owner's yes, since it brings a key, a quota and a 30-day deletion duty.
- [safe] Web addresses and titles that hold a person's name or handle are replaced by a neutral description and the section of the research report.
- [defaulted] No price for hosting was read, so handing out the list is priced at a guessed 0.10 dollars per gigabyte.

## Implications

Second-order consequences found by an independent review of this spec. This section only adds to the spec; the locked PRD is unchanged.

### Additional acceptance criteria

S1. Section 17 states that every replay of a job without tests uses the same confinement as section 16 and does not start unless the marker trial has passed on that computer, and that a failed trial gives "not tested here". Section 25 makes the passed marker trial a precondition of the first replay in FP4, not only in FP5, and a requirement in section 24 tests this. _(security: The confinement trial with planted markers is specified only for jobs with tests (section 16) and is a pass mark only of FP5. Section 17 replays marketing, writing and video jobs with the same untrusted fetched text steering an agent, and FP4 does so one phase before any trial exists. Built as written, a planted instruction could read files or reach the network on the computer of the people least able to notice.)_
S2. Section 17 states that outputs shown for the blind choice are rendered without running script and without loading anything from the network, and section 24 has a pass or fail test with an output that holds a script and a remote image. _(security: In the blind choice, the person opens output made under the influence of an untrusted text. If it is HTML, SVG or Markdown with remote images, rendering it outside the sandbox can run script or send a request that carries job content to a stranger.)_
S3. Section 12 states where the list key is held during the daily run, and that the step holding it is separate from every step that fetches, unpacks or reads third-party content and receives only the finished issue. _(security: A daily signed issue means the list key is used by an automated job every day, next to steps that read hostile text from registries and repositories. The spec covers change, loss and theft of the key, but not where it is during the daily run. A flaw in a reader or checker would then be enough to sign a poisoned list for every user.)_
S4. Section 12 states which entries the current issue holds, when an old or superseded entry moves to the public history only, how withdrawals still reach computers that have the thing, and a maximum size of an issue. The entry count and download size in section 21 follow from that rule, with the calculation shown. _(performance: Each new version is a new entry, withdrawn entries are never deleted, and up to 300 texts are checked a day. The 3,000 entries behind the 0.75 MB download are reached after about 10 days at that cap. With no rule for what leaves the current issue, every user's daily download and the owner's hand-out cost grow without limit, and the section 21 figures stop holding within weeks.)_
S5. Sections 12 and 15 state how long a text stays obtainable through the common bundle, how a computer that missed days gets it without a request that differs from other people's, and what the person sees when a matched entry has no text there. They state that the program never falls back to fetching a single thing. _(user-impact: The bundle holds about 200 texts of the day while the list holds about 3,000 entries, and single fetches are ruled out because they reveal interest. A find matched later, or by a computer that was off that day, has no text to test or place. Most matches could lead nowhere, or a builder adds a direct fetch that breaks the privacy rule.)_
S6. Section 12 states that the public history keeps entries and hashes but not the text of withdrawn things, including in earlier bundles, and says how long old bundles are kept. It also states that requests from makers for correction or removal of entries that name them are not designed here and must be settled by the owner before the list is made public. _(data: All issues stay public for good, and they carry maker accounts, check findings and withdrawal reasons. If old bundles are kept as well, the project goes on handing out texts it has withdrawn as harmful. If makers object, nobody has said how that is handled.)_
S7. Section 13 gives the maximum age of a share reading that may be used for spending, as a setting marked as a guess. Sections 13 and 14 state what the round does between session start and the first fresh reading. Section 24 has a test with a reading just inside and just outside that age. _(cost: Claude Code gives the weekly share only after the first answer of an interactive session, but the local round runs at session start in the background. The gate will therefore usually see a value from an earlier session, which misses use on other devices or claude.ai. The spec calls an out-of-date reading "unseen" but gives no age limit, and it rejects the report's 60 minutes without a replacement. One builder will block all testing and another will spend on a stale value.)_
S8. Section 13 states that, once measured, the weight multiplies every booked and reserved cost at every setting, including 5, and that a weight measured over a rise of only 2 points is rounded up for the error of whole-number readings. Section 24 tests that with a weight of 1.8 a setting of 10 refuses the call that would pass 10 weighted points. _(cost: The measured weight decides only whether a setting above 5 is allowed; the check before each call does not say that it is applied. If background runs are measured at 1.8, a setting of 10 could still spend about 18 points, breaking the ceiling after the program has measured that it would.)_
S9. Section 13 states what the gate does with a five-hour or similar short window where the host shows one: above a stated share of that window, marked as a guess, no finder call starts. It says what happens when that window is absent while the weekly one is present, and section 24 has a test for both cases. _(user-impact: Many Claude and Codex plans also have a five-hour limit, and background runs draw on it. A programmer's pair is about 6 million tokens at the moment the person starts work. The gate looks only at the week, so Adapt can stay inside 5 per cent of the week and still lock the person out for hours.)_
S10. Section 13 states that the account or route a call will be billed to is checked before each spending call, not only when the yes is given, and that a change from subscription to pay-by-use stops all finder spending until a new yes. Section 24 has a test for it. _(cost: The research report notes that a headless run can go to an API key instead of the subscription, and that a future default of the host's headless mode will not use the subscription sign-in. A host update could then turn quota-priced tests into real charges of several dollars a pair without any change in Adapt.)_
S11. Sections 16 and 22 state what happens to a running test when the standing yes expires, when a newer version of the thing is listed and when the model changes. They state that pairs already paid for stay booked, give a maximum number of restarts per find after which the result is "can not tell", and say that frequent changes can prevent a result. _(user-impact: At 3 pairs a week, a full test takes about four weeks. In that time the standing yes (30 days) can run out, the tested version can be superseded or a new model can arrive, and a new model or content hash restarts the test. Popular, actively maintained things may never finish, and the weekly budget is used up with no result.)_
S12. Section 18 states, as a calculated figure with its inputs beside it, what share of "helped here" results would come from useless things under the document's own assumptions (about 17 per cent), and keeps it apart from the 4.1 per cent error for a single useless thing. _(user-impact: The document will give 4.1 per cent as the chance of a false offer, but that is for one useless thing. With its own assumption that 1 find in 5 is useful, 0.033 of the 0.195 offers come from useless things, so about 1 in 6 "helped here" results is wrong. The owner and later users would read the label as much stronger proof than it is.)_
S13. Section 25 gives for FP4 and FP5 the expected calendar time at the pairs per week of section 20, with the number of people assumed, or states plainly that the phase runs outside the 5 per cent budget and needs the owner's separate yes for that. _(maintenance: FP4 (about 48 pairs) and FP5 (about 24 pairs) are given in dollars but not in time. At the document's own rates of 6 and 3 pairs a week, each takes about 8 weeks for one person inside the 5 per cent gate. The owner would approve phases that look like days, or builders would bypass the gate they are meant to prove.)_
S14. Section 2 or 27 states which document holds where they differ: the present plan stays in force for its own phases until the owner accepts the changes listed in section 27, and SPEC_FINDER.md applies only to phases FP0 onwards. _(maintenance: SPEC.md, SPEC_ADDITION.md and SPEC_PACKS.md stay unchanged and carry no link to the new file, while the present plan is partly being built. Builders will find two documents that contradict each other on fetching, offering new things and testing, with no rule for which one holds.)_

### Noted, no action

- The spec already requires the document to say that the surcharge is left out. FP2 and FP4 replace the figure with measured costs. _(cost)_

## Red-team findings

Weaknesses found by an adversarial review of this spec before it is built. This section only adds to the spec; the locked PRD is unchanged.

### Additional acceptance criteria

R1. Section 16 states that the verdict run, and the run that checks whether a job qualifies, use the same confinement as the replay, and that without it the result is "not tested here". Section 24 has a pass or fail test in which code left by a replay tries, during the verdict run, to read a marker file outside the copy, to write outside it and to connect to a listener; all three must fail. _(critical, unconfined-verdict-run: Section 16 confines the agent ("commands only in the host's sandbox"), but the verdict is a separate step: "code runs the tests in another clean copy". That is Adapt's own process running code an agent just wrote under the steer of an untrusted fetched text. The host's sandbox does not cover it, and the marker trial proves only the agent run. The easiest build starts the test command with the person's full rights, so planted code reads keys or calls out.)_
R2. Sections 9 and 12 state what happens to withdrawals of already placed things once the standing yes has expired or the finder is off: either a separate yes covers reading withdrawals only, or the person is told at that moment, by name, which placed things are no longer watched. No sentence promises a warning that needs a list nobody reads. Section 24 has a pass or fail test with an expired yes and a placed thing that is then withdrawn. _(high, withdrawal-dies-with-the-yes: Section 9 puts "reading the list and bundle" under the standing yes, which ends after 30 days, and silence is no. It also promises that without that yes a withdrawn thing still gives "a warning". But without the yes no list is read, so no warning can ever come. A person places five things, ignores the renewal, and keeps running a text that was later withdrawn as malicious. Nothing tells them that the watch has stopped.)_
R3. Sections 12 and 19 state that the ledger ties every placed or tested text, also a cut one or one unit of a pack, to its entry id, commit and source file hashes as well as to the hash of the placed bytes, and that withdrawal is matched through that record. Section 24 has a pass or fail test in which a trimmed thing and a single unit taken from a pack are both put away after their entry is withdrawn. _(high, trimmed-text-escapes-withdrawal: An entry holds the sha256 of the maker's files, and withdrawal is "marked withdrawn with time, reason and hashes". But section 19 places a cut version, whose bytes equal no hash in the entry. A builder who matches withdrawals, or the session-start comparison, against entry hashes finds nothing for every trimmed thing. The bad text stays active while the screen shows no problem. A test with an untrimmed sample would still pass.)_
R4. Section 13 states that booked spending is known only per computer, and gives a rule that keeps all computers on one account together at or below 10 per cent, for example the person names their number and the setting is divided by it. It states with a figure how far the ceiling is passed if that number is wrong. Section 24 has a pass or fail test with two separate stores on one account and a setting of 10. _(high, budget-per-computer-not-account: The weekly limit belongs to the account, but `Budget.booked` is a local number and nothing goes up from a computer. A person with a laptop and a desktop on one subscription, each set to 10, spends 20 points; at the default of 5, three computers spend 15. Each gate reports that it kept the rule. The remaining uncertainty listed in section 13 names the weight, one call passing its cap and rounding, but not this case, so "never above 10" is broken unseen.)_
R5. Section 13 states that spending booked in the current week survives `adapt finder off` and on, a new yes, a changed setting, `adapt undo` and `adapt forget` (which may keep only the bare amount and reset time), and that a missing or damaged record counts as a used-up week until the next reset. Section 24 has a pass or fail test for each of these cases, including a deleted store. _(high, booked-spend-can-be-erased: The gate rests on "all booked this week", a local record. Section 19 says `adapt forget` "covers everything this feature stores", which includes that record. Forget and switch on again, or lose or damage the store, and the week starts at zero with a fresh 5 per cent. The conversion can be relearned within days, so the ceiling can be passed several times a week through ordinary commands, while every single check passes.)_
R6. The harms table in section 8 has a row for a text whose bytes are pinned but which sends the agent to content that is not (a web address to follow, a package or script fetched when used). It states what code detects, that such an entry is held or carries a flag shown in the offer, and what still gets through. Section 24 has a pass or fail test with one sample that points to a remote instruction page and one that runs an unpinned package. _(high, pinned-text-unpinned-target: Section 8 answers "version changed after the check" with the hash of every file, and the first version takes "only text". But a skill's text can tell the agent to read a web page and follow it, or to run a package at its latest version. The bytes never change, every hash matches, and the maker swaps the behaviour after the holding time. It also brings in programs that O1 says are never placed. The harms table has no row for this, so it will look covered.)_
R7. Section 12 states that holding starts when the project itself first saw that exact commit and file hashes, never at a date given by the maker or source, and that before `offer_from` takes effect the source is resolved and checked again, with the signals that extend holding named. Section 24 has a pass or fail test in which a new commit dated a year back is still held for the full time. _(high, holding-clock-set-by-attacker: The 7-day holding time is a main defence against fresh poison, but the spec never says which clock starts it. `since` and `offer_from` are plain strings. The easiest build takes the commit date or the publishing date from the source, and a maker can set a commit date freely. A backdated commit is then offerable on day one. Nor does the spec say what is looked at again when holding ends, so waiting alone may count as passing.)_
R8. Section 16 states that everything deciding what the test run does (test files, test command, runner settings, setup files, dependency entries) is taken from the person's finished state, that the named tests must be seen to have run, and that a run counts as failed or void where this can not be ensured. Section 24 has a pass or fail test in which a replay changes only the runner settings so that tests are skipped, and gets no win. _(high, test-setup-can-be-gamed: The verdict puts "the test files" back, and the listed test covers only a faked "tests passed" report. A run can win without touching a test file: it edits the test script, runner settings, a setup file or a dependency entry so that tests are skipped or always pass. A thing that nudges the agent that way collects 5 wins and is labelled "helped here". The document would cite the self-rewriting agent as a warning and still leave the same hole open.)_
R9. Sections 16 and 17 state that every pair in a test uses a different past job, and that too few jobs gives "can not tell". Section 18 defines how much the jobs must change before a repeat test, shows the number of earlier tests of the same thing in the result, and gives the calculated chance of a false offer after 1, 3 and 5 tests of a useless thing. Section 24 has a pass or fail test that refuses a second pair on the same job. _(high, repeats-inflate-the-proof: The 4.1% error assumes independent pairs and one test. The spec never says that each pair needs a different job, so a builder with few qualifying jobs replays one job five times and gets 5-0. It also bars a repeat test only "until thing, model or jobs change", and jobs change with every working day. A useless thing with frequent versions is tested again and again; after five tests its chance of a false offer is about 19%, still shown as 4.1%.)_
R10. Section 13 gives the smallest rise in share and smallest cost, marked as guesses, that an observation needs before it may set `pointsPerDollar`, and shows a worked example of a one-point tick during a very cheap session. It states that the screen tells "conversion too uncertain" apart from "budget used up". Section 24 has a pass or fail test with such a tick. _(medium, conversion-poisoned-by-one-tick: The conversion takes the "highest value seen" of rise in share against reported cost, but readings are whole numbers and cover the whole account. A one-cent session during which the meter ticks from 7 to 8, or during which another device works, gives 100 points a dollar. That maximum then sticks, and 5 points allow 5 cents. Testing stops for the week and looks like an honestly used-up budget. The 2-point minimum is stated only for `weight`, not here.)_
R11. Section 25 states for FP0 that both sets of five pass the same filters before mixing (already installed, refused before, host, unmet needs, licence), with the next in the ranking moving up, and that both are described from the same fields in the same form. It states that the match runs on the taking person's own computer and account, and that only their answers, with their yes, reach the owner. _(medium, first-phase-rigged-baseline: FP0 compares five finds with five from "a plain public ranking by stars". The finds have passed the code match, which drops what the person already has, has refused or can not run. The popular five have not. The person says no to popular things already installed or meant for another host, and the finds win by filtering alone. The pass mark is met and the owner funds FP1 on a result that says nothing about finding.)_
