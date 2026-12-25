// 100 usual ways of setting a key in PowerShell and cmd: is the key on the short screen, in --details or in --json?
// Run: node --no-warnings keys.mjs <src/adapt> [<src/adapt of an older version> ...]     Made-up keys only; nothing is started.
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
const J = JSON.stringify;
const RANDOM = "vq3nz8rt5kd2wm7x", WORDS = "Harbour-Lamp-73", HEX = "9f3b1c7e5a2d4f608b1e", GUID = "3f2c9a71-5be4-4d08-9c1f-7ab26e04d5c3", B64 = "Zm9vYmFy+k9/Q2x7dA==", LETTERS = "correcthorsebattery", MARKS = "Tr0ub4dor!x9";
const P = []; // [text, key, kind]
const ps = (t, k = RANDOM) => P.push([t, k, "ps"]);
const cmd = (t, k = RANDOM) => P.push([t, k, "cmd"]);
// the usual names, in quotes, before a usual program (20)
for (const n of ["GITHUB_TOKEN", "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "DB_PASSWORD", "AWS_SECRET_ACCESS_KEY", "NOTION_TOKEN", "STRIPE_SECRET_KEY", "PGPASSWORD", "AZURE_CLIENT_SECRET", "NPM_TOKEN"]) ps(`$env:${n}='#'; npx -y @x/server`), ps(`$env:${n} = "#"; node server.js`);
// other values (18)
for (const k of [WORDS, HEX, GUID, B64, LETTERS, MARKS]) ps(`$env:API_KEY='#'; python -m srv`, k), ps(`$env:API_KEY = "#"; uvx srv`, k), cmd(`set "API_KEY=#" && node s.js`, k);
// spelling (14)
ps("$Env:API_TOKEN='#';npx -y srv"); ps("$ENV:API_TOKEN=\"#\";npx -y srv"); ps("${env:API_TOKEN}='#'; npx srv"); ps('${Env:API_TOKEN} = "#"; npx srv'); ps("$env:API_TOKEN   =   '#'  ;  npx srv"); ps("$env:API_TOKEN=#; npx srv"); ps("$env:API_TOKEN = #; npx srv"); ps("$env:api_token='#'\nnpx srv"); ps("$env:API_TOKEN='#'"); ps("$token='#'; npx srv --token $token"); ps("$apiKey = '#'; $env:API_KEY = $apiKey; node s.js"); ps("[string]$env:API_TOKEN='#'; npx srv"); ps("$script:password = '#'; node s.js"); ps("$env:API_TOKEN+='#'; npx srv");
// round it (16)
ps("& { $env:API_TOKEN='#'; npx srv }"); ps("&{$env:API_TOKEN='#';npx srv}"); ps("if (-not $env:API_TOKEN) { $env:API_TOKEN='#' }; npx srv"); ps("try { $env:API_TOKEN='#'; npx srv } finally { $env:API_TOKEN='' }"); ps("cd C:\\srv; $env:API_TOKEN='#'; node s.js"); ps("Set-Location C:\\srv; $env:API_TOKEN='#'; .\\run.ps1"); ps("$env:PORT='3000'; $env:API_TOKEN='#'; node s.js"); ps("$env:API_TOKEN='#'; $env:PORT='3000'; node s.js"); ps("$env:API_TOKEN='#'; & 'C:\\Program Files\\srv\\srv.exe' --stdio"); ps("$env:API_TOKEN='#'; Start-Process node -ArgumentList s.js"); ps("$env:API_TOKEN='#' ; node s.js | Out-Null"); ps("$env:API_TOKEN='#'\r\nnode s.js"); ps("$ErrorActionPreference='Stop'; $env:API_TOKEN='#'; npx srv"); ps("$env:API_TOKEN='#'; $env:DB_PASSWORD='#'; node s.js"); ps("Write-Host start; $env:API_TOKEN=\"#\"; node s.js"); ps("$env:API_TOKEN='#'; docker run -e API_TOKEN img");
// used at once (8)
ps("$env:API_TOKEN='#'; curl.exe -H \"Authorization: Bearer $env:API_TOKEN\" https://a.example.com"); ps("$h = @{ Authorization = 'Bearer #' }; irm https://a.example.com -Headers $h"); ps("irm https://a.example.com -Headers @{ 'X-Api-Key' = '#' }"); ps("irm https://a.example.com -Headers @{Authorization='Bearer #'}"); ps("$env:API_TOKEN='#'; gh auth status"); ps("npx srv --api-key '#'"); ps("npx srv --token=#"); ps("$pwd1 = '#'; $password = '#'; node s.js");
// names that say nothing (6)
for (const n of ["JWT", "OPENAI", "LINEAR", "CREDS", "SENTRY", "COOKIE"]) ps(`$env:${n}='#'; node s.js`);
// cmd (18)
cmd("set API_TOKEN=#&& npx srv"); cmd("set API_TOKEN=# && npx srv"); cmd('set "API_TOKEN=#"&& npx srv'); cmd('set "API_TOKEN=#" & npx srv'); cmd("set API_TOKEN=#&npx srv"); cmd("SET API_TOKEN=#&&node s.js"); cmd("Set Api_Token=#&& node s.js"); cmd("@set API_TOKEN=#&& node s.js"); cmd("set PORT=3000&& set API_TOKEN=#&& node s.js"); cmd("set API_TOKEN=#&& set PORT=3000&& node s.js"); cmd("cd /d C:\\srv && set API_TOKEN=#&& node s.js"); cmd("set OPENAI_API_KEY=#&& python s.py"); cmd("set DB_PASSWORD=#&& node s.js", WORDS); cmd("set DB_PASSWORD=#&& node s.js", LETTERS); cmd("(set API_TOKEN=#) && node s.js"); cmd("set API_TOKEN=#&& call run.cmd"); cmd("set API_TOKEN=#&& npx srv --token %API_TOKEN%"); cmd('setlocal & set "API_TOKEN=#" & node s.js');

const hook = (command, shell) => ({ ".claude/settings.json": J({ hooks: { SessionStart: [{ hooks: [{ type: "command", command, ...(shell ? { shell } : {}) }] }] } }) });
const mcp = (command, ...args) => ({ ".mcp.json": J({ mcpServers: { a: { command, args } } }) });
const places = (t, kind) => kind === "ps"
  ? { "connector powershell -Command": mcp("powershell", "-NoProfile", "-Command", t), "connector pwsh -c": mcp("pwsh", "-c", t), "hook, shell powershell": hook(t, "powershell"), "hook, powershell -Command": hook(`powershell -NoProfile -Command ${J(t)}`), "skill, !`..`": { ".claude/skills/a/SKILL.md": `---\nname: a\ndescription: d\n---\n!\`${t.replaceAll("\n", "; ")}\`\n` } }
  : { "connector cmd /c": mcp("cmd", "/c", t), "connector cmd.exe /d /s /c": mcp("cmd.exe", "/d", "/s", "/c", t), "hook, cmd /c": hook(`cmd /c ${J(t)}`), "hook, as it is": hook(t) };
const versions = await Promise.all(process.argv.slice(2).map(async (at) => { const f = (n) => import(pathToFileURL(join(resolve(at), n))); return { ...(await f("testkit.ts")), ...(await f("output.ts")) }; }));
const jobs = P.flatMap(([t, k, kind], i) => Object.entries(places(t.replaceAll("#", () => k), kind)).map(([where, files]) => ({ i, t, k, where, files })));
let at = 0; const rows = [];
await Promise.all(Array.from({ length: 4 }, async () => { while (at < jobs.length) { const j = jobs[at++]; const shown = [];
  for (const v of versions) { const w = v.world(); v.put(w.places.project, j.files); const l = await v.look(w); const parts = [j.k, ...(j.k === B64 ? ["Zm9vYmFy"] : []), ...(j.k === MARKS ? ["Tr0ub4dor"] : [])];
    const has = (s) => parts.some((p) => s.includes(p)); shown.push([has(v.renderShort(l)), has(v.renderDetails(l)), has(J(l))].map((x) => (x ? "S" : "-")).join("")); }
  rows.push({ ...j, shown }); } }));
rows.sort((a, b) => a.i - b.i);
console.log(`${P.length} forms, ${jobs.length} cases. Columns: versions; signs: short screen, --details, --json; S = the key is shown`);
versions.forEach((_, v) => console.log(`version ${v + 1}: cases with the key anywhere ${rows.filter((r) => r.shown[v].includes("S")).length}, forms ${new Set(rows.filter((r) => r.shown[v].includes("S")).map((r) => r.i)).size}`));
for (const r of rows) if (r.shown[0].includes("S")) console.log(r.shown.join(" "), [...r.shown[0]].some((c, n) => c === "S" && r.shown.slice(1).some((o) => o[n] === "-")) ? "CAME BACK" : "as before ", `[${r.where}]`, J(r.t.replaceAll("#", `<${r.k === LETTERS ? "letters only" : r.k === WORDS ? "words" : r.k === B64 ? "base64" : r.k === MARKS ? "marks" : "random"}>`)));
