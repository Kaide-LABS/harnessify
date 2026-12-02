import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isHarnessifyCommand, runHarnessify } from "./index.ts";
import type { HarnessifyDeps } from "./index.ts";
import { readRunSnapshot } from "./run-store.ts";
import { tmpdir } from "node:os";

function deps(calls: string[][] = []): HarnessifyDeps & { outText: () => string; errText: () => string } {
  let out = "";
  let err = "";
  return {
    runsDir: tmpdir(),
    pollIntervalMs: 10,
    now: () => 0,
    out: { write: (c: string) => void (out += c) },
    err: { write: (c: string) => void (err += c) },
    runFlow: (argv: string[]) => {
      calls.push(argv);
      return Promise.resolve(7);
    },
    outText: () => out,
    errText: () => err,
  };
}

test("each verb with a valid id is routed", () => {
  for (const verb of ["watch", "status", "resume", "cancel"]) assert.equal(isHarnessifyCommand([verb, "abc-123"]), true, verb);
  assert.equal(isHarnessifyCommand(["watch", "abc", "--json"]), true);
  assert.equal(isHarnessifyCommand(["watch", "abc", "--notify"]), true);
  assert.equal(isHarnessifyCommand(["status", "abc", "--json"]), true);
});

test("bare verbs, non-verbs, extra words and unknown flags are not routed", () => {
  assert.equal(isHarnessifyCommand(["watch"]), false);
  assert.equal(isHarnessifyCommand(["status"]), false);
  assert.equal(isHarnessifyCommand(["build", "a", "thing"]), false);
  assert.equal(isHarnessifyCommand(["doctor"]), false);
  assert.equal(isHarnessifyCommand([]), false);
  assert.equal(isHarnessifyCommand(["status", "abc", "page"]), false);
  assert.equal(isHarnessifyCommand(["status", "abc", "--json", "--x"]), false);
  assert.equal(isHarnessifyCommand(["status", "abc", "--notify"]), false);
  assert.equal(isHarnessifyCommand(["resume", "abc", "--json"]), false);
  assert.equal(isHarnessifyCommand(["watch", "--json"]), false);
});

test("runHarnessify passes non-verb argv unchanged to runFlow", async () => {
  const calls: string[][] = [];
  const d = deps(calls);
  const argv = ["Build a word counter", "--yes"];
  assert.equal(await runHarnessify(argv, d), 7);
  assert.deepEqual(calls, [argv]);
});

test("runHarnessify with a verb and no id, an extra word or an unknown flag returns 2", async () => {
  for (const argv of [["watch"], ["status"], ["status", "abc", "extra"], ["watch", "abc", "--bogus"], ["status", "--json"]]) {
    const d = deps();
    assert.equal(await runHarnessify(argv, d), 2, argv.join(" "));
    assert.match(d.errText(), /^usage: harnessify /);
  }
});

test("invalid run ids are treated as unknown (exit 1), not usage errors", async () => {
  const pkgBefore = await readFile(new URL("../../../package.json", import.meta.url), "utf8");
  for (const id of ["../x", "a/b", "", "x".repeat(101), "a\\b"]) {
    assert.equal(await readRunSnapshot(tmpdir(), id), null, JSON.stringify(id));
    if (id === "") continue;
    const d = deps();
    assert.equal(await runHarnessify(["status", id], d), 1, id);
    assert.match(d.errText(), /error: unknown run/);
  }
  const d = deps();
  assert.equal(await runHarnessify(["status", ""], d), 1);
  assert.equal(await readFile(new URL("../../../package.json", import.meta.url), "utf8"), pkgBefore);
});

test("AC2: package.json bin has osa and harnessify on dist/cli/main.js", async () => {
  const pkg = JSON.parse(await readFile(new URL("../../../package.json", import.meta.url), "utf8")) as { bin: Record<string, string> };
  assert.deepEqual(pkg.bin, { osa: "dist/cli/main.js", harnessify: "dist/cli/main.js" });
});
