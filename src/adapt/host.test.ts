// Starts Claude Code itself, once for each documented way in which it comes to run code, and compares what fired with what our short screen showed BEFORE the first session.
// Only with ADAPT_HOST=1, which host-test.sh sets: `sh src/adapt/host-test.sh`. That script takes the network away first; the first test makes sure of it.
// The version of Claude Code is pinned in .github/workflows/test.yml. Another job runs the same test every week with the newest version.

import assert from "node:assert/strict";
import { connect } from "node:net";
import { describe, test } from "node:test";
import { version, visit } from "./hostkit.ts";
import { WAYS } from "./ways.ts";

const skip = process.env.ADAPT_HOST === "1" ? false : "starts Claude Code; run it with src/adapt/host-test.sh (Linux, root)";
const named = (screen: string, mark: string, shown?: RegExp): boolean => new RegExp(`\\b${mark}\\b`).test(screen) || shown?.test(screen) === true;
const plain = (s: string): string => s.replace(/\u001b\[[0-9;?<>=]*[A-Za-z]|\u001b\][^\u0007]*\u0007/g, " ").replace(/\s+/g, " ").slice(-600);

test("Claude Code: nothing here can reach another computer, and the version is the expected one", { skip }, async () => {
  // an address and not a name, so that a missing name service alone does not pass for a missing network
  const way = await new Promise<string>((done) => {
    const s = connect({ host: "1.1.1.1", port: 443, timeout: 3000 });
    s.on("connect", () => (s.destroy(), done("open")));
    s.on("timeout", () => (s.destroy(), done("open or filtered: it cannot be told")));
    s.on("error", (e: NodeJS.ErrnoException) => done(e.code ?? "error"));
  });
  assert.equal(way, "ENETUNREACH");
  const v = version();
  assert.match(v, /^\d+\.\d+\.\d+ \(Claude Code\)/);
  if ((process.env.ADAPT_HOST_VERSION ?? "") !== "") assert.ok(v.startsWith(`${process.env.ADAPT_HOST_VERSION} `), `${v}, expected ${process.env.ADAPT_HOST_VERSION}`);
  console.log(`# ${v}`);
});

describe("Claude Code: what fires stands on the short screen", { skip, concurrency: Number(process.env.ADAPT_HOST_LANES ?? 4) }, () => {
  for (const way of WAYS)
    test(way.name, async () => {
      const s = await visit(way);
      const tell = `\nfired: ${s.fired.join(" ") || "nothing"}\nour screen before:\n${s.before}\nour screen after:\n${s.after}\nClaude Code said: ${plain(s.said)}`;
      if (way.cannot !== undefined) assert.match(s.before, way.cannot, `the screen has to say that it cannot know this${tell}`);
      else if (way.before !== undefined) {
        for (const re of way.before) assert.match(s.before, re, tell);
        if (way.after !== false) for (const m of s.fired) assert.ok(named(s.after, m, way.shown?.[m]), `${m} FIRED, ITS FILES ARE HERE NOW, AND THE SCREEN DOES NOT NAME IT${tell}`);
      } else for (const m of s.fired) assert.ok(named(s.before, m, way.shown?.[m]), `${m} FIRED AND THE SCREEN DOES NOT NAME IT${tell}`);
      if (s.fired.length > 0 && way.cannot === undefined) assert.doesNotMatch(s.before, /^ {2}0 run a command by themselves\.$/m, tell);
      // or this test would prove nothing any more
      // (the ordinary window is closed as soon as everything has fired, which can be before the first question)
      if (way.window !== true) assert.ok(s.asked > 0, `Claude Code did not ask the listener that plays the model${tell}`);
      for (const m of way.fires) assert.ok(s.fired.includes(m), `${m} did not fire: this way works differently now, and has to be looked at again${tell}`);
    });
});
