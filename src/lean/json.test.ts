// One place of a JSON text changes and every other byte stays.
import { test } from "node:test";
import assert from "node:assert/strict";
import { add, prune, take } from "./json.ts";

const LAYOUTS = [
  '{"permissions":{"deny":["a","b"]}}',
  '{ "permissions": { "deny": [ "a" ] } }',
  '{\n  "permissions": {\n    "deny": [\n      "a",\n      "b"\n    ]\n  }\n}\n',
  '{\r\n\t"permissions": {\r\n\t\t"deny": [\r\n\t\t\t"a"\r\n\t\t]\r\n\t},\r\n\t"x": 1\r\n}',
  '{\n  "permissions": {"deny": ["a"]}, "n": 12345678901234567890.10, "n": 1e999, "s": "] } \\" , \\u00fc ü"\n}',
];
test("an entry that is added and taken out again leaves the same bytes, whatever the layout", () => {
  for (const text of LAYOUTS) {
    const more = add(text, ["permissions", "deny"], "Workflow");
    assert.deepEqual(JSON.parse(more).permissions.deny, [...JSON.parse(text).permissions.deny, "Workflow"], text);
    assert.equal(take(more, ["permissions", "deny"], (v) => v === "Workflow"), text);
    assert.equal(more.includes("\r\n"), text.includes("\r\n"));
    assert.ok(!text.includes("\r\n") || !/[^\r]\n/.test(more));
  }
});

test("missing parts on the way are made, laid out like the file, and pruned only when empty", () => {
  for (const text of ["{}\n", '{\n    "a": 1\n}\n', '{"a":1}', '{\r\n  "hooks": {}\r\n}']) {
    let more = add(text, ["hooks", "Stop"], { hooks: [1] });
    assert.deepEqual(JSON.parse(more), { ...JSON.parse(text), hooks: { Stop: [{ hooks: [1] }] } });
    if (text.includes("\r\n")) assert.doesNotMatch(more, /[^\r]\n/);
    assert.equal(prune(more, ["hooks", "Stop"]), more, "not empty");
    more = prune(prune(take(more, ["hooks", "Stop"], () => true) as string, ["hooks", "Stop"]), ["hooks"]);
    const { hooks: _, ...rest } = JSON.parse(text);
    assert.deepEqual(JSON.parse(more), rest);
  }
  assert.match(add('{\n    "a": 1\n}\n', ["p", "deny"], "x"), /^\{\n {4}"a": 1,\n {4}"p": \{\n {8}"deny": \[\n {12}"x"\n {8}\]\n {4}\}\n\}\n$/);
});

test("first, middle and last entry go with the right comma; of two equal ones the last goes; nothing found is null", () => {
  const text = '{"d": ["a", "b", "a", "c"]}';
  const out = (x: string) => take(text, ["d"], (v) => v === x);
  assert.equal(out("b"), '{"d": ["a", "a", "c"]}');
  assert.equal(out("c"), '{"d": ["a", "b", "a"]}');
  assert.equal(out("a"), '{"d": ["a", "b", "c"]}');
  assert.equal(out("z"), null);
  assert.equal(take(text, ["e"], () => true), null);
  assert.equal(take('{"d": ["a", "b"]}', ["d"], (v) => v === "a"), '{"d": ["b"]}');
});

test("of a key that stands twice the one that counts is changed, and the other stays", () => {
  const more = add('{"d": ["x"], "d": ["y"]}', ["d"], "z");
  assert.equal(more, '{"d": ["x"], "d": ["y","z"]}');
});
