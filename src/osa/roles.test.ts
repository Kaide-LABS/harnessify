import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { planTurnSequence } from "../dispatch/plan.ts";
import { OsaConfig, applyRoles, rolesSetSeats } from "../domain/osa-config.ts";
import { chooseResearchProviders } from "../research/routing.ts";
import { StageError } from "../domain/errors.ts";
import { keysShadowedByRoles, loadOsaConfig } from "../util/config-file.ts";
import { tempGitRepo } from "./fixtures.test.ts";
import { describeRoleSeats, resolveRoles } from "./roles.ts";
import { plannerSeatOf } from "./seats.ts";

/** The assignment the project owner asked for: Codex builds, Sonnet reviews, Opus plans / cross-checks / red-teams, Sonnet researches. */
const OWNER_ROLES = {
  planner: { provider: "claude", model: "opus" },
  researcher: { provider: "claude", model: "sonnet" },
  crossChecker: { provider: "claude", model: "opus" },
  builder: { provider: "codex" },
  reviewer: { provider: "claude", model: "sonnet" },
  lateralArchitecture: { provider: "codex" },
  implication: { provider: "claude", model: "opus" },
  redTeam: { provider: "claude", model: "opus" },
  application: { provider: "claude", model: "opus" },
};
const allWeb = { hasWebSearch: () => true, hasNoFileAccess: () => false, canExecute: () => true };

test("roles: the owner's assignment expands to the right pair, seat models, pins and per-role models", () => {
  const c = applyRoles(OsaConfig.parse({ roles: OWNER_ROLES }));
  assert.deepEqual(c.providers.pair, ["claude-code", "codex-cli"]);
  assert.deepEqual(c.providers.seatModels, ["opus", null]);
  assert.deepEqual(c.providers.rolePins, { "codex-cli": "executor", "claude-code": "reviewer" });
  assert.equal(c.providers.reviewerModel, "sonnet");
  assert.equal(c.providers.builderModel, undefined);
  assert.deepEqual(c.research.researcher, { provider: "claude-code", model: "sonnet" });
  assert.deepEqual(c.research.crossChecker, { provider: "claude-code", model: "opus" });
  assert.equal(c.agents.lateralArchitectureProvider, "codex-cli");
  assert.equal(c.agents.implicationModel, "opus");
  assert.equal(c.agents.applicationModel, "opus");
  assert.equal(c.agents.redTeam, true, "naming roles.redTeam switches the agent on");
  assert.equal(c.agents.redTeamProvider, "claude-code");
  assert.equal(c.agents.redTeamModel, "opus");
  assert.equal(rolesSetSeats(OsaConfig.parse({ roles: OWNER_ROLES })), true);
});

test("roles: the build's own turn planner runs it as asked -- Codex writes every executor turn, Claude Sonnet reviews", () => {
  const c = applyRoles(OsaConfig.parse({ roles: OWNER_ROLES }));
  const turns = planTurnSequence({
    executor_providers: c.providers.pair,
    seat_models: c.providers.seatModels,
    reviewer_provider: null,
    ...(c.providers.rolePins !== undefined ? { role_pins: c.providers.rolePins } : {}),
    ...(c.providers.reviewerModel !== undefined ? { reviewer_model: c.providers.reviewerModel } : {}),
  });
  assert.deepEqual(turns.map((t) => [t.archetype, t.provider, t.model ?? null]), [["executor", "codex-cli", null], ["executor", "codex-cli", null], ["reviewer", "claude-code", "sonnet"]]);
  assert.equal(turns[2]?.reviewerReviewedOwnWork, false);
});

test("roles: a builder_model / reviewer_model beats the seat model, so one provider can plan on Opus and review on Sonnet", () => {
  const sameProvider = OsaConfig.parse({ roles: { planner: { provider: "claude", model: "opus" }, builder: { provider: "claude", model: "sonnet" }, reviewer: { provider: "claude", model: "opus" } } });
  const c = applyRoles(sameProvider);
  assert.deepEqual(c.providers.pair, ["claude-code", "claude-code"]);
  assert.equal(c.providers.rolePins, undefined, "one provider: nothing to pin");
  const turns = planTurnSequence({ executor_providers: c.providers.pair, seat_models: c.providers.seatModels, reviewer_provider: null, builder_model: c.providers.builderModel as string, reviewer_model: c.providers.reviewerModel as string });
  assert.deepEqual(turns.map((t) => t.model), ["sonnet", "sonnet", "opus"]);
  assert.equal(turns[2]?.reviewerReviewedOwnWork, false, "a different model reviews, so it is not reviewing its own work");
  // with no role-level models nothing changes from before
  const legacy = planTurnSequence({ executor_providers: ["claude-code", "codex-cli"], seat_models: [null, null], reviewer_provider: null });
  assert.deepEqual(legacy.map((t) => [t.archetype, t.provider]), [["executor", "claude-code"], ["executor", "codex-cli"], ["reviewer", "claude-code"]]);
});

