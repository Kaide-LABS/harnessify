### dev set (27 queries; repos: osa, hms); cfg {}

| engine | range recall 2k | 4k | 8k | 16k | file recall@5 | @10 | @20 | precision @8k |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| plain grep (KStack GrepEngine) | 6.3% | 7.8% | 7.8% | 7.8% | 55.6% | 59.3% | 88.9% | 1.8% |
| old KStack lexical index | 23.4% | 23.4% | 26.6% | 26.6% | 55.6% | 63.0% | 63.0% | 4.7% |
| **hfy index v2 + pack** | 28.1% | 32.8% | 35.9% | 35.9% | 85.2% | 92.6% | 92.6% | 10.3% |

Query-level range recall (at least one required range found), 2k/4k/8k/16k:
- grep: 14.8% | 18.5% | 18.5% | 18.5%
- old lexical: 44.4% | 44.4% | 44.4% | 44.4%
- hfy: 44.4% | 48.1% | 51.9% | 51.9%

File recall counted as the share of distinct required files found (not just any one), @5/@10/@20: grep 52.5%/57.4%/74.1%; lexical 45.7%/55.2%/56.2%; hfy 71.6%/83.0%/84.3%

Not-found flag: 24/24 negative queries flagged NO STRONG MATCH (100.0%); missed: none. False flags on the 27 positive queries: 2 (7.4%).
