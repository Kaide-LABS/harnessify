skipped 13 questions with no --root: hostel-01, hostel-02, hostel-03, hostel-04, hostel-05, hostel-06, hostel-07, hostel-08, hostel-09, hostel-10, hostel-11, hostel-12, hostel-13

### queries.json, code only: 23 questions, 57 required ranges, 100 hits per engine

| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hfy | 28.1 | 35.1 | 35.1 | 35.1 | 11.8 | 73.9 | 87.0 | 91.3 | 2399 (2816) | 2/23 |
| grep | 3.5 | 5.3 | 5.3 | 7.0 | 1.1 | 47.8 | 52.2 | 87.0 | 6782 (6806) | - |
| lexical | 17.5 | 19.3 | 24.6 | 33.3 | 4.0 | 34.8 | 52.2 | 56.5 | 6587 (6559) | - |

### queries.json, all questions with an answer: 27 questions, 64 required ranges, 100 hits per engine

| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hfy | 28.1 | 35.9 | 35.9 | 35.9 | 11.0 | 70.4 | 85.2 | 92.6 | 3098 (3053) | 2/27 |
| grep | 6.3 | 7.8 | 7.8 | 9.4 | 1.3 | 55.6 | 59.3 | 88.9 | 6798 (6816) | - |
| lexical | 21.9 | 23.4 | 29.7 | 37.5 | 4.3 | 44.4 | 59.3 | 63.0 | 6587 (6573) | - |

not-found questions flagged NO STRONG MATCH: 24/24 (100.0%). Not flagged: none

real	0m25.593s
user	0m24.081s
sys	0m16.416s
