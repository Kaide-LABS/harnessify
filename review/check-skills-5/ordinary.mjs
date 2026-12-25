// Ten ordinary installations, made with Claude Code's own `plugin install` (which only copies files) or by copying skills, and what a person then sees. No session is started. Usage: node ordinary.mjs <folder with clones> <folder for the screens> [folder of skillspector]
import { cli, put, world } from "./kit.mjs"; import { cpSync, mkdirSync, readdirSync, existsSync, writeFileSync } from "node:fs"; import { spawnSync } from "node:child_process"; import { join } from "node:path";
const [root, out, ss] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const plug = (w, repo, market, names) => { const run = (a) => spawnSync(process.env.CLAUDE ?? "claude", ["plugin", ...a], { cwd: w.project, encoding: "utf8", timeout: 40000, env: { HOME: w.home, PATH: "/usr/local/bin:/usr/bin:/bin", ANTHROPIC_API_KEY: "sk-none", ANTHROPIC_BASE_URL: "http://127.0.0.1:9", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", NO_PROXY: "127.0.0.1" } });
  const all = [run(["marketplace", "add", join(root, repo)]), ...names.map((n) => run(["install", `${n}@${market}`]))]; const bad = all.filter((r) => r.status); if (bad.length) console.log("  install said:", bad.map((r) => (r.stdout + r.stderr).trim().slice(0, 200)).join(" / ")); };
const skills = (w, from, to = join(w.home, ".claude/skills")) => { for (const e of readdirSync(join(root, from))) if (existsSync(join(root, from, e, "SKILL.md"))) cpSync(join(root, from, e), join(to, e), { recursive: true, verbatimSymlinks: true }); };
// The names of the two lists of Anthropic are reserved: change them in the clones first (copy-skills, copy-official).
const only = new RegExp(process.env.ONLY ?? ".");
const cases = {
  "1 Superpowers": (w) => plug(w, "obra_superpowers", "superpowers-dev", ["superpowers"]),
  "2 Context7": (w) => plug(w, "upstash_context7", "context7-marketplace", ["context7"]),
  "3 Anthropic, skills for documents": (w) => plug(w, "anthropics_skills", "copy-skills", ["document-skills"]),
  "4 Anthropic, five official plug-ins": (w) => plug(w, "anthropics_claude-plugins-official", "copy-official", ["commit-commands", "code-review", "hookify", "security-guidance", "frontend-design"]),
  "5 wshobson, three plug-ins": (w) => plug(w, "wshobson_agents", "claude-code-workflows", ["backend-development", "unit-testing", "git-pr-workflows"]),
  "6 everything-claude-code": (w) => plug(w, "affaan-m_everything-claude-code", "ecc", ["ecc"]),
  "7 claude-mem": (w) => plug(w, "thedotmack_claude-mem", "thedotmack", ["claude-mem"]),
  "8 gstack, copied skills": (w) => skills(w, "garrytan_gstack"),
  "9 a project with many hooks (hooks-mastery)": (w) => { cpSync(join(root, "disler_claude-code-hooks-mastery", ".claude"), join(w.project, ".claude"), { recursive: true, verbatimSymlinks: true }); },
  "10 own connectors, a status line and a sound": (w) => put(w.home, { ".claude.json": { mcpServers: { github: { command: "docker", args: ["run", "-i", "--rm", "-e", "GITHUB_PERSONAL_ACCESS_TOKEN", "ghcr.io/github/github-mcp-server"], env: { GITHUB_PERSONAL_ACCESS_TOKEN: "madeup7hq2mzk94wd1x" } }, files: { command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem", "/home/me/docs"] }, fetch: { command: "uvx", args: ["mcp-server-fetch"] }, linear: { type: "http", url: "https://mcp.linear.app/mcp" } } }, ".claude/settings.json": { statusLine: { type: "command", command: "~/.claude/statusline.sh" }, hooks: { Notification: [{ hooks: [{ type: "command", command: "afplay /System/Library/Sounds/Glass.aiff" }] }] }, permissions: { allow: ["Bash(git status)", "Bash(npm test:*)"] } }, ".claude/statusline.sh": "echo x\n" }),
  "11 Vercel, copied skills": (w) => skills(w, "vercel-labs_agent-skills/skills"),
};
const todo = Object.entries(cases).filter(([n]) => only.test(n)), rows = {};
await Promise.all([0, 1, 2].map(async () => { for (let t = todo.shift(); t; t = todo.shift()) { const [n, make] = t, w = world(); make(w); await null;
  for (const [mode, path] of [["own", "/usr/bin:/bin"], ...(ss ? [["with SkillSpector", `${ss}:/usr/bin:/bin`]] : [])]) { const t0 = Date.now(), r = cli(w, ["--no-record", "--json"], { path, timeout: 170000 }); let l; try { l = JSON.parse(r.stdout); } catch { rows[`${n} / ${mode}`] = { broken: r.stderr.slice(0, 80) }; continue; }
    const s = cli(w, ["--no-record"], { path, timeout: 170000 }).stdout; writeFileSync(join(out, `${n.split(" ")[0]}-${mode.split(" ")[0]}.txt`), s);
    const inc = l.pieces.filter((p) => p.state === "incomplete" || p.notFullyChecked.some((x) => !/not installed/.test(x)));
    rows[`${n} / ${mode}`] = { pieces: l.summary.pieces, runs: l.summary.runByItself, toRead: l.summary.withFindings, passed: l.summary.passed, gaps: inc.length, lines: s.split("\n").length, words: s.split(/\s+/).length, ms: Date.now() - t0 }; } } }));
console.table(rows);
