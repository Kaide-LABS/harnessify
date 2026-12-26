#!/usr/bin/env -S node --no-warnings
// adapt: one command for all of it. Each part reads the line itself; the recorder's part also answers a word that nobody knows.
await import(process.argv[2] === "check-skills" || process.argv[2] === "pack" ? "./cli.ts" : "./collect/cli.ts");
