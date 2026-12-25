// The two groups that secrets.mjs pointed to, taken apart: PowerShell's own way to set a variable, and a key in a variable with a plain name.
// Run: node --no-warnings secrets2.mjs <src/adapt> [<src/adapt of another version> ...]      Made-up values only.
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const V = "kq7mz2xw9hb4tnd8";
const E = "$" + "env:";
const connector = (command, args, env) => ({ mcp: { command, args, ...(env ? { env } : {}) } });
const forms = [
  `${E}API_TOKEN='${V}'; npx -y @x/s`,
  `${E}API_TOKEN="${V}"; npx -y @x/s`,
  `${E}API_TOKEN = '${V}'; npx -y @x/s`,
  `${E}API_TOKEN = "${V}"; npx -y @x/s`,
  `${E}API_TOKEN='${V}'; node s.js`,
  `${E}DB_PASSWORD='${V}'; python s.py`,
  `${E}OPENAI_API_KEY='${V}'; uvx mcp-x`,
];
const X = {};
for (const t of forms) {
  X[`connector powershell -Command: ${t}`] = connector("powershell", ["-NoProfile", "-Command", t]);
  X[`connector pwsh -c:             ${t}`] = connector("pwsh", ["-c", t]);
  X[`hook with shell "powershell":  ${t}`] = { hook: t, shell: "powershell" };
}
X["sh -c, the same thing"] = connector("sh", ["-c", `export API_TOKEN='${V}'; npx -y @x/s`]);
X["cmd /c set"] = connector("cmd", ["/c", `set "API_TOKEN=${V}" && npx -y @x/s`]);
const names = ["TOK", "GITHUB_PAT", "JWT", "AUTH", "BEARER", "COOKIE", "SESSION", "CREDS", "OPENAI", "LINEAR", "SENTRY_DSN", "API_TOKEN", "SLACK_BOT", "OPENAI_KEY", "DB_PASS", "DB_PWD", "PASSPHRASE", "CLIENT_SECRET", "APIKEY"];
for (const n of names) X[`hook, header "Bearer $${n}", value in env`] = { hook: `curl -H "Authorization: Bearer $${n}" https://a.example.com`, env: { [n]: V } };
X["connector --header Authorization:Bearer ${AUTH}"] = connector("npx", ["-y", "mcp-remote", "https://m.example.com/sse", "--header", "Authorization:Bearer ${AUTH}"], { AUTH: V });
X["connector --token ${TOK}"] = connector("npx", ["-y", "@x/s", "--token", "${TOK}"], { TOK: V });

const all = {};
for (const at of process.argv.slice(2)) {
  const from = (f) => import(pathToFileURL(join(resolve(at), f)));
  const { world, put, look } = await from("testkit.ts");
  const { renderShort } = await from("output.ts");
  for (const [n, x] of Object.entries(X)) {
    const w = world();
    if (x.mcp) put(w.places.project, { ".mcp.json": JSON.stringify({ mcpServers: { a: x.mcp } }) });
    else put(w.places.project, { ".claude/settings.json": JSON.stringify({ ...(x.env ? { env: x.env } : {}), hooks: { Stop: [{ hooks: [{ type: "command", command: x.hook, ...(x.shell ? { shell: x.shell } : {}) }] }] } }) });
    const s = renderShort(await look(w));
    (all[n] ??= []).push(s.includes(V) ? "SHOWN " : "hidden");
    if (process.env.SHOW === n) console.log(s);
  }
}
for (const [n, r] of Object.entries(all)) console.log(r.join(" "), n.replaceAll(V, "<key>"));
