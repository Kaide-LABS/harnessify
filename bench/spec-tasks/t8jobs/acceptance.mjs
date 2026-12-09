import { assert, runChecks } from "../../lib/accept-kit.mjs";
const job = async (l, o) => new ((await l("src/job.js")).Job)(o);
await runChecks([
  ["a new job is queued with 0 attempts", async (l) => { const j = await job(l); assert.equal(j.state, "queued"); assert.equal(j.attempts, 0); }],
  ["start, then complete", async (l) => { const j = await job(l); j.start(); assert.equal(j.state, "running"); j.complete(); assert.equal(j.state, "done"); }],
  ["no retries by default: one failure is final", async (l) => { const j = await job(l); j.start(); j.fail(); assert.equal(j.state, "failed"); }],
  ["maxRetries 2 allows three runs", async (l) => { const j = await job(l, { maxRetries: 2 }); for (let i = 0; i < 3; i++) { assert.equal(j.state, "queued"); j.start(); j.fail(); } assert.equal(j.state, "failed"); assert.equal(j.attempts, 3); }],
  ["pause and resume keep the attempt count", async (l) => { const j = await job(l, { maxRetries: 1 }); j.start(); j.pause(); assert.equal(j.state, "paused"); j.resume(); assert.equal(j.attempts, 1); j.fail(); assert.equal(j.state, "queued"); }],
  ["cancel works from queued, running and paused", async (l) => { for (const prep of [() => {}, (j) => j.start(), (j) => { j.start(); j.pause(); }]) { const j = await job(l); prep(j); j.cancel(); assert.equal(j.state, "cancelled"); } }],
  ["a job cancelled after a failed attempt is not retried", async (l) => { const j = await job(l, { maxRetries: 5 }); j.start(); j.fail(); j.cancel(); assert.throws(() => j.start(), Error); assert.equal(j.state, "cancelled"); }],
  ["a disallowed call throws and changes nothing", async (l) => { const j = await job(l); assert.throws(() => j.complete(), Error); j.start(); j.pause(); assert.throws(() => j.fail(), Error); assert.equal(j.state, "paused"); j.cancel(); assert.throws(() => j.resume(), Error); assert.equal(j.state, "cancelled"); }],
  ["a done job cannot be cancelled", async (l) => { const j = await job(l); j.start(); j.complete(); assert.throws(() => j.cancel(), Error); assert.equal(j.state, "done"); }],
  ["a bad maxRetries throws RangeError", async (l) => { const { Job } = await l("src/job.js"); for (const n of [-1, 1.5, "2", NaN]) assert.throws(() => new Job({ maxRetries: n }), RangeError); }],
]);
