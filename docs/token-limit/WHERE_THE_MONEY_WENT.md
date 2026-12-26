# Where the money of the first test went

Counted from the 36 scored sessions on branch `test/writing-limit` (Sonnet 5.6, medium effort, six coding jobs, two sessions for each job and arm). Arms: **S** one plain sentence, **L** the old limit, **LS** both. Script: [where_the_money_went.py](where_the_money_went.py).

## What it says

1. **Your rough count holds, with one correction.** In arm S a session wrote 17,612 output tokens, 55 % of the cost. Of these about 39 % were product code (not a third), 14 % test code, **39 % thinking**, 5 % commands, 3 % talk.
2. **Output is paid twice.** What the model writes goes into the cache once, at 4 dollars against 10. Output with that second payment is about three quarters of the cost of such a job. Turns are not: all cache reads together are 6 %.
3. **So for jobs that write new code the limit must hold output, thinking included.** Not turns, not talk, not files read. Halving the turns saves at most 3 %, halving the talk 1 %.
4. **For jobs in existing code it is the other way round.** Eight earlier sessions of that kind (branch `plan/savings-estimate`, Opus 5.5): cache writes 65 %, output 19 %, cache reads 16 %. The first smoke run of the effort test: output 14 to 18 %. There an output limit can save little; what fills the context counts.
5. **The old limit cost more because it caused more of everything:** 29 to 30 % more output, a third of it or more thinking, and 60 to 85 % more requests. Code sent back or refused was written twice.
6. **To save 25 % of the cost of such a job, output must fall by about a third.** By 10 %: about 13 %.

### Dollars a session, by arm (exact)

| arm | cost | output | cache write | cache read | input | requests |
|---|---:|---:|---:|---:|---:|---:|
| S | 0.319 | 0.176 (55 %) | 0.124 (39 %) | 0.018 (6 %) | 0.000 (0 %) | 5.3 |
| L | 0.406 | 0.227 (56 %) | 0.147 (36 %) | 0.032 (8 %) | 0.000 (0 %) | 8.5 |
| LS | 0.429 | 0.230 (54 %) | 0.156 (36 %) | 0.043 (10 %) | 0.000 (0 %) | 9.8 |

### What the output was, tokens a session (estimated split)

| arm | output (exact) | product code | test code | commands and other tool input | talk | thinking (the rest) |
|---|---:|---:|---:|---:|---:|---:|
| S | 17,612 | 6,902 (39 %) | 2,483 (14 %) | 841 (5 %) | 593 (3 %) | 6,793 (39 %) |
| L | 22,662 | 8,320 (37 %) | 2,649 (12 %) | 1,631 (7 %) | 840 (4 %) | 9,222 (41 %) |
| LS | 22,966 | 7,953 (35 %) | 3,084 (13 %) | 1,592 (7 %) | 796 (3 %) | 9,541 (42 %) |

### By job and arm, mean of two sessions

| job | arm | cost | requests | output | code | tests | commands | talk | thinking | cache write | cache read | tool results | checks |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| split | S | 0.174 | 4.5 | 10,722 | 4,416 | 2,315 | 493 | 456 | 3,042 | 14,366 | 96,142 | 1,066 | 100 % |
| split | L | 0.299 | 11.0 | 17,328 | 6,108 | 2,087 | 1,523 | 851 | 6,760 | 23,370 | 318,874 | 2,588 | 79 % |
| split | LS | 0.361 | 10.5 | 21,484 | 8,097 | 2,240 | 1,362 | 803 | 8,982 | 28,120 | 334,469 | 4,554 | 67 % |
| cron | S | 0.319 | 6.0 | 15,908 | 6,814 | 2,568 | 797 | 578 | 5,151 | 35,196 | 194,488 | 18,306 | 100 % |
| cron | L | 0.377 | 8.0 | 19,866 | 9,529 | 1,754 | 1,344 | 701 | 6,537 | 36,748 | 308,534 | 18,579 | 100 % |
| cron | LS | 0.345 | 7.0 | 17,396 | 7,029 | 3,002 | 1,077 | 583 | 5,705 | 36,814 | 236,879 | 19,111 | 100 % |
| rooms | S | 0.150 | 2.5 | 10,410 | 4,232 | 2,602 | 239 | 500 | 2,837 | 10,276 | 48,110 | 373 | 100 % |
| rooms | L | 0.213 | 5.5 | 13,956 | 4,806 | 3,350 | 833 | 815 | 4,151 | 15,058 | 133,012 | 841 | 100 % |
| rooms | LS | 0.288 | 8.0 | 17,326 | 5,162 | 4,598 | 1,392 | 787 | 5,388 | 22,896 | 229,548 | 5,716 | 78 % |
| complete | S | 0.570 | 9.0 | 27,700 | 8,458 | 3,025 | 1,643 | 792 | 13,781 | 61,918 | 450,915 | 33,133 | 95 % |
| complete | L | 0.651 | 12.0 | 31,504 | 8,232 | 3,026 | 2,297 | 902 | 17,048 | 67,372 | 666,278 | 35,584 | 95 % |
| complete | LS | 0.789 | 17.0 | 37,712 | 9,441 | 3,554 | 2,892 | 1,131 | 20,695 | 74,234 | 1,145,650 | 36,150 | 95 % |
| sheet | S | 0.325 | 3.5 | 21,600 | 8,644 | 2,007 | 760 | 567 | 9,622 | 24,838 | 96,466 | 795 | 95 % |
| sheet | L | 0.492 | 7.5 | 31,574 | 12,005 | 2,491 | 2,448 | 1,064 | 13,566 | 37,228 | 269,781 | 1,850 | 92 % |
| sheet | LS | 0.308 | 5.0 | 20,354 | 7,854 | 1,947 | 960 | 619 | 8,973 | 22,822 | 133,506 | 890 | 95 % |
| dbcli | S | 0.374 | 6.5 | 19,330 | 8,846 | 2,381 | 1,111 | 663 | 6,328 | 39,607 | 217,535 | 21,222 | 95 % |
| dbcli | L | 0.404 | 7.0 | 21,744 | 9,243 | 3,184 | 1,343 | 704 | 7,270 | 40,594 | 244,792 | 20,642 | 95 % |
| dbcli | LS | 0.483 | 11.5 | 23,526 | 10,133 | 3,165 | 1,870 | 854 | 7,505 | 49,028 | 512,814 | 25,897 | 95 % |

