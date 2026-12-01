// Which provider CLIs can run a build turn under a conversation id OSA chooses before the spawn (and reopen it later).
//
// Verified on 2026-11-29 against the CLIs installed on the verifying machine, by running only `--help` and `--version` (no prompt):
// claude 2.1.211 (Claude Code), opencode v2.1.1, codex-cli 0.160.0, agy 1.5.19; copilot was not installed there. The `evidence` strings
// below quote the help lines verbatim. Re-check this table whenever a provider CLI is upgraded: a flag that disappears or changes meaning
// would otherwise make every build turn of that provider fail at spawn, or worse, attach it to the wrong conversation.
//
// Only claude-code and opencode-cli are enabled. Codex can resume only ids it generated itself, Antigravity's `--conversation` resumes
// only an existing conversation, and Copilot was not installed; none of them takes a caller-chosen id for a NEW session, so their build
// turns use the fallback (a new session for each turn; on resume, a new session on the kept files with a note).

import type { ProviderId } from "../domain/run.ts";
import type { SessionSupport } from "../domain/session.ts";

export const SESSION_SUPPORT: Readonly<Record<ProviderId, SessionSupport>> = {
  "claude-code": {
    kind: "caller-chosen",
    createFlag: "--session-id",
    reopenFlag: "--resume",
    idFormat: "uuid",
    evidence:
      "2.1.211 (Claude Code): \"--session-id <uuid>  Use a specific session ID for the conversation (must be a valid UUID)\"; " +
      "\"-r, --resume [value]  Resume a conversation by session ID, or open interactive picker with optional search term\"",
  },
  "opencode-cli": {
    kind: "caller-chosen",
    createFlag: "--session",
    reopenFlag: "--session",
    idFormat: "opencode",
    evidence: "opencode v2.1.1, `opencode run --help`: \"--session, -s string    Session ID to continue, or to create if it does not exist\"",
  },
  "codex-cli": {
    kind: "none",
    createFlag: null,
    reopenFlag: null,
    idFormat: null,
    evidence:
      "codex-cli 0.160.0, `codex exec --help`: \"resume  Resume a previous session by id or pick the most recent with --last\" " +
      "(ids Codex generated itself only; no flag to start a new session under a given id); " +
      "no caller-chosen id at spawn, so build turns use the fallback (new session on the kept files)",
  },
  "copilot-cli": {
    kind: "none",
    createFlag: null,
    reopenFlag: null,
    idFormat: null,
    evidence: "not installed on the verifying machine; no caller-chosen id at spawn, so build turns use the fallback (new session on the kept files)",
  },
  "antigravity-cli": {
    kind: "none",
    createFlag: null,
    reopenFlag: null,
    idFormat: null,
    evidence:
      "agy 1.5.19, `agy --help`: \"--conversation  Resume a previous conversation by ID\" (an existing conversation only; no flag to " +
      "start a new one under a given id); no caller-chosen id at spawn, so build turns use the fallback (new session on the kept files)",
  },
  "kiro-cli": {
    kind: "none",
    createFlag: null,
    reopenFlag: null,
    idFormat: null,
    evidence:
      "kiro-cli 3.8.0, `kiro-cli chat --help`: \"--resume-id <SESSION_ID>  Resume a specific conversation by session ID\" (ids Kiro generated " +
      "itself only; no flag to start a session under a given id); no caller-chosen id at spawn, so build turns use the fallback (new session on the kept files)",
  },
};

export function sessionSupportFor(provider: ProviderId): SessionSupport {
  return SESSION_SUPPORT[provider];
}
