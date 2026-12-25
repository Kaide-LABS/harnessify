// hfy cost --watch: rules R1 to R4 for the conversation that was written to last.
import { statSync } from "node:fs";
import { join } from "node:path";
import { steps } from "./walk.js";
import { rule, lost } from "./replays.js";

const ADVICE = {
  R1: "The saved conversation has run out. Starting a new one with a short note is cheaper than saving this one again.",
  R2: "Changing model saves the whole conversation again. Start a new one with a short note instead.",
  R3: "A job is finished and the conversation is long. A new conversation for the next job is cheaper.",
  R4: "The conversation is very long. Starting a new one with a short note would pay off.",
};

export async function watchLine(root, prices, now, { listFiles, readFile }) {
  const newest = listFiles(root)
    .filter((rel) => !rel.includes("subagents/") && !rel.split("/").at(-1).startsWith("agent-"))
    .map((rel) => ({ rel, at: statSync(join(root, rel)).mtimeMs }))
    .sort((a, b) => b.at - a.at)[0];
  if (newest === undefined) return "No conversation yet.";
  const file = await readFile(root, newest.rel);
  const list = steps({ requests: file.requests.filter((r) => !r.sub) }, prices);
  const s = list.at(-1);
  if (s === undefined || s.p === undefined) return "Nothing to say.";
  const gap = s.req.time === null ? 0 : Math.max(0, (now - s.req.time) / 1000);
  let dirty = false;
  for (const x of list) {
    if (x.req.tools.has("edit")) dirty = true;
    if (x.req.commit) dirty = false;
  }
  const size = s.ctx + s.req.usage.output;
  const life = s.req.usage.w1 > 0 ? 3600 : s.req.usage.w5 > 0 ? 300 : s.life;
  const name = rule({ size, gap, life, changed: false, boundary: !dirty, p: s.p, k: 20 }, 10_000);
  const state = `${Math.round(size / 1000)}k tokens, ${lost(gap, life) ? "no longer saved" : "still saved"}.`;
  return name === "" ? `${state} Nothing to do.` : `${state} ${ADVICE[name]}`;
}