test("roles: the researcher, cross-checker and agents may use any provider", () => {
  const free = applyRoles(OsaConfig.parse({ roles: { planner: { provider: "claude" }, builder: { provider: "codex" }, researcher: { provider: "opencode" }, application: { provider: "antigravity" } } }));
  assert.equal(free.research.researcher?.provider, "opencode-cli");
  assert.equal(applyRoles(OsaConfig.parse({})).providers.pair[0], "claude-code", "no roles: the config is returned unchanged");
  assert.equal(rolesSetSeats(OsaConfig.parse({ roles: { researcher: { provider: "claude" } } })), false, "researcher alone does not touch the seats");
});

test("roles: research routing honours the pins, and refuses a researcher with no web search", () => {
  const same = chooseResearchProviders(["claude-code", "codex-cli"], () => true, (p) => p === "claude-code", [null, null], { researcher: { provider: "claude-code", model: "sonnet" }, reviewer: { provider: "claude-code", model: "opus" } });
  assert.deepEqual([same.researcher, same.researcherModel, same.reviewer, same.reviewerModel, same.routedAway], ["claude-code", "sonnet", "claude-code", "opus", false]);
  const onlyResearcher = chooseResearchProviders(["claude-code", "codex-cli"], () => true, () => false, ["opus", null], { researcher: { provider: "codex-cli", model: null } });
  assert.equal(onlyResearcher.researcher, "codex-cli");
  assert.equal(onlyResearcher.reviewer, "codex-cli", "the other side falls back to the pair's own choice");
  assert.throws(() => chooseResearchProviders(["claude-code", "codex-cli"], (p) => p !== "antigravity-cli", () => false, [null, null], { researcher: { provider: "antigravity-cli", model: null } }), StageError);
  const none = chooseResearchProviders(["claude-code", "codex-cli"], () => true, (p) => p === "claude-code");
  assert.equal(none.researcher, "claude-code", "no pins: exactly the behaviour from before");
});

test("roles: resolveRoles reports every role as it will really run", () => {
  const c = applyRoles(OsaConfig.parse({ roles: OWNER_ROLES }));
  const r = resolveRoles(c, [{ provider: "claude-code", model: "opus" }, { provider: "codex-cli", model: null }], allWeb);
  assert.deepEqual(describeRoleSeats(r), {
    planner: "claude-code (opus)",
    researcher: "claude-code (sonnet)",
    crossChecker: "claude-code (opus)",
    builder: "codex-cli",
    reviewer: "claude-code (sonnet)",
    lateralArchitecture: "codex-cli",
    implication: "claude-code (opus)",
    redTeam: "claude-code (opus)",
    application: "claude-code (opus)",
  });
  assert.equal(r.review.author.provider, "codex-cli");
  assert.equal(r.review.reviewer.model, "sonnet");
  assert.equal(r.review.level, "different-family", "Codex wrote it and a Claude model reviews it");
  // a switched-off agent is null, not guessed
  const off = resolveRoles(OsaConfig.parse({ agents: { implication: false, redTeam: false, lateralArchitecture: false, application: false }, research: { enabled: false } }), [], allWeb);
  assert.deepEqual([off.seats.implication, off.seats.redTeam, off.seats.lateralArchitecture, off.seats.application, off.seats.researcher], [null, null, null, null, null]);
});

test("roles: the config file loads, treats roles-defined seats as explicitly named, and warns about keys it overrides", async () => {
  const repo = await tempGitRepo("osa-roles-");
  await writeFile(`${repo}/osa.config.json`, JSON.stringify({ roles: OWNER_ROLES }), "utf8");
  const loaded = await loadOsaConfig(repo);
  assert.equal(loaded.pairSet, true, "OSA must not re-choose seats from what is installed when roles name them");
  assert.deepEqual(loaded.config.providers.pair, ["claude-code", "codex-cli"]);
  assert.deepEqual(loaded.warnings, []);

  await writeFile(`${repo}/osa.config.json`, JSON.stringify({ roles: OWNER_ROLES, providers: { pair: ["codex", "claude"], seatModels: [null, null] }, agents: { implicationModel: "sonnet" } }), "utf8");
  const shadow = await loadOsaConfig(repo);
  assert.deepEqual(shadow.config.providers.pair, ["claude-code", "codex-cli"], "roles win");
  assert.equal(shadow.config.agents.implicationModel, "opus");
  assert.match(shadow.warnings.join(" "), /providers\.pair, providers\.seatModels, agents\.implicationModel/);
  assert.deepEqual(keysShadowedByRoles({ providers: { pair: [] } }), [], "no roles block, nothing is shadowed");

  await mkdir(`${repo}/x`, { recursive: true });
});

