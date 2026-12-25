// Three further paper replays, each with a bad, a likely and a good case: a cheap helper for steps that only look
// or run, a cheap model that types the code, and keeping the conversation stored over pauses. They are applied in
// that order for the combined figure, each to what the one before left, so nothing is counted twice.
import { carried, cheapAt } from "./walk.js";
import { baseName } from "./prices.js";

export const CASES = ["bad", "likely", "good"];

export const HELPER = {
  bad: { start: 20_000, more: 1.5, redo: 0.5, ask: 500, report: 200 },
  likely: { start: 10_000, more: 1.2, redo: 0.25, ask: 300, report: 200 },
  good: { start: 5_000, more: 1.0, redo: 0.1, ask: 200, report: 200 },
};
export const TYPIST = {
  bad: { notes: 0.5, fails: 0.3, readBack: 1, context: 10_000 },
  likely: { notes: 0.35, fails: 0.15, readBack: 0.5, context: 6_000 },
  good: { notes: 0.2, fails: 0.05, readBack: 0, context: 3_000 },
};
// `saves`: the longest pause, in cheap reads, that is bridged. `pays`: the most reads paid in one pause. In the bad case
// the reads go on for longer and still do not help. The good case knows who comes back.
export const KEEP = { bad: { saves: 3, pays: 10 }, likely: { saves: 3, pays: 3 }, good: { saves: Infinity, pays: Infinity } };
const EVERY = 3300; // seconds: a read each 55 minutes

/** Cost of the helper: its own start, `steps` requests that bring in `results`, and the report. */
export function helperCost(prices, c, rows, results, written) {
  const steps = Math.ceil(rows * c.more) + 1;
  const start = c.start + c.ask;
  const grow = (results + written) * c.more / steps;
  let cost = 0;
  for (let k = 0; k < steps; k++) {
    const size = start + k * grow;
    const p = cheapAt(prices, size);
    const added = k === 0 ? start : grow;
    cost += added * p.write5m + (size - added) * p.read + (written * c.more / steps) * p.output;
    if (k === steps - 1) cost += c.report * p.output;
  }
  return cost;
}

const strong = (prices, s) => s.p !== undefined && baseName(s.req.model) !== prices.cheapName;
const looksOrRuns = (s) => s.kind === "look" || s.kind === "run";

/** Rows of two or more steps of the leading model that only look or run, with no message from the person between. */
export function rowsOf(prices, list) {
  const rows = new Map(); // index of the first step -> steps
  for (let i = 0; i < list.length; i++) {
    if (!strong(prices, list[i]) || !looksOrRuns(list[i])) continue;
    let end = i + 1;
    while (end < list.length && strong(prices, list[end]) && looksOrRuns(list[end]) && !list[end].req.person
      && !list[end].shortened && !list[end].changed) end++;
    if (end - i >= 2) rows.set(i, list.slice(i, end));
    i = end - 1;
  }
  return rows;
}

/** (b) Returns, per request, the tokens already gone and the share of the request that is still there. */
function helper(prices, list, name, tally) {
  const c = HELPER[name];
  const rows = rowsOf(prices, list);
  const left = new Map();
  let off = 0;
  let row = null;
  let rowEnd = -1;
  list.forEach((s, i) => {
    if (s.shortened) off = 0;
    if (rows.has(i)) [row, rowEnd] = [rows.get(i), i + rows.get(i).length - 1];
    left.set(s, { off, share: i <= rowEnd && s !== row[0] ? c.redo : 1 });
    if (s.p !== undefined && !s.req.copy && off !== 0) tally.add(s.req.session, s.req.model, `helper.${name}`, carried(s, off));
    if (i !== rowEnd) return;
    const [first] = row;
    const results = row.reduce((n, x) => n + x.req.resultChars / 4, 0);
    const written = row.reduce((n, x) => n + x.req.usage.output, 0);
    // what the row cost (after earlier rows), and storing its last result
    const was = row.reduce((n, x) => n + x.total - carried(x, left.get(x).off), 0) + s.writePrice * s.req.resultChars / 4;
    const ask = first.total - carried(first, off) - first.cost.output + c.ask * first.p.output + c.report * first.writePrice;
    const saving = was * (1 - c.redo) - ask - helperCost(prices, c, row.length, results, written);
    if (!first.req.copy) {
      tally.add(first.req.session, first.req.model, `helper.${name}`, saving);
      if (name === "likely") {
        tally.add(first.req.session, first.req.model, "helper.rows");
        tally.add(first.req.session, first.req.model, "helper.steps", row.length);
      }
    }
    off += (1 - c.redo) * (results + written) - c.ask - c.report;
  });
  return left;
}

