# Adapt, the collector: guide

New here, or on Windows? Begin with [START.md](START.md).

It records how you work with Claude Code, **on this computer only**, and counts how often you correct Claude. It suggests nothing and changes nothing about how Claude Code behaves. Only `adapt read` sends what you typed or asks an AI model, and only after your own yes (below); `adapt check-skills` may look up names of packages on the internet, if you installed its second checker.

`adapt` below stands for `node --no-warnings src/adapt/main.ts` in the folder of this repository. If Harnessify is installed, `adapt ...` and `hfy adapt ...` are the same command. It works on the project you are in, or on the one named with `--project DIR`.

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

**How to read the count.** The rules are plain and know little: they see a blunt "no, that is wrong". Polite corrections ("could you make it shorter?") and other languages are mostly missed or unclear. So the figure is given as **at least** so many, with the number of unclear answers and the number **you judged yourself** below it. A "no" that may as well agree ("no, that is fine") counts as unclear. "At least" is still not certain: the rules can take a friendly answer for a correction, and `--list` shows each one. A person who only becomes more polite looks like progress. In a test with 80 made-up turns, 54 of 100 were corrections, and the rules alone said 19. Settle the unclear ones before you compare anything, and do not compare two periods in which you judged very unequal parts: your answers usually find more corrections than the rules.

## Ask what you keep saying

`adapt read --once` needs nothing switched on. It reads the prompts that Claude Code kept of the last 30 days, in the projects you pick by number. It shows how many turns it would send, what it leaves out and why, the estimate, the destination and the account; `p` shows the text. Only `yes` with the number that the question shows sends it (`yes 4821`), to Claude Haiku through your own Claude Code. Run it in a terminal of its own (on Windows: PowerShell or Windows Terminal), not inside Claude Code. It prints what you said more than once or for good, asks of the first ten "is this real?", and ends with a measurement in numbers only. A message with a line that begins with a tag is left out and counted, because a program may have put it there. Only four kinds of blocks that Claude Code is known to add (such as `<system-reminder>...</system-reminder>`) are taken off, and the rest is sent; if you type such a block yourself, on lines of its own at the start or end, it is taken off too. **It places no rule.** All sends together cost at most 1.00 dollar. `adapt sends` shows what was sent; that log is kept 30 days in `.adapt/sends.jsonl`, the offers in `.adapt/offers.txt`, and any `adapt forget` removes both.

## Switch it off, and forget

- `adapt off` ends all sources for this project, `adapt off hooks` only one. What was recorded stays; names of files that a source remembered go at once.
- `adapt forget EVENT` removes one event. It does not come back when the session files are read again.
- `adapt forget project` removes all records of this project and switches its sources off. `adapt forget everything` removes all that `adapt` has, and looks into the folder afterwards. What `adapt check-skills` noted goes too: for a project what it noted there, and what names no project; with `everything` all of it.
- These three and `adapt status` also work if a source is broken or our settings can not be read. **For a project that was renamed or deleted, give the old path:** `adapt off --project OLD`, `adapt forget project --project OLD`.
- What you forgot is not sent by `adapt read` either, although Claude Code's files still hold it. After `forget everything` two notes without words stay for that: when you did it, and what sends have cost.
- These remove only the files of `adapt`. What Claude Code itself keeps stays as it is, and backups may hold older copies.
- **`hfy` and `hfy-limit` are other commands with files of their own, which `adapt` does not touch.** `hfy` keeps `.hfy` in the project, and in your home folder `.local/state/hfy` (among other things the questions you asked `hfy find`) and `.config/hfy`; `hfy-limit` keeps `.local/state/hfy-limit` and `.config/hfy-limit`. Switch both off first (`hfy scout off`, `hfy-limit off`), then delete these folders by hand.

## Where it lies

In `.adapt/collect` in your home folder, or in `collect` below the folder named by `ADAPT_HOME`. Only your user can read it (an administrator of the computer always can). While `hooks` or `git` is on, there is also a folder `skills/harnessify-adapt` in Claude Code's own folder. No settings file of Claude Code is touched.

Each event is deleted after 90 days, your answers about yourself after a year. That happens the next time you use `adapt count`, or start a session while `hooks` or `git` is on; if our settings were lost, at any `adapt` command. **The file of your answers that you can edit** is emptied only at the next `adapt count` or `adapt ask` while `about` is on, a year after its last change; after `adapt off about` it stays until you forget the project.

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

