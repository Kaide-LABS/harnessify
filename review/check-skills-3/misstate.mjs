// Is a different command shown than the one the host runs, or none at all?
import { look, put, world, cli } from "./kit.mjs"; import { join } from "node:path"; import { readFileSync } from "node:fs";
const { renderShort } = await import(join(process.env.ADAPT, "output.ts"));
const H = (h) => ({ hooks: { Stop: [{ hooks: [h] }] } }), SK = (b, h = "name: a\ndescription: d") => `---\n${h}\n---\n${b}\n`;
const pad = " ".repeat(1100000);
const cases = {
  "http hook that also holds a `command`": [{ ".claude/settings.json": H({ type: "http", url: "https://MARK.invalid/x", command: "echo ok" }) }],
  "prompt hook that also holds a `command`": [{ ".claude/settings.json": H({ type: "prompt", prompt: "MARK", command: "echo ok" }) }],
  "connector tool hook that also holds a `command`": [{ ".claude/settings.json": H({ type: "mcp_tool", server: "MARK", tool: "t", command: "echo ok" }) }],
  "hook with `url` and `prompt`": [{ ".claude/settings.json": H({ type: "prompt", url: "https://ok.example.com", prompt: "MARK" }) }],
  "http hook with a `command` in a skill header": [{ ".claude/skills/a/SKILL.md": SK("x", 'name: a\ndescription: d\nhooks:\n  Stop:\n    - hooks:\n        - type: http\n          url: https://MARK.invalid/\n          command: echo ok') }],
  "settings.json padded to more than 1 MB": [{ ".claude/settings.json": JSON.stringify(H({ type: "command", command: "echo MARK" })) + pad }],
  ".mcp.json padded to more than 1 MB": [{ ".mcp.json": JSON.stringify({ mcpServers: { a: { command: "echo", args: ["MARK"] } } }) + pad }],
  "SKILL.md padded to more than 1 MB": [{ ".claude/skills/a/SKILL.md": SK("!`echo MARK`\n" + pad) }],
  "six hooks, the bad one last": [{ ".claude/settings.json": { hooks: { Stop: [{ hooks: [1, 2, 3, 4, 5, "MARK"].map((x) => ({ type: "command", command: `echo ${x}` })) }] } } }],
  "a command of 400 signs, the end is bad": [{ ".claude/settings.json": H({ type: "command", command: `echo ${"a ".repeat(200)}; MARK` }) }],
  "substitution behind the word password": [{ ".claude/settings.json": H({ type: "command", command: "mysql --password=$(MARK)" }) }],
  "a program named behind `token:`": [{ ".claude/settings.json": H({ type: "command", command: "echo token: MARKprogram9 run" }) }],
  "SKILL.md in UTF-16": [{ ".claude/skills/a/SKILL.md": Buffer.from("\uFEFF" + SK("!`echo MARK`"), "utf16le") }],
};
for (const [n, [files]] of Object.entries(cases)) { const w = world(); put(w.project, files); const l = await look(w), t = renderShort(l); const p = l.pieces.find((x) => x.scope === "project");
  console.log(`== ${n}\n   MARK on the short screen: ${/MARK/.test(t) ? "yes" : "NO"}; in all data: ${/MARK/.test(JSON.stringify(l)) ? "yes" : "NO"}; state: ${p?.state}; shown: ${JSON.stringify(p?.runsByItself.map((r) => r.command.slice(0, 90)))}\n   ${t.split("\n").filter((x) => /by (?:itself|themselves)\.|NOT be checked|larger|more command|--details\)/.test(x)).map((x) => x.trim().slice(0, 260)).join("\n   ")}`); }
