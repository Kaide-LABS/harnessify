## dev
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
## practice
### practice.json, code only: 16 questions, 46 required ranges, 100 hits per engine
| engine | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hfy | 54.3 | 60.9 | 60.9 | 60.9 | 23.4 | 87.5 | 93.8 | 100.0 | 1829 (1508) | 10/16 |
not-found questions flagged NO STRONG MATCH: 4/4 (100.0%). Not flagged: none
## heldout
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
## hard
not-found questions flagged NO STRONG MATCH: 11/16 (68.8%). Not flagged: hard-hms-1, hard-hms-3, hard-hms-6, hard-osa-2, hard-osa-5
