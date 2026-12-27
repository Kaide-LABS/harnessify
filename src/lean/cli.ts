// `hfy lean status` and `hfy lean allow <tool>`. Switching on and off is `hfy on lean` and `hfy off lean`.

import { allow, status } from "./switch.ts";

export function main(argv: readonly string[]): number {
  const [command, tool, ...more] = argv;
  try {
    if (command === "status" && tool === undefined) console.log(status(process.cwd()));
    else if (command === "allow" && tool !== undefined && more.length === 0) console.log(allow(process.cwd(), tool));
    else {
      console.error("usage: hfy lean status | allow <tool>   (switch it with: hfy on lean, hfy off lean)");
      return 2;
    }
    return 0;
  } catch (e) {
    console.error(`hfy lean: ${(e as Error).message}`);
    return 2;
  }
}
