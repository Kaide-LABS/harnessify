// Paper replays R1 to R3 of the specification, and the three lines of advice. No model is called.
import { carried, cheapAt, context } from "./walk.js";
import { baseName } from "./prices.js";

export const S0 = 30_000; // the agent's fixed start
const X = 2; // extra requests after a restart, to find things again
const OUT = 400; // tokens written in each of them
export const NOTE = 4000; // tokens of the short note, if the model writes it
const REDO = { bad: 0.5, likely: 0.25, good: 0.1 }; // of the cheap explorer's work, done again

/** "The stored conversation is lost": the pause is longer than its lifetime, less one minute. */
export const lost = (gap, life) => gap > life - 60;

/** Rules R1 to R4. `size` is the conversation, `k` the requests still expected. Returns the rule's name or "". */
export function rule({ size, gap, life, changed, boundary, p, k }, n) {
  if (changed && size >= 80_000) return "R2";
  if (lost(gap, life) && size >= (life === 3600 ? 80_000 : 100_000)) return "R1";
  if (changed || lost(gap, life)) return "";
  if (boundary) return size >= 100_000 ? "R3" : "";
  if (size < 150_000 || size <= S0 + n) return "";
  const w = life === 3600 ? p.write1h : p.write5m;
  const kMin = (n * w + X * ((S0 + n) * p.read + OUT * p.output)) / ((size - S0 - n) * p.read);
  return k >= 2 * kMin ? "R4" : "";
}

/**
 * Walks one conversation in which it is replaced by a short one whenever `when` says so.
 * `record(step, saving, atBoundary, noted)` is called for every request of this file that has a price. A note that
 * is built without a model is free (`saving`); one that the model writes costs a request that reads the whole old
 * conversation, or stores it again if it is no longer stored (`noted`).
 */
export function simulate(list, { keep, when, record, summary = false }) {
  let off = 0; // tokens no longer in the conversation
  let atBoundary = false;
  for (const s of list) {
    if (s.shortened) off = 0;
    if (s.p === undefined) continue;
    const u = s.req.usage;
    let saving;
    let note = 0;
    const size = s.prev === null ? 0 : s.prev.ctx - off;
    if (s.prev !== null && !s.shortened && size > S0 + keep && when(s, size)) {
      const fresh = s.written - s.again;
      const actual = s.cost.input + s.cost.read + s.cost.write;
      let after;
      const warm = !s.changed && !lost(s.gap, s.life);
      const whole = size * (warm ? s.p.read : s.writePrice); // one request over the old conversation
      const find = X * ((S0 + keep) * s.p.read + OUT * s.p.output);
      if (summary) {
        // the built-in shortening: one request reads everything, writes a summary, and the summary is stored
        after = s.cost.input + s.writePrice * (S0 + keep + fresh) + whole + keep * s.p.output + find;
      } else {
        after = s.cost.input + s.writePrice * (keep + fresh + (warm ? 0 : S0)) + s.p.read * (warm ? S0 : 0) + find;
        note = whole + NOTE * s.p.output;
      }
      saving = actual - after;
      off = Math.max(0, s.ctx - S0 - keep - fresh);
      atBoundary = s.boundary;
    } else saving = off > 0 ? carried(s, off) : 0;
    if (!s.req.copy) record(s, saving, atBoundary, saving - note);
  }
}

