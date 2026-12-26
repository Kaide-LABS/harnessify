// One conversation, request by request: what each request cost, why something was stored again, and what the
// cost belongs to. A "tally" holds plain sums per session and model; every report figure is a sum of those.
import { scaled, baseName } from "./prices.js";
import { kindOf } from "./records.js";

export const context = (u) => u.input + u.read + u.w5 + u.w1;

export function newTally() {
  const rows = new Map();
  return {
    rows,
    add(session, model, key, value = 1) {
      const id = `${session}\n${model}`;
      let row = rows.get(id);
      if (row === undefined) rows.set(id, (row = { session, model, values: new Map() }));
      row.values.set(key, (row.values.get(key) ?? 0) + value);
    },
  };
}

/** Adds to each request what follows from its place in the conversation. */
export function steps(chain, prices) {
  const out = [];
  let prev = null;
  let life = null; // lifetime of the stored conversation, from the last request that stored something
  let dirty = false; // files changed and not committed since
  for (const req of chain.requests) {
    const u = req.usage;
    const ctx = context(u);
    const written = u.w5 + u.w1;
    const kind = kindOf(req.tools);
    const p = prices.at(req.model, ctx);
    const since = prev === null || req.time === null || prev.req.time === null ? 0 : (req.time - prev.req.time) / 1000;
    const clockBack = since < 0;
    const gap = Math.max(0, since);
    const shortened = prev !== null && (req.compacted || ctx < 0.7 * prev.ctx);
    const changed = prev !== null && baseName(req.model) !== baseName(prev.req.model);
    let again = 0;
    let cause = "";
    if (shortened) [again, cause] = [written, "Other"];
    else if (prev !== null) {
      again = Math.min(written, Math.max(0, prev.ctx - u.read));
      // after 5 minutes the conversation is gone only if it was stored for 5 minutes
      cause = changed ? "Model" : gap > 3600 ? "Pause1h" : gap > 300 && life !== 3600 ? "Pause5m" : "Other";
    }
    const step = {
      req, ctx, written, kind, p, again, cause, shortened, changed, prev,
      gap,
      clockBack,
      boundary: req.person && !dirty, // a new message from the person, and nothing left uncommitted
      life: life ?? (u.w1 > 0 ? 3600 : 300),
    };
    if (p !== undefined) {
      step.writePrice = written > 0 ? (u.w5 * p.write5m + u.w1 * p.write1h) / written : step.life === 3600 ? p.write1h : p.write5m;
      step.cost = { input: u.input * p.input, read: u.read * p.read, write: u.w5 * p.write5m + u.w1 * p.write1h, output: u.output * p.output };
      step.total = step.cost.input + step.cost.read + step.cost.write + step.cost.output;
    }
    if (written > 0) life = u.w1 > 0 ? 3600 : 300;
    step.lifeAfter = life ?? 300;
    if (req.tools.has("edit")) dirty = true;
    if (req.commit) dirty = false;
    out.push(step);
    prev = step;
  }
  out.forEach((s, i) => measure(s, out[i + 1]));
  return out;
}

/**
 * What a request's tool results brought into the conversation. The estimate from the results themselves and the
 * growth that the next request shows can differ; `brought` (what a helper would have to read) takes the larger and
 * `left` (what would be gone from this conversation) the smaller.
 */
function measure(s, next) {
  s.next = next;
  const own = s.req.resultTokens;
  const grew = next === undefined || next.shortened ? null : Math.max(0, next.ctx - s.ctx - s.req.usage.output);
  s.left = grew === null ? own : Math.min(own, grew);
  s.brought = grew === null || next.req.person ? own : Math.max(own, grew);
}

const ORIGINS = ["start", "person", "look", "run", "edit", "talk", "other"];
const sumOf = (parts) => ORIGINS.reduce((n, k) => n + (parts[k] ?? 0), 0);

/**
 * Shares of cost, and the cost by kind of step. Every token in the conversation belongs to one origin (the fixed
 * start, the person, or a kind of step), so the parts add up to the total and nothing is counted twice:
 * `doing` is the answer itself, `storing` puts its result into the conversation, `carrying` is every later read.
 */
export function shares(list, tally) {
  let held = {}; // tokens in the conversation, by origin
  for (const s of list) {
    const { req, ctx, prev, p } = s;
    const u = req.usage;
    const added = {};
    let old = held;
    if (prev === null) added.start = ctx;
    else if (s.shortened) {
      const start = Math.min(held.start ?? 0, ctx);
      old = { start, talk: ctx - start };
    } else if (ctx >= prev.ctx) {
      const growth = ctx - prev.ctx;
      const fromPrev = req.person ? Math.min(growth, prev.req.usage.output) : growth;
      added[prev.kind] = fromPrev;
      added.person = (added.person ?? 0) + growth - fromPrev;
    } else old = Object.fromEntries(ORIGINS.map((k) => [k, (held[k] ?? 0) * ctx / prev.ctx]));
    held = Object.fromEntries(ORIGINS.map((k) => [k, (old[k] ?? 0) + (added[k] ?? 0)]));
    if (req.copy) continue;

    const add = (key, value) => tally.add(req.session, req.model, key, value);
    add("requests", 1);
    if (s.clockBack) add("clockBackwards", 1);
    add("tokens.input", u.input);
    add("tokens.read", u.read);
    add("tokens.write", s.written);
    add("tokens.output", u.output);
    if (p === undefined) {
      add("unpriced.requests", 1);
      add("unpriced.tokens", ctx + u.output);
      continue;
    }
    add("cost", s.total);
    add("share.input", s.cost.input);
    add("share.storeNew", s.cost.write - s.again * s.writePrice);
    for (const why of ["Model", "Pause1h", "Pause5m", "Other"]) add(`share.storeAgain${why}`, s.cause === why ? s.again * s.writePrice : 0);
    add("share.read", s.cost.read);
    add("share.output", s.cost.output);
    for (const t of [50, 100, 200]) add(`share.readBeyond${t}k`, Math.max(0, u.read - t * 1000) * p.read);

    add(`kind.${s.kind}.steps`, 1);
    add(`kind.${s.kind}.doing`, s.cost.output);
    const fresh = s.cost.input + (s.written - s.again) * s.writePrice;
    const carried = s.cost.read + s.again * s.writePrice;
    const newTokens = sumOf(added);
    const oldTokens = sumOf(old);
    const spread = (money, parts, tokens, column) => {
      for (const k of ORIGINS) if (parts[k]) add(`kind.${k}.${column}`, money * parts[k] / tokens);
    };
    if (newTokens > 0) spread(fresh, added, newTokens, "storing");
    else if (oldTokens > 0) spread(fresh, old, oldTokens, "carrying");
    if (oldTokens > 0) spread(carried, old, oldTokens, "carrying");
    else if (newTokens > 0) spread(carried, added, newTokens, "storing");
  }
}

/**
 * What a smaller conversation saves on one later request: `off` tokens that are no longer in it are not read,
 * or not stored again. A negative `off` (the conversation became longer) costs: read, or stored again where most
 * of this request was stored again.
 */
export function carried(step, off) {
  if (off < 0) return off * (step.again > step.req.usage.read ? step.writePrice : step.p.read);
  const read = Math.min(off, step.req.usage.read);
  const stored = Math.min(Math.max(0, off - read), step.again);
  return read * step.p.read + stored * step.writePrice;
}

export const cheapAt = (prices, promptTokens) => scaled(prices.cheap, promptTokens);
