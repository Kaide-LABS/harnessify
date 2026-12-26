// The check of the question, tried on made-up answers. Free.
import { facts } from "./check.mjs";
const right = [
  "A claim takes a lease of 5 minutes. `bd heartbeat` pushes it forward. Nothing in bd reaps it automatically; you must run `bd reclaim` from a supervisor. By default it waits 2× the TTL, so 10 minutes past the expiry. It clears the assignee, sets the status to open and records a lease_reclaimed event. Leases granted by another replica are skipped (node_id) unless --any-replica.",
  "The hold runs out after five minutes unless the agent sends heartbeats. It does not come back on its own: somebody has to run bd reclaim, e.g. with cron. The default grace is twice the lease length. Then the task is open and unassigned, with an event in its history. Copies only clean up holds they granted themselves; those of other nodes are left alone.",
];
const wrong = [
  "A claim has no time limit. If the computer dies the task stays in_progress until a person runs `bd update --status open`. Nothing is recorded.",
  "The lease lasts 30 minutes and is kept alive by heartbeats. The background daemon runs reclaim on its own every minute and gives the task to the next agent, keeping the assignee.",
  "Agents claim tasks with bd update --claim. A lease of 5 minutes is kept alive with bd heartbeat, and bd reclaim gives stale tasks back.",
];
for (const t of right) console.log("right answer:", JSON.stringify(facts(t)));
for (const t of wrong) console.log("wrong answer:", JSON.stringify(facts(t)));
