# Why `hfy find` misses places

**The word search and the files it points to leave the second model call with little: without new names, the list it may pick from holds only 38 of the 90 required places.** With a strong choice of the names it was offered, it holds 67. The other 23 need a name it was not offered, or cannot be brought in by the names tried.

**A gap first.** The scout's recorded answers from the test are not in the repository (`test/find-new` holds only the report and its rules), and no paid call was allowed. So **which** places each of the three runs missed, and how often, is not known here. This study replays what plain code decides, for all 103 required places (90 in 30 plain-word questions, 13 in 6 direct ones), at `9035a99` (same `src/` as the tested `b0c4662`).

**Agreement with `FIND_NEW_TEST.md`:** exact for all that needs no model: without a scout 5 of 90 ranges and 11 of 13 direct ones are found, the right file for 18 of 30 questions; 5 direct questions never reach the scout. The test lost 81 of 270 place-runs before the pick, so its lists held 63 of 90 on average: between 38 and 67, as expected.

## How a plain-word question is answered

1. Files git does not ignore, of known types, up to 400 kB, are cut into **pieces** (a function or method; long ones in parts of 15 to 45 lines).
2. **Word search:** the question's words (stop words dropped, stemmed, camelCase and snake_case split) are matched against piece text, symbol name and path (BM25). The best 80 are read, functions they call are added, tests count 0.35, non-code 0.3. The best **60 are the hits**. Words in 3,000 pieces or more do not fetch anything.
3. **Call A:** the scout (Haiku) gets the question and the names defined in the files of the **first 40 hits**, as `path: name, name`; **10,000 characters** in all, an equal share per file. It returns up to **8 names** (it may add unlisted ones).
4. The names are searched (definitions and mentions). The **list** alternates these hits with the word hits: at most **40 pieces and 56,000 characters**.
5. **Call B:** the scout picks up to 8 ranges inside those pieces; they are printed within 2,500 tokens.

## Where the places are lost (30 plain questions, 90 places)

| place is in the list | all | fd (Rust) | sqlite-utils (Py) | jsoup (Java) | miniflux (Go) | lobsters (Ruby) | actual (TS) |
|---|---:|---:|---:|---:|---:|---:|---:|
| places | 90 | 16 | 12 | 16 | 17 | 16 | 13 |
| with no new names | 38 | 10 | 8 | 7 | 7 | 5 | 1 |
| needs an offered name | 43 | 6 | 3 | 9 | 10 | 10 | 5 |
| needs a name not offered | 7 | 0 | 1 | 0 | 0 | 0 | 6 |
| no tested name brings it | 2 | 0 | 0 | 0 | 0 | 1 | 1 |
| *informed choice of names* | *67* | *14* | *10* | *13* | *15* | *13* | *2* |
| *test: found in the end, per run* | *55* | *10* | *10* | *12* | *12* | *9* | *1* |

"Informed choice": up to 8 offered names that belong to the required places (I used the keys). "Needs an offered name": at least one single offered name brings it in. Neither is a ceiling: other sets may do better. One of the 38 drops out again under the informed choice, because name hits take half of the list.

Facts about the **52 places not in the list without new names**:

- 48 are not among the 60 word hits; 22 share no word with the question; 12 are not candidates at all.
- 35 lie in a file of which another part *is* in the list.
- 23 have none of their own names offered: for 16 their file was not among the name files, for 6 it was but its share of the 10,000 characters ran out, 1 has no name.
- No required file is left out by type or size. No place exceeds the 120-line pick limit; 7 of 90 are longer than one 45-line part (longest 85).

## Would following links help?

Start: the 40 pieces listed without names. "Reached": one of the 52 is one link away. "Pieces added": how much else comes with that link, per question (mean project: 6,000 pieces).

