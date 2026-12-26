// The hidden checks. node check.mjs JOB DIR-OF-THE-RESULT [ANSWER-FILE]   prints {"right": ..., "failed": [...]}
// The hidden files go into a copy of the result, never into the folder a model worked in. A check that fails is run once more (busy machine); it counts as failed if it fails both times.
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const HERE = import.meta.dirname;
const T = "/opt/wj"; // tools: Go caches and the two Python environments
export const ENV = { PATH: "/usr/local/go/bin:/opt/node22/bin:/usr/local/bin:/usr/bin:/bin", LANG: "C.UTF-8", GOMODCACHE: `${T}/gomod`, GOCACHE: `${T}/gocache`, GOPROXY: "off", GOTOOLCHAIN: "local", HOME: "/tmp" };
const go = (...a) => ["go", "test", "-count=1", ...a];
const JOBS = {
  kanban: [go("./pkg/models", "-run", "TestHiddenKanban"), go("./pkg/models", "-run", "TestBucket|TestTaskCollection|TestProjectView")],
  logfile: [[`${T}/venv-beets/bin/python`, "-m", "pytest", "-q", "-p", "no:randomly", "test/ui/commands/test_hidden.py"], [`${T}/venv-beets/bin/python`, "-m", "pytest", "-q", "test/ui/commands/test_import.py"]],
  skipverify: [go("./server/forge/setup", "-run", "Hidden"), go("./cmd/server", "-run", "Hidden"), go("./server/forge/bitbucketdatacenter/...", "./server/forge/setup")],
  calendar: ["duration", "lang"].map((k) => [`${T}/venv-mealie/bin/python`, "-m", "pytest", "-q", "-p", "no:cacheprovider", "tests/integration_tests/user_household_tests/test_hidden.py", "-k", k]).concat([[`${T}/venv-mealie/bin/python`, "-m", "pytest", "-q", "-p", "no:cacheprovider", "tests/integration_tests/user_household_tests/test_group_mealplan_ical.py", "tests/unit_tests/services_tests/test_mealplan_ical.py"]]),
  brackets: [go("./internal/persis/file/dagrun", "-run", "TestHiddenIsEmpty"), go("./internal/persis/file/dagrun", "-run", "TestHiddenInRange"), go("./internal/persis/file/backfill", "-run", "TestHidden"), go("./internal/persis/file", "-run", "TestHidden"), go("./internal/persis/file/migration", "-run", "TestRunMakesWorkspacesNamespaces"),
    go("./internal/runtime/builtin/browser", "-run", "TestHidden"), go("./internal/tools/aqua", "-run", "TestHidden"), go("./internal/persis/file/dagrun", "./internal/persis/file/backfill", "./internal/runtime/builtin/browser", "./internal/runtime/builtin/internal/...", "-run", "Glob|TestResolveUpload|TestDataRoot|TestStore|Retention")],
};
/** The question: eight facts that stand in the code; right with at least seven. */
export const FACTS = {
  "the hold lasts 5 minutes": [/\b(5|five)[ -]?(m\b|min)/i],
  "bd heartbeat keeps it alive": [/heartbeat/i],
  "bd reclaim gives it back": [/bd reclaim|`reclaim`/i],
  "not by itself: somebody or a timer has to run it": [/(not|never|nothing|no\b|n't)[^.]{0,80}(automatic|by itself|on its own|own accord|built[- ]in|background|daemon|scheduler|self)|supervisor|cron|timer|(someone|somebody|something|you)[^.]{0,40}(must|has to|have to|needs? to) run|must be run|has to be run/i],
  "waits 10 minutes more by default": [/\b(10|ten)[ -]?(m\b|min)|(2\s?[×x]|twice|two times|double)[^.]{0,40}(ttl|lease|hold|5)/i],
  "no assignee, open again": [/(assignee|owner)[^.]{0,60}(clear|remov|empt|unset|blank)|(clear|remov|empt|unset|blank)[^.]{0,60}(assignee|owner)|unassign/i, /\bopen\b/i],
  "an event stays": [/\bevents?\b|lease_reclaimed|history|journal/i],
  "holds that another copy granted are left out": [/(another|other|different|foreign|granted|granting|own)[^.]{0,80}(replica|node|copy|copies|clone)|(replica|node|copy|copies)[^.]{0,80}(granted|other|another|foreign|different)|node_id/i],
};
export function facts(text) {
  const failed = Object.entries(FACTS).filter(([, all]) => !all.every((r) => r.test(text))).map(([k]) => k);
  return { right: failed.length <= 1, failed };
}
export function check(job, dir, answer = "") {
  if (job === "lease") {
    const changed = execFileSync("git", ["-C", dir, "status", "--porcelain"], { encoding: "utf8" }).split("\n").filter((l) => l !== "" && !l.includes(".claude/"));
    const f = facts(answer);
    return { right: f.right && changed.length === 0, failed: [...f.failed, ...(changed.length ? ["files were changed"] : [])] };
  }
  const copy = `${dir}-check`;
  rmSync(copy, { recursive: true, force: true });
  execFileSync("cp", ["-a", dir, copy]);
  cpSync(join(HERE, "jobs", job, "hidden"), copy, { recursive: true });
  const env = { ...ENV, HOME: `${copy}/.home-of-check`, VIKUNJA_SERVICE_ROOTPATH: copy, PRODUCTION: "False" };
  const failed = [], notes = [];
  for (const [file, ...args] of JOBS[job]) {
    const run = () => spawnSync(file, args, { cwd: copy, env, encoding: "utf8", timeout: 600_000, maxBuffer: 1 << 28 });
    let r = run();
    if (r.status !== 0) r = run();
    if (r.status !== 0) { failed.push(args.slice(2).join(" ").slice(0, 110)); notes.push((r.stdout + r.stderr).slice(-1500)); }
  }
  rmSync(copy, { recursive: true, force: true });
  return { right: failed.length === 0, failed, notes };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [job, dir, answer] = process.argv.slice(2);
  const r = check(job, dir, answer ? readFileSync(answer, "utf8") : "");
  console.log(JSON.stringify({ job, right: r.right, failed: r.failed }));
  if (process.env.NOTES) console.log((r.notes ?? []).join("\n---\n"));
}
