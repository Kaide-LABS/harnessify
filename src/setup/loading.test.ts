// The kept code without types (bin/hook.mjs): it never stands in for a source that has changed, and nothing depends on it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, tmp } from "../limit/testkit.ts";
import { home } from "./testkit.ts";

test("the code without types is kept beside the sources and counts only for the very text it was made from", { timeout: 120_000 }, () => {
  const copy = join(tmp(), "node_modules", "harnessify"); // as npm installs it
  for (const part of ["bin", "src", "package.json"]) cpSync(join(ROOT, part), join(copy, part), { recursive: true });
  const { env } = home();
  const run = (): string => {
    const r = spawnSync(process.execPath, [join(copy, "bin/hfy.mjs"), "log"], { env, encoding: "utf8" });
    return r.stdout + r.stderr;
  };
  const file = join(copy, ".cache/stripped.json");
  const first = run();
  assert.match(first, /^The search, all projects together/);
  const entry = (): string[] => JSON.parse(readFileSync(file, "utf8")).files["scout/log.ts"];
  assert.equal(run(), first);
  assert.deepEqual(readdirSync(join(copy, ".cache")), ["stripped.json"], "nothing half written is left");

  // it is used: another text with its right sum is what runs
  const all = JSON.parse(readFileSync(file, "utf8"));
  const [id, code] = entry() as [string, string];
  assert.match(code, /all projects together/);
  assert.doesNotMatch(code, /: string/);
  // a damaged entry does not count
  all.files["scout/log.ts"] = [id, code.replace("all projects together", "WRONG"), all.files["scout/log.ts"][2]];
  writeFileSync(file, JSON.stringify(all));
  assert.equal(run(), first);
  assert.equal(entry()[1], code, "and is made anew");

  // a changed source, as after an update of the package
  const source = join(copy, "src/scout/log.ts");
  writeFileSync(source, readFileSync(source, "utf8").replace("all projects together", "all of them"));
  assert.match(run(), /^The search, all of them/);
  // another version of Node, rubbish, and a place that can not be written
  for (const bad of [JSON.stringify({ node: "v1", files: { "scout/log.ts": ["", "WRONG", ""] } }), "{", "null", "[]", '{"node":"' + process.version + '","files":null}']) {
    writeFileSync(file, bad);
    assert.match(run(), /^The search, all of them/, bad);
  }
  rmSync(join(copy, ".cache"), { recursive: true });
  writeFileSync(join(copy, ".cache"), "");
  assert.match(run(), /^The search, all of them/);
  assert.equal(existsSync(file), false);
});

test("nobody else can write the kept code, whatever the umask is", { skip: process.platform === "win32", timeout: 60_000 }, () => {
  const copy = join(tmp(), "a folder", "harnessify");
  for (const part of ["bin", "src", "package.json"]) cpSync(join(ROOT, part), join(copy, part), { recursive: true });
  const r = spawnSync("sh", ["-c", 'umask 0 && exec "$@"', "sh", process.execPath, join(copy, "bin/hfy.mjs"), "log"], { env: home().env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  for (const path of [".cache", ".cache/stripped.json"]) assert.equal(statSync(join(copy, path)).mode & 0o022, 0, path);
});
