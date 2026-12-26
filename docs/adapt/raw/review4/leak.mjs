// Fourth review: a label stops at an accent, so the rest of the word is stored beside it. Through the real path; all made up, keys joined from pieces.
// node --no-warnings docs/adapt/raw/review4/leak.mjs
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Desk } from "../../../../src/adapt/collect/testkit.ts";

const d = new Desk();
d.ok("on", "hooks");
writeFileSync(join(d.store, "never-store.txt"), "acme\n");
const s = d.session();
const cases = ["use Acme-Peña2024 for it", "use Acme-São-7781 for it", "use Acme-mật-7781 for it", "password: Kv7)Peña9931", "the password is Acme)Señal-4471", "the password is Otter4463)Nuñez#88",
  `here: ${"sk" + "-abcdefghij12"}ñTail4455`, "use Acme·Señor2024 for it"];
for (const p of cases) s.prompt(`${p} and tell me afterwards whether the build of the whole project works again`).answer();
d.ok("on", "history");
for (const r of d.events()) if (r.kind === "prompt.submitted") console.log(JSON.stringify(r.text?.split(" and tell")[0] ?? r.text));
