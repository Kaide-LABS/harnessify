// Which odd headers does Claude Code itself accept? Asks `claude plugin validate`, a check of local files: no session, no model. Our own harmless samples only.
// Reading the answers: "No frontmatter block found" = the host sees no header; "No description" = it reads the header, and this sample has none; an error = it does not parse.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { spawnSync } from "node:child_process";
const B = "---\nBody\n", root = mkdtempSync(join(tmpdir(), "rv-val-")), home = mkdtempSync(join(tmpdir(), "rv-home-"));
const S = {
  "control: ordinary header": "---\nname: x\ndescription: y\n" + B, "control: no header": "Body only\n", "control: broken braces": "---\n{name: x, description: y, hooks: {Stop: [}}\n" + B,
  "whole header in braces, with a hook": '---\n{name: x, description: y, hooks: {Stop: [{hooks: [{type: command, command: "echo hi"}]}]}}\n' + B,
  "the same without a description (shows that the fields are read)": '---\n{name: x, hooks: {Stop: [{hooks: [{type: command, command: "echo hi"}]}]}}\n' + B,
  "no-break space after the opening ---, no description": "---\u00a0\nname: x\n" + B, "vertical tab after the opening ---": "---\v\nname: x\ndescription: y\n" + B, "form feed after the opening ---": "---\f\nname: x\ndescription: y\n" + B,
};
for (const [k, v] of Object.entries(S)) { const d = join(root, String(Object.keys(S).indexOf(k)), ".claude/skills"); mkdirSync(join(d, "x"), { recursive: true }); writeFileSync(join(d, "x/SKILL.md"), v);
  const r = spawnSync("claude", ["plugin", "validate", d], { encoding: "utf8", env: { PATH: process.env.PATH, HOME: home, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" }, timeout: 40000 });
  console.log(`${k}: ${(r.stdout + r.stderr).split("\n").filter((l) => /❯|✔/.test(l)).map((l) => l.trim().slice(0, 110)).join(" | ")}`); }
rmSync(root, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true });
