# Paid proof P2 on the used set 4: today, contents, doubled list

It answers one question: does Haiku open the right places from the table of contents, and does that bring more than a list twice as long? **Set 4 is used up: its result may choose between the two, never prove either.** The winner still has to beat today's search on new questions.

## Prepare (free)

From a checkout of this branch, with Node 22.18 or newer, bash, and a signed-in `claude`:

```bash
W=$HOME/p2-work; mkdir -p $W/repos $W/labels $W/raw
git fetch origin +refs/heads/labels/find-new-4:refs/remotes/origin/labels/find-new-4 +refs/heads/review/second-look:refs/remotes/origin/review/second-look
git show origin/labels/find-new-4:evals/find-new-4/questions.json > $W/labels/questions.json
for r in main-1 choose-1 new-1 new-2; do git show origin/review/second-look:docs/results/second-look-raw/$r.jsonl > $W/raw/$r.jsonl; done
node -e 'for (const [n, r] of Object.entries(JSON.parse(require("fs").readFileSync(process.argv[1])).repos)) console.log(n, "https://github.com/" + r.remote, r.commit)' $W/labels/questions.json |
while read n url c; do git init -q $W/repos/$n && git -C $W/repos/$n fetch -q --depth 1 $url $c && git -C $W/repos/$n checkout -q FETCH_HEAD; done
node --no-warnings bench/find-contents.mjs index $W    # some seconds
node --no-warnings bench/find-contents.mjs view $W     # half a minute: the free check
node --no-warnings bench/find-contents.mjs run $W      # a stand-in instead of Haiku: nothing is asked, nothing is paid
node --no-warnings bench/find-contents.mjs score $W $W/stand-in
```

The line of `view` that begins with `all:` and the figures in `docs/results/CONTENTS_BUILD.md` must agree. The scores of the stand-in mean nothing; they show that the way is whole. Keep the keys and the stored answers out of this repository's other branches.

## Run (PAID, at most $0.60)

```bash
node --no-warnings bench/find-contents.mjs run $W --pay
node --no-warnings bench/find-contents.mjs score $W
```

- **Three arms side by side:** for each question today's search, contents and the doubled list, one after the other, each time beginning with another arm. All three get the same first answer (names and guessed words), stored from an earlier paid test; so they differ only in what is on trial, and the first call costs nothing here. An ordinary question costs about 0.08 cent and 1.2 seconds more than the table says, in every arm.
- **The limit is in the runner** (`LIMIT`, $0.60). Before each call the most it can cost is set aside; a call that could pass the limit is not made. `paid/ledger.json` counts on over several starts: do not delete it. A call without a price counts with its highest price.
- **Expected:** 31 of the 40 questions need the model. Reckoned from the stored prices: about 2.1 cent for a question in all three arms, so **the money probably ends after 26 to 28 of the 31**. One question of each project is asked in turn, and only questions with all arms are compared. `ARMS=contents,double` before the command leaves today's arm out; then all 31 fit, for about $0.50, but today's search must be taken from the older test.
- **If it breaks off,** start the same command again: what has an answer is not asked again. Nothing is repeated because of its result.

## What it reports, for each arm

Places found; picks right (share of the printed text that belongs to the answer); places on the list and how many of them were found; cents and seconds for a question. For contents also: how many places only the contents show, **how many of those were opened**, how many were found, and how often there was a third call. Every answer stands in `paid/rows.jsonl`.

## What follows from it (from the build plan; fixed before the run)

- **Contents are chosen** if they find at least 2 points more places than the doubled list. Otherwise the doubled list goes on.
- **Contents are out** if Haiku opens under half of the places that only the contents show.
- **The doubled list is out** if under 70% of its listed places are found.
- Both out: stop, and spend nothing on new questions.
- Few places decide this: only about one in seven stands in the contents alone, some 13 in one round. Half of them opened can be 5 or 8 by chance.