### The most that can be saved (arm S)

| fall of | 10 % | 25 % | 50 % |
|---|---:|---:|---:|
| output price alone | 6 % | 14 % | 28 % |
| all output, and its way through the cache | 8 % | 19 % | 39 % |
| thinking | 3 % | 7 % | 15 % |
| product code | 3 % | 8 % | 15 % |
| test code | 1 % | 3 % | 5 % |
| talk | 0 % | 1 % | 1 % |
| requests, same tokens written | 1 % | 1 % | 3 % |
| tool results | 2 % | 4 % | 8 % |

### Spread between two sessions of the same job and arm

- cost: one session lies typically 13 % (standard deviation) from the mean of its job and arm
- output: one session lies typically 11 % (standard deviation) from the mean of its job and arm
- requests: one session lies typically 24 % (standard deviation) from the mean of its job and arm
- correlation of logarithms with cost, 36 sessions: output 0.96, requests 0.77, cache_write 0.96, cache_read 0.88, size 0.14

How to read the table of savings: each row stands alone, the rows overlap, and it assumes that nothing else gets worse. A quarter less thinking saves about 7 %; a quarter less thinking and a quarter less code and tests together about 18 %.

## How low can it go with the same result?

[trials/floor_and_power.py](trials/floor_and_power.py) compares the final code with the hand-made shortest solutions of the test. In arm S the model wrote 6,900 tokens of product code to keep 6,400: **almost nothing was written twice.** The reference solutions need 5,000. In three jobs the model's code is as short as the reference already.

So with the plain sentence there is little left in the code. A best case that keeps the tests: code as short as the reference, half the thinking, half the talk. That is about 12,000 tokens in place of 17,600, a third less, and about **25 % of the cost. More than that is not in these jobs** unless parts or tests are left out. The largest piece that can shrink is thinking.

## How it was counted

- **Exact:** dollars, output, cache writes and reads (from the records); requests and characters of code, commands and talk (from the transcripts). A request is one distinct message; the harness's `turns` counts something else and is higher.
- **Estimated: the split of the output.** The transcripts hold no thinking and no tokens for each part. So characters were turned into tokens and **thinking is what is left over**. The characters per token were measured, not guessed: about 30,000 characters of each kind from these very transcripts were sent as input to the same model, and the tokens read off (code 2.27, commands 2.22, talk 2.78, tool results 2.45). Cost of that: about 0.11 dollars.
- If the true figure for code were 10 % off, thinking would be 34 to 43 % and not 39 %. The finding stays.
- **Check:** in jobs that start from an empty folder, thinking stays in the cache, so cache writes should be about output plus tool results. In `rooms` they are (10,276 against 10,410 and 373).
- **Code counts every version written,** also what was later replaced. Test code is told from product code by the file name; a here-document that writes a file through a script counts as product code.

## What the data can not tell

- Thinking for each request, or when in a session it happened. The present Claude Code does report `thinkingTokens` for a session; the old harness did not save it. **The next harness must.**
- What a session with no instruction costs: there was no such arm.
- Anything about small jobs, long sessions, or other models. All six jobs write 10,000 tokens or more.
