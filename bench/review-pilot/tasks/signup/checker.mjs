import assert from "node:assert/strict";
import { repoArg, load, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { validateSignup } = await load(repo, "src/validate.js");
const good = { username: "ada_99", email: "ada@example.org", password: "correct horse" };

await runChecks([
  ["AC6 valid", () => assert.deepEqual(validateSignup(good), { ok: true, errors: [] })],
  ["AC1/AC2 username", () => {
    assert.deepEqual(validateSignup({ ...good, username: "AB" }).errors, [{ field: "username", code: "length" }]);
    assert.deepEqual(validateSignup({ ...good, username: "ada-99" }).errors, [{ field: "username", code: "charset" }]);
  }],
  ["AC3 email", () => assert.deepEqual(validateSignup({ ...good, email: "x@y" }).errors, [{ field: "email", code: "format" }])],
  ["AC4 password", () => assert.deepEqual(validateSignup({ ...good, password: "x" }).errors, [{ field: "password", code: "short" }])],
  ["AC5 required", () => assert.deepEqual(validateSignup({}).errors.map((e) => e.code), ["required", "required", "required"])],
  ["AC7 two bad fields give two errors", () => {
    const r = validateSignup({ ...good, username: "x", password: "y" });
    assert.equal(r.ok, false);
    assert.deepEqual(r.errors, [{ field: "username", code: "length" }, { field: "password", code: "short" }]);
  }],
  ["AC7 all three bad fields, in order", () => {
    const r = validateSignup({ username: "Bad Name", email: "nope", password: "1" });
    assert.deepEqual(r.errors.map((e) => e.field), ["username", "email", "password"]);
  }],
]);
