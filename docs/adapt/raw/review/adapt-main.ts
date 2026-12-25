#!/usr/bin/env -S node --no-warnings
// adapt: one command. The first word says which part does the work; each part reads the rest of the line itself. In the joined tree this is src/adapt/main.ts, and package.json names it as `adapt`.

const HELP = `adapt check-skills [FOLDER]     what Claude Code loads here, and what in it runs by itself. Only looks.
adapt on | off | status | show | count | ask | forget
                                records how you work with Claude Code, on this computer only, and counts corrections. Off until you switch it on.

adapt check-skills --help and adapt on --help say more.
`;
const [word] = process.argv.slice(2);
if (word === undefined || word === "--help" || word === "-h") process.stdout.write(HELP);
else if (word === "check-skills") await import("./cli.ts");
else await import("./collect/cli.ts"); // it also answers a word that nobody knows
