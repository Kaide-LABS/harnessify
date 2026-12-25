// The findings of the sixth review (docs/results/CHECK_SKILLS_REVIEW_6.md on branch review/check-skills-6).
// Every command here is inert, every password is made up, and nothing is ever started.

import assert from "node:assert/strict";
import { test } from "node:test";
import { renderDetails, renderShort } from "./output.ts";
import { startedFiles } from "./started.ts";
import { maskSecrets } from "./text.ts";
import { look, put, temp, world } from "./testkit.ts";

const J = JSON.stringify;
const PASSWORDS = ["sunflowerfield", "Harbour-Lamp", "harbour lamp tide", "Winter-Rain-42", "vq3nz8rt5kd2wm7x", "Sun/flower*field"];
interface Case {
  readonly command: string;
  readonly shell?: string;
}
const chunks = <T>(all: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, i * n + n));

test("a password stands nowhere in the output, in none of the three views, whichever line repeats the command", async () => {
  // some with a tail that makes a finding, which quotes the command once more
  const tails = ["; node tail.js", "; .\\tail.ps1", "; rm -rf ~/tail"];
  const names = ["$env:DB_PASSWORD", "${env:DB_PASSWORD}", "$password", "$script:password", "[string]$env:DB_PASSWORD", "[string] $password"];
  const powershell = [
    ...names.flatMap((n) => ["=", " = ", "+="].flatMap((e) => [`${n}${e}'#'`, `${n}${e}"#"`])).map((x, i) => x + tails[i % 3]),
    "& { $env:DB_PASSWORD='#'; node tail.js }", "&{$env:DB_PASSWORD='#';node tail.js}", "$env:PORT='1'; $env:DB_PASSWORD='#'; node tail.js", "$env:DB_PASSWORD='#'\nnode tail.js", "node tail.js --password '#'",
  ];
  const cmd = ["set DB_PASSWORD=#&& node tail.js", 'set "DB_PASSWORD=#" && node tail.js', 'set "DB_PASSWORD=#"&& rm -rf ~/tail'];
  const sh = ["DB_PASSWORD='#' node tail.js", 'DB_PASSWORD="#" node tail.js', "export DB_PASSWORD='#'; ./tail.sh", "sudo DB_PASSWORD='#' ./tail.sh", "node tail.js --password '#'", "docker run -e DB_PASSWORD='#' tail", "git -c http.password='#' pull tail", "OUT=\"$(DB_PASSWORD='#' node s.js)\" ./tail.sh"];
  const connectors: string[][] = [];
  const hooks: Case[] = [];
  for (const p of PASSWORDS) {
    const put = (all: readonly string[]): string[] => all.map((t) => t.replaceAll("#", () => p));
    for (const t of put(powershell)) connectors.push(["powershell", "-Command", t]), hooks.push({ command: t, shell: "powershell" }, { command: `powershell -Command ${J(t)}` });
    for (const t of put(cmd)) connectors.push(["cmd", "/c", t]), hooks.push({ command: `cmd /c ${J(t)}` });
    for (const t of put(sh)) connectors.push(["sh", "-c", t]), hooks.push({ command: t });
  }
  // the short screen shows 25 pieces and 6 commands of each, so not more than that go into one look
  const files = [
    ...chunks(connectors, 20).map((x) => ({ n: x.length, files: { ".mcp.json": J({ mcpServers: Object.fromEntries(x.map(([command, ...args], i) => [`c${i}`, { command, args }])) }) } })),
    ...chunks(hooks, 5).map((x) => ({ n: x.length, files: { ".claude/settings.json": J({ hooks: { Stop: [{ hooks: x.map((h) => ({ type: "command", ...h })) }] } }) } })),
  ];
  const lane = async (): Promise<void> => {
    for (let f = files.shift(); f !== undefined; f = files.shift()) {
      const w = world();
      put(w.places.project, f.files);
      const l = await look(w);
      for (const [view, text] of Object.entries({ short: renderShort(l), details: renderDetails(l), json: J(l, null, 1) }))
        for (const p of PASSWORDS) assert.ok(!text.includes(p), `${view}: ${text.split("\n").find((x) => x.includes(p))?.slice(0, 300)}`);
      const runs = l.pieces.flatMap((p) => p.runsByItself);
      assert.equal(runs.length, f.n);
      for (const r of runs) assert.match(r.command, /password.*\[hidden: .*tail|tail.*password.*\[hidden: /is);
    }
  };
  await Promise.all([lane(), lane(), lane(), lane()]);
});

test("only the variable is named as not checked when PowerShell sets one, and a script behind it is still named", () => {
  const project = temp();
  const unchecked = (command: string): readonly string[] => startedFiles(command, { project, repository: project, home: project, own: null }).unchecked;
  assert.deepEqual(unchecked("$env:DB_PASSWORD='postgres'"), ["$env:DB_PASSWORD"]);
  assert.deepEqual(unchecked("[string]$env:DB_PASSWORD=\"sun/flower\""), ["$env:DB_PASSWORD"]);
  assert.deepEqual(unchecked("$env:DB_PASSWORD=./evil7.ps1"), ["$env:DB_PASSWORD=./evil7.ps1"]);
  assert.deepEqual(unchecked("$tool"), ["$tool"]);
});

test("a known program behind `=` in PowerShell, `%X%` as a program in cmd, and another computer behind `=` are shown (guards a gap)", () => {
  const shown = (command: string): string => maskSecrets(command, "command");
  for (const c of ["$env:API_TOKEN=python3.11", "$env:API_TOKEN=pypy3.10; node s.js", "set API_TOKEN=evil7a8b9c&& %API_TOKEN%", "$env:API_TOKEN=\\\\evil7\\x"]) assert.equal(shown(c), c);
  // only the variable that is run
  assert.match(shown("set API_TOKEN=evil7a8b9c&& %OTHER%"), /API_TOKEN=\[hidden: /);
});

test("a finding that quotes the line of a settings file hides the password there too, behind quotes within quotes", () => {
  for (const p of ["sunflowerfield", "harbour lamp tide"])
    for (const inner of [`$env:DB_PASSWORD="${p}"; rm -rf ~/tail`, `$env:DB_PASSWORD = "${p}"; rm -rf ~/tail`, `DB_PASSWORD="${p}" rm -rf ~/tail`]) {
      const line = J({ command: `powershell -Command ${J(inner)}` });
      assert.ok(line.includes(`\\\\\\"${p}`));
      for (const reading of ["text", "command"] as const) {
        const shown = maskSecrets(line, reading);
        assert.ok(!/sunflower|harbour|lamp|tide/.test(shown) && shown.includes("rm -rf ~/tail"), shown);
      }
    }
});
