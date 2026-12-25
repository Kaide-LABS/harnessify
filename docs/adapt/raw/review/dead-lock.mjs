// A hook that is killed while it holds our lock: how long does the end of the session take, and is anything recorded? node --no-warnings dead-lock.mjs FOLDER-OF-A-COPY
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const { Desk } = await import(join(process.argv[2], "src/adapt/collect/testkit.ts"));
const t = [];
for (let i = 0; i < 5; i++) {
  const d = new Desk(); d.ok("on", "hooks");
  const s = d.session(new Date(Date.now() + 1000)).prompt("hello there"); 
  const id = Object.keys(d.config().projects)[0];
  // a hook that is killed while it holds the lock
  const p = spawn(process.execPath, ["--no-warnings", "-e", `import(${JSON.stringify(join(d.claude, "skills/harnessify-adapt/lib/store.mjs"))}).then(({Store})=>new Store(${JSON.stringify(d.store)}).alone(${JSON.stringify(id)},1000,()=>{process.stdout.write("x");Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,60000)}))`], { stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((ok) => p.stdout.once("data", ok));
  p.kill("SIGKILL"); await new Promise((ok) => p.on("exit", ok));
  s.answer();
  const at = Date.now(); d.hook("SessionEnd", s); t.push(`${Date.now() - at}ms ${d.events().length} events, after a later count ${(await new Promise((r) => setTimeout(r, i === 0 ? 11_000 : 0)), i === 0 ? (d.ok("count"), d.events().length) : "-")}`);
}
console.log(process.argv[2].split("/").pop(), t.join(" | "));
