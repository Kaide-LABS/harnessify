import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../src/parse-csv.js";
test("plain rows", () => assert.deepEqual(parseCsv("a,b\n1,2\n"), [["a", "b"], ["1", "2"]]));
test("quoted comma and quote", () => assert.deepEqual(parseCsv('"a,b","say ""hi"""\n'), [["a,b", 'say "hi"']]));
test("CRLF", () => assert.deepEqual(parseCsv("a\r\nb\r\n"), [["a"], ["b"]]));
