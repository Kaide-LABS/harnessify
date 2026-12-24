# Second scorer (score.py), new code, keys as sealed
| | questions | ranges | recall @2k | @4k | @8k | @16k | precision @8k | file@10 | tokens @8k median (mean) | real questions flagged |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| hfy | 24 | 96 | 35.4 | 39.6 | 39.6 | 39.6 | 17.7 | 87.5 | 1944 (1846) | 18/24 |
| grep | 24 | 96 | 4.2 | 4.2 | 5.2 | 5.2 | 0.8 | 50.0 | 6054 (6019) | - |
| lexical | 24 | 96 | 6.2 | 14.6 | 18.8 | 20.8 | 3.2 | 33.3 | 5998 (5901) | - |
|  caddy | 6 | 21 | 52.4 | 52.4 | 52.4 | 52.4 | 26.9 | 100.0 | 2629 (1552) | 3/6 |
|  django | 6 | 32 | 25.0 | 31.2 | 31.2 | 31.2 | 13.0 | 50.0 | 2480 (1990) | 5/6 |
|  express | 6 | 18 | 33.3 | 38.9 | 38.9 | 38.9 | 9.6 | 100.0 | 1915 (1809) | 5/6 |
|  mizan | 6 | 25 | 36.0 | 40.0 | 40.0 | 40.0 | 22.6 | 100.0 | 1944 (2033) | 5/6 |
|  call-path | 5 | 24 | 29.2 | 41.7 | 41.7 | 41.7 | 27.9 | 100.0 | 1944 (2094) | 5/5 |
|  callers | 5 | 20 | 85.0 | 90.0 | 90.0 | 90.0 | 52.0 | 100.0 | 558 (909) | 1/5 |
|  config-default | 2 | 9 | 11.1 | 11.1 | 11.1 | 11.1 | 4.9 | 50.0 | 2480 (2449) | 2/2 |
|  cross-file | 5 | 25 | 12.0 | 12.0 | 12.0 | 12.0 | 5.4 | 80.0 | 2573 (2390) | 5/5 |
|  exact-name | 2 | 2 | 100.0 | 100.0 | 100.0 | 100.0 | 40.8 | 100.0 | 1365 (944) | 0/2 |
|  how-it-works | 5 | 16 | 25.0 | 25.0 | 25.0 | 25.0 | 8.6 | 80.0 | 1915 (2111) | 5/5 |
|  treated as behaviour | 20 | 83 | 25.3 | 30.1 | 30.1 | 30.1 | 14.6 | 85.0 | 1998 (2134) | 18/20 |
|  treated as callers | 3 | 12 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 276 (370) | 0/3 |
|  treated as name | 1 | 1 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 523 (523) | 0/1 |

95% bootstrap over questions: recall@8k 25.6 to 55.8; precision@8k 11.2 to 25.8; file@10 75.0 to 100.0
file@10 minus grep: 16.7 to 58.3
mean per question instead of pooled: recall@8k 47.6, precision@8k 29.7
not-found flagged 7/12; not flagged: ex-h08, mz-h08, mz-h09, cd-h07, cd-h08
  express 2/3  mizan 1/3  caddy 1/3  django 3/3
  tokens in packs of not-found questions, mean: 2594
ex-h01 behaviour 1/1 precision 18 tokens 1365 file@10 
ex-h02 behaviour 1/3 precision 10 tokens 1915 file@10 flagged
ex-h03 behaviour 2/4 precision 13 tokens 1639 file@10 flagged
ex-h04 behaviour 1/2 precision 9 tokens 1842 file@10 flagged
ex-h05 behaviour 1/4 precision 2 tokens 2104 file@10 flagged
ex-h06 behaviour 1/4 precision 10 tokens 1987 file@10 flagged
mz-h01 behaviour 1/3 precision 22 tokens 1679 file@10 flagged
mz-h02 behaviour 4/4 precision 58 tokens 1797 file@10 
mz-h03 behaviour 2/5 precision 29 tokens 1944 file@10 flagged
mz-h04 behaviour 2/6 precision 29 tokens 1788 file@10 flagged
mz-h05 behaviour 0/4 precision 0 tokens 2573 file@10 flagged
mz-h06 behaviour 1/3 precision 10 tokens 2418 file@10 flagged
cd-h01 name 1/1 precision 100 tokens 523 file@10 
cd-h02 behaviour 0/5 precision 0 tokens 2712 file@10 flagged
cd-h03 callers 3/3 precision 100 tokens 276 file@10 
cd-h04 callers 3/3 precision 100 tokens 276 file@10 
cd-h05 behaviour 3/5 precision 35 tokens 2898 file@10 flagged
cd-h06 behaviour 1/4 precision 15 tokens 2629 file@10 flagged
dj-h01 behaviour 0/3 precision 0 tokens 2542 - flagged
dj-h02 behaviour 2/2 precision 21 tokens 1704 file@10 flagged
dj-h03 callers 6/6 precision 100 tokens 558 file@10 
dj-h04 behaviour 2/6 precision 32 tokens 1998 file@10 flagged
dj-h05 behaviour 0/9 precision 0 tokens 2656 - flagged
dj-h06 behaviour 0/6 precision 0 tokens 2480 - flagged

