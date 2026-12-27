// Shared by the tests of lean: made-up session records, and the settings file of a made-up project.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { desk } from "../scout/testkit.ts";

export type Desk = ReturnType<typeof desk>;
export const FILE = ".claude/settings.local.json";
export const settings = (d: Desk): string => join(d.dir, FILE);
export const ago = (days: number): string => new Date(Date.now() - days * 86_400_000).toISOString();

export const call = (name: string, days = 1): object => ({ type: "assistant", timestamp: ago(days), message: { id: `c-${name}-${days}`, content: [{ type: "tool_use", id: "t", name, input: {} }] } });
export const said = (text: string, id: string, days = 1): object => ({ type: "assistant", timestamp: ago(days), message: { id, content: [{ type: "text", text }] } });
/** Writes one session record of Claude Code into the made-up home. */
export function session(d: Desk, name: string, lines: readonly (object | string)[], end = "\n"): void {
  const file = join(d.home, ".claude", "projects", `${name}.jsonl`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, lines.map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n") + end);
}
export const good = (r: { status: number | null; stdout: string; stderr: string }): string => {
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`);
  return r.stdout;
};
