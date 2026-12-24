### dev set, code-only (spec-artifact queries removed) (23 queries; repos: osa, hms); cfg {"grep":false}

| engine | range recall 2k | 4k | 8k | 16k | file recall@5 | @10 | @20 | precision @8k |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| plain grep (KStack GrepEngine) | 3.5% | 5.3% | 5.3% | 5.3% | 47.8% | 52.2% | 87.0% | 1.4% |
| old KStack lexical index | 19.3% | 19.3% | 21.1% | 21.1% | 47.8% | 56.5% | 56.5% | 4.1% |
| **hfy index v2 + pack** | 28.1% | 35.1% | 35.1% | 35.1% | 87.0% | 91.3% | 91.3% | 11.9% |

Query-level range recall (at least one required range found), 2k/4k/8k/16k:
- grep: 8.7% | 13.0% | 13.0% | 13.0%
- old lexical: 34.8% | 34.8% | 34.8% | 34.8%
- hfy: 43.5% | 56.5% | 56.5% | 56.5%

File recall counted as the share of distinct required files found (not just any one), @5/@10/@20: grep 44.2%/50.0%/69.6%; lexical 36.2%/47.5%/48.6%; hfy 70.3%/80.1%/83.0%

Not-found flag: 24/24 negative queries flagged NO STRONG MATCH (100.0%); missed: none. False flags on the 23 positive queries: 2 (8.7%).
