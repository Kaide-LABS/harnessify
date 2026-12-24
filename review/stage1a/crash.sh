#!/bin/bash
# kill -9 during a build and during an update, then reopen, update, and compare with a clean build. usage: crash.sh <repo> 
H=$(cd "$(dirname "$0")/../.." && pwd); D=$(mktemp -d); cp -r "$1" $D/r; C="node --no-warnings $H/src/cli.ts"
cat > $D/dump.ts <<X
import { HfyIndex } from "$H/src/index.ts"; import { createHash } from "node:crypto";
const x = new HfyIndex("$D/r", process.argv[2]); const ic = JSON.stringify(x.db.prepare("PRAGMA integrity_check").all());
const fc = (() => { try { x.db.exec("INSERT INTO fts(fts) VALUES('integrity-check')"); return "ok"; } catch (e) { return String(e); } })();
console.log(ic, "fts", fc, createHash("sha256").update(JSON.stringify([x.db.prepare('SELECT f.path,f.sha,c.start,c."end",c.symbol FROM chunks c JOIN files f ON f.id=c.file_id ORDER BY 1,3,4').all(), x.db.prepare("SELECT count(*) c FROM fts WHERE fts MATCH 'model OR query'").get()])).digest("hex").slice(0, 16));
X
for t in 0.4 0.9 1.4; do rm -f $D/k.db*; $C index --repo $D/r --db $D/k.db >/dev/null 2>&1 & p=$!; sleep $t; kill -9 $p 2>/dev/null && k=killed || k="finished first"; wait $p 2>/dev/null; echo "build, ${t}s $k, files then: $($C stats --repo $D/r --db $D/k.db)"; $C index --repo $D/r --db $D/k.db >/dev/null; node --no-warnings $D/dump.ts $D/k.db; done
find $D/r -name '*.py' | grep -v /tests/ | head -1200 | while read f; do echo "# touched config model query" >> "$f"; done
for t in 0.35 0.6 0.9; do cp $D/k.db $D/u.db; $C index --repo $D/r --db $D/u.db >/dev/null 2>&1 & p=$!; sleep $t; kill -9 $p 2>/dev/null && k=killed || k="finished first"; wait $p 2>/dev/null; echo "update, ${t}s $k"; $C index --repo $D/r --db $D/u.db; node --no-warnings $D/dump.ts $D/u.db; done
$C index --repo $D/r --db $D/clean.db > /dev/null; echo clean; node --no-warnings $D/dump.ts $D/clean.db
# concurrency: a second process while a long update holds the write lock
cp $D/k.db $D/v.db; $C index --repo $D/r --db $D/v.db >/dev/null 2>&1 & sleep 0.6; for i in 1 2 3; do $C pack "query model" --no-grep --no-update --repo $D/r --db $D/v.db 2>&1 | grep -E 'Error|match' | head -1; $C pack "query model" --no-grep --repo $D/r --db $D/v.db 2>&1 | grep -E 'Error|match' | head -1; done; wait
