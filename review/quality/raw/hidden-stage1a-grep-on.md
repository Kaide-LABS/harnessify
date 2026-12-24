# Stage 1a code with its grep channel on (the old command line default); second scorer
| | questions | ranges | recall @2k | @4k | @8k | @16k | precision @8k | file@10 | tokens @8k median (mean) | real questions flagged |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| hfy | 24 | 96 | 13.5 | 17.7 | 20.8 | 21.9 | 7.3 | 75.0 | 2560 (3133) | 5/24 |
|  caddy | 6 | 21 | 33.3 | 47.6 | 47.6 | 47.6 | 15.5 | 83.3 | 3209 (3296) | 1/6 |
|  django | 6 | 32 | 3.1 | 3.1 | 3.1 | 3.1 | 2.1 | 33.3 | 1509 (1424) | 1/6 |
|  express | 6 | 18 | 5.6 | 5.6 | 5.6 | 5.6 | 2.2 | 83.3 | 2247 (1902) | 3/6 |
|  mizan | 6 | 25 | 16.0 | 20.0 | 32.0 | 36.0 | 5.6 | 100.0 | 7098 (5911) | 0/6 |
|  call-path | 5 | 24 | 12.5 | 16.7 | 16.7 | 20.8 | 5.2 | 100.0 | 4164 (4384) | 1/5 |
|  callers | 5 | 20 | 25.0 | 30.0 | 40.0 | 40.0 | 14.7 | 80.0 | 2381 (2466) | 0/5 |
|  config-default | 2 | 9 | 0.0 | 0.0 | 11.1 | 11.1 | 5.2 | 50.0 | 4412 (2961) | 0/2 |
|  cross-file | 5 | 25 | 4.0 | 8.0 | 8.0 | 8.0 | 3.2 | 60.0 | 2573 (2704) | 2/5 |
|  exact-name | 2 | 2 | 50.0 | 50.0 | 50.0 | 50.0 | 11.6 | 100.0 | 3209 (2728) | 0/2 |
|  how-it-works | 5 | 16 | 18.8 | 25.0 | 25.0 | 25.0 | 7.3 | 60.0 | 2560 (3210) | 2/5 |
|  treated as ? | 24 | 96 | 13.5 | 17.7 | 20.8 | 21.9 | 7.3 | 75.0 | 2560 (3133) | 5/24 |

95% bootstrap over questions: recall@8k 10.0 to 34.3; precision@8k 3.9 to 11.2; file@10 58.3 to 91.7
mean per question instead of pooled: recall@8k 28.0, precision@8k 7.1
not-found flagged 3/12; not flagged: ex-h08, ex-h09, mz-h07, mz-h08, mz-h09, cd-h09, dj-h07, dj-h08, dj-h09
  express 1/3  mizan 0/3  caddy 2/3  django 0/3
  tokens in packs of not-found questions, mean: 2969
