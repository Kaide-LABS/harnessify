# Adapt, the collector: guide

New here, or on Windows? Begin with [START.md](START.md).

> **You had `adapt on hooks` or `adapt on git` before, and have just updated? Type `adapt status` once.** The update alone changes nothing in Claude Code: the earlier recorder there **goes on storing your words** until one of our commands runs. Any `adapt` command ends that (except `check-skills`, `pack`, and a `rebuild` that was refused). So does any `hfy` command, and `hfy` as search server or scout when Claude Code starts it. Then `adapt rebuild` takes the old words out, and `adapt on hooks` puts the new recorder in.

It records how you work with Claude Code, **on this computer only**, and counts how often you correct Claude. **It keeps labels from fixed lists, never your words.** It suggests nothing and changes nothing about how Claude Code behaves. Only `adapt read` sends what you typed or asks an AI model, and only after your own yes (below); `adapt check-skills` may look up names of packages on the internet, if you installed its second checker.

`adapt` below stands for `node --no-warnings src/adapt/main.ts` in the folder of this repository. If Harnessify is installed, `adapt ...` and `hfy adapt ...` are the same command. It works on the project you are in, or on the one named with `--project DIR`.

## Switch it on

Everything is off at first. You switch on one source at a time, for one project at a time. A project is the whole git repository you are in; if your home folder as a whole is in git, it is only the folder you are in. **Only what is typed in a folder of a project that is on is looked at.** If a session moves elsewhere, for example with `/cd`, nothing of that is kept, unless that project is on too. Another repository or a submodule inside the project is a project of its own. **What can not be tied to a project for certain is left out:** a folder that is gone or was moved, a link, and a git worktree. `adapt on` alone shows what each one collects.

| Command | What it does |
|---|---|
| `adapt on history` | Reads the sessions of this project that Claude Code still has on this computer (about 30 days), and counts them at once. While it is on, each `adapt count` also reads the sessions that came since. Those files are never changed. |
| `adapt on hooks` | Records from now on, in every session that you **start after this**. A session that is already open is recorded too if `hooks` or `git` was on for any project when it began. |
| `adapt on git` | Sees whether an edit by Claude was undone or mostly rewritten within 30 minutes. Needs `hooks` or `history`. |
| `adapt on about` | What you choose about yourself. Then `adapt ask` asks three questions, with answers to choose from. |

## Look at it

| Command | What it does |
|---|---|
| `adapt status` | What is on, how much is recorded, the last failure |
| `adapt show` | What was understood of the last messages, in plain words; `adapt show EVENT` gives all that is stored of one |
| `adapt count` | Corrections per 100 answers, as a range; with `--list` each one and the event behind it |
| `adapt count --settle` | Asks you about each answer that is unclear. For this it reads your message again from Claude Code's own file and shows it; if it is gone there, it says so. The count uses what you say |
| `adapt count --label` | Shows you up to 100 of your prompts to judge yourself, then compares. You can stop with `q` and go on later |
| `adapt count --aa` | Puts the sessions into two groups by lot. No difference should show |

**How to read the count.** The rules are plain and know little: they see a blunt "no, that is wrong". Polite corrections ("could you make it shorter?") and other languages are mostly missed or unclear. So the figure is given as **at least** so many, with the number of unclear answers and the number **you judged yourself** below it. If the rules could judge less than half of the answers, that comes first: then the figure says little until you have used `--settle`. A "no" that may as well agree ("no, that is fine") counts as unclear. "At least" is still not certain: the rules can take a friendly answer for a correction, and `--list` shows each one. A person who only becomes more polite looks like progress. A message that got no label counts as unclear. In a test with 80 made-up turns, 54 of 100 were corrections, and the rules alone said 19 (measured before labels). Settle the unclear ones before you compare anything, and do not compare two periods in which you judged very unequal parts: your answers usually find more corrections than the rules.

## Ask what you keep saying

`adapt read --once` needs nothing switched on, and takes nothing from the recorder. It reads the prompts that Claude Code kept of the last 30 days, in the projects you pick by number. It shows how many turns it would send, how many it leaves out, the estimate, the destination and the account; `p` shows the text. Only `yes` with the number that the question shows sends it (`yes 4821`), to Claude Haiku through your own Claude Code. Run it in a terminal of its own (on Windows: PowerShell or Windows Terminal), not inside Claude Code. It prints what you said more than once or for good, asks of the first ten "is this real?", and ends with a measurement in numbers only. A message with a line that begins with a tag is left out and counted, because a program may have put it there. Only four kinds of blocks that Claude Code is known to add (such as `<system-reminder>...</system-reminder>`) are taken off, and the rest is sent; if you type such a block yourself, on lines of its own at the start or end, it is taken off too. **It places no rule.** All sends together cost at most 1.00 dollar.