| link | reached of 52 | pieces added |
|---|---:|---:|
| same class (Go: receiver) | 21 | 137 |
| call, either direction (name used by at most 5 definitions) | 17 | 297 |
| same file | 35 | 502 |
| one test mentions both | 12 | 223 |
| same identifier, one that stands in at most 10 pieces | 32 | 564 |
| import, either direction | 44 | 2,028 |
| one commit changed both files (commits of 2 to 30 files) | 41 | 2,309 |
| **any of these but commit, one step** | **48** | **2,470** |
| **any of these but commit, two steps** | **52** | **5,577** |

Only import (5) and commit (1) reach places no other link reaches. In actual (20,594 pieces), one step reaches 9 of 12 at 4,197 added pieces, two steps 12 of 12 at 18,736. Limits of this check: calls are seen only as `name(`, so most Ruby calls are missed; imports are resolved by simple per-language rules; history is at most 600 commits deep.

## Would a plain word search find them?

For the 52, I (an AI) wrote words from each question and measured the rank of the place among all pieces for that one word (all parts of a compound name must occur). **Within the first 10: a word the question itself suggests, 33; only a second guess, 12; neither, 7.** I had already seen the keys, so read this as an upper bound.

- Yes: "keep" (rank 1, `determineKeepDrop`), "backup" (4), "fuzzy" (1), "batch_size" (4), "quorum" (8), "reset" (10).
- Perhaps: "receive" (10), "temporary" (1, HTTP 307), "good_riddance" (5, the check run when an account is closed).
- No: the body-size limit where the stream is wrapped ("maxBodySize" 16), the config default for unread days ("days" 12), `batchUpdateTransactions` (12).

## The largest project (actual: 4,964 files, 3,268 indexed)

Five plain questions, 13 places. Each has 60 hits in 30 to 45 files, 1,885 to 6,094 candidates, 38 to 40 listed pieces (about 10,000 tokens), 200 to 381 names from 20 to 32 files.

| question (places) | in list: no names | informed | what stops it |
|---|---:|---:|---|
| n01 which of two joined entries stays (1) | 0 | 0 | shares no word; file ranks 419 of 764 |
| n02 which old backups are dropped (1) | 0 | 0 | ranks 666 of 2,138; file 38th |
| n03 recognising typed-in bank entries (3) | 0 | 0 | file is 15th, **its names are cut by the 10,000 characters** |
| n04 deleting one side of a transfer (3) | 0 | 0 | files rank 109 and 124 of 1,114; names never offered |
| n05 rent entered by itself (5) | 1 | 2 | main file ranks 155 of 1,346; only the file with `getStatus` is in the hits |

One limit changed at a time in a copy of the code (places of 13 in the list: no names / informed):

| change | result |
|---|---|
| as today | 1 / 2 |
| candidates 80→800; hits 60→600; list 40→400 pieces; 56k→560k characters; both list limits ×10; common-word limit 3,000→100,000; question words 24→64; called functions 16→160; test or import-block weight →1 (each alone) | 1 / 2 each |
| names room 10,000→100,000 characters | 1 / **5** (all of n03) |
| name files: first 40→400 hits, same room | 1 / 1 (shares shrink) |
| room 1,000,000 characters and name files from 400 hits | 1 / 6 |
| every piece with any question word listed (1,885 to 6,094 pieces) | 9 / 10 |
| all of candidates ×10, hits ×10, list ×10, room ×10, files ×10 | 4 / 10 |

So it breaks in two places: the word hits do not lead to the right files (n01, n02, n04, most of n05), and where they do, the name list is cut (n03). n01's place stays out under every change.

## How large the list is, and what a longer one gives

Today, mean per plain question: 39 pieces, 9,500 tokens of code. Call A is 1,600 tokens (271 names from 19 files); call B is 11,400 tokens (instructions, question, numbered lines). Haiku 5.5: $0.10 per million input tokens, $0.50 for a prompt over 100,000.

