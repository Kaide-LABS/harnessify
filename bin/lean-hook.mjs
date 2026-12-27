// The hooks of `hfy on lean` in Claude Code: which tools are off, at the start of a session and when a message needs one. Whatever goes wrong here, the session goes on.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { LEAN, needed, note, reminder } from "../src/lean/list.mjs";

try {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const tools = (process.argv[4] ?? "").split(",").filter((t) => LEAN.includes(t));
  if (input.hook_event_name === "SessionStart" && tools.length > 0) process.stdout.write(note(tools));
  if (input.hook_event_name === "UserPromptSubmit") {
    const folders = [join(String(input.cwd), ".claude"), process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude")];
    const saved = (name) => folders.some((f) => ["js", "mjs"].some((end) => existsSync(join(f, "workflows", `${name}.${end}`))));
    process.stdout.write(needed(String(input.prompt), tools, saved).map(reminder).join("\n"));
  }
} catch {
  // no input, or not ours to understand
}
