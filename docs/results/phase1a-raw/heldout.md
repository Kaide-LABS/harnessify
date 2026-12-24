### heldout set (30 queries; repos: osa-clean); cfg {}

| engine | range recall 2k | 4k | 8k | 16k | file recall@5 | @10 | @20 | precision @8k |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| plain grep (KStack GrepEngine) | 10.3% | 12.8% | 15.4% | 15.4% | 43.3% | 63.3% | 73.3% | 1.0% |
| old KStack lexical index | 25.6% | 33.3% | 33.3% | 33.3% | 40.0% | 66.7% | 66.7% | 3.7% |
| **hfy index v2 + pack** | 30.8% | 30.8% | 30.8% | 30.8% | 66.7% | 73.3% | 83.3% | 5.5% |

Query-level range recall (at least one required range found), 2k/4k/8k/16k:
- grep: 13.3% | 16.7% | 20.0% | 20.0%
- old lexical: 33.3% | 43.3% | 43.3% | 43.3%
- hfy: 36.7% | 36.7% | 36.7% | 36.7%

File recall counted as the share of distinct required files found (not just any one), @5/@10/@20: grep 40.0%/56.7%/66.7%; lexical 36.7%/61.7%/63.3%; hfy 63.3%/71.7%/80.0%

False 'no strong match' flags on the 30 held-out positive queries: 0 (0.0%).
