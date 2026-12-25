// The usual line `$env:NAME='value'; program` with many kinds of values and programs: is the value anywhere on the short screen? "NOT CHECKED" = it stands in that line.
// Run: node --no-warnings values.mjs <src/adapt> [<older src/adapt> ...]      Made-up values only.
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
const values = ["postgres", "sunflower", "correcthorsebattery", "Harbour-Lamp", "Harbour-Lamp-73", "harbour lamp 73", "Harbour1", "sunflower73", "vq3nz8rt5kd2wm7x", "/vq3nz8rt5kd2wm7xQ", "~vq3nz8rt5", "Q8.sunflower", "kAbCdEfGhIjKlMnOpQrStUv"];
const lines = ["$env:DB_PASSWORD='#'; node s.js", '$env:DB_PASSWORD="#"; node s.js', "$env:DB_PASSWORD = '#'; node s.js", "$env:DB_PASSWORD='#'; npx -y @x/s", "$env:DB_PASSWORD='#'; uvx srv", "$env:DB_PASSWORD='#'; python -m srv", "$env:DB_PASSWORD='#'; & 'C:\\srv\\srv.exe'", "$env:PORT='1'; $env:DB_PASSWORD='#'; node s.js", "${env:DB_PASSWORD}='#'; node s.js", "$password='#'; node s.js", "$env:DB_PASSWORD='#'"];
const cmds = ["set DB_PASSWORD=#&& node s.js", 'set "DB_PASSWORD=#" && node s.js', 'set "DB_PASSWORD=#"&& npx srv'];
const vs = await Promise.all(process.argv.slice(2).map(async (at) => { const f = (n) => import(pathToFileURL(join(resolve(at), n))); return { ...(await f("testkit.ts")), ...(await f("output.ts")) }; }));
const jobs = [...lines.map((t) => ["powershell", ["-Command"], t]), ...cmds.map((t) => ["cmd", ["/c"], t])].flatMap((x, i) => values.map((k) => ({ x, i, k })));
let n = 0; const out = new Map();
await Promise.all([1, 2, 3, 4].map(async () => { while (n < jobs.length) { const j = jobs[n++]; const [command, a, t] = j.x; const r = [];
  for (const v of vs) { const w = v.world(); v.put(w.places.project, { ".mcp.json": JSON.stringify({ mcpServers: { a: { command, args: [...a, t.replace("#", () => j.k)] } } }) }); const hit = v.renderShort(await v.look(w)).split("\n").filter((l) => l.includes(j.k)); r.push(hit.length === 0 ? "hidden" : hit.every((l) => l.includes("NOT CHECKED")) ? "NOT CHECKED" : "command"); }
  out.set(`${j.i}|${j.k}`, r); } }));
for (const [i, j] of [...lines, ...cmds].entries()) { console.log(j); for (const k of values) { const r = out.get(`${i}|${k}`); if (r[0] !== "hidden") console.log(`   ${k.padEnd(26)} ${r.map((x) => x.padEnd(12)).join("")}`); } }