test("roles: a bad role (unknown key, empty model, unknown provider) is rejected by the schema", () => {
  assert.equal(OsaConfig.safeParse({ roles: { buildr: { provider: "codex" } } }).success, false);
  assert.equal(OsaConfig.safeParse({ roles: { builder: { provider: "codex", model: "" } } }).success, false);
  assert.equal(OsaConfig.safeParse({ roles: { builder: { provider: "gpt" } } }).success, false);
  assert.equal(OsaConfig.safeParse({ roles: { builder: { provider: "codex", modle: "x" } } }).success, false);
});

/** Runs the build's own turn planner over an expanded config. */
function turnsOf(c: ReturnType<typeof applyRoles>) {
  return planTurnSequence({
    executor_providers: c.providers.pair,
    seat_models: c.providers.seatModels,
    reviewer_provider: null,
    ...(c.providers.rolePins !== undefined ? { role_pins: c.providers.rolePins } : {}),
    ...(c.providers.builderModel !== undefined ? { builder_model: c.providers.builderModel } : {}),
    ...(c.providers.reviewerModel !== undefined ? { reviewer_model: c.providers.reviewerModel } : {}),
  }).map((t) => [t.archetype, t.provider, t.model ?? null]);
}

test("roles: a planner on one provider with builder AND reviewer both on another plans apart from the build", () => {
  const c = applyRoles(OsaConfig.parse({ roles: { planner: { provider: "opencode", model: "anthropic/claude-opus-5-5" }, builder: { provider: "claude", model: "sonnet" }, reviewer: { provider: "claude", model: "sonnet" } } }));
  assert.deepEqual(c.providers.pair, ["claude-code", "claude-code"]);
  assert.deepEqual(c.providers.planner, { provider: "opencode-cli", model: "anthropic/claude-opus-5-5" });
  assert.equal(c.providers.rolePins, undefined);
  assert.deepEqual(turnsOf(c), [["executor", "claude-code", "sonnet"], ["executor", "claude-code", "sonnet"], ["reviewer", "claude-code", "sonnet"]]);
  assert.deepEqual(plannerSeatOf(c), { provider: "opencode-cli", model: "anthropic/claude-opus-5-5" });
  assert.equal(describeRoleSeats(resolveRoles(c, [], allWeb)).planner, "opencode-cli (anthropic/claude-opus-5-5)");
});

test("roles: planner, builder and reviewer may be three different providers", () => {
  const c = applyRoles(OsaConfig.parse({ roles: { planner: { provider: "claude", model: "opus" }, builder: { provider: "codex" }, reviewer: { provider: "opencode" } } }));
  assert.deepEqual(c.providers.pair, ["opencode-cli", "codex-cli"]);
  assert.deepEqual(turnsOf(c), [["executor", "codex-cli", null], ["executor", "codex-cli", null], ["reviewer", "opencode-cli", null]]);
  assert.deepEqual(plannerSeatOf(c), { provider: "claude-code", model: "opus" });
  const seats = describeRoleSeats(resolveRoles(c, [], allWeb));
  assert.deepEqual([seats.planner, seats.builder, seats.reviewer], ["claude-code (opus)", "codex-cli", "opencode-cli"]);
});

test("roles: when the planner takes part in the build it is still seat 0, with no separate planner seat", () => {
  const c = applyRoles(OsaConfig.parse({ roles: OWNER_ROLES }));
  assert.equal(c.providers.planner, undefined);
  assert.deepEqual(plannerSeatOf(c), { provider: "claude-code", model: "opus" });
});

test("roles: a separate planner seat is loaded from a config file without a refusal", async () => {
  const repo = await tempGitRepo();
  await writeFile(`${repo}/osa.config.json`, JSON.stringify({ roles: { planner: { provider: "claude" }, builder: { provider: "codex" }, reviewer: { provider: "codex" } } }), "utf8");
  const loaded = await loadOsaConfig(repo);
  assert.deepEqual(loaded.config.providers.pair, ["codex-cli", "codex-cli"]);
  assert.equal(loaded.config.providers.planner?.provider, "claude-code");
});
