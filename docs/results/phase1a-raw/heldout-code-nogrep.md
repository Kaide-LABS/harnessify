### heldout set, code-only (spec-artifact queries removed) (27 queries; repos: osa-clean); cfg {"grep":false}

| engine | range recall 2k | 4k | 8k | 16k | file recall@5 | @10 | @20 | precision @8k |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| plain grep (KStack GrepEngine) | 11.1% | 13.9% | 13.9% | 13.9% | 44.4% | 66.7% | 70.4% | 0.9% |
| old KStack lexical index | 25.0% | 27.8% | 27.8% | 27.8% | 44.4% | 63.0% | 63.0% | 2.5% |
| **hfy index v2 + pack** | 30.6% | 30.6% | 30.6% | 30.6% | 63.0% | 70.4% | 85.2% | 5.7% |

Query-level range recall (at least one required range found), 2k/4k/8k/16k:
- grep: 14.8% | 18.5% | 18.5% | 18.5%
- old lexical: 33.3% | 37.0% | 37.0% | 37.0%
- hfy: 37.0% | 37.0% | 37.0% | 37.0%

File recall counted as the share of distinct required files found (not just any one), @5/@10/@20: grep 40.7%/59.3%/63.0%; lexical 40.7%/57.4%/59.3%; hfy 63.0%/70.4%/81.5%

False 'no strong match' flags on the 27 held-out positive queries: 0 (0.0%).
