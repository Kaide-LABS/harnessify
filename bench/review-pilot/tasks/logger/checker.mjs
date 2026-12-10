import assert from "node:assert/strict";
import { repoArg, load, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { createLogger, LEVELS } = await load(repo, "src/logger.js");

await runChecks([
  ["AC1/AC2 format", () => {
    const l = createLogger();
    l.log("warn", "x");
    assert.deepEqual(l.lines(), ["[WARN] x"]);
  }],
  ["AC3 levels", () => {
    const l = createLogger({ level: "error" });
    l.log("warn", "x");
    assert.deepEqual(l.lines(), []);
    assert.throws(() => l.log("nope", "x"), RangeError);
    assert.equal(LEVELS.length, 4);
  }],
  ["AC4 tag order and chaining", () => {
    const l = createLogger({ tags: ["a"] });
    assert.equal(l.withTag("b"), l);
    l.log("info", "m");
    assert.deepEqual(l.lines(), ["[INFO] [a,b] m"]);
  }],
  ["AC5 a tag on one logger does not show on a logger made earlier", () => {
    const first = createLogger();
    const second = createLogger();
    second.withTag("only-second");
    first.log("info", "m");
    assert.deepEqual(first.lines(), ["[INFO] m"]);
  }],
  ["AC5 a tag on one logger does not show on a logger made later", () => {
    createLogger().withTag("leak");
    const later = createLogger();
    later.log("info", "m");
    assert.deepEqual(later.lines(), ["[INFO] m"]);
  }],
  ["AC6 caller options not modified", () => {
    const options = Object.freeze({ level: "info", tags: Object.freeze(["x"]) });
    const l = createLogger(options);
    l.withTag("y");
    assert.deepEqual([...options.tags], ["x"]);
  }],
  ["AC6 the same options object can seed two loggers", () => {
    const options = { tags: ["x"] };
    const a = createLogger(options);
    const b = createLogger(options);
    a.withTag("a-only");
    b.log("info", "m");
    assert.deepEqual(b.lines(), ["[INFO] [x] m"]);
  }],
  ["AC7 lines is a copy", () => {
    const l = createLogger();
    l.log("info", "m");
    l.lines().length = 0;
    assert.equal(l.lines().length, 1);
  }],
]);
