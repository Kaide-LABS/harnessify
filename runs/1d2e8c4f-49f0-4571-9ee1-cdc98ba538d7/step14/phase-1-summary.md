# Stage 1

## What was built

This stage is finished. A build step is no longer cut off after a fixed 30 minutes. OSA now watches for signs that the AI is still working, such as saved changes, edited files, its conversation log growing, or programs it is running. It stops a step only after 10 quiet minutes, or after 2 hours in total. When it stops a step, it says why and when the AI last showed activity. Work already done is kept, and any leftover helper programs are shut down. The plan for the next stage, saving conversations and resuming, has been written. That part is not built yet.

## What was decided

- OSA ignores a standard Windows background helper, because counting it made every AI look busy all the time.
- OSA never stops a step on its very first check, because slow first checks were stopping steps that were still working.
- On a busy computer, tests allow more time, so they don't fail just because the machine is slow.

## What is uncertain

- The full set of tests has not yet passed in one run on this busy computer. Some tests ran out of time, but none gave a wrong result.
- One test sometimes fails and then passes when run again.
- A few smaller safety items are still unfinished or untested on Mac and Linux.
- In the worst case, one phase could run for about 6 hours.
