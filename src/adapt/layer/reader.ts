// The reader and its two passes (SPEC 4.2, 4.3): the caps for the sum of all calls, and the log of what is sent, written before it is sent.

import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join as path } from "node:path";
import { fileURLToPath } from "node:url";
import { onlyMine } from "../collect/access.ts";
import { replaceFile, Store, trim } from "../collect/store.ts";
import { call } from "./hosts/claude.ts";
import type { Host } from "./hosts/claude.ts";
import type { Turn } from "./turns.ts";
import { join, sessionsOf, shaped, vet } from "./vet.ts";
import type { Candidate } from "./vet.ts";

export const MODEL = "claude-haiku-5-5";
/** Dollars: for one send, and for all sends together. */
export const CAP = 0.5;
export const TOTAL = 1;
export const PER_CALL = 40;
const PER_VERIFY = 10;
/** A call that reports less is counted as this, so that the number of calls stays limited too: at most 250 for one send, 500 for all. */
export const LEAST = 0.002;
/** Quoted turns of one candidate in the second pass, the newest. With turns of at most 400 characters no request comes near the 100,000 tokens of SPEC 4.3. */
const QUOTES = 10;

const asset = (name: string): string => readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8");
export interface Price { readonly model: string; readonly input: number; readonly cacheRead: number; readonly output: number; readonly date: string }
/** Dollars for a million tokens. The person's own file, if there is one, is taken instead of ours. */
export function priceOf(home: string, model = MODEL): Price | null {
  const own = path(home, "prices.json");
  try {
    const all = JSON.parse(existsSync(own) ? readFileSync(own, "utf8") : asset("./prices.json")) as Price[];
    return all.find((p) => p.model === model && [p.input, p.output].every((n) => Number.isFinite(n) && n > 0) && typeof p.date === "string") ?? null;
  } catch {
    return null;
  }
}
/** The worst a call can cost: a token for every two characters sent, 20,000 for the program's own start (written to its cache, twice the price), 8,000 out. */
export const worst = (p: Price, chars: number): number => ((chars / 2 + 20_000) * p.input * 2 + 8000 * p.output) / 1e6;

export function spent(home: string): number {
  if (!existsSync(path(home, "spent.json"))) return 0;
  try {
    const n = (JSON.parse(readFileSync(path(home, "spent.json"), "utf8")) as { usd?: unknown }).usd;
    if (typeof n === "number" && n >= 0) return n;
  } catch {
    // below
  }
  return TOTAL; // what can not be read is taken as spent
}

export interface Sent { readonly at: string; readonly model: string; readonly pass: 1 | 2; readonly turns: number; readonly system: string; readonly text: string }
/** The log of what was sent; lines older than 30 days go. */
export function sends(home: string, now = Date.now()): Sent[] {
  trim(home, now);
  const file = path(home, "sends.jsonl");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").flatMap((l) => {
    try {
      return [JSON.parse(l) as Sent];
    } catch {
      return [];
    }
  });
}

/** One turn in a line, so that what the person looks at is what is sent. */
const lines = (items: readonly object[]): string => `[\n${items.map((i) => JSON.stringify(i)).join(",\n")}\n]`;
const sent = ({ n, session, pos, asked, failed, text, source }: Turn): object => ({ n, session, pos, asked, failed, text, ...(source === undefined ? {} : { source }) });
export function firstPass(turns: readonly Turn[], collects: Readonly<Record<string, string>>, earlier: readonly string[] = []): string {
  const sources = Object.fromEntries(Object.entries(collects).filter(([name]) => turns.some((t) => t.source === name)));
  return `{${Object.keys(sources).length === 0 ? "" : `"sources":${JSON.stringify(sources)},\n`}${earlier.length === 0 ? "" : `"earlier":${lines(earlier.map((d) => ({ do: d })))},\n`}"turns":${lines(turns.map(sent))}}`;
}
export const batches = <T>(all: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));
export const systemOf = (pass: 1 | 2): string => asset(pass === 1 ? "./reader-v1.txt" : "./verify-v1.txt");

/** The reply of a model: one JSON object, perhaps in a code fence. Anything else is no answer. */
function parsed(text: string, key: string): unknown[] | null {
  try {
    const all = (JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Record<string, unknown>)[key];
    return Array.isArray(all) ? all : null;
  } catch {
    return null;
  }
}

export interface Outcome {
  readonly offers: Candidate[];
  /** Why candidates were dropped, and how many. */
  readonly dropped: Record<string, number>;
  readonly proposed: number;
  readonly calls: number;
  /** Turns that a call really carried. */
  readonly sent: number;
  readonly usd: number;
  /** Why it stopped before the end, in our own words. */
  readonly stopped: string | null;
}
export interface Send {
  readonly home: string;
  readonly host: Host;
  readonly env: NodeJS.ProcessEnv;
  readonly turns: readonly Turn[];
  readonly collects?: Readonly<Record<string, string>>;
  readonly cap?: number;
  readonly total?: number;
  readonly model?: string;
  progress?(line: string): void;
  /** Asked before each call. A reason: nothing more is sent. */
  stop?(): string | null;
}