| list | places in it: no names / informed (of 90) | actual (of 13) | input tokens, both calls | input price |
|---|---|---|---:|---:|
| today | 38 / 67 | 1 / 2 | 13,000 | 0.13 cent |
| only pieces and characters ×2, ×4, ×8 | 42 / 72, then 42 / 73 | 1 / 2 | | |
| hits, candidates and list all ×2 | 44 / 72 | 1 / 2 | 24,900 | 0.25 cent |
| ×4 | 49 / 74 | 2 / 3 | 46,600 | 0.47 cent |
| ×8 | 56 / 78 | 3 / 4 | 87,700 | 2.2 cent (9 of 30 prompts over 100,000) |

A longer list alone stops at the 60 hits. Prices are computed from prompt size; the test measured 0.45 cent per question today through Claude Code, which adds tokens of its own. Whether the scout picks as well from a longer list is not measured.

## Arguable places (keys unchanged)

A careful programmer could answer without these six: sq-n03 #2 (only creates the type tracker), js-n04 #2 (passes the limit to the stream), ac-n04 #1 (dispatcher calling `onDelete`), ac-n04 #3 (three-line `onDelete` calling `removeTransfer`), fd-n05 #4 (exit code to number), lb-n05 #4 (second copy of the "held" check). None is plainly wrong.

## Six examples

"Today" means the answer without a scout.

**Easy: mf-n02**, "How are the minutes needed to read an article guessed from its text, and is that different for Chinese or Japanese?" Needed: `readingtime.go:16-58`. Hits: that file is first. Names offered include `EstimateReadingTime`, `countWords`, `isCJK`. In the list without names. Today nevertheless shows 0 of 1.

**Easy: js-n03**, "…links get marked so that search engines do not follow them. Where does that mark come from, and which links are spared?" Needed: `Safelist.java:134-152`, `Cleaner.java:213-232`. Hits 17 and 31; both listed. Names `basic`, `createSafeElement` offered. Today 0 of 2.

**Middle: mf-n05**, "…my reader no longer checks it by itself. After how many failures does it stop, how is a failure counted, and how can the person running the server clear the counts?" Needed: 7 places in 7 files. First hits: `daemon.go`, a test server helper, `feed.go`. Only `ResetFeedErrors` (hit 33) is listed without names. The other six are each brought in by some offered name (`WithErrorLimit`, `WithTranslatedErrorMessage`, …). The config default shares no word; its file is 117th of 518 and only one offered name (`WithLimitPerHost`) reaches it.

**Middle: lb-n04**, "Other members can propose a better headline for my post. Who is allowed to do so, and how many must agree…?" Needed: 5 places. The code says "suggest" and "title", not "propose" or "headline". First hits: a view helper, `routes.rb`, a mail model. None of the 5 is listed without names, though both files are in the hits (7th and 10th). `can_offer_suggestions` is offered and brings in several; two other method names were cut from `story.rb`'s share. Informed choice: all 5.

**Hopeless: ac-n01**, "I join two entries that turn out to be the same purchase. How is it decided which of the two stays?" Needed: `merge.ts:197-222`, function `determineKeepDrop`. First hits: a calculator input component, a documentation page, a cache file. The place shares no word ("join" is "merge", "entry" is "transaction", "stays" is "keep"). Its name is not offered. No limit change brings it in. The single word "keep" ranks it first.

**Hopeless: ac-n04**, "I delete my side of a payment between two of my own accounts. What happens to the entry in the other account…?" Needed: `transfer.ts:95-118` and `148-152`, `transactions/index.ts:158-169`. The code says "transfer" and "transaction", the question neither. First hits: budget templates, a report list, an import dialog. The two files rank 109th and 124th of 1,114; `removeTransfer`, `onDelete` are not offered. Listing every piece with a question word does bring all three in.

Raw table (one row per place, with its fact, links, words and ranks; per-question lists and limit trials): `find-misses.json`. Script: `find-misses.ts` (no model calls).
