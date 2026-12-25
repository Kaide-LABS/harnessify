// Prices are data (prices.json, with a date). A model that is not in the data has no price: never guessed.
import { readFileSync } from "node:fs";

export function loadPrices(file = new URL("./prices.json", import.meta.url)) {
  const data = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, "")); // Windows may write a byte-order mark
  const price = (model) => (Object.hasOwn(data.models, baseName(model)) ? data.models[baseName(model)] : undefined);
  const cheap = data.models[data.cheapModel];
  return {
    date: data.date,
    cheapName: data.cheapModel,
    cheap,
    price,
    /** Prices of one request: a long prompt makes the whole request dearer on some models. */
    at(model, promptTokens) {
      const p = price(model);
      return p === undefined ? undefined : scaled(p, promptTokens);
    },
  };
}

export function scaled(p, promptTokens) {
  const k = p.longAbove !== undefined && promptTokens > p.longAbove ? p.longTimes : 1;
  return { input: p.input * k / 1e6, output: p.output * k / 1e6, read: p.read * k / 1e6, write5m: p.write5m * k / 1e6, write1h: p.write1h * k / 1e6 };
}

export const baseName = (model) => model.toLowerCase().replace(/\[1m\]$/, "").replace(/-\d{8}$/, "");

/** A model name is printed only if it has the shape of a public model name; anything else could hold private words. */
export const printable = (model) =>
  /^claude-(?:(?:opus|sonnet|haiku|fable|mythos|instant)-)?\d{1,2}(?:-\d{1,2})?(?:-(?:opus|sonnet|haiku))?(?:-\d{8}|-latest)?(?:\[1m\])?$/.test(model);