/** What the person said yes to, once. A call is not started if it could pass a cap; a send that stops is not repeated by itself. */
export function send(o: Send): Outcome {
  const [cap, total, model] = [o.cap ?? CAP, o.total ?? TOTAL, o.model ?? MODEL];
  const price = priceOf(o.home, model);
  const dropped: Record<string, number> = {};
  const drop = (why: string): void => void (dropped[why] = (dropped[why] ?? 0) + 1);
  const pool: Candidate[] = [];
  let [usd, calls, proposed, sent] = [0, 0, 0, 0];
  let stopped: string | null = price === null ? "there is no price for the model, so it is not called" : null;
  onlyMine(o.home);
  // one `read` at a time looks at the money and writes it: two at once would lose an amount, or pass the cap together
  const money = <T>(work: () => T): T | null => new Store(o.home).alone("money", 5000, () => ({ value: work() }))?.value ?? null;
  const spend = (amount: number): void => replaceFile(path(o.home, "spent.json"), JSON.stringify({ usd: Math.max(0, spent(o.home) + amount) }));

  /** One request, tried a second time if the program fails. `spare`: kept back for what still has to come. */
  const ask = (pass: 1 | 2, text: string, turns: number, spare: number): string | null => {
    const system = systemOf(pass);
    let why = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      const most = worst(price as Price, system.length + text.length);
      stopped = o.stop?.() ?? null;
      if (stopped !== null) return null;
      const booked = money(() => {
        const rest = Math.min(cap - usd, total - spent(o.home));
        if (most + spare > rest) return { rest, ok: false };
        appendFileSync(path(o.home, "sends.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), model, pass, turns, system, text } satisfies Sent)}\n`, { mode: 0o600 });
        // counted as the worst before the call, so that a program that is killed in the middle has not spent for nothing
        spend(most);
        return { rest, ok: true };
      });
      if (booked?.ok !== true) {
        stopped = booked === null ? "another `adapt read` is at work" : `the next call could pass the cap${why === "" ? "" : ` (the last one failed: ${why})`}`;
        return null;
      }
      const { rest } = booked;
      const r = call(o.host, { model, system, input: text, rest }, o.env);
      // a program that says nothing about the cost, or zero, is counted as the worst: the caps have to hold
      const cost = !r.started ? 0 : r.usd !== null && r.usd > 0 ? Math.max(r.usd, LEAST) : most;
      money(() => spend(cost - most)); // if that can not be done, the worst stays counted
      usd += cost;
      if (r.started) calls++;
      if (r.ok) return r.text;
      why = r.why;
      if (!r.started) break;
    }
    stopped = `the call failed: ${why === "" ? "it could not be started" : why}`;
    return null;
  };

  const all = new Map(o.turns.map((t) => [t.n, t]));
  const groups = batches(o.turns, PER_CALL);
  // the second pass has to be paid for too
  const spare = (): number => (price === null ? 0 : worst(price, 20_000) * Math.max(1, Math.ceil(pool.length / PER_VERIFY)));
  for (const [i, batch] of groups.entries()) {
    if (stopped !== null) break;
    o.progress?.(`reading ${i + 1} of ${groups.length}`);
    const text = firstPass(batch, o.collects ?? {}, pool.map((p) => p.reading ?? p.do).slice(-40));
    const before = calls;
    const reply = ask(1, text, batch.length, spare());
    if (calls > before) sent += batch.length;
    if (reply === null) break;
    const found = parsed(reply, "candidates");
    if (found === null) drop("a reply that could not be read");
    const here = new Map(batch.map((t) => [t.n, t]));
    for (const raw of found ?? []) {
      proposed++;
      const c = shaped(raw);
      const found = c === null ? "not in the shape asked for" : vet(c, here);
      if (typeof found === "string") drop(found);
      else join(pool, found);
    }
  }
  const lasting = pool.filter((c) => {
    const keep = c.lasting === "said" || sessionsOf(c, all) >= 2;
    if (!keep) drop("said in one session only, and not for good");
    return keep;
  });
  // where the first pass stopped for the cap, the money kept back pays for the check of what was found; after a failed call nothing more is tried
  const halted = stopped;
  if (stopped?.startsWith("the next call") === true) stopped = null;
  const offers: Candidate[] = [];
  const asked = batches(lasting, PER_VERIFY);
  for (const [i, group] of asked.entries()) {
    if (stopped !== null) break;
    o.progress?.(`checking ${i + 1} of ${asked.length}`);
    const ids = new Set(group.flatMap((c) => c.quotes.slice(-QUOTES).map((q) => q.n)));
    const text = `{"candidates":${lines(group.map((c, k) => ({ id: k + 1, do: c.reading, where: c.where, turns: c.quotes.slice(-QUOTES).map((q) => ({ n: q.n, text: all.get(q.n)?.text })) })))}}`;
    const reply = ask(2, text, ids.size, 0);
    if (reply === null) break;
    const verdicts = parsed(reply, "verdicts") as { id?: unknown; answer?: unknown; path?: unknown }[] | null;
    group.forEach((c, k) => {
      const v = verdicts?.find((v) => v?.id === k + 1);
      if (v?.answer === "keep") offers.push(c);
      else if (v?.answer === "narrow" && typeof v.path === "string" && /^[\w.*?/{},-]{1,80}$/.test(v.path)) offers.push({ ...c, where: `path:${v.path}` });
      else drop("not kept by the second pass");
    });
  }
  const unchecked = lasting.length - offers.length - (dropped["not kept by the second pass"] ?? 0);
  if (unchecked > 0) dropped["not checked, because the send stopped"] = unchecked;
  return { offers, dropped, proposed, calls, sent, usd, stopped: stopped ?? halted };
}
