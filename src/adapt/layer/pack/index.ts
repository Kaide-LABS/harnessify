// Starts the look at a pack in a guarded process, and adds what only this side can know: which tools are on this computer and what `check-skills` says of each part.

import { statSync } from "node:fs";
import { basename, delimiter, join } from "node:path";
import { computerOf } from "../../place.ts";
import { Checker } from "../../pool.ts";
import { aboveLow } from "../../states.ts";
import { showDeep } from "../../text.ts";
import type { Finding, Piece } from "../../types.ts";
import { fileURLToPath } from "node:url";
import type { Host } from "./kinds.ts";
import type { Asked, PackLook } from "./look.ts";

const WORKER = fileURLToPath(new URL("./worker.ts", import.meta.url));
const NOTHING: Omit<PackLook, "name" | "host"> = { schema: 1, starters: [], doubts: [], connectors: [], parts: [], files: [], text: { all: 0, loose: 0 }, loose: [], closed: [], links: [], programs: { prompts: 0, characters: 0, files: [] }, inTests: 0, unfinished: [] };

export interface FullLook extends PackLook {
  /** Tools that parts need and that are not on this computer. */
  readonly missingTools: readonly string[];
  /** By the id of the part; only with `check`. Our own checks alone, without the second checker. */
  readonly checks?: Readonly<Record<string, { readonly findings: readonly Finding[]; readonly unfinished: readonly string[] }>>;
}
export interface Options {
  readonly root: string;
  readonly host?: Host;
  readonly check?: boolean;
  readonly limitMs?: number;
  readonly env?: NodeJS.ProcessEnv;
  readonly limits?: Asked["limits"];
}

export async function lookPack(o: Options): Promise<FullLook> {
  const asked: Asked = { root: o.root, name: basename(o.root), host: o.host ?? "claude-code", ...(o.limits === undefined ? {} : { limits: o.limits }) };
  // the pool hands on what it is given and gives back what the process answers
  const guard = new Checker(o.limitMs ?? 58_000, WORKER);
  let look: PackLook;
  try {
    look = { ...NOTHING, name: asked.name, host: asked.host, ...((await guard.check(asked as unknown as Piece)) as unknown as Partial<PackLook>) };
  } finally {
    guard.close();
  }
  const tools = [...new Set(look.parts.flatMap((p) => p.needs.filter((n) => n.what === "tool").map((n) => n.name)))];
  const missingTools = tools.filter((t) => !isHere(t, o.env ?? process.env));
  const checks = o.check === true ? await checkParts(o.root, look) : undefined;
  return showDeep({ ...look, missingTools, ...(checks === undefined ? {} : { checks }) });
}

/** Only asked for, never started. */
function isHere(tool: string, env: NodeJS.ProcessEnv): boolean {
  const ends = process.platform === "win32" ? [".exe", ".cmd", ".bat", ".ps1"] : [""];
  return (env.PATH ?? env.Path ?? "").split(delimiter).some((d) => d !== "" && computerOf(d) === null && ends.some((e) => statSync(join(d, tool + e), { throwIfNoEntry: false })?.isFile() === true));
}

async function checkParts(root: string, look: PackLook): Promise<NonNullable<FullLook["checks"]>> {
  const out: Record<string, { findings: Finding[]; unfinished: readonly string[] }> = {};
  const checker = new Checker(10_000);
  const end = Date.now() + 5 * 60_000;
  try {
    for (const p of look.parts) {
      if (p.id !== p.path) continue;
      const skill = /\/skill\.md$/i.test(p.path);
      const piece: Piece = { id: p.id, kind: skill ? "skill" : p.kind === 3 ? "agent" : "command", name: p.name, scope: "given", path: join(root, ...(skill ? p.path.split("/").slice(0, -1) : p.path.split("/"))), shape: skill ? "folder" : "file", publicSource: false, on: true };
      const r = Date.now() > end ? { findings: [], unfinished: ["there was no time for this part"] } : await checker.check(piece);
      out[p.id] = { findings: r.findings.filter((f) => aboveLow(f.severity)), unfinished: r.unfinished };
    }
  } finally {
    checker.close();
  }
  return out;
}
