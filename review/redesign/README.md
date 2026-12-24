# Scripts for the redesign plan

Plan: `docs/REDESIGN_PLAN.md`. No script here calls a model or the network. They use the existing index and the **practice** questions only (`evals/v1/practice.json` on branch `labels/v1`). The sealed file was not opened.

| script | what it does |
|---|---|
| `numbers.mjs` | sizes of candidate repository maps; ceilings for "the right names" on the practice questions; how many right names a reader could see in the first pack or in a map; spread of per-question gains for the sample-size estimate; how much of the answer is in the first N ranked hits; whether missed ranges are one call away from the first pack |

Run (checkouts at the commits pinned in `evals/v1/README.md`):

```
git show origin/labels/v1:evals/v1/practice.json > /tmp/practice.json
node --no-warnings review/redesign/numbers.mjs $PWD/src /tmp/practice.json /tmp/db \
  express=<dir> mizan=<dir> caddy=<dir> django=<dir>
```

Output of the run used in the plan: `raw/numbers.txt` (code at `c1e1351`, about 6 seconds).

Read the numbers with care: the practice questions were used to tune the search, there are 16 of them, and every "K" row uses the answer key. They are upper bounds, not forecasts.
