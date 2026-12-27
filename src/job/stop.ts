// Ctrl-C and its like, for the whole job: what is running now is ended, and nothing after it is started.
type End = (signal: NodeJS.Signals) => void;
export const stopped = { yes: false };
let now: End | null = null;
let listening = false;

/** From the first call on this command hears the signals itself; before that they end it as usual. */
export function running(end: End | null): void {
  now = end;
  if (listening) return;
  listening = true;
  for (const signal of ["SIGINT", "SIGBREAK", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => ((stopped.yes = true), now?.(signal)));
}
