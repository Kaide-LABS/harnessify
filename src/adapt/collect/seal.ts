// The gate that every record passes before it is stored. It believes a source nothing: form.ts says which kinds, fields and values there are. Whatever does not fit is refused whole.

import { createHmac } from "node:crypto";
import { KINDS, line } from "./form.ts";
import type { Draft, Envelope, Manifest } from "./types.ts";

const DAY = 86_400_000;

/** The manifest itself is checked as well: the person reads it before saying yes. */
export function checkManifest(m: Manifest): void {
  if (!/^[a-z][a-z0-9-]{0,30}$/.test(m.name) || [m.collects, m.used_for].some((s) => typeof s !== "string" || s.trim() === "")) throw new Error("a source has to state its name, what it collects and what that is used for");
  for (const kind of m.emits) if (!Object.hasOwn(KINDS, kind)) throw new Error(`the source ${m.name} names a kind of event that form.ts does not have`);
}

export const idOf = (key: string, draft: string): string => `sig_${createHmac("sha256", key).update(draft).digest("hex").slice(0, 20)}`;
/** For comparing only: the same name gives the same fingerprint on this computer, and nothing elsewhere. */
export const printOf = (key: string, text: string): string => createHmac("sha256", key).update(text).digest("hex").slice(0, 12);

export function seal(d: Draft, m: Manifest, key: string): Envelope {
  if (!m.emits.includes(d.kind)) throw new Error(`the source ${m.name} did not say that it records this kind of event`);
  const at = Date.parse(d.at);
  if (Number.isNaN(at)) throw new Error("a record without a time");
  const print = (id: string | undefined): string | null => (id === undefined || id === "" ? null : printOf(key, id));
  const record: Envelope = {
    v: 2, id: idOf(key, d.key), kind: d.kind, at: new Date(at).toISOString(), expires_at: new Date(at + (KINDS[d.kind]?.days ?? 0) * DAY).toISOString(),
    by: m.name, author: d.author, session: print(d.session), turn: print(d.turn), body: d.body,
  };
  line(record);
  return record;
}
