# Adapt, the collector: guide

It records how you work with Claude Code, **on this computer only**, and counts how often you correct Claude. It suggests nothing and changes nothing about how Claude Code behaves. Only `adapt read` sends anything or asks an AI model, and only after your own yes (below).

`adapt` below stands for `node --no-warnings src/adapt/collect/cli.ts` in the folder of this repository. It works on the project you are in, or on the one named with `--project DIR`.

## Switch it on

Everything is off at first. You switch on one source at a time, for one project at a time. A project is the whole git repository you are in; if your home folder as a whole is in git, it is only the folder you are in. **Only what is typed in a folder of a project that is on is kept.** If a session moves elsewhere, for example with `/cd`, nothing of that is kept, unless that project is on too. Another repository or a submodule inside the project is a project of its own. **What can not be tied to a project for certain is left out:** a folder that is gone or was moved, a link, and a git worktree. `adapt on` alone shows what each one collects.

| Command | What it does |
|---|---|
| `adapt on history` | Reads the sessions of this project that Claude Code still has on this computer (about 30 days), and counts them at once. While it is on, each `adapt count` also reads the sessions that came since. Those files are never changed. |
| `adapt on hooks` | Records from now on, in every session that you **start after this**. A session that is already open is recorded too if `hooks` or `git` was on for any project when it began. |
| `adapt on git` | Sees whether an edit by Claude was undone or mostly rewritten within 30 minutes. Needs `hooks` or `history`. |
| `adapt on about` | What you say about yourself. Then `adapt ask` asks three questions; you can also edit the file that it names. |

## Look at it

| Command | What it does |
|---|---|
| `adapt status` | What is on, how much is recorded, the last failure |
| `adapt show` | The last events in plain words; `adapt show EVENT` gives all that is stored of one |
| `adapt count` | Corrections per 100 answers, as a range; with `--list` each one and the event behind it |
| `adapt count --settle` | Asks you about each answer that is unclear. The count uses what you say |
| `adapt count --label` | Shows you up to 100 of your prompts to judge yourself, then compares. You can stop with `q` and go on later |
| `adapt count --aa` | Puts the sessions into two groups by lot. No difference should show |

**How to read the count.** The rules are plain and know little: they see a blunt "no, that is wrong". Polite corrections ("could you make it shorter?") and other languages are mostly missed or unclear. So the range and the number of unclear answers come first, and the true figure is likely higher than the single one. A person who only becomes more polite looks like progress. In a test with 80 made-up turns, 54 of 100 were corrections, and the rules alone said 19. Settle the unclear ones before you compare anything.

## Ask what you keep saying

`adapt read --once` needs nothing switched on. It reads the prompts that Claude Code kept of the last 30 days, in the projects you pick by number. It shows how many turns it would send, what it leaves out and why, the estimate, the destination and the account; `p` shows the text. Only `yes` with the number that the question shows sends it (`yes 4821`), to Claude Haiku through your own Claude Code. Run it in a terminal of its own (on Windows: PowerShell or Windows Terminal), not inside Claude Code. It prints what you said more than once or for good, asks of the first ten "is this real?", and ends with a measurement in numbers only. **It places no rule.** All sends together cost at most 1.00 dollar. `adapt sends` shows what was sent; that log is kept 30 days in `.adapt/sends.jsonl`, the offers in `.adapt/offers.txt`, and any `adapt forget` removes both.

## Switch it off, and forget

- `adapt off` ends all sources for this project, `adapt off hooks` only one. What was recorded stays; names of files that a source remembered go at once.
- `adapt forget EVENT` removes one event. It does not come back when the session files are read again.
- `adapt forget project` removes all records of this project and switches its sources off. `adapt forget everything` removes all we have, and looks into the folder afterwards.
- These three and `adapt status` also work if a source is broken or our settings can not be read. **For a project that was renamed or deleted, give the old path:** `adapt off --project OLD`, `adapt forget project --project OLD`.
- What you forgot is not sent by `adapt read` either, although Claude Code's files still hold it. After `forget everything` two notes without words stay for that: when you did it, and what sends have cost.
- These remove only our own files. What Claude Code itself keeps stays as it is, and backups may hold older copies.

## Where it lies

In `.adapt/collect` in your home folder, or in `collect` below the folder named by `ADAPT_HOME`. Only your user can read it (an administrator of the computer always can). While `hooks` or `git` is on, there is also a folder `skills/harnessify-adapt` in Claude Code's own folder. No settings file of Claude Code is touched.

Each event is deleted after 90 days, your answers about yourself after a year, also in the file you can edit. That happens the next time you use `adapt count`, or start a session while `hooks` or `git` is on.

## Every field that is stored

