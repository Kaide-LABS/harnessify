# Hidden set, official run (bench/score.ts, commit 61b9186, first and only run)
### hidden.json, code only: 24 questions, 96 required ranges, 100 hits per engine
| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hfy | 35.4 | 39.6 | 39.6 | 39.6 | 17.7 | 87.5 | 87.5 | 87.5 | 1944 (1846) | 18/24 |
| grep | 4.2 | 4.2 | 5.2 | 5.2 | 0.8 | 41.7 | 50.0 | 66.7 | 6055 (6019) | - |
| lexical | 6.3 | 14.6 | 18.8 | 20.8 | 3.2 | 20.8 | 33.3 | 50.0 | 5999 (5902) | - |
not-found questions flagged NO STRONG MATCH: 7/12 (58.3%). Not flagged: ex-h08, mz-h08, mz-h09, cd-h07, cd-h08

# Stage 1a code (d90146e), same scorer
### hidden.json, code only: 24 questions, 96 required ranges, 100 hits per engine
| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hfy | 17.7 | 22.9 | 24.0 | 25.0 | 9.1 | 58.3 | 66.7 | 75.0 | 2462 (2838) | 6/24 |
not-found questions flagged NO STRONG MATCH: 5/12 (41.7%). Not flagged: ex-h09, mz-h07, mz-h08, cd-h09, dj-h07, dj-h08, dj-h09
