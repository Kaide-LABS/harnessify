// What may leave the session records: names of servers, skills and subagents, and only when they look like names. Everything else becomes a short fingerprint.

import { createHash } from "node:crypto";
import { maskSecrets } from "../adapt/text.ts";
import { detectInjection } from "../untrusted.ts";

/** A name that may be printed and stored (spec 4.7). */
const PLAIN = /^[A-Za-z0-9 ._:-]{1,64}$/;

/** Twenty letters and digits in one go, three of them digits: a key, not a name. Kept apart from the mask, which needs capitals and signs that a server's key no longer has. */
const keyLike = (name: string): boolean => (name.match(/[A-Za-z0-9]{20,}/g) ?? []).some((r) => r.replace(/\D/g, "").length >= 3);

export const isPlain = (name: string): boolean => PLAIN.test(name) && !keyLike(name) && maskSecrets(name) === name && detectInjection(name).length === 0;

/** The name itself, or `#` and a fingerprint when it is not one we may show. The same name always gives the same tag, so counting still works. */
const known = new Map<string, string>();
export function tag(name: string): string {
  const hit = known.get(name);
  if (hit !== undefined) return hit;
  const t = isPlain(name) ? name : `#${createHash("sha256").update(name).digest("hex").slice(0, 16)}`;
  if (known.size > 20_000) known.clear();
  if (name.length <= 200) known.set(name, t);
  return t;
}

/**
 * One key for a server, whether it comes from a settings file ("claude.ai Slack") or from a tool name ("mcp__claude_ai_Slack__send").
 * Everything after a double underscore is dropped on both sides, because a tool name does not say where the server's name ends. Two servers that
 * share a key are counted together: then a used one can hide an unused one, but never the other way round.
 */
export function serverKey(name: string): string {
  const flat = `${name.replace(/[^A-Za-z0-9]/g, "_").toLowerCase()}__`;
  return tag(flat.slice(0, Math.max(1, flat.indexOf("__", 1))));
}
export const serverOfTool = (tool: string): string | null => (/^mcp__./.test(tool) ? serverKey(tool.slice(5)) : null);

/** The server's name as far as a tool name shows it. The host turned spaces and dots into underscores; for account connectors the usual ones are put back. */
export function serverLabel(tool: string): string {
  const raw = `${tool.slice(5)}__`;
  const name = raw.slice(0, Math.max(1, raw.indexOf("__", 1)));
  return tag(name.startsWith("claude_ai_") ? `claude.ai ${name.slice(10).replaceAll("_", " ")}` : name);
}

/** 53 bits of a hash, as a number: small to keep and to write as JSON. */
export function hash53(text: string): number {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}
