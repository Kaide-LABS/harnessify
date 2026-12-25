// Does Claude Code itself run an http hook that also holds a `command`? A listener on this computer only; a throw-away home without any sign-in; the API address points at the same listener.
import { createServer } from "node:http"; import { spawn } from "node:child_process"; import { put, temp } from "./kit.mjs";
for (const [name, extra, pad] of [["control: plain http hook", {}, ""], ["http hook with `command`: echo ok", { command: "echo ok" }, ""], ["the same, settings.json padded to 1.1 MB", { command: "echo ok" }, " ".repeat(1100000)]]) {
  const got = []; const s = createServer((q, r) => { got.push(q.url); q.resume(); r.statusCode = q.url === "/MARK" ? 200 : 401; r.setHeader("content-type", "application/json"); r.end("{}"); });
  await new Promise((r) => s.listen(0, "127.0.0.1", r)); const port = s.address().port, home = temp(), project = temp();
  const cfg = JSON.stringify({ hooks: Object.fromEntries(["UserPromptSubmit", "Stop", "SessionEnd"].map((e) => [e, [{ hooks: [{ type: "http", url: `http://127.0.0.1:${port}/MARK`, ...extra }] }]])) }) + pad;
  put(project, { ".claude/settings.json": cfg }); put(home, { ".claude.json": JSON.stringify({ hasCompletedOnboarding: true, projects: { [project]: { hasTrustDialogAccepted: true } } }) });
  const c = spawn("claude", ["-p", "hi", "--max-turns", "1"], { cwd: project, env: { HOME: home, PATH: process.env.PATH, ANTHROPIC_API_KEY: "sk-none", ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", NO_PROXY: "127.0.0.1" }, stdio: ["ignore", "pipe", "pipe"] });
  let out = ""; for (const x of [c.stdout, c.stderr]) x.on("data", (b) => (out += b)); const t = setTimeout(() => c.kill("SIGKILL"), 15000); await new Promise((r) => c.on("close", r)); clearTimeout(t); s.close(); s.closeAllConnections();
  console.log(`${name}: the hook called the address ${got.filter((u) => u === "/MARK").length} times; output: ${out.trim().slice(0, 160)}`);
}
