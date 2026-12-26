# Fourth review of phase 0, "Mirror" (`feat/adapt-mirror` at `4fc0ac7`)

The third review's blocker is gone. One state still gives "0 events" while events are recorded. All cases used made-up homes and data. No AI tool was run.

## Blocker

1. **CONFIRMED. "0 events" for a folder whose events are still on disk.** `adapt on about`, `adapt ask` (3 events), remove `collect/config.json`, `adapt on about` again. Then `show` says "Recorded for …: 0 events", `status` says "0 events, 0 KB" and `count` says nothing is recorded yet for the folder. The 3 events are still in a second record folder that no line names. `on` gave the folder a new id, and `status`, `show` and `count` read only that one.
   - Also CONFIRMED: an event past its date in the old folder stayed after `on`, `count` and `show`. The promised deletion date does not hold for it.
   - **How narrow:** something other than a finished `adapt` command must remove the settings file (by hand, or I suppose a `forget everything` stopped halfway; not tried). Before `on`, `show` does name the records. `forget project` removes both folders. `c13239e` does the same, so the repair did not add it.
   - I count it because this review asks about any state, the sentence is false, and after `on` nothing tells the person. The repair's test has the state "records and no settings", but never runs `on` there first.
   - A trial repair (`switchOn` finds the old id through `project.txt`) made the events show again, but stored the 3 answers twice (6), because the lost settings held the key. So naming the second folder may be the simpler repair.

## Fix later (all CONFIRMED)

- `show git` or `show hooks`, with only `about` events, says "Recorded for …: 0 events" and does not name the source asked for.
- A damaged `labels.json`: `count --compare` says "Nothing is labelled yet".
- `ledger.jsonl` as a link that leads nowhere: `undo` says "No change … is on record on this computer". `show` and `status` rightly say the list can not be read.
- A record folder with no search right (mode 600): `forget sig_…` says "no such event in any record on this computer". The event is still there.

## The four "Fix later" points of the third review: all repaired

- Folder that can not be looked at, or link loop: `forget project` elsewhere removes its own records and names the other folder. `forget everything` also finishes.
- Rename, then an empty folder at the old path, no settings before: `undo` refuses, the change stays on record.
- `under(a, b)` taken out: now a test fails.
- Pipe as `.git/worktrees/x/gitdir`: `forget project`, `show`, `status` answer.

## What I checked

- The code changed since `c13239e`, and made-up states beyond the four above.
- `npm test`: `tests 456`, `suites 7`, `pass 452`, `fail 0`, `cancelled 0`, `skipped 4`, `todo 0`.
- `tsc -p src/adapt/layer` and `collect` (TypeScript 7.1.2, throwaway folder): exit 0.
- **Damage 1**, `under(a, b)` out of `related()`, all layer tests: `tests 78`, `pass 77`, `fail 1`.
- **Damage 2**, folders that are gone no longer listed: `tests 78`, `pass 76`, `fail 2`.
- **Online, public API, `4fc0ac7`:** 18 check runs, all completed with success.

## Not checked

A real Claude Code, model or account; Windows and macOS myself; a real power cut; two `adapt` commands at once; the merge with the reader branch; code not changed since `c13239e`, beyond what the cases above ran.

MERGE VERDICT: NO
