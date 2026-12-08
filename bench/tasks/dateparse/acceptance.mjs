import { assert, runChecks } from "../../lib/accept-kit.mjs";
await runChecks([
  ["parseDate iso", async (l) => assert.deepEqual((await l("src/parse-date.js")).parseDate("2024-03-05"), { year: 2024, month: 3, day: 5 })],
  ["parseDate short month name", async (l) => assert.deepEqual((await l("src/parse-date.js")).parseDate("5 Mar 2024"), { year: 2024, month: 3, day: 5 })],
  ["parseDate full month name, any case", async (l) => assert.deepEqual((await l("src/parse-date.js")).parseDate("12 DECEMBER 1999"), { year: 1999, month: 12, day: 12 })],
  ["parseDate leap day valid", async (l) => assert.deepEqual((await l("src/parse-date.js")).parseDate("2024-02-29"), { year: 2024, month: 2, day: 29 })],
  ["parseDate non-leap Feb 29 is null", async (l) => assert.equal((await l("src/parse-date.js")).parseDate("2023-02-29"), null)],
  ["parseDate century rule", async (l) => { const p = (await l("src/parse-date.js")).parseDate; assert.equal(p("1900-02-29"), null); assert.notEqual(p("2000-02-29"), null); }],
  ["parseDate garbage is null", async (l) => { const p = (await l("src/parse-date.js")).parseDate; assert.equal(p("tomorrow"), null); assert.equal(p("2024-13-01"), null); }],
  ["formatDate iso", async (l) => assert.equal((await l("src/format-date.js")).formatDate({ year: 2024, month: 3, day: 5 }, "iso"), "2024-03-05")],
  ["formatDate long", async (l) => assert.equal((await l("src/format-date.js")).formatDate({ year: 2024, month: 3, day: 5 }, "long"), "5 March 2024")],
  ["formatDate unknown style throws TypeError", async (l) => { const f = (await l("src/format-date.js")).formatDate; assert.throws(() => f({ year: 2024, month: 3, day: 5 }, "x"), TypeError); }],
]);
