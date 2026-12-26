# `hfy find` and `hfy get`

**Built and tested with made-up scouts. Not measured with a real model: S-8 (and with it S-5, S-7) was not run.** The sign-in works, but the practice questions exist only on the branch `labels/v1`, which this job must never open. So nothing here shows yet that the scout finds the right place. The run is one command, see below.

## Switch it on

```
hfy scout on       # per project; says what is sent, where, and the daily limit
hfy scout status   # where code goes, today's cost
hfy scout off
```

Without it, `hfy find` answers from the index alone and sends nothing. Another provider or a local model: `docs/FIND.md`.

## Example

Real output on this repository; the scout was a **stand-in program** that takes the first two pieces.

```
$ hfy find "how are secrets taken out of what is written to disk"
find Q799d5b186333 path=5 ranges=2 shown=2 scout=used

src/scout/hook.ts:20-21 E5bc7ba7a
20| /** What the leading model wrote between a pair of backticks ... (shortened here)

src/scout/redact.ts:18-27 E6cbd427f
18| /** Line by line, for a stream: a private key block spans lines. */
19| export function redactor(inKey = false): (line: string) => string {
...
searched: 484 files. more lines: hfy get <key> --around 40
checked: these lines are current. not checked: that nothing else decides the answer.
```

Asked again: `path=1 ... scout=none`, 0.3 s, no model.

## Enforced by code

- The five rules in order; at most two calls and one repeat; 20 s a call, 45 s for the scout in all.
- The scout gets a finished text and no tools (Claude Code is started with an empty tool list, in an empty folder). It can only point at numbered pieces. Its text is never printed or kept, except names that occur in the code (kept, not printed).
- Every printed line is read from the disk at that moment. A changed range is left out.
- A kept answer is used only while the code it was chosen from is unchanged.
- Nothing is sent before `scout on`, to a place not agreed to, from a moved or copied folder, or above the daily limit. The price of a call is set aside before it is made.
- Orders in files are marked, also for the scout. A file name with blanks stands in quotes.

**Only asked for:** that the strong model uses `find` first and does not read the lines again; that a program you name yourself as the scout has no tools.

**Not promised:** that all secrets are taken out. It is a list of forms: known key shapes, key blocks, quoted text behind words such as `password` or `token`.

## S-8, time and cost

| plain-word questions, 2,500 tokens | mark | `hfy find` | today's search |
|---|---:|---:|---:|
| required ranges found | 60% | not run | not run |
| precision | 60% | not run | not run |
| right file | 85% | not run | not run |

```
node --no-warnings bench/find.ts --questions practice.json --root express=DIR --root mizan=DIR --root caddy=DIR --root django=DIR --max-usd 3 --detail
```

It prints this table for both, with time and cost. It was tried only with the stand-in, on two questions of my own. No time or cost with a real model is known; about 0.7 cent is set aside for a question. One real call was made: a sign-in check without project code, $0.0006.

## Tests

- Full suite on Linux: `# tests 889`, `# pass 853`, `# fail 0`, `# cancelled 0`, `# skipped 36`.
- Scout and find with Claude Code 2.1.358 and a local stand-in for the model: `# tests 106`, `# pass 105`, `# fail 0`, `# skipped 1`. One of them starts the default command itself: right model, no tools.
- `tsc -p src/scout`: no errors. Online jobs of the last code commit `a05264e`: all 16 green.
- `feat/scout` with its second repair, and `main`, are merged in. Both have moved on since (a third repair of the scout is under way); those later commits are not in here.

| Requirement | |
|---|---|
| S-1 to S-4, S-6, S-9; L-1 to L-5, L-7 to L-9; X-4, X-7 to X-10, X-12 | tested, mostly with fewer rounds than the spec names |
| S-5 | only the fallback on a time-out |
| S-7, S-8 | not run |
| L-6 | there is no `gc`; each write keeps at most 5,000 findings and 30,000 ranges |
| X-6 | no event file is written; the layer is checked for code and secrets |
| X-11 | nothing starts before `scout on`; `find` then answers without a scout instead of ending with code 3 |
| S-10, X-1 to X-3, X-5 | not built |

An independent review found 11 faults, all repaired. The worst: another project at the same path inherited the yes; code edited during a call was taken as seen; ten ways of writing a password got through; one hostile line cost a minute.

## Decisions

- **No second key (K2 of the spec).** In a small project many questions lead to the same pieces, so one question could get the answer to another. A reworded question costs two calls.
- **The present key stays:** it is stricter than the spec's (no stemming, "not" counts).
- **The scout is not asked for a reason (`why`)**: what is not there can not leak.
- Without the scout, `find` prints what `hfy pack` would, within its budget; it does not fill the budget.
- A range longer than the budget shows its beginning. Picks side by side stay two.
- An anchor may be any name in any language, not only the spec's letters.
- The start text names `find` instead of `pack`: about 415 tokens per request in all, before 370.
- The counters of 5.6 (followed, bypassed) need a hook on every read and were not in the job.

## Not tried

A real model in the seat. The two HTTP kinds against a real provider. An interactive session. Whether a strong model uses `find`, or saves anything. On Windows, a program that the scout's program leaves behind after a normal end is not stopped.
