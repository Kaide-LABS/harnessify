## Overall (40 queries, k=5)

| config | n | recall@5 (file) | recall@5 (strict) | MRR (file) | MRR (strict) | top-1 | wrong top | CONFIDENT-WRONG | abstain | recall when answered | tokens/query | median ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cbm-guarded | 40 | 55.0% | 45.0% | 0.410 | 0.338 | 32.5% | 67.5% | **15.0%** | 62.5% | 86.7% | 618 | 1809 |

### exact-name

| config | n | recall@5 (file) | recall@5 (strict) | MRR (file) | MRR (strict) | top-1 | wrong top | CONFIDENT-WRONG | abstain | recall when answered | tokens/query | median ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cbm-guarded | 8 | 100.0% | 100.0% | 1.000 | 1.000 | 100.0% | 0.0% | **0.0%** | 0.0% | 100.0% | 647 | 1683 |

### paraphrase

| config | n | recall@5 (file) | recall@5 (strict) | MRR (file) | MRR (strict) | top-1 | wrong top | CONFIDENT-WRONG | abstain | recall when answered | tokens/query | median ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cbm-guarded | 8 | 37.5% | 25.0% | 0.146 | 0.083 | 0.0% | 100.0% | **25.0%** | 75.0% | 100.0% | 583 | 1544 |

### concept

| config | n | recall@5 (file) | recall@5 (strict) | MRR (file) | MRR (strict) | top-1 | wrong top | CONFIDENT-WRONG | abstain | recall when answered | tokens/query | median ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cbm-guarded | 6 | 16.7% | 16.7% | 0.056 | 0.056 | 0.0% | 100.0% | **16.7%** | 83.3% | 0.0% | 631 | 1718 |

### call-path

| config | n | recall@5 (file) | recall@5 (strict) | MRR (file) | MRR (strict) | top-1 | wrong top | CONFIDENT-WRONG | abstain | recall when answered | tokens/query | median ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cbm-guarded | 7 | 57.1% | 42.9% | 0.386 | 0.286 | 28.6% | 71.4% | **42.9%** | 42.9% | 75.0% | 620 | 1790 |

### cross-file

| config | n | recall@5 (file) | recall@5 (strict) | MRR (file) | MRR (strict) | top-1 | wrong top | CONFIDENT-WRONG | abstain | recall when answered | tokens/query | median ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cbm-guarded | 6 | 33.3% | 16.7% | 0.333 | 0.167 | 33.3% | 66.7% | **0.0%** | 100.0% | n/a | 632 | 1992 |

### spec-artifact

| config | n | recall@5 (file) | recall@5 (strict) | MRR (file) | MRR (strict) | top-1 | wrong top | CONFIDENT-WRONG | abstain | recall when answered | tokens/query | median ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cbm-guarded | 5 | 80.0% | 60.0% | 0.440 | 0.300 | 20.0% | 80.0% | **0.0%** | 100.0% | n/a | 590 | 2077 |

### repo: osa

| config | n | recall@5 (file) | recall@5 (strict) | MRR (file) | MRR (strict) | top-1 | wrong top | CONFIDENT-WRONG | abstain | recall when answered | tokens/query | median ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cbm-guarded | 14 | 71.4% | 64.3% | 0.595 | 0.488 | 50.0% | 50.0% | **14.3%** | 57.1% | 83.3% | 523 | 1841 |

### repo: hostel

| config | n | recall@5 (file) | recall@5 (strict) | MRR (file) | MRR (strict) | top-1 | wrong top | CONFIDENT-WRONG | abstain | recall when answered | tokens/query | median ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cbm-guarded | 13 | 46.2% | 38.5% | 0.333 | 0.295 | 23.1% | 76.9% | **23.1%** | 53.8% | 83.3% | 651 | 1169 |

### repo: hms

| config | n | recall@5 (file) | recall@5 (strict) | MRR (file) | MRR (strict) | top-1 | wrong top | CONFIDENT-WRONG | abstain | recall when answered | tokens/query | median ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| cbm-guarded | 13 | 46.2% | 30.8% | 0.287 | 0.218 | 23.1% | 76.9% | **7.7%** | 76.9% | 100.0% | 686 | 3265 |
