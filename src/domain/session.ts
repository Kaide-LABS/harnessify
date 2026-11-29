// Build-turn session identity: the shape of a provider's caller-chosen conversation id support, the session a turn carries, and the one
// place session ids are generated. Pure apart from `node:crypto`'s random source. The per-provider table lives in
// `src/adapters/session-support.ts`, next to the adapters whose installed CLIs it was checked against.

import { randomBytes, randomUUID } from "node:crypto";

export const SESSION_SUPPORT_KINDS = ["caller-chosen", "none"] as const;
export type SessionSupportKind = (typeof SESSION_SUPPORT_KINDS)[number];

/** How one provider's build turn can carry a caller-chosen conversation id. */
export interface SessionSupport {
  readonly kind: SessionSupportKind;
  /** argv flag that starts a NEW session under the given id; null when kind is "none". */
  readonly createFlag: string | null;
  /** argv flag that reopens an EXISTING session by id; null when kind is "none". */
  readonly reopenFlag: string | null;
  /** The id shape this provider accepts. */
  readonly idFormat: "uuid" | "opencode" | null;
  /** Verbatim installed-help line(s) and version this was decided from, or why it is "none". */
  readonly evidence: string;
}

/** A turn's session, as handed to an adapter. "create" = new session under `id`; "reopen" = resume `id` (used from Phase 3). */
export interface TurnSession {
  readonly id: string;
  readonly mode: "create" | "reopen";
}

const OPENCODE_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const OPENCODE_ID_LENGTH = 26;
/** The largest multiple of 62 that fits in a byte (62 * 4 = 248): bytes at or above it are rejected so every character is equally likely. */
const OPENCODE_BYTE_LIMIT = 248;

/** `crypto.randomUUID()` for "uuid"; for "opencode": "ses_" + 26 chars from [0-9A-Za-z] drawn with `crypto.randomBytes` (rejection-sampled, no modulo bias). */
export function newSessionId(format: "uuid" | "opencode", rand: (n: number) => Buffer = randomBytes): string {
  if (format === "uuid") return randomUUID();
  let out = "";
  while (out.length < OPENCODE_ID_LENGTH) {
    for (const byte of rand(OPENCODE_ID_LENGTH * 2)) {
      if (byte >= OPENCODE_BYTE_LIMIT) continue;
      out += OPENCODE_ALPHABET[byte % OPENCODE_ALPHABET.length];
      if (out.length === OPENCODE_ID_LENGTH) break;
    }
  }
  return `ses_${out}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPENCODE_ID_RE = /^ses_[0-9A-Za-z]{26}$/;

/** True if `id` matches the format: RFC 4122 UUID (any version, lower or upper case) or /^ses_[0-9A-Za-z]{26}$/. */
export function isValidSessionId(format: "uuid" | "opencode", id: string): boolean {
  return format === "uuid" ? UUID_RE.test(id) : OPENCODE_ID_RE.test(id);
}
