// The gate that every record passes before it is stored. It believes a source nothing: the manifest says who may have written what, which fields there are, and how long a record is
// kept; all text goes through the filter. Whatever does not fit is refused whole.

import { createHmac } from "node:crypto";
import { filter } from "./filter.ts";
import type { Draft, Envelope, Manifest, Value } from "./types.ts";

export const MAX_BYTES = 8192;
const DAY = 86_400_000;

/** The manifest itself is checked as well: the person reads it before saying yes. */
export function checkManifest(m: Manifest): void {
  if (!/^[a-z][a-z0-9-]{0,30}$/.test(m.name) || [m.version, m.host, m.collects, m.used_for].some((s) => typeof s !== "string" || s.trim() === "")) throw new Error("a source has to state its name, version, host, what it collects and what that is used for");
  for (const e of m.emits) if (!/^[a-z]+(?:\.[a-z_]+)+$/.test(e.kind) || e.authors.length === 0 || !(e.days > 0)) throw new Error(`the source ${m.name} describes ${e.kind} incompletely`);
}

export interface Subject { readonly person: string; readonly project: string; readonly grant: string; readonly key: string; readonly names: readonly string[] }

export const idOf = (key: string, draft: string): string => `sig_${createHmac("sha256", key).update(draft).digest("hex").slice(0, 20)}`;

/** For comparing only: the same name gives the same fingerprint on this computer, and nothing elsewhere. */
export const printOf = (key: string, text: string): string => `x${createHmac("sha256", key).update(text).digest("hex").slice(0, 12)}`;
/** What a source hands over beside the text is a name or a number: one word, no sentence. Names are chosen by others too, so this is asked of every one. */
const NAME = /^[\w.:@/+[\]-]{0,100}$/;

export function seal(d: Draft, m: Manifest, s: Subject, now = Date.now()): Envelope {
  const rule = m.emits.find((e) => e.kind === d.kind);
  if (rule === undefined) throw new Error(`the source ${m.name} did not say that it records ${d.kind}`);
  if (!rule.authors.includes(d.author)) throw new Error(`the source ${m.name} may not name "${d.author}" as the writer of ${d.kind}`);
  const at = Date.parse(d.at);
  if (Number.isNaN(at)) throw new Error("a record without a time");
  if ([d.session, d.ref].some((s) => s !== undefined && !/^[\w:.-]{0,100}$/.test(s))) throw new Error("a number that is not one");
  let redactions = 0;
  const clean = (text: string): string => {
    const f = filter(text, s.names, true);
    redactions += f.count;
    return f.text;
  };
  const body: Record<string, Value> = {};
  for (const [name, value] of Object.entries(d.body)) {
    if (value !== null && typeof value !== rule.fields[name]) throw new Error(`the source ${m.name} did not say that ${d.kind} has the field "${name}" of this type`);
    if (typeof value === "string" && !NAME.test(value)) throw new Error(`the field "${name}" of ${d.kind} is not a name`);
    body[name] = typeof value === "string" ? clean(value) : value;
  }
  let text = d.text ?? null;
  if (text !== null) {
    if (!rule.text) throw new Error(`the source ${m.name} did not say that ${d.kind} holds text`);
    const f = filter(text, s.names);
    redactions += f.count;
    // mostly secret: what is left says little and may say too much
    text = f.taken * 2 > text.length ? null : f.text;
  }
  const record: Envelope = {
    v: 1,
    id: idOf(s.key, d.key),
    kind: d.kind,
    schema: `${d.kind}@${rule.version}`,
    at: new Date(at).toISOString(),
    span: null,
    recorded_at: new Date(now).toISOString(),
    subject: { person: s.person, project: s.project, ...(d.session === undefined ? {} : { session: d.session }), host: m.host },
    source: { adapter: m.name, adapter_version: m.version, origin: d.origin, ref: d.ref ?? null },
    basis: rule.basis,
    author: d.author,
    confidence: Math.min(1, Math.max(0, d.confidence ?? 1)),
    body,
    text,
    redactions,
    sensitivity: rule.sensitivity,
    consent: { grant: s.grant, may_leave: rule.may_leave },
    expires_at: new Date(at + rule.days * DAY).toISOString(),
    derived_from: [],
    exposure: [],
  };
  if (Buffer.byteLength(JSON.stringify(record)) > MAX_BYTES) throw new Error("a record over 8 KB");
  return record;
}
