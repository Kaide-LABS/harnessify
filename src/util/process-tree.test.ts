// The process-table snapshot and the pure descendant walk the build-turn watchdog uses to tell a silent but working provider from a stalled one.

import { test } from "node:test";
import assert from "node:assert/strict";
import { descendantsOf, isPidAlive, listProcessTable } from "./process-tree.ts";
import type { ProcessRow } from "./process-tree.ts";

const ROWS: readonly ProcessRow[] = [
  { pid: 1, ppid: 0 },
  { pid: 10, ppid: 1 },
  { pid: 20, ppid: 10 },
  { pid: 21, ppid: 10 },
  { pid: 30, ppid: 20 },
  { pid: 99, ppid: 1 },
];

test("descendantsOf walks the tree breadth first and reports each descendant's depth", () => {
  const d = descendantsOf(10, ROWS, 1);
  assert.deepEqual(
    [...d].sort((a, b) => a.pid - b.pid),
    [
      { pid: 20, depth: 1 },
      { pid: 21, depth: 1 },
      { pid: 30, depth: 2 },
    ],
  );
});

test("descendantsOf honours minDepth (the cmd.exe shim case counts only depth 2 and below)", () => {
  assert.deepEqual(descendantsOf(10, ROWS, 2), [{ pid: 30, depth: 2 }]);
  assert.equal(descendantsOf(10, ROWS, 1).length, 3);
});

test("descendantsOf survives a cycle in the ppid links", () => {
  const cyclic: readonly ProcessRow[] = [
    { pid: 5, ppid: 6 },
    { pid: 6, ppid: 5 },
    { pid: 7, ppid: 6 },
  ];
  const d = descendantsOf(5, cyclic, 1);
  assert.deepEqual(
    [...d].sort((a, b) => a.pid - b.pid),
    [
      { pid: 6, depth: 1 },
      { pid: 7, depth: 2 },
    ],
  );
});

test("descendantsOf of an unknown root is empty", () => {
  assert.deepEqual(descendantsOf(12345, ROWS, 1), []);
});

test("listProcessTable returns rows that include this process, or an error", { timeout: 20_000 }, async (t) => {
  const r = await listProcessTable();
  if ("error" in r) {
    t.diagnostic(`process table could not be listed here, assertion skipped: ${r.error}`);
    return;
  }
  assert.ok(r.rows.some((row) => row.pid === process.pid), "the snapshot should contain the test process itself");
});

test("isPidAlive is true for this process", () => {
  assert.equal(isPidAlive(process.pid), true);
});