/** The same conversation without the price of a change of model: what was stored again is read instead. */
export function withoutModelChanges(list) {
  return list.map((s) => {
    if (s.cause !== "Model" || s.p === undefined) return s;
    const u = s.req.usage;
    const share = (s.written - s.again) / (s.written || 1);
    const usage = { ...u, read: u.read + s.again, w5: u.w5 * share, w1: u.w1 * share };
    const cost = { ...s.cost, read: usage.read * s.p.read, write: usage.w5 * s.p.write5m + usage.w1 * s.p.write1h };
    return { ...s, req: { ...s.req, usage }, cost, written: s.written - s.again, again: 0, changed: false, total: cost.input + cost.read + cost.write + cost.output };
  });
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 === 1 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** Requests per job of one conversation: a job ends where the next one starts. */
function jobLengths(list) {
  const lengths = [];
  for (const s of list) {
    if (s.req.copy) continue;
    if (s.boundary || lengths.length === 0) lengths.push(0);
    lengths[lengths.length - 1]++;
  }
  return lengths;
}

/** R1: what rules R1 to R4 would have saved, on the main conversations. */
export function restarts(mains, tally) {
  const history = new Map(); // project -> job lengths of its last 20 conversations
  for (const { project, list } of mains) {
    const earlier = history.get(project) ?? [];
    const typical = earlier.length < 5 ? null : median(earlier.flat());
    for (const [name, keep, steps] of [["small", 10_000, list], ["large", 22_000, list], ["sameModel", 10_000, withoutModelChanges(list)]]) {
      let since = 0;
      simulate(steps, {
        keep,
        when: (s, size) => {
          const k = typical === null ? 20 : Math.max(5, typical - since);
          return rule({ size, gap: s.gap, life: s.life, changed: s.changed, boundary: s.boundary, p: s.p, k }, keep) !== "";
        },
        record: (s, saving, atBoundary, noted) => {
          since = s.boundary ? 1 : since + 1;
          for (const [key, value] of [[`r1.${name}`, saving], [`r1.${name}.noted`, noted]]) {
            tally.add(s.req.session, s.req.model, `${key}.saving`, value);
            tally.add(s.req.session, s.req.model, `${key}.${atBoundary ? "atBoundary" : "inside"}`, value);
          }
          if (name === "sameModel") tally.add(s.req.session, s.req.model, "r1.sameModel.cost", s.total);
        },
      });
    }
    for (const s of list) {
      if (s.req.copy || s.prev === null || !lost(s.gap, s.life) || s.prev.ctx < 80_000) continue;
      tally.add(s.req.session, s.req.model, "r1.pauses");
      if (s.shortened) tally.add(s.req.session, s.req.model, "r1.alreadyShortened");
    }
    const lengths = jobLengths(list);
    if (lengths.length > 0) history.set(project, [...earlier, lengths].slice(-20));
  }
}

/** R2: runs of requests that only search or read, and questions asked twice in one project. */
export function exploring(chains, tally) {
  const seen = new Map();
  for (const { project, list } of chains) {
    let run = [];
    const close = () => {
      if (run.length >= 3 && run.reduce((n, s) => n + s.left, 0) >= 4000) {
        for (const s of run) if (!s.req.copy && s.p !== undefined) tally.add(s.req.session, s.req.model, "r2.runCost", s.total);
      }
      run = [];
    };
    for (const s of list) {
      if (s.kind !== "look" || s.req.person) close();
      if (s.kind === "look") run.push(s);
      if (s.req.copy) continue;
      let asked = seen.get(project);
      if (asked === undefined) seen.set(project, (asked = new Set()));
      for (const call of s.req.lookCalls) {
        tally.add(s.req.session, s.req.model, "r2.lookCalls");
        if (asked.has(call)) tally.add(s.req.session, s.req.model, "r2.repeats");
        asked.add(call);
      }
    }
    close();
  }
}

/** R3: the share of cost in jobs that pass the rules E1 to E3, as far as records can tell. */
export function easyJobs(mains, projectsWithTests, tally) {
  for (const { project, list } of mains) {
    let easy = false;
    let first = true;
    for (const s of list) {
      const simple = s.req.task?.easy === true;
      if (s.boundary || first) easy = projectsWithTests.has(project) && simple;
      // a later message inside the same job can make it hard, never easy
      else if (s.req.person) easy = easy && simple;
      first = false;
      if (!s.req.copy && s.p !== undefined && easy) tally.add(s.req.session, s.req.model, "r3.easyCost", s.total);
    }
  }
}

/**
 * What staying on the conversation's first model would have changed, two ways: `reread`, the re-storing after a
 * change read instead; `repriced`, also every request on another model at the first one's prices. Which is nearer
 * is not known: another model would have written other amounts.
 */
export function noSwitch(chains, prices, tally) {
  for (const { list } of chains) {
    const home = list[0]?.req.model;
    for (const s of list) {
      if (s.req.copy || s.p === undefined) continue;
      const away = baseName(s.req.model) !== baseName(home);
      if (s.cause !== "Model" && !away) continue;
      const [same] = s.cause === "Model" ? withoutModelChanges([s]) : [s];
      if (s.cause === "Model") tally.add(s.req.session, s.req.model, "noSwitch.reread", s.total - same.total);
      const u = same.req.usage;
      const p = prices.at(home, context(u));
      if (p === undefined) continue;
      const there = u.input * p.input + u.read * p.read + u.w5 * p.write5m + u.w1 * p.write1h + u.output * p.output;
      tally.add(s.req.session, s.req.model, "noSwitch.repriced", s.total - there);
    }
  }
}

/** Three settings of verdict 5, and what each would have saved on these records. */
export function advice(chains, prices, tally) {
  for (const { sub, list } of chains) {
    const onlyReads = sub && list.every((s) => s.kind === "look" || s.kind === "talk");
    if (onlyReads) {
      for (const s of list) {
        if (s.req.copy || s.p === undefined || baseName(s.req.model) === prices.cheapName) continue;
        const u = s.req.usage;
        const c = cheapAt(prices, context(u));
        const cheap = u.input * c.input + u.read * c.read + u.w5 * c.write5m + u.w1 * c.write1h + u.output * c.output;
        for (const [name, redo] of Object.entries(REDO)) tally.add(s.req.session, s.req.model, `advice.explorer.${name}`, s.total * (1 - redo) - cheap);
      }
    }
    if (sub) continue;
    simulate(list, {
      keep: 4000, summary: true,
      when: (s, size) => size >= 150_000,
      record: (s, saving) => tally.add(s.req.session, s.req.model, "advice.shorten", saving),
    });
    simulate(list, {
      keep: 5000,
      when: (s) => s.boundary,
      record: (s, saving, _, noted) => {
        tally.add(s.req.session, s.req.model, "advice.freshPerJob", saving);
        tally.add(s.req.session, s.req.model, "advice.freshPerJobNoted", noted);
      },
    });
  }
}