**Private messages stay here, as far as word lists can tell.** Before the first screen a whole message is left out if it touches health, a person's money, belief, politics, sex life, law, family, staff matters or plans of a firm; if the filter below finds a secret or a personal detail in it; if a word of it is not on our lists of plain words (so a name or a rare word is enough; common slang such as "pls" or "gimme" and up to two slips of the fingers are read as the word that was meant); if it does not say that it is about the work; or if it is not in English, German, French, Spanish, Italian, Portuguese or Dutch. All of these are one number on the screen, without the reason. **This is no guarantee.** Of 551 made-up private messages in our sets none comes through any more, but most of them were known when the rules were last changed; two of 85 newer ones did at first ("we lost our biggest client today, update the page"), so some of yours can. Harder are private things said in plain words alone ("we can only run for two more months"): of 95 such ones 16 came through, until a rule was made for sentences about oneself; of 80 written after it 1 did, and none does now. Of 142 wishes in loose, spoken English 23 were left out, and of 46 harmless messages in seven languages 18. So press `p` and look before you type yes.

**What `read` keeps:** `.adapt/sends.jsonl` has numbers only (when, which model, how many messages and characters), `lastread.json` and `measurement.txt` too. The text of a send is shown before your yes and is not kept; `adapt sends` lists the numbers. Of the offers nothing is kept, unless you call one real and then type `keep`: then `.adapt/offers.txt` holds those, in your words. Log and offers go after 30 days, or with any `adapt forget`.

## Switch it off, and forget

- `adapt off` ends all sources for this project, `adapt off hooks` only one. What was recorded stays; what a source remembered from one time to the next goes at once.
- **Records of an earlier version** (before labels) hold words. Every command says so while they are there, and nothing new is recorded for that project. `adapt rebuild` makes labels of what Claude Code still has and removes the words; it says first what will be lost, and asks. Run it in a terminal of your own. If it is stopped in the middle, give it again.
- `adapt forget EVENT` removes one event. It does not come back when the session files are read again.
- `adapt forget project` removes all records of this project and switches its sources off. `adapt forget everything` removes all that `adapt` has, and looks into the folder afterwards. What `adapt check-skills` noted goes too: for a project what it noted there, and what names no project; with `everything` all of it.
- These three and `adapt status` also work if a source is broken or our settings can not be read. **For a project that was renamed or deleted, give the old path:** `adapt off --project OLD`, `adapt forget project --project OLD`.
- What you forgot is not sent by `adapt read` either, although Claude Code's files still hold it. After `forget everything` two notes without words stay for that: when you did it, and what sends have cost.
- These remove only the files of `adapt`. What Claude Code itself keeps stays as it is, and backups may hold older copies.
- **`hfy` and `hfy-limit` are other commands with files of their own, which `adapt` does not touch.** `hfy` keeps `.hfy` in the project, and in your home folder `.local/state/hfy` (among other things the questions you asked `hfy find`) and `.config/hfy`; `hfy-limit` keeps `.local/state/hfy-limit` and `.config/hfy-limit`. Switch both off first (`hfy scout off`, `hfy-limit off`), then delete these folders by hand.

## Where it lies

In `.adapt/collect` in your home folder, or in `collect` below the folder named by `ADAPT_HOME`. Only your user can read it (an administrator of the computer always can). While `hooks` or `git` is on, there is also a folder `skills/harnessify-adapt` in Claude Code's own folder. No settings file of Claude Code is touched.

Each event is deleted after 90 days, your answers about yourself after a year. That happens the next time you use `adapt count`, or start a session while `hooks` or `git` is on; if our settings were lost, at any `adapt` command. What you chose with `adapt ask` is emptied only at the next `adapt count` or `adapt ask` while `about` is on, a year after its last change; after `adapt off about` it stays until you forget the project.

## What is stored

A message is read in memory, turned into labels, and forgotten. One place in the program writes the record, and it refuses every value that is not a number, a yes or no, a moment, a random number or a word from the lists in [form.ts](../../src/adapt/collect/form.ts). An example:

> no, that's wrong. fix the bug in the python script

is kept as: *corrected (begins with no), task fix, stage make, about python, short*, and when it was. Nothing else.

