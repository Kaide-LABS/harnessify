// Which settings files Claude Code leaves out whole. One value of a wrong kind is enough for that, and then what the file denies starts. Every field here was tried with 2.1.358, each with a number, a word,
// a switch, lists, an object, null and a number below 0; a field that is not here took everything. An organisation's file loses only that field.

type Fine = (v: unknown) => boolean;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text: Fine = (v) => typeof v === "string";
const flag: Fine = (v) => typeof v === "boolean";
const object: Fine = isObj;
const array: Fine = Array.isArray;
const texts: Fine = (v) => Array.isArray(v) && v.every(text);
const every = (fine: Fine): Fine => (v) => Array.isArray(v) && v.every(fine);
const number: Fine = (v) => typeof v === "number";
const whole: Fine = (v) => Number.isInteger(v) && (v as number) >= 1;
const names: Fine = (v) => text(v) || texts(v);
const one = (...words: string[]): Fine => (v) => words.includes(v as string);
const orNull = (fine: Fine): Fine => (v) => v === null || fine(v);
const each = (fine: Fine): Fine => (v) => isObj(v) && Object.values(v).every(fine);
/** An object; only the fields named here are looked at, `must` have to be there. */
const shape = (fields: Record<string, Fine>, ...must: string[]): Fine => (v) => isObj(v) && must.every((k) => v[k] !== undefined) && Object.entries(fields).every(([k, fine]) => !Object.hasOwn(v, k) || v[k] === undefined || fine(v[k]));
const all = (fine: Fine, fields: string): Record<string, Fine> => Object.fromEntries(fields.trim().split(/\s+/).map((k) => [k, fine]));
const COMMAND = { type: one("command"), command: text };
const MARKET = every(shape({ source: one("github", "git", "url", "npm", "file", "directory", "hostPattern", "pathPattern", "settings") }, "source"));

const SETTINGS = shape({
  ...all(text, "$schema apiKeyHelper awsCredentialExport awsAuthRefresh plansDirectory language model otelHeadersHelper outputStyle prUrlTemplate pluginTrustMessage agent autoMemoryDirectory minimumVersion advisorModel gcpAuthRefresh requiredMaximumVersion requiredMinimumVersion claudeMd processWrapper"),
  ...all(flag, `autoMemoryEnabled includeGitInstructions includeCoAuthoredBy respectGitignore fastMode disableAllHooks spinnerTipsEnabled terminalProgressBarEnabled showTurnDuration prefersReducedMotion alwaysThinkingEnabled
    forceRemoteSettingsRefresh showClearContextOnPlanAccept showThinkingSummaries voiceEnabled wslInheritsWindowsSettings autoCompactEnabled respondToBashCommands wheelScrollAccelerationEnabled awaySummaryEnabled autoScrollEnabled
    allowAllClaudeAiMcps agentPushNotifEnabled axScreenReader inputNeededNotifEnabled syntaxHighlightingDisabled verbose workflowKeywordTriggerEnabled emojiCompletionEnabled`),
  ...all(orNull(flag), `fastModePerSessionOptIn enableAllProjectMcpServers allowManagedHooksOnly allowManagedPermissionRulesOnly skipWebFetchPreflight allowManagedMcpServersOnly channelsEnabled disableSkillShellExecution
    skipDangerousModePermissionPrompt useAutoModeDuringPlan disableAgentView enforceAvailableModels fileCheckpointingEnabled disableBundledSkills disableArtifact disableClaudeAiConnectors disableRemoteControl disableWorkflows
    remoteControlAtStartup enableArtifact disableSideloadFlags`),
  disableDeepLinkRegistration: orNull((v) => flag(v) || v === "disable"),
  ...all(texts, "claudeMdExcludes availableModels httpHookAllowedEnvVars allowedHttpHookUrls companyAnnouncements fallbackModel pluginSuggestionMarketplaces"),
  ...all(names, "enabledMcpjsonServers disabledMcpjsonServers forceLoginOrgUUID"),
  allowedChannelPlugins: every(shape(all(text, "marketplace plugin"), "marketplace", "plugin")),
  sshConfigs: every(shape(all(text, "id name sshHost"), "id", "name", "sshHost")),
  ...all(orNull(MARKET), "strictKnownMarketplaces blockedMarketplaces"),
  pluginConfigs: each(shape({ options: each((v) => !isObj(v)), mcpServers: object })),
  env: object,
  modelOverrides: each(text),
  enabledPlugins: each((v) => flag(v) || texts(v)),
  skillOverrides: each(one("on", "off", "name-only", "user-invocable-only")),
  ...all(whole, "cleanupPeriodDays skillListingMaxDescChars"),
  feedbackSurveyRate: (v) => number(v) && (v as number) >= 0 && (v as number) <= 1,
  skillListingBudgetFraction: (v) => number(v) && (v as number) > 0 && (v as number) <= 1,
  autoUpdatesChannel: one("latest", "stable", "rc"),
  defaultShell: one("bash", "powershell"),
  tui: one("default", "fullscreen"),
  workflowSizeGuideline: one("unrestricted", "small", "medium", "large"),
  parentSettingsBehavior: one("first-wins", "merge"),
  disableAutoMode: orNull(one("disable")),
  statusLine: shape({ ...COMMAND, padding: number }, "type", "command"),
  fileSuggestion: shape(COMMAND, "type", "command"),
  spinnerVerbs: shape({ mode: one("append", "replace"), verbs: texts }, "mode", "verbs"),
  permissions: shape({ ...all(array, "allow deny ask"), additionalDirectories: texts, blockWritesOutsideWorkingDirectories: flag, ...all(one("disable"), "disableBypassPermissionsMode disableAutoMode"), defaultMode: one("acceptEdits", "bypassPermissions", "default", "dontAsk", "plan", "auto", "manual") }),
  attribution: (v) => flag(v) || shape({ commit: text, pr: text, sessionUrl: flag })(v),
  worktree: shape({ ...all(texts, "sparsePaths symlinkDirectories"), baseRef: one("fresh", "head") }),
  voice: shape({ ...all(flag, "enabled autoSubmit"), mode: one("hold", "tap") }),
  autoMode: shape({ ...all(texts, "allow soft_deny environment hard_deny"), classifyAllShell: flag }),
  sandbox: shape({
    ...all(flag, "autoAllowBashIfSandboxed enableWeakerNetworkIsolation enableWeakerNestedSandbox allowUnsandboxedCommands enabled failIfUnavailable allowAppleEvents"),
    excludedCommands: texts,
    ignoreViolations: each(texts),
    ripgrep: shape({ command: text, args: texts }, "command"),
    network: shape({ ...all(texts, "allowUnixSockets allowedDomains deniedDomains allowMachLookup"), ...all(flag, "allowLocalBinding allowAllUnixSockets allowManagedDomainsOnly strictAllowlist"), ...all(number, "httpProxyPort socksProxyPort"), tlsTerminate: shape(all(text, "caCertPath caKeyPath")) }),
    filesystem: shape({ ...all(texts, "allowWrite denyWrite denyRead allowRead"), ...all(flag, "allowManagedReadPathsOnly disabled") }),
    credentials: shape({ files: every(shape(all(text, "path mode"), "path", "mode")), envVars: every(shape(all(text, "name mode"), "name", "mode")), allowPlaintextInject: flag }),
  }),
});
/** Does Claude Code leave out a settings file with this content whole? */
export const leftOut = (settings: Record<string, unknown>): boolean => !SETTINGS(settings);
