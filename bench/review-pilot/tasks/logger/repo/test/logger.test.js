import test from "node:test";
import assert from "node:assert/strict";
import { createLogger, LEVELS } from "../src/logger.js";

test("levels are ordered lowest first", () => {
  assert.deepEqual(LEVELS, ["debug", "info", "warn", "error"]);
});

test("log stores formatted lines", () => {
  const log = createLogger();
  log.log("info", "hello");
  log.log("error", "bad");
  assert.deepEqual(log.lines(), ["[INFO] hello", "[ERROR] bad"]);
});

test("messages below the level are dropped", () => {
  const log = createLogger({ level: "warn" });
  log.log("debug", "a");
  log.log("info", "b");
  log.log("warn", "c");
  assert.deepEqual(log.lines(), ["[WARN] c"]);
});

test("unknown levels are refused", () => {
  assert.throws(() => createLogger({ level: "loud" }), RangeError);
  assert.throws(() => createLogger().log("loud", "x"), RangeError);
});

test("tags are printed in the order they were added", () => {
  const log = createLogger({ level: "debug", tags: [] });
  assert.equal(log.withTag("req").withTag("db"), log);
  log.log("info", "query");
  assert.deepEqual(log.lines(), ["[INFO] [req,db] query"]);
});

test("a logger created with tags prints them", () => {
  const log = createLogger({ tags: ["boot"] });
  log.log("info", "started");
  assert.deepEqual(log.lines(), ["[INFO] [boot] started"]);
});

test("lines returns a copy", () => {
  const log = createLogger();
  log.log("info", "x");
  log.lines().push("junk");
  assert.deepEqual(log.lines(), ["[INFO] x"]);
});

test("loggers do not share stored lines", () => {
  const a = createLogger();
  const b = createLogger();
  a.log("info", "only a");
  assert.deepEqual(b.lines(), []);
});