/** How the output tokens split. Visible text is 4 characters to a token; what is left over is thinking. */
export function outputSplit(req) {
  let code = req.codeChars / 4;
  let notes = req.noteChars / 4;
  const out = req.usage.output;
  if (code + notes > out) [code, notes] = [code * out / (code + notes), notes * out / (code + notes)];
  return { code, notes, thinking: out - code - notes };
}

/** (c) Returns, per request, the tokens gone from the conversation. */
function typist(prices, list, name, tally) {
  const c = TYPIST[name];
  const left = new Map();
  let off = 0;
  for (const s of list) {
    if (s.shortened) off = 0;
    left.set(s, off);
    if (!strong(prices, s)) continue;
    const { code } = outputSplit(s.req);
    let saving = off !== 0 ? carried(s, off) : 0;
    if (code > 0) {
      const gone = (1 - c.fails) * (1 - c.notes - c.readBack) * code; // below zero: the conversation gets longer
      const prompt = c.context + c.notes * code;
      const cheap = cheapAt(prices, prompt);
      saving += (1 - c.fails) * s.p.output * (1 - c.notes) * code + s.writePrice * gone - (prompt * cheap.input + code * cheap.output);
      off += gone;
    }
    if (!s.req.copy) tally.add(s.req.session, s.req.model, `typist.${name}`, saving);
  }
  return left;
}

/** The pauses after which the conversation was stored again. */
export const isPause = (s) => (s.cause === "Pause1h" || s.cause === "Pause5m") && s.again > 0 && s.p !== undefined;
const ping = (s, size) => Math.max(0, size) * s.p.read + 10 * s.p.output;

/** (d) Keeping the conversation stored, on what is left after `left(step)` has taken its part. */
function keepAlive(list, name, left, key, tally) {
  const { saves, pays } = KEEP[name];
  const good = saves === Infinity;
  const entries = []; // [step, saving, what it needs]
  for (const s of list) {
    if (s.p === undefined) continue;
    const { off, share } = left(s);
    if (isPause(s)) {
      const again = share * Math.max(0, s.again - Math.max(0, off));
      const n = Math.floor(s.gap / EVERY);
      const reads = ping(s, s.prev.ctx - off);
      const restore = (s.writePrice - s.p.read) * again;
      entries.push([s, good ? Math.max(0, restore - n * reads) : n <= saves ? restore - n * reads : -Math.min(n, pays) * reads]);
    }
    // storing for one hour instead of five minutes costs more, on everything stored
    entries.push([s, -s.req.usage.w5 * (s.p.write1h - s.p.write5m)]);
  }
  const last = list.at(-1);
  // a policy does not know that the person will not come back
  if (!good && last?.p !== undefined) entries.push([last, -pays * ping(last, last.ctx - left(last).off)]);
  // the good case knows the whole conversation: it keeps it only where that pays
  if (good && entries.reduce((n, [, v]) => n + v, 0) <= 0) return;
  for (const [s, v] of entries) if (!s.req.copy) tally.add(s.req.session, s.req.model, `${key}.${name}`, v);
}

/** Runs (b), (c) and (d) over all conversations. Returns the list of pauses. */
export function ownerReplays(chains, prices, tally) {
  const pauses = [];
  for (const { sub, list } of chains) {
    for (const s of list) {
      if (s.req.copy) continue;
      for (const [kind, tokens] of Object.entries(outputSplit(s.req))) tally.add(s.req.session, s.req.model, `output.${kind}`, tokens);
      if (!sub && isPause(s)) {
        const reads = Math.floor(s.gap / EVERY);
        const stored = s.writePrice * s.again;
        const keepCost = reads * ping(s, s.prev.ctx) + s.p.read * s.again;
        pauses.push({ session: s.req.session, model: s.req.model, minutes: s.gap / 60, tokens: s.again, storedAgain: stored, reads, keptInstead: keepCost });
        tally.add(s.req.session, s.req.model, "pauses.count");
        tally.add(s.req.session, s.req.model, "pauses.cost", stored);
      }
    }
    for (const name of CASES) {
      const byHelper = sub ? new Map() : helper(prices, list, name, tally);
      const byTypist = typist(prices, list, name, tally);
      if (sub) continue; // a sub-agent is finished when it ends: nothing to keep stored
      keepAlive(list, name, () => ({ off: 0, share: 1 }), "keep", tally);
      keepAlive(list, name, (s) => ({ off: byHelper.get(s).off + byTypist.get(s), share: byHelper.get(s).share }), "keepAfter", tally);
    }
  }
  return pauses;
}
