skipped 13 questions with no --root: hostel-01, hostel-02, hostel-03, hostel-04, hostel-05, hostel-06, hostel-07, hostel-08, hostel-09, hostel-10, hostel-11, hostel-12, hostel-13

### queries.json, code only: 23 questions, 57 required ranges, 100 hits per engine

| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hfy | 50.9 | 52.6 | 52.6 | 52.6 | 25.4 | 82.6 | 87.0 | 87.0 | 2031 (1584) | 6/23 |
| grep | 3.5 | 5.3 | 5.3 | 7.0 | 1.1 | 47.8 | 52.2 | 87.0 | 6782 (6806) | - |
| lexical | 17.5 | 19.3 | 24.6 | 33.3 | 4.0 | 34.8 | 52.2 | 56.5 | 6587 (6559) | - |

### queries.json, all questions with an answer: 27 questions, 64 required ranges, 100 hits per engine

| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hfy | 51.6 | 53.1 | 53.1 | 53.1 | 22.7 | 85.2 | 88.9 | 88.9 | 2121 (1753) | 6/27 |
| grep | 6.3 | 7.8 | 7.8 | 9.4 | 1.3 | 55.6 | 59.3 | 88.9 | 6798 (6816) | - |
| lexical | 21.9 | 23.4 | 29.7 | 37.5 | 4.3 | 44.4 | 59.3 | 63.0 | 6587 (6573) | - |

not-found questions flagged NO STRONG MATCH: 24/24 (100.0%). Not flagged: none
