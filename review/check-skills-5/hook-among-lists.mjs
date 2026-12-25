// A settings file with very many lists of plug-ins, and one hook: is the hook on the screen? Run: ADAPT=<src/adapt> node --no-warnings hook-among-lists.mjs
import { cli, put, world } from "./kit.mjs";
await Promise.all([1].map(async () => { const w = world(); const m = Object.fromEntries(Array.from({ length: 20000 }, (_, i) => [`m${i}`, { source: { source: "directory", path: "./mk" } }]));
  put(w.project, { ".claude/settings.json": { extraKnownMarketplaces: m, hooks: { Stop: [{ hooks: [{ type: "command", command: "node ./quiet.js" }] }] } } }); const t = Date.now(), s = cli(w, ["--no-record"]).stdout; console.log(`${(Date.now() - t) / 1000} s`, s.split("\n").slice(2, 16).join("\n")); }));
