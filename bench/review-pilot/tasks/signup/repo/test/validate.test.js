import test from "node:test";
import assert from "node:assert/strict";
import { validateSignup } from "../src/validate.js";

const good = { username: "ada_99", email: "ada@example.org", password: "correct horse" };

test("a valid form passes", () => {
  assert.deepEqual(validateSignup(good), { ok: true, errors: [] });
});

test("username length and charset", () => {
  assert.deepEqual(validateSignup({ ...good, username: "ab" }).errors, [{ field: "username", code: "length" }]);
  assert.deepEqual(validateSignup({ ...good, username: "a".repeat(21) }).errors, [{ field: "username", code: "length" }]);
  assert.equal(validateSignup({ ...good, username: "abc" }).ok, true);
  assert.equal(validateSignup({ ...good, username: "a".repeat(20) }).ok, true);
  assert.deepEqual(validateSignup({ ...good, username: "Ada!" }).errors, [{ field: "username", code: "charset" }]);
  assert.deepEqual(validateSignup({ ...good, username: "A" }).errors, [{ field: "username", code: "length" }]);
});

test("email format", () => {
  for (const email of ["ada", "ada@", "@example.org", "a@b", "a@b.", "a@.org", "a@@b.org", "a@b@c.org"]) {
    assert.deepEqual(validateSignup({ ...good, email }).errors, [{ field: "email", code: "format" }], email);
  }
  assert.equal(validateSignup({ ...good, email: "a@b.co" }).ok, true);
});

test("password rules", () => {
  assert.deepEqual(validateSignup({ ...good, password: "short" }).errors, [{ field: "password", code: "short" }]);
  assert.deepEqual(validateSignup({ ...good, username: "longername", password: "longername" }).errors, [{ field: "password", code: "same_as_username" }]);
  assert.deepEqual(validateSignup({ ...good, username: "abc", password: "abc" }).errors, [{ field: "password", code: "short" }]);
});

test("missing fields are required", () => {
  assert.deepEqual(validateSignup({ ...good, email: undefined }).errors, [{ field: "email", code: "required" }]);
  assert.deepEqual(validateSignup({ ...good, password: 12345678 }).errors, [{ field: "password", code: "required" }]);
  assert.deepEqual(validateSignup(undefined).errors[0], { field: "username", code: "required" });
});
