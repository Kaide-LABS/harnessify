// Puts the sums together: for all work, without the largest session, and for each model. Only numbers, random
// labels and public model names leave this file.
import { randomBytes } from "node:crypto";
import { newTally, shares, steps } from "./walk.js";
import { restarts, exploring, easyJobs, advice, noSwitch } from "./replays.js";
import { ownerReplays, CASES } from "./owner.js";
import { printable, baseName } from "./prices.js";

const KINDS = ["look", "run", "edit", "talk", "other"];
const per = (heads, tails) => heads.flatMap((h) => tails.map((t) => `${h}.${t}`));

/** Every sum that exists, so that the output has the same shape for any input. */
export const KEYS = [
  "requests", "clockBackwards", "cost", "unpriced.requests", "unpriced.tokens",
  ...per(["tokens"], ["input", "read", "write", "output"]),
  ...per(["share"], ["input", "storeNew", "storeAgainModel", "storeAgainPause1h", "storeAgainPause5m", "storeAgainOther", "read", "output",
    "readBeyond50k", "readBeyond100k", "readBeyond200k"]),
  ...per(per(["kind"], KINDS), ["steps", "doing", "storing", "carrying"]),
  ...per(["kind"], ["start", "person"]).flatMap((k) => [`${k}.storing`, `${k}.carrying`]),
  ...per(per(["r1"], ["small", "large", "sameModel"]).flatMap((k) => [k, `${k}.noted`]), ["saving", "atBoundary", "inside"]), "r1.sameModel.cost", "r1.pauses", "r1.alreadyShortened",
  "r2.runCost", "r2.lookCalls", "r2.repeats", "r3.easyCost",
  ...per(["advice.explorer"], CASES), "advice.shorten", "advice.freshPerJob", "advice.freshPerJobNoted", "noSwitch.reread", "noSwitch.repriced",
  "helper.rows", "helper.steps", ...per(["helper", "typist", "typistAfter", "keep", "keepAfter", "combined"], CASES),
  ...per(["output"], ["code", "notes", "thinking"]),
  "pauses.count", "pauses.cost",
];

/** @returns {any} the sums as nested objects, one level for each dot in a key */
function nest(flat) {
  const out = {};
  for (const [key, value] of Object.entries(flat)) {
    const parts = key.split(".");
    let at = out;
    for (const part of parts.slice(0, -1)) at = at[part] ??= {};
    at[parts.at(-1)] = value;
  }
  return out;
}

function total(rows) {
  const flat = Object.fromEntries(KEYS.map((k) => [k, 0]));
  for (const row of rows) for (const [key, value] of row.values) flat[key] += value;
  for (const c of CASES) flat[`combined.${c}`] = flat[`helper.${c}`] + flat[`typistAfter.${c}`] + flat[`keepAfter.${c}`];
  return nest(flat);
}

export function report(records, prices, since = -Infinity) {
  const tally = newTally();
  for (const chain of records.chains) for (const r of chain.requests) if (r.time !== null && r.time < since) r.copy = true;
  const chains = records.chains.map((c) => ({ project: c.project, sub: c.sub, list: steps(c, prices) }));
  const mains = chains.filter((c) => !c.sub);
  const tested = new Set(chains.filter((c) => c.list.some((s) => s.req.test)).map((c) => c.project));
  for (const c of chains) shares(c.list, tally);
  restarts(mains, tally);
  exploring(chains, tally);
  easyJobs(mains, tested, tally);
  noSwitch(chains, prices, tally);
  advice(chains, prices, tally);
  const pauses = ownerReplays(chains, prices, tally);

  const rows = [...tally.rows.values()];
  const labels = new Map();
  const labelOf = (project) => {
    if (!labels.has(project)) labels.set(project, `P-${randomBytes(4).toString("hex")}`);
    return labels.get(project);
  };
  const projectOf = new Map();
  for (const c of chains) for (const s of c.list) if (!s.req.copy) projectOf.set(s.req.session, c.project);

  const sessions = new Map();
  for (const row of rows) sessions.set(row.session, [...(sessions.get(row.session) ?? []), row]);
  const ranked = [...sessions].map(([id, own]) => ({ id, sum: total(own) }))
    .sort((a, b) => b.sum.cost - a.sum.cost || b.sum.requests - a.sum.requests);
  const number = new Map(ranked.map((s, i) => [s.id, i + 1]));
  const largest = ranked[0]?.id;

  const unnamed = new Map();
  const nameOf = (model) => {
    if (printable(model)) return baseName(model);
    if (!unnamed.has(model)) unnamed.set(model, `unnamed-model-${unnamed.size + 1}`);
    return unnamed.get(model);
  };
  const scopes = (own) => ({ all: total(own), withoutLargest: total(own.filter((r) => r.session !== largest)) });
  const models = [...new Set(rows.map((r) => r.model))].sort();
  const projects = [...new Set(projectOf.values())];
  const overall = scopes(rows);

  return {
    tool: "hfy cost",
    priceDate: prices.date,
    records: {
      files: records.files, filesNotRead: records.unreadable, lines: records.lines,
      brokenLines: records.broken, cutOffLastLines: records.cutOff, sessions: ranked.length,
    },
    ...overall,
    byModel: Object.fromEntries([...new Set(models.map(nameOf))].map((n) => [n, scopes(rows.filter((r) => nameOf(r.model) === n))])),
    modelsWithoutPrice: [...new Set(models.filter((m) => prices.price(m) === undefined).map(nameOf))],
    byProject: projects.map((p) => ({ project: labelOf(p), cost: total(rows.filter((r) => projectOf.get(r.session) === p)).cost }))
      .sort((a, b) => b.cost - a.cost),
    bySession: ranked.map(({ id, sum }, i) => ({
      session: i + 1, project: labelOf(projectOf.get(id)), requests: sum.requests, cost: sum.cost,
      restartSaving: sum.r1.small.noted.saving, restartSavingFreeNote: sum.r1.small.saving, easyCost: sum.r3.easyCost, lookRunCost: sum.r2.runCost, combinedLikely: sum.combined.likely,
    })),
    pauses: pauses.map((p) => ({ ...p, session: number.get(p.session), model: nameOf(p.model) })),
    passMarks: passMarks(overall),
  };
}

const share = (part, whole) => (whole > 0 ? part / whole : 0);

export const UNPRICED_LIMIT = 0.05;

/** The part of all tokens that is on models without a price: above the limit, shares of the rest mean nothing. */
export function unpricedPart(s) {
  return share(s.unpriced.tokens, s.tokens.input + s.tokens.read + s.tokens.write + s.tokens.output);
}

/**
 * The pass marks of the free replays. R0 needs the recorded totals of the specification, so it is only shown.
 * null: too much is on models without a price to judge. R1 takes the lower figure, with the note paid for.
 */
function passMarks({ all, withoutLargest }) {
  if (unpricedPart(all) > UNPRICED_LIMIT) return { R1: null, R1insideJobs: null, R2: null, R3: null };
  const w = withoutLargest;
  return {
    R1: share(w.r1.small.noted.saving, w.cost) >= 0.15,
    R1insideJobs: share(w.r1.small.noted.inside, w.cost) >= 0.05,
    R2: share(all.r2.runCost, all.cost) >= 0.08,
    R3: share(all.r3.easyCost, all.cost) >= 0.15,
  };
}
