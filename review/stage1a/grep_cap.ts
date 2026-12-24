// The grep channel stops after 4,000 rows in path order. usage: grep_cap.ts <repo> <db> <query>
// Compare with: git grep --no-index --exclude-standard -I -n -i -F -e default -e manager -e return -- . | wc -l   (33,701 rows on django bb4be85; row 4,000 is in django/contrib/contenttypes/)
import { HfyIndex } from "../../src/index.ts"; import { searchIndex } from "../../src/search.ts"; import { execFileSync } from "node:child_process";
const [d, db, q] = process.argv.slice(2) as string[]; const ix = new HfyIndex(d!, db!); const s = searchIndex(ix, q!, { grep: true, k: 200 });
const p = s.hits.filter((h) => h.ranks.grep).map((h) => h.path).sort(); console.log("terms", s.terms, "grep-ranked chunks", p.length, "first path", p[0], "last path", p.at(-1));
