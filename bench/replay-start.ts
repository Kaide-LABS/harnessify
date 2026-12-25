// Check A0.2 of docs/search-spec/SPEC.md: would a start-up profile have saved money on the sessions that already exist, and would it have been in the way?
//   node --no-warnings bench/replay-start.ts [--window 20] [--json]
// For each session, in order of time, it builds the profile from the earlier sessions of that project only, then looks at what this session used.
// It reads the session records of this computer, writes nothing, sends nothing, and prints totals only: projects are numbered, items are not named.
import { defaultPlaces } from "../src/adapt/inventory.ts";
import { PRICE_NOTE } from "../src/start/price.ts";
import { findRecords } from "../src/start/records.ts";
import { dollars, plural, table } from "../src/start/scan.ts";
import { assumed, isCloud, median, rides, type Ride, type Session } from "../src/start/sessions.ts";
import { DEFAULTS, readSessions, unusedItems } from "../src/start/usage.ts";

const argv = process.argv.slice(2);
const at = argv.indexOf("--window");
const window = at === -1 ? DEFAULTS.window : Number(argv[at + 1]);
if (!Number.isInteger(window) || window < 1 || window > 200 || argv.some((a, i) => a !== "--window" && a !== "--json" && i !== at + 1 || (at === -1 && a !== "--json"))) {
  process.stderr.write("usage: node --no-warnings bench/replay-start.ts [--window 1 to 200] [--json]\n");
  process.exit(2);
}

const GATE_SAVING = 5;
const GATE_MISS = 5;
const MISS_COST = 0.5; // of a session: the spec's likely guess for one miss

interface Total { sessions: number; judged: number; withProfile: number; missed: number; misses: number; cost: number; judgedCost: number; saved: number; missCost: number; tokens: number[] }
const total = (): Total => ({ sessions: 0, judged: 0, withProfile: 0, missed: 0, misses: 0, cost: 0, judgedCost: 0, saved: 0, missCost: 0, tokens: [] });

/** Plug-ins can only be switched on their own screen, and servers that a cloud host delivers only in the account. */
const canSwitch = (key: string, s: Session): boolean => (key.startsWith("m:") ? !key.startsWith("m:plugin_") && !isCloud(s.kind) : key.startsWith("s:") && (!key.includes(":", 2) || key.startsWith("s:anthropic-skills:")));

function replay(sessions: readonly Session[], ratio: number): Total {
  const t = total();
  const pinned = new Set<string>();
  const firstSeen = new Set<string>();
  const past: { loaded: Map<string, Ride>; used: Set<string>; seen: Set<string> }[] = [];
  for (const s of sessions) {
    const loaded = rides(s, ratio);
    const used = new Set(s.calls.map((c) => `${c[1]}:${c[2]}`));
    t.sessions++;
    t.cost += s.dollars;
    // ---- the profile, from earlier sessions only
    const recent = past.slice(-window);
    if (recent.length >= DEFAULTS.minSeen) {
      t.judged++;
      t.judgedCost += s.dollars;
      const count = new Map<string, { seen: number; used: number; tokens: number }>();
      for (const p of recent) {
        for (const k of p.seen) {
          const c = count.get(k) ?? { seen: 0, used: 0, tokens: 0 };
          c.seen++;
          if (p.used.has(k)) c.used++;
          c.tokens = (p.loaded.get(k)?.chars ?? c.tokens * ratio) / ratio;
          count.set(k, c);
        }
      }
      const items = [...count].map(([key, c]) => ({ key, current: true, ...c, kind: key.startsWith("m:") ? ("mcp" as const) : key.startsWith("s:") ? ("skill" as const) : ("subagent" as const), changeable: canSwitch(key, s) && !pinned.has(key) ? ("setting" as const) : ("no" as const) }));
      const off = unusedItems(items);
      if (off.length > 0) t.withProfile++;
      let tokens = 0;
      let misses = 0;
      for (const { key } of off) {
        const ride = loaded.get(key);
        if (used.has(key)) {
          misses++;
          pinned.add(key); // asked for once, it stays on
        } else if (ride !== undefined) {
          tokens += ride.chars / ratio;
          t.saved += (ride.chars / ratio) * ride.dollarsPerToken;
        }
      }
      if (off.length > 0) t.tokens.push(tokens);
      t.misses += misses;
      if (misses > 0) {
        t.missed++;
        t.missCost += MISS_COST * s.dollars;
      }
    }
    // ---- what this session adds to the past
    const seen = new Set([...loaded.keys(), ...used]);
    for (const k of firstSeen) if ((k.startsWith("m:") && !s.showsServers) || (k.startsWith("s:") && !s.showsSkills)) seen.add(k);
    for (const k of seen) firstSeen.add(k);
    past.push({ loaded, used, seen });
  }
  return t;
}

