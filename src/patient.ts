// The search needs this one function of src/limit/state.ts, which would bring all the code of the writing limit into every question. The limit is installed as a list of
// files of its own, so it keeps its copy.

/** On Windows a file that another process has open, or is just deleting, gives one of these for a moment. */
const passing = (e: unknown): boolean => process.platform === "win32" && ["EPERM", "EACCES", "EBUSY"].includes((e as NodeJS.ErrnoException).code ?? "");

/** Does it again for about a second while it is refused for a moment, and then ends with the error as it is. */
export function patient<T>(work: () => T): T {
  for (let i = 0; ; i++) {
    try {
      return work();
    } catch (e) {
      if (!passing(e) || i === 40) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
}
