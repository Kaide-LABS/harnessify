// One transition table serves both behaviours (retries and pause/cancel): they edit the same state machine, so they are not independent.
const TABLE = {
  start: { queued: "running" },
  complete: { running: "done" },
  fail: { running: "queued-or-failed" },
  pause: { running: "paused" },
  resume: { paused: "running" },
  cancel: { queued: "cancelled", running: "cancelled", paused: "cancelled" },
};

export class Job {
  #state = "queued";
  #attempts = 0;
  #maxRetries;
  constructor({ maxRetries = 0 } = {}) {
    if (!Number.isInteger(maxRetries) || maxRetries < 0) throw new RangeError("maxRetries must be an integer >= 0");
    this.#maxRetries = maxRetries;
  }
  get state() { return this.#state; }
  get attempts() { return this.#attempts; }
  #go(event) {
    const to = TABLE[event][this.#state];
    if (to === undefined) throw new Error(`cannot ${event} a job that is ${this.#state}`);
    return to;
  }
  start() { this.#state = this.#go("start"); this.#attempts += 1; }
  complete() { this.#state = this.#go("complete"); }
  fail() { this.#go("fail"); this.#state = this.#attempts <= this.#maxRetries ? "queued" : "failed"; }
  pause() { this.#state = this.#go("pause"); }
  resume() { this.#state = this.#go("resume"); }
  cancel() { this.#state = this.#go("cancel"); }
}
