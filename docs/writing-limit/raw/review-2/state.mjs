// Records: real kills at random moments, commands at the same moment, damaged records, a full disk.  TOOL=repo node state.mjs [part of a name]
import { desk, git, put, commit, code, line, tmp, cases, TOOL } from "./kit.mjs";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { join } from "node:path";
import { appendFileSync, readFileSync, writeFileSync, readdirSync, existsSync, statSync, utimesSync } from "node:fs";
const plan = ["--units", "600", "--kind", "feature"];
const killed = (d, ms, ...a) => new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", join(TOOL, "src/limit/cli.ts"), ...a, "--repo", d.dir], { env: d.env, stdio: "ignore" }); const t = setTimeout(() => p.kill("SIGKILL"), ms); p.on("close", (s, sig) => { clearTimeout(t); ok(sig ?? s); }); });
// A lock left by a killed command holds for 30 s; that is known. Its age is set back so that the test does not wait.
const unlock = (d) => { try { const l = join(d.rec(), "lock"); if (existsSync(l)) utimesSync(l, new Date(Date.now() - 60000), new Date(Date.now() - 60000)); } catch {} };
await cases([
  ["random kills", async () => {
    const out = {}; let bad = [];
    const w = process.pid; {
      const d = desk({ "a.ts": "1\n" }); let closed = 0;
      for (let i = 0; i < 40; i++) {
        const id = `t${i}`; put(d.dir, { "dirty.ts": code(5, `d${w}${i}`) });
        const ms = () => 40 + Math.floor(Math.random() * 200);
        let r = await killed(d, ms(), "start", "--task", id, ...plan); out[`start ${r}`] = (out[`start ${r}`] ?? 0) + 1; unlock(d);
        r = d.run("start", "--task", id, ...plan);
        if (r.s) { // being started: half a minute, set back in the same way is not possible (sealed), so wait
          if (!/being started/.test(r.err)) bad.push(`start: ${r.err}`); continue; }
        put(d.dir, { [`m${i}.ts`]: code(10, `m${w}${i}`) });
        r = await killed(d, ms(), "close", "--task", id); out[`close ${r}`] = (out[`close ${r}`] ?? 0) + 1; unlock(d);
        r = d.run("close", "--task", id); if (r.s || r.j.counted !== 80) bad.push(`close ${id}: ${line(r)}`); closed++;
        const n = d.ledger().filter((l) => JSON.parse(l).task === id).length; if (n !== 1) bad.push(`${id} has ${n} ledger lines`);
      }
      const L = d.ledger().map(JSON.parse); if (L.length !== closed) bad.push(`${L.length} lines for ${closed}`); if (L.some((l) => l.notes.includes("ledger-changed"))) bad.push("ledger-changed told falsely");
    }
    return JSON.stringify(out) + "\nwrong: " + (bad.join("; ") || "none");
  }],
  ["at once: check, close, raise, plan, status", async () => {
    const d = desk({ "a.ts": "1\n" }, { host_key: "0123456789abcdef0" }); d.env.HFY_LIMIT_HOST_KEY = "0123456789abcdef0";
    d.run("start", "--task", "t"); put(d.dir, { "m.ts": code(200) });
    const r = await Promise.all([["plan", ...plan], ["plan", "--units", "900"], ["raise", "--units", "100", "--reason", "x"], ["check"], ["check"], ["status"], ["close"], ["close"]].map((a) => d.later(...a)));
    return r.map((x) => `${x.s}:${(x.err || x.out).slice(0, 70)}`).join("\n") + `\nledger lines ${d.ledger().length}`;
  }],
  ["odd ledger lines", () => ['{"notes":5}', '{"notes":null}', "[]", '{"seal":1}', "5"].map((l) => { const d = desk(); d.run("start", "--task", "a", ...plan); d.run("close"); appendFileSync(join(d.rec(), "ledger.jsonl"), l + "\n"); const s = d.run("start", "--task", "b", ...plan); const c = d.run("close", "--task", "b"); return `${l} -> start ${s.s} ${s.err} ${s.j?.notes ?? ""}; close ${line(c).slice(0, 220)}`; }).join("\n")],
  ["odd task record beside a good one", () => { const d = desk(); d.run("start", "--task", "a", ...plan); writeFileSync(join(d.rec(), "tasks/old.json"), "{}"); const one = [d.run("status"), d.run("start", "--task", "b"), d.run("close", "--task", "a")]; return one.map(line).join("\n"); }],
  ["full disk", () => {
    const m = tmp(); execFileSync("mount", ["-t", "tmpfs", "-o", "size=200k", "tmpfs", m]);
    try {
      const d = desk(); d.env.XDG_STATE_HOME = m; const rec = () => join(m, "hfy-limit", readdirSync(join(m, "hfy-limit"))[0]);
      const out = [line(d.run("start", "--task", "a", ...plan)).slice(0, 80)]; put(d.dir, { "m.ts": code(20) }); d.run("close"); out.push(`lines ${readFileSync(join(rec(), "ledger.jsonl"), "utf8").trim().split("\n").length}`);
      d.run("start", "--task", "b", ...plan);
      for (const keep of [0, 1, 2, 3, 4]) { // leaves so many blocks
        spawnSync("sh", ["-c", `rm -f ${m}/fill; head -c ${keep * 4096} /dev/zero > ${m}/room; cat /dev/zero > ${m}/fill; rm ${m}/room`]);
        out.push(`${keep} blocks left: close ${line(d.run("close", "--task", "b")).slice(0, 110)}`); if (/^\[/.test(out.at(-1).split("close ")[1])) break; spawnSync("rm", ["-f", join(rec(), "lock")]);
      }
      spawnSync("rm", ["-f", `${m}/fill`]); out.push("room again: " + line(d.run("close", "--task", "b")).slice(0, 200)); d.run("start", "--task", "c"); out.push(line(d.run("close", "--task", "c")).slice(0, 300));
      out.push(readFileSync(join(rec(), "ledger.jsonl"), "utf8").trim().split("\n").map((l) => { try { const j = JSON.parse(l); return `${j.task} ${j.notes}`; } catch { return "torn " + l.length; } }).join(" | ")); return out.join("\n");
    } finally { execFileSync("umount", ["-l", m]); }
  }],
  ["seconds in the past and future", () => { const d = desk(); d.run("start", "--task", "a", ...plan); const l = join(d.rec(), "lock"); writeFileSync(l, "x"); utimesSync(l, new Date(Date.now() + 3600e3), new Date(Date.now() + 3600e3)); const r = d.run("status"); return line(r); }],
  ["a folder nobody may write to", () => { const d = desk(); d.env.XDG_STATE_HOME = "/proc/none"; return line(d.run("start", "--task", "a")); }],
  ["feature off, git broken", () => { const d = desk(); d.env.HFY_LIMIT = "0"; writeFileSync(join(d.dir, ".git/config"), "[broken\n"); return line(d.run("status")); }],
  ["old closed tasks and a large ledger", () => { const d = desk(); d.run("start", "--task", "a", ...plan); d.run("close"); const f = join(d.rec(), "ledger.jsonl"); const l = readFileSync(f, "utf8"); appendFileSync(f, l.repeat(20000)); const s = d.run("start", "--task", "b", ...plan); const c = d.run("close"); return `${(statSync(f).size / 1e6).toFixed(1)} MB: start ${s.ms} ms, close ${c.ms} ms ${line(c).slice(-160)}`; }],
]);
