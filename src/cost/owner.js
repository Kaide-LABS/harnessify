// Three further paper replays, each with a bad, a likely and a good case: a cheap helper for steps that only look
// or run, a cheap model that types the code, and keeping the conversation stored over pauses. They are applied in
// that order for the combined figure, each to what the one before left, so nothing is counted twice.
import { carried, cheapAt } from "./walk.js";
import { baseName } from "./prices.js";
import { lost } from "./replays.js";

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

const HELPER_LIFE = 300; // a sub-agent's conversation is stored for 5 minutes

/**
 * Cost of the helper: its own start, `steps` requests that bring in `results`, the report, and storing its own
 * conversation again after each of `waits` breaks, at its final size.
 */
export function helperCost(prices, c, rows, results, written, waits = 0) {
  const steps = Math.ceil(rows * c.more) + 1;
  const start = c.start + c.ask;
  const grow = (results + written) * c.more / steps;
  let cost = 0;
  for (let k = 0; k < steps; k++) {
    const size = start + k * grow;
    const p = cheapAt(prices, size);
    const added = k === 0 ? start : grow;
    cost += added * p.write5m + (size - added) * p.read + (written * c.more / steps) * p.output;
    if (k === steps - 1) cost += c.report * p.output + waits * size * (p.write5m - p.read);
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

/**
 * The breaks that the helper does not take away. While it works, the main conversation makes no request: if that
 * lasts longer than it is stored, it is stored again when the report comes. The helper waits through the same
 * breaks as the row, and pays for them too.
 */
function waiting(c, row, off) {
  const [first] = row;
  const last = row.at(-1);
  const next = last.next !== undefined && !last.next.req.person ? last.next : undefined;
  const end = next ?? last;
  const idle = first.req.time === null || end.req.time === null ? 0 : (end.req.time - first.req.time) / 1000;
  const paidThere = next !== undefined && (isPause(next) || next.cause === "Model" || next.shortened);
  const main = lost(idle, first.lifeAfter) && !paidThere
    ? (first.writePrice - first.p.read) * Math.max(0, first.ctx - off + c.ask + c.report) : 0;
  const gaps = [...row.slice(1), ...(next === undefined ? [] : [next])];
  return { main, helper: gaps.filter((x) => lost(x.gap, HELPER_LIFE)).length };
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
    const brought = row.reduce((n, x) => n + x.brought, 0);
    const gone = row.reduce((n, x) => n + x.left, 0);
    const written = row.reduce((n, x) => n + x.req.usage.output, 0);
    // what the row cost (after earlier rows), and storing its last result, if a later request stored it
    const stored = s.next !== undefined && !s.next.shortened ? s.writePrice * s.left : 0;
    const was = row.reduce((n, x) => n + x.total - carried(x, left.get(x).off), 0) + stored;
    const ask = first.total - carried(first, off) - first.cost.output
      + c.ask * (first.p.output + first.writePrice) + c.report * first.writePrice;
    const wait = waiting(c, row, off);
    const saving = was * (1 - c.redo) - ask - wait.main - helperCost(prices, c, row.length, brought, written, wait.helper);
    if (!first.req.copy) {
      tally.add(first.req.session, first.req.model, `helper.${name}`, saving);
      if (name === "likely") {
        tally.add(first.req.session, first.req.model, "helper.rows");
        tally.add(first.req.session, first.req.model, "helper.steps", row.length);
      }
    }
    off += (1 - c.redo) * (gone + written) - c.ask - c.report;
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

/**
 * (c) Returns, per request, the tokens gone from the conversation. `helped` is the helper replay's result: for the
 * combined figure, what a smaller conversation saves is counted on what the helper left, so it is not counted twice.
 */
function typist(prices, list, name, tally, helped) {
  const c = TYPIST[name];
  const left = new Map();
  let off = 0;
  for (const s of list) {
    if (s.shortened) off = 0;
    left.set(s, off);
    if (!strong(prices, s)) continue;
    const { code } = outputSplit(s.req);
    const smaller = off !== 0 ? carried(s, off) : 0;
    let saving = 0;
    if (code > 0) {
      // Every try costs notes and is read back; a failed one is then typed by the strong model as before.
      const gone = (1 - c.notes - c.readBack - c.fails) * code; // below zero: the conversation gets longer
      const stored = s.writePrice * gone; // only a later request stores it
      const again = c.fails * s.p.read * Math.max(0, s.ctx - off); // one more request to see the failure
      const prompt = c.context + c.notes * code;
      const cheap = cheapAt(prices, prompt);
      saving = s.p.output * (1 - c.notes - c.fails) * code + (s.next !== undefined && !s.next.shortened ? stored : Math.min(0, stored))
        - again - (prompt * cheap.input + code * cheap.output);
      off += gone;
    }
    if (s.req.copy) continue;
    tally.add(s.req.session, s.req.model, `typist.${name}`, smaller + saving);
    const h = helped.get(s);
    const after = h === undefined ? smaller : h.share * (carried(s, h.off + left.get(s)) - carried(s, h.off));
    tally.add(s.req.session, s.req.model, `typistAfter.${name}`, after + saving);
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
    } else if (!good && s.prev !== null && s.gap >= EVERY) {
      // the reads are also paid in a break after which nothing would have been stored again
      entries.push([s, -Math.min(Math.floor(s.gap / EVERY), pays) * ping(s, s.prev.ctx - off)]);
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
      const byTypist = typist(prices, list, name, tally, byHelper);
      if (sub) continue; // a sub-agent is finished when it ends: nothing to keep stored
      keepAlive(list, name, () => ({ off: 0, share: 1 }), "keep", tally);
      keepAlive(list, name, (s) => ({ off: byHelper.get(s).off + byTypist.get(s), share: byHelper.get(s).share }), "keepAfter", tally);
    }
  }
  return pauses;
}