const read = readSessions(findRecords(defaultPlaces(process.cwd()), null), {}, () => false, null);
const ratio = median(read.sessions.flatMap((s) => (s.ratio === null ? [] : [s.ratio]))) ?? DEFAULTS.charsPerToken;
const projects = new Map<string, Session[]>();
for (const s of read.sessions) projects.set(s.folder, [...(projects.get(s.folder) ?? []), s]);
const totals = [...projects.values()].map((s) => replay(s, ratio)).sort((a, b) => b.sessions - a.sessions || b.cost - a.cost);
const all = total();
for (const t of totals) {
  for (const k of ["sessions", "judged", "withProfile", "missed", "misses", "cost", "judgedCost", "saved", "missCost"] as const) all[k] += t[k];
  all.tokens.push(...t.tokens);
}
const share = (a: number, b: number): number => (b === 0 ? 0 : (100 * a) / b);
const saving = share(all.saved, all.cost);
const missRate = share(all.missed, all.withProfile);
const verdict = all.judged === 0 ? "not enough sessions" : saving >= GATE_SAVING && missRate <= GATE_MISS ? "passed" : "not passed";
const a = assumed(read.sessions);

if (argv.includes("--json")) {
  const one = (t: Total): object => ({ ...t, tokens: undefined, median_tokens_removable: median(t.tokens) });
  process.stdout.write(`${JSON.stringify({ v: 1, window, all: one(all), projects: totals.map((t, i) => ({ number: i + 1, ...one(t) })), saving_percent: saving, saving_percent_after_misses: share(all.saved - all.missCost, all.cost), miss_percent: missRate, gate: verdict, chars_per_token: ratio, requests: a.requests, requests_on_other_models: a.otherModel, prices: PRICE_NOTE, notices: read.notices }, null, 1)}\n`);
} else {
  const pct = (n: number): string => `${n.toFixed(1)}%`;
  const SHOWN = 30;
  const row = (name: string, t: Total): string[] => [name, String(t.sessions), String(t.judged), String(t.withProfile), String(t.missed), Math.round(median(t.tokens) ?? 0).toLocaleString("en-US"), dollars(t.cost), dollars(t.saved), pct(share(t.saved, t.cost))];
  process.stdout.write(`replay-start: ${plural(all.sessions, "session")} in ${plural(totals.length, "project")}, profile built from the ${window} sessions before each one
${table([["project", "sessions", "judged", "something off", "with a miss", "tokens off", "cost", "saved", "saving"], ...totals.slice(0, SHOWN).map((t, i) => row(String(i + 1), t)), ...(totals.length > SHOWN ? [row(`${SHOWN + 1} to ${totals.length}`, totals.slice(SHOWN).reduce((x, y) => {
    for (const k of ["sessions", "judged", "withProfile", "missed", "cost", "saved"] as const) x[k] += y[k];
    x.tokens.push(...y.tokens);
    return x;
  }, total()))] : []), row("all", all)], [1, 2, 3, 4, 5, 6, 7, 8])}
"judged" = had at least ${DEFAULTS.minSeen} earlier sessions. "with a miss" = used something the profile had switched off. "tokens off" = median at the start.

predicted saving: ${pct(saving)} of the cost of all sessions (gate: at least ${GATE_SAVING}%); in the judged sessions alone ${pct(share(all.saved, all.judgedCost))}
after charging half a session for each session with a miss (the spec's guess): ${pct(share(all.saved - all.missCost, all.cost))}
sessions with a miss: ${pct(missRate)} of those with something off (gate: at most ${GATE_MISS}%); ${plural(all.misses, "item")} in all
gate of A0.2: ${verdict}

${PRICE_NOTE} ${a.otherModel} of ${plural(a.requests, "request")} ran on another model.
Token counts of items are estimates at ${ratio.toFixed(1)} characters a token. Plug-ins, and servers in cloud sessions, are not counted as removable.
${read.notices.map((n) => `note: ${n}\n`).join("")}`);
}
