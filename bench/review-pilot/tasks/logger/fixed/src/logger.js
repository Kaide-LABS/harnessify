export const LEVELS = ["debug", "info", "warn", "error"];

const DEFAULT_OPTIONS = { level: "info", tags: [] };

export function createLogger(options = {}) {
  const config = { ...DEFAULT_OPTIONS, ...options, tags: [...(options.tags ?? DEFAULT_OPTIONS.tags)] };
  if (!LEVELS.includes(config.level)) {
    throw new RangeError(`unknown level: ${config.level}`);
  }
  const stored = [];

  const logger = {
    options: config,
    log(level, message) {
      const rank = LEVELS.indexOf(level);
      if (rank === -1) {
        throw new RangeError(`unknown level: ${level}`);
      }
      if (rank < LEVELS.indexOf(config.level)) {
        return;
      }
      const tags = config.tags.length > 0 ? ` [${config.tags.join(",")}]` : "";
      stored.push(`[${level.toUpperCase()}]${tags} ${message}`);
    },
    withTag(tag) {
      config.tags.push(tag);
      return logger;
    },
    lines() {
      return [...stored];
    },
  };
  return logger;
}
