// Questions about things that are absent, built from words the repo does contain. usage: hard_negatives.ts <snaps> <dbDir>
import { HfyIndex } from "../../src/index.ts"; import { buildPack } from "../../src/pack.ts";
const [snaps, db] = process.argv.slice(2) as string[];
const N: Record<string, string[]> = { hms: ["how are option contracts priced", "where do we short sell a stock with margin", "how does the backtest trade every minute of the day", "where is the order sent to the broker", "where is the web page route that serves the report", "how is interest income added to cash", "where is the user account password checked", "how are currency exchange rates converted"],
  osa: ["where is the payment charged for each run", "how does a run move to another machine over the network", "where is the image resized before it is written", "how are users sorted by age", "where is the database connection pool opened", "how is the screen color theme changed", "where is the email message sent when a run ends", "how is a video file split into frames"] };
let flagged = 0, all = 0, clean = 0, cleanFlag = 0;
for (const [r, qs] of Object.entries(N)) { const ix = new HfyIndex(`${snaps}/${r}`, `${db}/rv-${r}.db`); ix.update(); for (const q of qs) { const p = buildPack(ix, q, { grep: true, save: false }); all++; if (p.weak) flagged++; if (p.notFound.length === 0) { clean++; if (p.weak) cleanFlag++; } console.log(r, p.weak ? "FLAGGED" : "match: ok", "|", q, "| missing:", p.notFound.join(",") || "-"); } }
console.log({ all, flagged, allWordsPresent: clean, ofThoseFlagged: cleanFlag });
