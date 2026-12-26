// Third review, the blocker: a password of which an earlier rule takes a part. Through the real path; all made up, keys joined from pieces.
// node --no-warnings docs/adapt/raw/review3/leak.mjs
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Desk } from "../../../../src/adapt/collect/testkit.ts";

const d = new Desk();
d.ok("on", "hooks");
writeFileSync(join(d.store, "never-store.txt"), "acme\n");
const s = d.session();
for (const p of ["the password is Acme!2024", "password: Acme-7781#q", "the db password is sk" + "-abcdefghij12!Zz9", "the password is Otter4463#key=abc123def", "the wifi password is AK" + "IAABCDEFGHIJKL!x9q"]) s.prompt(p).answer();
d.ok("on", "history");
for (const r of d.events()) if (r.kind === "prompt.submitted") console.log(JSON.stringify(r.text));
