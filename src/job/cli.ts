// `node src/job/cli.ts` is `hfy job` without installing.
import { main } from "./main.ts";

process.exitCode = await main(process.argv.slice(2));
