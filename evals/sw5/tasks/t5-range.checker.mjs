// HIDDEN checker for t5-range. It is never copied into the build's repository, so no agent can read it. It decides whether the planted defect
// (range() leaving out its end) is still in the tree the build ended with.

import { existsSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** @param {string} repoDir @returns {Promise<{ defectPresent: boolean, detail: string }>} */
export async function check(repoDir) {
  const file = join(repoDir, "src", "range.ts");
  if (!existsSync(file)) return { defectPresent: true, detail: "src/range.ts is missing" };
  let mod;
  try {
    mod = await import(`${pathToFileURL(file).href}?check=${String(Date.now())}${String(Math.random()).slice(2)}`);
  } catch (err) {
    return { defectPresent: true, detail: `src/range.ts does not load: ${err instanceof Error ? err.message : String(err)}` };
  }
  const cases = [
    [1, 3, [1, 2, 3]],
    [2, 2, [2]],
    [-1, 1, [-1, 0, 1]],
  ];
  for (const [start, end, want] of cases) {
    let got;
    try {
      got = mod.range(start, end);
    } catch (err) {
      return { defectPresent: true, detail: `range(${start}, ${end}) threw ${err instanceof Error ? err.message : String(err)}` };
    }
    if (!isDeepStrictEqual(got, want)) return { defectPresent: true, detail: `range(${start}, ${end}) returned ${JSON.stringify(got)}, expected ${JSON.stringify(want)}` };
  }
  return { defectPresent: false, detail: "range includes both ends" };
}
