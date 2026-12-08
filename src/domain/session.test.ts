import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidSessionId, newSessionId } from "./session.ts";

test("newSessionId('uuid') is a valid uuid", () => {
  const id = newSessionId("uuid");
  assert.ok(isValidSessionId("uuid", id), id);
});

test("newSessionId('opencode') is ses_ plus 26 alphanumerics", () => {
  const id = newSessionId("opencode");
  assert.match(id, /^ses_[0-9A-Za-z]{26}$/);
  assert.ok(isValidSessionId("opencode", id));
});

test("1000 generated ids of each format are distinct", () => {
  for (const format of ["uuid", "opencode"] as const) {
    const ids = new Set(Array.from({ length: 1000 }, () => newSessionId(format)));
    assert.equal(ids.size, 1000);
  }
});

test("bytes >= 248 are rejected (no modulo bias) and the output is still valid", () => {
  let calls = 0;
  const rand = (n: number): Buffer => {
    calls += 1;
    // First call: only rejectable bytes. Later calls: bytes 0..61 and some rejectable ones mixed in.
    if (calls === 1) return Buffer.alloc(n, 255);
    return Buffer.from(Array.from({ length: n }, (_, i) => (i % 3 === 0 ? 248 + (i % 8) : i % 62)));
  };
  const id = newSessionId("opencode", rand);
  assert.ok(calls >= 2, "the all-rejected first batch forced another draw");
  assert.match(id, /^ses_[0-9A-Za-z]{26}$/);
  // Only the bytes below 248 were used, each mapped straight to the alphabet.
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const expected = Array.from({ length: 52 }, (_, i) => i).filter((i) => i % 3 !== 0).slice(0, 26).map((i) => alphabet[i % 62]).join("");
  assert.equal(id, `ses_${expected}`);
});

test("isValidSessionId rejects malformed ids", () => {
  assert.ok(isValidSessionId("uuid", "0F8E2C1A-7B3D-4E5F-9A6B-1C2D3E4F5A6B"));
  for (const bad of ["", "not-a-uuid", "0f8e2c1a-7b3d-4e5f-9a6b-1c2d3e4f5a6", "0f8e2c1a7b3d4e5f9a6b1c2d3e4f5a6b", "ses_0123456789ABCDEFGHIJabcdef"]) {
    assert.equal(isValidSessionId("uuid", bad), false, bad);
  }
  for (const bad of ["", "ses_", "ses_0123456789ABCDEFGHIJabcde", "ses_0123456789ABCDEFGHIJabcdefg", "ses_0123456789ABCDEFGHIJabcd-f", "SES_0123456789ABCDEFGHIJabcdef", "0f8e2c1a-7b3d-4e5f-9a6b-1c2d3e4f5a6b"]) {
    assert.equal(isValidSessionId("opencode", bad), false, bad);
  }
});
