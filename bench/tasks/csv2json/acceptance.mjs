import { assert, runChecks } from "../../lib/accept-kit.mjs";
await runChecks([
  ["parseCsv plain rows", async (l) => assert.deepEqual((await l("src/parse-csv.js")).parseCsv("a,b\n1,2\n"), [["a", "b"], ["1", "2"]])],
  ["parseCsv quoted commas", async (l) => assert.deepEqual((await l("src/parse-csv.js")).parseCsv('"a,b",c'), [["a,b", "c"]])],
  ["parseCsv doubled quotes", async (l) => assert.deepEqual((await l("src/parse-csv.js")).parseCsv('"say ""hi"""'), [['say "hi"']])],
  ["parseCsv quoted line break", async (l) => assert.deepEqual((await l("src/parse-csv.js")).parseCsv('"a\nb",c\n'), [["a\nb", "c"]])],
  ["parseCsv CRLF", async (l) => assert.deepEqual((await l("src/parse-csv.js")).parseCsv("a\r\nb\r\n"), [["a"], ["b"]])],
  ["parseCsv adds no row for a final empty line", async (l) => assert.deepEqual((await l("src/parse-csv.js")).parseCsv("a\n"), [["a"]])],
  ["toObjects uses the header", async (l) => assert.deepEqual((await l("src/to-objects.js")).toObjects([["a", "b"], ["1", "2"]]), [{ a: "1", b: "2" }])],
  ["toObjects pads short rows", async (l) => assert.deepEqual((await l("src/to-objects.js")).toObjects([["a", "b"], ["1"]]), [{ a: "1", b: "" }])],
  ["toObjects of no rows is []", async (l) => assert.deepEqual((await l("src/to-objects.js")).toObjects([]), [])],
]);
