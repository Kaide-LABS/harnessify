// Shared by the tests: made-up session records in the shape that Claude Code 2.1.358 writes. Names, texts and figures are invented.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { temp } from "../adapt/testkit.ts";
import type { Places } from "../adapt/inventory.ts";

export const T0 = Date.parse("2026-12-01T09:00:00Z");
export type Rec = Record<string, unknown>;

export interface Home {
  readonly places: Places;
  /** The folder with this project's records. */
  readonly records: string;
}
export const slug = (p: string): string => p.replace(/[^A-Za-z0-9]/g, "-");
export function home(): Home {
  const root = temp();
  for (const d of ["home/.claude", "project/.git", "managed"]) mkdirSync(join(root, d), { recursive: true });
  const project = join(root, "project");
  const records = join(root, "home", ".claude", "projects", slug(project));
  mkdirSync(records, { recursive: true });
  return { places: { home: join(root, "home"), project, managed: join(root, "managed"), env: {} }, records };
}

let n = 0;
/** Builds one session's records. Time moves on by a minute with each record unless told otherwise. */
export class Log {
  readonly out: Rec[] = [];
  readonly id: string;
  time: number;
  private readonly base: Rec;
  constructor(h: Home, start = T0, more: Rec = {}) {
    this.id = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
    this.time = start;
    this.base = { sessionId: this.id, cwd: h.places.project, version: "2.1.358", entrypoint: "cli", isSidechain: false, ...more };
  }
  add(r: Rec, seconds = 60): this {
    this.out.push({ ...this.base, uuid: `u${++n}`, timestamp: new Date(this.time).toISOString(), ...r });
    this.time += seconds * 1000;
    return this;
  }
  attach(a: Rec, more: Rec = {}): this {
    return this.add({ type: "attachment", attachment: a, ...more }, 0);
  }
  /** The tool names of servers: 100 characters for each server. */
  servers(...names: string[]): this {
    const tools = names.map((s) => `mcp__${s.replace(/[^A-Za-z0-9_-]/g, "_")}__tool`);
    return this.attach({ type: "deferred_tools_delta", addedNames: ["CronList", ...tools], addedLines: ["CronList", ...tools.map((t) => t.padEnd(99, "x"))], removedNames: [] });
  }
  skills(...names: string[]): this {
    return this.attach({ type: "skill_listing", names, content: names.map((s) => `- ${s}: `.padEnd(299, "d")).join("\n"), isInitial: true, skillCount: names.length });
  }
  say(text: string, more: Rec = {}): this {
    return this.add({ type: "user", message: { role: "user", content: text }, ...more });
  }
  /** One answer. `usage` = input, five-minute write, one-hour write, read, output. Several blocks become several records with one id, as the host writes them. */
  answer(usage: readonly [number, number, number, number, number], blocks: Rec[] = [{ type: "text", text: "ok" }], more: Rec = {}, seconds = 60): this {
    const [input_tokens, w5, w1, cache_read_input_tokens, output_tokens] = usage;
    const id = `msg_${++n}`;
    for (const b of blocks)
      this.add({ type: "assistant", requestId: `req_${id}`, message: { id, role: "assistant", model: "claude-opus-5-5", content: [b], usage: { input_tokens, cache_creation_input_tokens: w5 + w1, cache_read_input_tokens, output_tokens, cache_creation: { ephemeral_5m_input_tokens: w5, ephemeral_1h_input_tokens: w1 } } }, ...more }, 0);
    this.time += seconds * 1000;
    return this;
  }
  save(h: Home, rel = `${this.id}.jsonl`): string {
    return save(h, rel, this.out);
  }
}
export function save(h: Home, rel: string, recs: readonly unknown[]): string {
  const to = join(h.records, ...rel.split("/"));
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, recs.map((r) => `${typeof r === "string" ? r : JSON.stringify(r)}\n`).join(""));
  return to;
}
export const tool = (name: string, input: Rec = {}): Rec => ({ type: "tool_use", id: `toolu_${++n}`, name, input });

/** Every file below a folder with a fingerprint of its content. */
export function fingerprints(dir: string): Record<string, string> {
  return Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort().map((p) => [p, createHash("sha256").update(readFileSync(p)).digest("hex")]));
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
/** Runs a real command as a person would, with the made-up home folder. */
export function run(h: Home, script: string, ...args: string[]): { readonly code: number | null; readonly out: string; readonly err: string } {
  const env = { ...process.env, HOME: h.places.home, USERPROFILE: h.places.home };
  for (const k of Object.keys(env)) if (/^(?:CLAUDE|HFY|ADAPT)/.test(k)) delete (env as Record<string, unknown>)[k];
  const r = spawnSync(process.execPath, ["--no-warnings", join(ROOT, script), ...args], { cwd: h.places.project, env, encoding: "utf8", maxBuffer: 1 << 28 });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
