# Phase 1: sequential job runner

Module `src/jobs.js` exports `nextJobId()` and `runJobs(jobs)`. `jobs` is an array of functions; each may return a value or a promise.

## Acceptance criteria

1. `nextJobId()` returns 1 on its first call in the process and one more on every later call. Ids are unique and increasing across all callers and all `runJobs` calls in the same process.
2. `runJobs(jobs)` runs the jobs one at a time, in array order: a job is not started until the previous job has finished.
3. It resolves to an array with one entry per job, in the same order: `{ id, ok: true, value }` for a job that returned, `{ id, ok: false, error }` for a job that threw or rejected.
4. A failing job does not stop later jobs.
5. Each job gets its id from `nextJobId()` when it is started, and the id is passed to the job as its only argument.
6. `runJobs([])` resolves to `[]` and uses no id. Anything that is not an array of functions throws a `TypeError` before any job runs.