**Around each event:** `v` (version of the form), `id`, `kind`, `schema` (version of the body), `at` (when), `span` (always empty so far), `recorded_at`, `subject` with `person`, `project`, `session` and `host` (random numbers, Claude Code's number of the session, and the name of the tool), `source` with `adapter`, `adapter_version`, `origin` and `ref` (where it came from, and the turn it belongs to), `basis` (stated or observed), `author` (who wrote it), `confidence`, `body`, `text`, `redactions` (how much the filter replaced), `sensitivity`, `consent` with `grant` and `may_leave` ("same_route" for what you typed to Claude Code, else "never"; nothing is sent but by `adapt read`, after your yes), `expires_at`, `derived_from` and `exposure` (always empty so far).

| Source | Kind | Body |
|---|---|---|
| `hooks`, `history` | `prompt.submitted` | `text`: what you typed, through the filter. `chars`, `pasted_spans`, `pasted_chars`, `quoted_chars`, `text_left_out` (why there is no text), `command` (such as `/deploy`), `while_working` |
| | `action.replied` | nothing: only that Claude answered |
| | `action.turn` | Small facts of a turn that is over: `model`, `effort`, `version` (of Claude Code), `permission_mode`, `branch` (a fingerprint, not the name), tokens as `input`, `output`, `cache_read`, `cache_write` (without those of sub-agents), and `asked`: whether Claude's last words were a question |
| | `action.interrupted` | `reason`, as Claude Code names it |
| | `action.tool` | `tool` (its name), `ok`, `refused_by_person`, `skill` (its name) |
| `hooks` | `session.setup` | At a prompt, if it has changed: fingerprints of the git `branch`, the `commit` and the `instructions` (your `CLAUDE.md` files and rules; they are read for this, what they import is not) |
| `git` | `outcome.edit_reverted`, `outcome.edit_rewritten` | `lines`, `surviving`, `minutes`, `back_to_commit`, `unsure` |
| `about` | `identity.role`, `identity.work`, `statement.wish` | your answer, through the filter |

A fingerprint only tells whether two things are the same. It is made with a random key of this computer. Names of tools and skills are kept only if the call went through, or if the tool is one of Claude Code's own; otherwise there stands "unknown".

**Besides the events we keep:** the path of each project; which sources are on, and since when; a random key; where git and Claude Code's folder are; how far each session file was read, with its path; your answers and your labels; the numbers of forgotten events; the time and kind of the last failure. For 30 minutes after an edit by Claude: the path of the file, its git branch, and fingerprints of the edited lines. They are dropped the next time we look after that, or at once with `off` or `forget`. A session file that is not touched for three days is forgotten.

## What is not stored

Contents of files, results of tools, commands, Claude's answers, names of files (but for the 30 minutes above, and **when you type them yourself**, as in `look at @notes.md`), other people's words as far as they can be told (pasted blocks, quotes, prompts that no person typed), and prompts of more than 1,000 characters or 6 lines.

## The filter, and what still comes through

Before anything is stored, what looks like one of these is replaced with a label such as `[[KEY_1]]`: keys and tokens; passwords, PINs and codes beside a telling word (in about 25 languages); logins and tokens in web addresses and on command lines; e-mail addresses, phone and network addresses; card, account, tax and identity numbers; birth dates and coordinates; paths in home folders (`/home/...`, `~/...`, `$HOME/...`, `C:\Users\...`), network folders and Windows drives; and the words on your own list. The list is the file `never-store.txt` in the folder above, one entry in a line; it works for what is recorded after that. If the filter fails, the event is not stored. What you answer to `adapt ask` goes through it as well, before it is written anywhere.

**It knows shapes, not meaning, and it is not a guarantee.** Made-up secrets that came through word for word:

| Set | Before | Now |
|---|---:|---:|
| 150 of a reviewer (among them 33 of the kinds named below) | 71 | 27 |
| 100 written before the filter was changed (8 of the kinds below) | 54 | 10 |
| 100 written by somebody who had not seen the filter (none of the kinds below) | 30 | 9, then 1 after repairs |

**These still come through. Decide whether you can live with that:**

- **Health, pay, religion, politics, plans of your firm:** "I have ...", "my salary is ...", "we fired ...", "the merger with ...". Nothing looks for them.
- **Names** of people, customers, firms and products that are not on your list; `@handles`; streets and house numbers.
- **A password without a telling word near it,** with the word in a language we do not know, or all but the first word of one that has several.
- Short phone numbers without an area code; a key cut into pieces; folders such as `/srv/customer/`; anything written in an unusual way.

It also takes harmless things away: 21 of 150 tricky but harmless prompts were changed, mostly long numbers, commit numbers and `~/` paths. If more than half of a prompt is taken away, none of its words are kept.

**So look yourself:** `adapt show --last 200`. What is wrong there you can `forget`.

**What you paste or let a script type can look typed.** Claude Code marks only longer pastes. Up to three lines, or one line of about 800 characters, are recorded as your words. So is a prompt given on the command line when Claude Code is started (`claude "..."`), also by a script.
