### queries-heldout.json, code only: 27 questions, 36 required ranges, 100 hits per engine

| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hfy | 36.1 | 36.1 | 36.1 | 36.1 | 9.4 | 66.7 | 70.4 | 77.8 | 2109 (1754) | 10/27 |
| grep | 11.1 | 13.9 | 13.9 | 13.9 | 0.8 | 44.4 | 66.7 | 70.4 | 6879 (6962) | - |
| lexical | 22.2 | 30.6 | 33.3 | 38.9 | 2.2 | 40.7 | 44.4 | 63.0 | 6617 (6669) | - |

### queries-heldout.json, all questions with an answer: 30 questions, 39 required ranges, 100 hits per engine

| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hfy | 35.9 | 38.5 | 38.5 | 38.5 | 10.3 | 66.7 | 70.0 | 80.0 | 2339 (1825) | 12/30 |
| grep | 10.3 | 12.8 | 15.4 | 15.4 | 0.9 | 43.3 | 63.3 | 73.3 | 6881 (6955) | - |
| lexical | 23.1 | 35.9 | 38.5 | 43.6 | 2.8 | 36.7 | 46.7 | 66.7 | 6679 (6682) | - |

