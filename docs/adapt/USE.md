# Adapt, the collector: guide

It records how you work with Claude Code, **on this computer only**, and counts how often you correct Claude. It sends nothing anywhere, asks no AI model, suggests nothing, and changes nothing about how Claude Code behaves.

`adapt` below stands for `node --no-warnings src/adapt/collect/cli.ts` in the folder of this repository. It works on the project you are in, or on the one named with `--project DIR`.

## Switch it on

Everything is off at first. You switch on one source at a time, for one project at a time. `adapt on` alone shows what each one collects.

| Command | What it does |
|---|---|
| `adapt on history` | Reads the sessions of this project that Claude Code still has on this computer (about 30 days), and counts them at once. While it is on, each `adapt count` also reads the sessions that came since. Those files are never changed. |
| `adapt on hooks` | Records from now on, in every session that you **start after this**. |
| `adapt on git` | Sees whether an edit by Claude was undone or mostly rewritten within 30 minutes. Needs `hooks` or `history`. |
| `adapt on about` | What you say about yourself. Then `adapt ask` asks three questions; you can also edit the file that it names. |

## Look at it

| Command | What it does |
|---|---|
| `adapt status` | What is on, how much is recorded, the last failure |
| `adapt show` | The last events in plain words; `adapt show EVENT` gives all that is stored of one |
| `adapt count` | Corrections per 100 answers; with `--list` each one and the event behind it |
| `adapt count --label` | Shows you up to 100 of your prompts to judge yourself, then compares. You can stop with `q` and go on later |
| `adapt count --aa` | Puts the sessions into two groups by lot. No difference should show |

## Switch it off, and forget

- `adapt off` ends all sources for this project, `adapt off hooks` only one. What was recorded stays.
- `adapt forget EVENT` removes one event. It does not come back when the session files are read again.
- `adapt forget project` removes all records of this project and switches its sources off. `adapt forget everything` removes all we have.
- These remove only our own files. What Claude Code itself keeps stays as it is, and backups may hold older copies.

## Where it lies

In `.adapt/collect` in your home folder, or in `collect` below the folder named by `ADAPT_HOME`. Only your user can read it (an administrator of the computer always can). While `hooks` or `git` is on, there is also a folder `skills/harnessify-adapt` in Claude Code's own folder. No settings file of Claude Code is touched.

Each event is deleted after 90 days, your answers about yourself after a year. That happens the next time you use `adapt count`, or start a session while `hooks` or `git` is on.

## Every field that is stored

**Around each event:** `v` (version of the form), `id`, `kind`, `schema` (version of the body), `at` (when), `span` (always empty so far), `recorded_at`, `subject` with `person`, `project`, `session` and `host` (random numbers, Claude Code's number of the session, and the name of the tool), `source` with `adapter`, `adapter_version`, `origin` and `ref` (where it came from, and the turn it belongs to), `basis` (stated or observed), `author` (who wrote it), `confidence`, `body`, `text`, `redactions` (how much the filter replaced), `sensitivity`, `consent` with `grant` and `may_leave` (always "never"), `expires_at`, `derived_from` and `exposure` (always empty so far).

| Source | Kind | Body |
|---|---|---|
| `hooks`, `history` | `prompt.submitted` | `text`: what you typed, through the filter. `chars`, `pasted_spans`, `pasted_chars`, `quoted_chars`, `text_left_out` (why there is no text), `command` (such as `/deploy`), `while_working` |
| | `action.replied` | nothing: only that Claude answered |
| | `action.interrupted` | `reason`, as Claude Code names it |
| | `action.tool` | `tool` (its name), `ok`, `refused_by_person`, `skill` (its name) |
| `git` | `outcome.edit_reverted`, `outcome.edit_rewritten` | `lines`, `surviving`, `minutes`, `back_to_commit`, `unsure` |
| `about` | `identity.role`, `identity.work`, `statement.wish` | your answer, through the filter |

**Besides the events we keep:** the path of each project; which sources are on, and since when; a random key; where git and Claude Code's folder are; how far each session file was read, with its path; your answers and your labels; the numbers of forgotten events; the time and kind of the last failure. For 30 minutes after an edit by Claude: the path of the file, its git branch, and fingerprints of the edited lines. They are dropped the next time we look after that, or with `forget`.

## What is not stored

Contents of files, results of tools, commands, Claude's answers, names of files (but for the 30 minutes above), other people's words as far as they can be told (pasted blocks, quotes, prompts that no person typed), and prompts of more than 1,000 characters or 6 lines.

## The filter, and what it can not find

Before anything is stored, these are replaced with labels such as `[[KEY_1]]`: keys, tokens, passwords beside a word like "password", e-mail addresses, phone and card numbers, paths in home folders, and the words on your own list. The list is the file `never-store.txt` in the folder above, one entry in a line; it works for what is recorded after that. If the filter fails, the event is not stored.

**It knows shapes, not meaning. It will miss:** a password without a telling word near it, or all but the first word of one that has several; names, companies and customers that are not on your list; home addresses; short phone numbers without an area code; a key cut into pieces; anything written in an unusual way. It also takes away harmless things: long numbers, commit numbers, web addresses with `/users/` in them.

**So look yourself:** `adapt show --last 200`. What is wrong there you can `forget`.

**A short paste looks typed.** Claude Code marks only longer pastes as pasted. A single pasted line is recorded as your words.
