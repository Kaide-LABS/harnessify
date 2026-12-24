### practice.json, code only: 16 questions, 46 required ranges, 100 hits per engine

| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hfy | 32.6 | 41.3 | 41.3 | 41.3 | 9.8 | 75.0 | 81.3 | 87.5 | 2157 (2889) | 6/16 |
| grep | 6.5 | 6.5 | 6.5 | 6.5 | 0.7 | 62.5 | 62.5 | 68.8 | 6050 (5875) | - |
| lexical | 10.9 | 19.6 | 19.6 | 26.1 | 2.0 | 25.0 | 37.5 | 56.3 | 6090 (5925) | - |

not-found questions flagged NO STRONG MATCH: 0/4 (0.0%). Not flagged: ex-p05, mz-p05, cd-p05, dj-p05

real	1m14.642s
user	1m2.309s
sys	0m33.552s
