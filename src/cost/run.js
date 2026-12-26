// `node src/cost/run.js`: hfy cost on its own. Plain JavaScript all the way, so every Node 22 runs it.
import { main } from "./main.js";

await main(process.argv.slice(2));
