// The production {@link TextCall}: resolve the adapter, build the (pure) text invocation, merge env the same
// way `runTurn` does (`{ ...process.env, ...invocation.env }`), spawn through the one sanctioned
// `runProcess`, interpret. A provider that cannot do text calls is a modelled failure, not a throw.

import { InternalError } from "../domain/errors.ts";
import type { ProviderId } from "../domain/run.ts";
import type { AdapterRegistry } from "../ports/provider-adapter.ts";
import type { TextCall, TextCallResult } from "../ports/text-provider.ts";
import { isTextCapable } from "../ports/text-provider.ts";
import { ADAPTER_REGISTRY } from "../adapters/registry.ts";
import { runProcess } from "../util/exec.ts";
import type { EventSink } from "../osa/events.ts";

/** Dependencies of {@link makeTextCall}; every field defaults to the real thing. */
export interface TextCallDeps {
  readonly adapters?: Readonly<Partial<AdapterRegistry>>;
  readonly runProcessFn?: typeof runProcess;
  readonly events?: EventSink;
  /** Default per-provider model, used when a request does not carry its own `modelOverride`. */
  readonly modelOverrides?: Readonly<Partial<Record<ProviderId, string>>>;
}

function filteredProcessEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) env[k] = v;
  }
  return env;
}

/** Builds the production {@link TextCall}. Logs a `text_call` event per call when `deps.events` is given. */
export function makeTextCall(deps: TextCallDeps = {}): TextCall {
  const spawn = deps.runProcessFn ?? runProcess;
  return async (provider: ProviderId, req, purpose): Promise<TextCallResult> => {
    const adapter = deps.adapters?.[provider] ?? ADAPTER_REGISTRY[provider];
    if (!isTextCapable(adapter)) {
      const outcome = { ok: false, text: null, failure: new InternalError(`${provider} does not support text calls`, { provider }) };
      return { provider, outcome, durationMs: 0 };
    }
    if (req.webSearch && !adapter.textCapabilities.webSearch) {
      const outcome = {
        ok: false,
        text: null,
        failure: new InternalError(`${provider} has no built-in web search; route this call to a provider that does`, { provider }),
      };
      return { provider, outcome, durationMs: 0 };
    }
    if (req.execute === true && !adapter.textCapabilities.execute) {
      const outcome = { ok: false, text: null, failure: new InternalError(`${provider} cannot run commands in a text call; route this call to a provider that can`, { provider }) };
      return { provider, outcome, durationMs: 0 };
    }
    const effective = req.modelOverride === null ? { ...req, modelOverride: deps.modelOverrides?.[provider] ?? null } : req;
    const invocation = adapter.buildTextInvocation(effective);
    const started = Date.now();
    const raw = await spawn({
      command: invocation.command,
      args: invocation.args,
      cwd: invocation.cwd,
      env: { ...filteredProcessEnv(), ...invocation.env },
      stdin: invocation.stdin,
      timeoutMs: req.timeoutMs,
    });
    const outcome = adapter.interpretTextResult(raw);
    const durationMs = Date.now() - started;
    await deps.events?.emit("text_call", {
      provider,
      purpose,
      ok: outcome.ok,
      webSearch: req.webSearch,
      durationMs,
      failure: outcome.failure?.message ?? null,
    });
    return { provider, outcome, durationMs };
  };
}
