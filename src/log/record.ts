// Writes signal records in the envelope of docs/recommender/EVENT_FORMAT.md, section 2: one line each, only ever appended, readable by this person alone, never sent.

import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, chmodSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MAX_RECORD = 8 * 1024;
const DAYS = 180;

export interface LocalIds {
  readonly person: string;
  readonly project: string;
  /** Proves that a file in the project was written here. */
  readonly owner: string;
}
export interface SignalRecord {
  readonly kind: "start.session";
  readonly at: Date;
  readonly session: string;
  readonly ref: string | null;
  readonly body: Readonly<Record<string, unknown>>;
}

const folder = (home: string): string => join(home, ".hfy", "log");
const real = (p: string): boolean => {
  try {
    return !lstatSync(p).isSymbolicLink();
  } catch {
    return true;
  }
};

/** Random ids of this computer. The project's id comes from a random secret and its path, so the path is written nowhere. Null when there are none yet and `create` is false. */
export function localIds(home: string, project: string, create: boolean): LocalIds | null {
  const path = join(folder(home), "ids.json");
  const read = (): LocalIds | null => {
    try {
      const v = JSON.parse(readFileSync(path, "utf8")) as { person?: unknown; secret?: unknown };
      if (typeof v.person !== "string" || !/^p_[0-9a-f]{8}$/.test(v.person) || typeof v.secret !== "string" || v.secret.length < 32) return null;
      const h = createHash("sha256").update(`${v.secret}\n${project}`).digest("hex");
      return { person: v.person, project: `proj_${h.slice(0, 8)}`, owner: h.slice(8, 40) };
    } catch {
      return null;
    }
  };
  const have = read();
  if (have !== null || !create) return have;
  try {
    if (!real(join(home, ".hfy")) || !real(folder(home))) return null;
    mkdirSync(folder(home), { recursive: true, mode: 0o700 });
    writeFileSync(path, `${JSON.stringify({ person: `p_${randomBytes(4).toString("hex")}`, secret: randomBytes(24).toString("hex") })}\n`, { mode: 0o600, flag: "wx" });
  } catch {
    /* another run may have been first */
  }
  return read();
}

let counter = 0;
/** Sortable by time, unique. */
function signalId(now: Date): string {
  counter = (counter + 1) % 46656;
  return `sig_${now.getTime().toString(36).padStart(9, "0")}${counter.toString(36).padStart(3, "0")}${randomBytes(5).toString("hex")}`;
}

export function envelope(r: SignalRecord, ids: LocalIds, now: Date): string | null {
  const line = JSON.stringify({
    v: 1, id: signalId(now), kind: r.kind, schema: `${r.kind}@1`, at: r.at.toISOString(), span: null, recorded_at: now.toISOString(),
    subject: { person: ids.person, project: ids.project, session: r.session, host: "claude-code" },
    source: { adapter: "hfy.start", adapter_version: "0.1.0", origin: "transcript", ref: r.ref },
    basis: "observed", author: "host", confidence: 1, body: r.body, text: null, redactions: 0, sensitivity: "medium",
    consent: { grant: null, may_leave: "never" }, expires_at: new Date(now.getTime() + DAYS * 86_400_000).toISOString(), derived_from: [], exposure: [],
  });
  return Buffer.byteLength(line) > MAX_RECORD ? null : line;
}

/** False when the log could not be written. A record over 8 KB is refused, as the format asks. */
export function appendRecords(home: string, ids: LocalIds, records: readonly SignalRecord[], now: Date): boolean {
  if (records.length === 0) return true;
  const path = join(folder(home), "signals.jsonl");
  try {
    if (![join(home, ".hfy"), folder(home), path].every(real)) return false;
    mkdirSync(folder(home), { recursive: true, mode: 0o700 });
    const lines = records.map((r) => envelope(r, ids, now));
    appendFileSync(path, lines.flatMap((l) => (l === null ? [] : [`${l}\n`])).join(""), { mode: 0o600 });
    if (process.platform !== "win32") chmodSync(path, 0o600);
    return lines.every((l) => l !== null);
  } catch {
    return false;
  }
}
