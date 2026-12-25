// Dollars per million tokens. One-hour write, cache read and output are the figures of the spec, section 1.1. The spec says that the five-minute write is three
// eighths cheaper (section 8.3), which gives $5. Plain input is not in the spec: half the one-hour write, as the provider's price list has it for every model.

export const ASSUMED_MODEL = "claude-opus-5-5";
export const PRICE = { input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 } as const;
export const PRICE_NOTE = `Prices assumed for every request: ${ASSUMED_MODEL} at list price, per million tokens: input $4, cache write $5 (five minutes) or $8 (one hour), cache read $0.20, output $20.`;
