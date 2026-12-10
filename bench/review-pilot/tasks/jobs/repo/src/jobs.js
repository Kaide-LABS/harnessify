// Process-wide on purpose (AC1): ids must never repeat between runJobs calls.
let counter = 0;

export function nextJobId() {
  counter += 1;
  return counter;
}

export async function runJobs(jobs) {
  if (!Array.isArray(jobs) || !jobs.every((job) => typeof job === "function")) {
    throw new TypeError("jobs must be an array of functions");
  }
  const results = [];
  for (const job of jobs) {
    const id = nextJobId();
    try {
      results.push({ id, ok: true, value: await job(id) });
    } catch (error) {
      results.push({ id, ok: false, error });
    }
  }
  return results;
}