**Around each event:** `v` (version of the form), `id` (a number made with a random key of this computer), `kind`, `at` (when), `expires_at`, `by` (the source), `author` (you, Claude, the program, or a script), `session` and `turn` (fingerprints of Claude Code's random numbers, to tell which events belong together), `body`.

| Source | Kind | Body |
|---|---|---|
| `hooks`, `history` | `prompt.submitted` | `labelled`; `reaction` to the answer before (corrected, agreed, none, unclear) and `why` (the rule that said so); `task` (fix, build, change, explain, search, review, test, document, write, data, design, setup, git, release, plan); `stage` (plan, make, check, finish); `names` of about 100 public languages and tools; `size` (short, medium, long); `pasted`, `quoted`; `command` (one of Claude Code's own, such as `/compact`; yours is "other"); `while_working`; `repeated` (came three times or more, word for word) |
| | `action.replied` | nothing: only that Claude answered |
| | `action.turn` | `model` (opus, sonnet, haiku, fable or other), `effort`, `permission_mode`, tokens as `input`, `output`, `cache_read`, `cache_write` (rounded to two digits, without those of sub-agents), and `asked`: whether Claude's last words were a question |
| | `action.interrupted` | `reason` (stop or other) |
| | `action.tool` | `tool` (one of Claude Code's own, "connected server" or "other"), `ok`, `refused_by_person`, `skill` (yes or no) |
| `hooks` | `session.setup` | `instructions` (are there any?), `changed` (since the last look) |
| `git` | `outcome.edit_reverted`, `outcome.edit_rewritten` | `lines`, `surviving`, `minutes`, `back_to_commit`, `unsure` |
| `about` | `identity.role`, `identity.work`, `statement.wish` | `choice`: what you picked from a list. There is no place to type |

**No label at all** gets a message that seems private (by the same lists as above), that holds a word of your own list (below), that is in another language, too long to have been typed, or that the rules do not understand. All of these look the same in the record: `labelled` is no, and the rest is empty.

**Besides the events we keep:** the path of each project that you switched on, of git and of Claude Code's folder; which sources are on, and since when; a random key; how far each session file was read (its name is a random number); what you chose in `adapt ask` and with `--settle` or `--label` (yes, no, unclear); the numbers of forgotten events; the time and kind of the last failure; sizes and times of your instruction files. For 30 minutes after an edit by Claude: fingerprints of the edited lines and of the branch, and where the edit stands in Claude Code's own file. **The path of a project can itself say something**, such as the name of a customer; it is needed to know where you are.

## What is not stored

Your words, quotes from them, names of files, branches, people, your own skills, commands and connected servers, contents of files, results of tools, Claude's answers.

## What can still be guessed, and how good the labels are

- **When you work,** on what kind of task, with which public tools, how often you correct Claude: that is what the record is for. Somebody who has Claude Code's own files too can match the times and finds the words there.
- **"Not labelled" does not mean private.** It can mean it, though.
- **A private message can get a label** if it is said in plain words: of 46 made-up ones, 1 did. The label then says nothing of the subject, only for instance "agreed" or "task: write".
- **The labels miss a lot rather than guess.** Of 138 made-up messages with a task, written before the rules, 110 got the right one, none a wrong one and 28 none (in the third that was held back: 39 right, 7 none). Of 39 that ask in a roundabout way ("time to go live"), 1 was right, 2 wrong, 36 got none. The one who wrote the rules wrote the messages too, so real ones will do worse. Except for the names of tools, labels are made of English messages only.

## The filter and your own list of words

Two things use the filter: `adapt read` leaves out whole messages in which it finds something, and the recorder gives no label to a message with a word of your list. It knows shapes: keys and tokens; passwords, PINs and codes beside a telling word (in about 25 languages) or on the command lines of common tools; logins and tokens in web addresses; e-mail addresses, phone and network addresses; card, account, tax and identity numbers; birth dates and coordinates; paths in home folders, network folders and Windows drives.

The list is the file `never-store.txt` in the folder above, one entry in a line. It may be UTF-8 or UTF-16. A bullet or number in front, quotes around it and a comma or semicolon behind are understood; of several names in one line, the line and each part between commas count. `on`, `status` and `read` say how many words are on it and, only in a terminal of your own, show the first five as they were understood. If it is there and can not be used (an old "ANSI" file with accents, a folder in its place, the name `never-store.txt.txt`), `on` and `read` stop with the reason, and a source that is on already stores nothing. A name on it is found in any case, with or without accents, and **anywhere in a word**: `acme` also finds `AcmeCorp2024`. Only a name of up to three letters needs a word of its own.

**The filter is not a guarantee.** Of 80 made-up secrets that it had not seen, 7 were not found: a password without a telling word near it, or one that is a plain word; command lines that are not known; short phone numbers. Such messages are then held back only by the other rules for `read`.

**What you paste or let a script type can look typed.** Claude Code marks only longer pastes. Up to three lines, or one line of about 800 characters, are taken for your words. So is a prompt given on the command line when Claude Code is started (`claude "..."`), also by a script.