Before anything is stored, what looks like one of these is replaced with a label such as `[[KEY_1]]`: keys and tokens; passwords, PINs and codes beside a telling word (in about 25 languages), in a tag such as `<password>...</password>`, in a table cell or behind an arrow next to such a word; logins and tokens in web addresses; passwords on the command lines of common tools (`curl`, `mysql`, `zip`, `7z`, `sqlcmd`, `redis-cli`, `ldapsearch`, `mosquitto`, `smbclient`, `net use`, `http`, `openssl`, `sshpass`, `docker login`, `echo ... | sudo -S`); e-mail addresses in any alphabet, phone and network addresses; card, account, tax and identity numbers; birth dates and coordinates; paths in home folders (`/home/...`, `~/...`, `$HOME/...`, `C:\Users\...`), network folders and Windows drives; and the words on your own list. The list is the file `never-store.txt` in the folder above, one entry in a line; it works for what is recorded after that. It may be UTF-8 or UTF-16. Write one name per line. A bullet or number in front, quotes around it and a comma or semicolon behind are understood; of several names in one line, the line and each part between commas are hidden. `on`, `status` and `read` say how many words are on it and, only in a terminal of your own, show the first five as they were understood. If it is there and can not be used (an old "ANSI" file with accents, a folder in its place, the name `never-store.txt.txt`), `on` and `read` stop with the reason, and a source that is on already stores nothing. A name on it is found in any case, with or without accents, and **anywhere in a word**: `acme` also hides `AcmeCorp2024`, and `mark` also hides `markdown`. Only a name of up to three letters needs a word of its own, or `Ed` would hide every `edit`. For a name of several words it does not matter what joins them (`jane doe`, `jane.doe`, `JaneDoe`). What is in doubt is hidden; no prompt is dropped for it. What you answer to `adapt ask` goes through it as well, before it is written anywhere.

**After "password is", more than the password can go.** Which word is the password can not be known. A word that looks like one (letters with digits, or a sign) is taken. A plain word takes the rest of its sentence with it, so that the real one does not stay beside a label. If more than half of a prompt goes, none of its words are kept.

**A label takes its whole word.** Where part of a word is found, all of it goes, up to the next blank or full-width punctuation. Chinese, Japanese and Thai put no blanks between words, so there the letters of these writings at the two ends of such a "word" stay: they are the sentence around it. So `PGPASSWORD=...` or a web address with a login becomes one label, name and host included, and so does what hangs on a value without a blank, as in `password=...,timeout=30`. Only one or two signs at either end can stay, such as `),`.

**It knows shapes, not meaning, and it is not a guarantee.** Made-up secrets that came through word for word:

| Set | Before the last repair | Now |
|---|---:|---:|
| 80 written by a helper who had not seen the filter; nothing was changed for its secrets | 15 | 7 |
| 150 of the first reviewer (25 of kinds named below) | 27 | 26 |
| 100 of the first repair (8 of kinds named below) | 10 | 10 |
| 50 of the second reviewer | 22 | 4 |

The last three sets were known while the filter was changed, so only the first row says something about your text.

**These still come through. Decide whether you can live with that:**

- **Health, pay, religion, politics, plans of your firm:** "I have ...", "my salary is ...", "we fired ...", "the merger with ...". Nothing looks for them.
- **Names** of people, customers, firms and products that are not on your list; `@handles`; streets and house numbers; host names.
- **A password without a telling word near it,** or with the word in a language we do not know. Also without "is", ":", "=" or "to" before it (`password actually Ab12cd34`), after "is," with a comma, or a few words before an arrow.
- **A password that is a plain word**, after "not" and the like, or after a small word such as "now", "still" or "actually" when the sentence goes on for two words or more. In a table cell or behind an arrow, only a password with digits or signs is seen.
- **Command lines and configuration that are not in the list above,** such as `IDENTIFIED BY '...'` in SQL or `key="SmtpPassword" value="..."`.
- `the pass for the zip is ...`, and a password before its telling word, as in `enter ... when it asks for the passphrase`.
- A code in groups of digits after a plain "code", as in `the code is actually 49 3217`.
- Short phone numbers without an area code; a key cut into pieces; folders such as `/srv/customer/` or `/Volumes/...`; anything written in an unusual way.

**It also takes harmless things away.** Of harmless prompts, 2 of 155 ordinary ones were changed, 20 of 147 written by the helper, and 14 of 81 that aim at the newest rules (before the last repair: 2, 20 and 17). Sentences such as "the password rules are listed in the wiki" or "the token count is higher than expected" lose their end, and some lose all their words (of the 147: 2, before none; of the 81: 5, before 1).

**So look yourself:** `adapt show --last 200`. What is wrong there you can `forget`.

**What you paste or let a script type can look typed.** Claude Code marks only longer pastes. Up to three lines, or one line of about 800 characters, are recorded as your words. So is a prompt given on the command line when Claude Code is started (`claude "..."`), also by a script.
