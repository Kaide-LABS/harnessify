// Shared fixtures for OSA pipeline tests. Named *.test.ts so the boundary scan and the publish build exclude it;
// it contains only data builders (the runner reports it as an empty, passing file).

import { execFileSync } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { BabyPrd } from "../domain/intake.ts";
import type { ProviderId } from "../domain/run.ts";
import type { TextCall, TextCallResult, TextRequest } from "../ports/text-provider.ts";

/** A valid PRD with one safe and (optionally) one risky assumption. */
export function samplePrd(opts: { risky?: boolean } = {}): BabyPrd {
  return {
    tldr: ["A small command-line tool that counts words in text files.", "You run it on a file and it prints the count.", "You will know it works when the counts match a manual count."],
    problem: "People want a quick word count without opening an editor.",
    users: "Writers and students working in a terminal.",
    inScope: ["Count words in one or more files", "Print a total"],
    outOfScope: ["A graphical interface"],
    acceptanceCriteria: ["Running the tool on a file with 5 words prints 5.", "A missing file prints a clear error and exits non-zero."],
    constraints: ["Node.js only", "No network access"],
    researchPlan: {
      topic: "Word counting CLI",
      timeRange: "last 3 years",
      items: [
        { slug: "node-cli-conventions", title: "Node CLI conventions", question: "How should a Node CLI parse arguments and exit?", modules: ["general-web"] },
        { slug: "tokenization-prior-art", title: "Tokenisation prior art", question: "How do existing tools define a word?", modules: ["general-web", "academic-papers"] },
      ],
      docsTargets: ["Node.js"],
      academicQueries: ["word segmentation algorithms"],
      priorArtQueries: ["word count cli node"],
    },
    assumptions: [
      { text: "Words are separated by whitespace.", risk: "safe" },
      ...(opts.risky === true ? [{ text: "Input files may contain personal data and are never uploaded.", risk: "risky" as const }] : []),
    ],
  };
}

/** A fake {@link TextCall} replying with the scripted texts in order (last one repeats). Records requests. */
export function scriptedTextCall(replies: readonly (string | Error)[]): { call: TextCall; requests: { provider: ProviderId; req: TextRequest; purpose: string }[] } {
  const requests: { provider: ProviderId; req: TextRequest; purpose: string }[] = [];
  let i = 0;
  const call: TextCall = (provider, req, purpose) => {
    requests.push({ provider, req, purpose });
    const reply = replies[Math.min(i, replies.length - 1)];
    i += 1;
    const result: TextCallResult =
      typeof reply === "string"
        ? { provider, outcome: { ok: true, text: reply, failure: null }, durationMs: 1 }
        : { provider, outcome: { ok: false, text: null, failure: reply as never }, durationMs: 1 };
    return Promise.resolve(result);
  };
  return { call, requests };
}

/** A fresh temp git repo with one commit. */
export async function tempGitRepo(prefix = "osa-test-"): Promise<string> {
  const dir = await mkdtemp(`${tmpdir()}/${prefix}`);
  const run = (...args: string[]): void => {
    execFileSync("git", args, { cwd: dir, stdio: "ignore" });
  };
  run("init", "-q");
  run("config", "user.email", "osa-test@example.com");
  run("config", "user.name", "osa-test");
  run("config", "commit.gpgsign", "false");
  await writeFile(`${dir}/README.md`, "# fixture\n", "utf8");
  run("add", "-A");
  run("commit", "-q", "-m", "initial");
  return dir;
}