# Second scorer, old code
| | questions | ranges | recall @2k | @4k | @8k | @16k | precision @8k | file@10 | tokens @8k median (mean) | real questions flagged |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| hfy | 24 | 96 | 17.7 | 22.9 | 24.0 | 25.0 | 9.1 | 75.0 | 2462 (2838) | 6/24 |
|  caddy | 6 | 21 | 28.6 | 42.9 | 47.6 | 47.6 | 16.0 | 83.3 | 3439 (3194) | 1/6 |
|  django | 6 | 32 | 6.2 | 6.2 | 6.2 | 6.2 | 4.2 | 33.3 | 1509 (1442) | 1/6 |
|  express | 6 | 18 | 5.6 | 5.6 | 5.6 | 5.6 | 2.5 | 83.3 | 1998 (1668) | 4/6 |
|  mizan | 6 | 25 | 32.0 | 40.0 | 40.0 | 44.0 | 8.4 | 100.0 | 5697 (5046) | 0/6 |
|  call-path | 5 | 24 | 16.7 | 20.8 | 20.8 | 25.0 | 6.2 | 100.0 | 3919 (4262) | 2/5 |
|  callers | 5 | 20 | 35.0 | 45.0 | 45.0 | 45.0 | 22.2 | 80.0 | 2014 (1904) | 0/5 |
|  config-default | 2 | 9 | 11.1 | 22.2 | 22.2 | 22.2 | 12.5 | 50.0 | 2910 (2209) | 0/2 |
|  cross-file | 5 | 25 | 4.0 | 8.0 | 8.0 | 8.0 | 3.4 | 60.0 | 2546 (2547) | 2/5 |
|  exact-name | 2 | 2 | 50.0 | 50.0 | 50.0 | 50.0 | 11.1 | 100.0 | 3439 (2843) | 0/2 |
|  how-it-works | 5 | 16 | 18.8 | 18.8 | 25.0 | 25.0 | 8.1 | 60.0 | 2560 (2887) | 2/5 |
|  treated as ? | 24 | 96 | 17.7 | 22.9 | 24.0 | 25.0 | 9.1 | 75.0 | 2462 (2838) | 6/24 |

95% bootstrap over questions: recall@8k 12.1 to 39.1; precision@8k 4.8 to 14.6; file@10 58.3 to 91.7
mean per question instead of pooled: recall@8k 31.1, precision@8k 10.5
not-found flagged 5/12; not flagged: ex-h09, mz-h07, mz-h08, cd-h09, dj-h07, dj-h08, dj-h09
  express 2/3  mizan 1/3  caddy 2/3  django 0/3
  tokens in packs of not-found questions, mean: 2901

# Second scorer, new code, keys with the reviewer's corrections
| | questions | ranges | recall @2k | @4k | @8k | @16k | precision @8k | file@10 | tokens @8k median (mean) | real questions flagged |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| hfy | 24 | 95 | 34.7 | 38.9 | 38.9 | 38.9 | 17.6 | 87.5 | 1944 (1846) | 18/24 |
| grep | 24 | 95 | 4.2 | 4.2 | 5.3 | 5.3 | 0.8 | 50.0 | 6054 (6019) | - |
| lexical | 24 | 95 | 6.3 | 14.7 | 18.9 | 21.1 | 3.2 | 33.3 | 5998 (5901) | - |
|  caddy | 6 | 21 | 52.4 | 52.4 | 52.4 | 52.4 | 26.9 | 100.0 | 2629 (1552) | 3/6 |
|  django | 6 | 32 | 25.0 | 31.2 | 31.2 | 31.2 | 13.0 | 50.0 | 2480 (1990) | 5/6 |
|  express | 6 | 16 | 31.2 | 37.5 | 37.5 | 37.5 | 9.1 | 100.0 | 1915 (1809) | 5/6 |
|  mizan | 6 | 26 | 34.6 | 38.5 | 38.5 | 38.5 | 22.6 | 100.0 | 1944 (2033) | 5/6 |
|  call-path | 5 | 25 | 28.0 | 40.0 | 40.0 | 40.0 | 27.9 | 100.0 | 1944 (2094) | 5/5 |
|  callers | 5 | 20 | 85.0 | 90.0 | 90.0 | 90.0 | 52.0 | 100.0 | 558 (909) | 1/5 |
|  config-default | 2 | 9 | 11.1 | 11.1 | 11.1 | 11.1 | 4.9 | 50.0 | 2480 (2449) | 2/2 |
|  cross-file | 5 | 23 | 8.7 | 8.7 | 8.7 | 8.7 | 5.0 | 80.0 | 2573 (2390) | 5/5 |
|  exact-name | 2 | 2 | 100.0 | 100.0 | 100.0 | 100.0 | 40.8 | 100.0 | 1365 (944) | 0/2 |
|  how-it-works | 5 | 16 | 25.0 | 25.0 | 25.0 | 25.0 | 8.6 | 80.0 | 1915 (2111) | 5/5 |
|  treated as behaviour | 20 | 82 | 24.4 | 29.3 | 29.3 | 29.3 | 14.4 | 85.0 | 1998 (2134) | 18/20 |
|  treated as callers | 3 | 12 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 276 (370) | 0/3 |
|  treated as name | 1 | 1 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 523 (523) | 0/1 |

95% bootstrap over questions: recall@8k 24.5 to 55.4; precision@8k 11.1 to 25.7; file@10 75.0 to 100.0
file@10 minus grep: 16.7 to 58.3
mean per question instead of pooled: recall@8k 46.6, precision@8k 29.6
not-found flagged 7/12; not flagged: ex-h08, mz-h08, mz-h09, cd-h07, cd-h08
  express 2/3  mizan 1/3  caddy 1/3  django 3/3
  tokens in packs of not-found questions, mean: 2594
