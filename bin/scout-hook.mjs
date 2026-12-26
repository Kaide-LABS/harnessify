// The scout's hooks in Claude Code. They are started by this file and not by their source: installed, that lies below node_modules, where Node does not take types out by itself.
import "./hook.mjs";
await import("../src/scout/hook.ts");
// after our own work, and silent: an earlier recorder of `adapt` stores words, and an update alone does not end it
await (await import("../src/adapt/collect/stop.ts")).stopEarlier();
