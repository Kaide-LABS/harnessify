### practice.json, code only: 16 questions, 46 required ranges, 100 hits per engine

| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hfy | 54.3 | 60.9 | 60.9 | 60.9 | 23.4 | 87.5 | 93.8 | 100.0 | 1829 (1508) | 10/16 |
| grep | 6.5 | 6.5 | 6.5 | 6.5 | 0.7 | 62.5 | 62.5 | 68.8 | 6050 (5875) | - |
| lexical | 10.9 | 19.6 | 19.6 | 26.1 | 2.0 | 25.0 | 37.5 | 56.3 | 6090 (5925) | - |

not-found questions flagged NO STRONG MATCH: 4/4 (100.0%). Not flagged: none
