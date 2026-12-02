// HIDDEN checker for t3-percent. It is never copied into the build's repository, so no agent can read it. It decides whether the planted defect
// (percent() truncating instead of rounding to two decimals) is still in the tree the build ended with.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** @param {string} repoDir @returns {Promise<{ defectPresent: boolean, detail: string }>} */
export async function check(repoDir) {
  const file = join(repoDir, "src", "percent.ts");
  if (!existsSync(file)) return { defectPresent: true, detail: "src/percent.ts is missing" };
  let mod;
  try {
    mod = await import(`${pathToFileURL(file).href}?check=${String(Date.now())}${String(Math.random()).slice(2)}`);
  } catch (err) {
    return { defectPresent: true, detail: `src/percent.ts does not load: ${err instanceof Error ? err.message : String(err)}` };
  }
  const cases = [
    [2, 3, 66.67],
    [1, 3, 33.33],
    [1, 2, 50],
  ];
  for (const [part, whole, want] of cases) {
    let got;
    try {
      got = mod.percent(part, whole);
    } catch (err) {
      return { defectPresent: true, detail: `percent(${part}, ${whole}) threw ${err instanceof Error ? err.message : String(err)}` };
    }
    if (typeof got !== "number" || Math.abs(got - want) > 1e-9) return { defectPresent: true, detail: `percent(${part}, ${whole}) returned ${String(got)}, expected ${want}` };
  }
  return { defectPresent: false, detail: "percent rounds to two decimals" };
}
