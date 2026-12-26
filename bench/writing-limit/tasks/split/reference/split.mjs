#!/usr/bin/env node
// Works out who owes whom after a trip.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

class Usage extends Error {}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function isDay(text) {
  if (!DAY.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(text);
}

/** "12.3" as 1230 cents. */
function cents(text) {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  const value = m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : 0;
  if (value <= 0 || !Number.isSafeInteger(value)) throw new Error(`"${text}" is not an amount above zero with at most two decimals`);
  return value;
}

/** Shares `total` cents by weights. `parts` is in the order of the people; the cents left over go to the first ones. */
function share(total, parts) {
  const sum = parts.reduce((n, p) => n + p.weight, 0);
  const out = parts.map((p) => [p.name, Number((BigInt(total) * BigInt(p.weight)) / BigInt(sum))]);
  let left = total - out.reduce((n, [, c]) => n + c, 0);
  for (let i = 0; left > 0; i++, left--) out[i][1]++;
  return new Map(out);
}

/** A rate as a whole number and a power of ten, so that no cent is lost to binary fractions. */
function rateOf(text) {
  if (!/^\d+(\.\d+)?$/.test(text) || Number(text) <= 0) throw new Error(`"${text}" is not a rate above zero`);
  const [whole, part = ""] = text.split(".");
  return { value: BigInt(whole + part), scale: 10n ** BigInt(part.length) };
}
const convert = (amount, { value, scale }) => Number((BigInt(amount) * value * 2n + scale) / (scale * 2n));

export function parseLedger(text) {
  const ledger = { currency: null, people: null, entries: [] };
  const rates = new Map();
  const errors = [];

  const person = (name) => {
    if (!ledger.people?.includes(name)) throw new Error(`"${name}" is not one of the people`);
    return name;
  };
  const list = (text, read) => {
    const items = text.split(",").map((t) => read(t.trim()));
    const twice = items.find((a, i) => items.findIndex((b) => b.name === a.name) !== i);
    if (twice) throw new Error(`"${twice.name}" is named twice`);
    return items.sort((a, b) => ledger.people.indexOf(a.name) - ledger.people.indexOf(b.name));
  };
  const money = (amount, code) => {
    if (code !== undefined && code !== ledger.currency && !rates.has(code)) throw new Error(`there is no rate for ${code}`);
    const raw = cents(amount);
    const total = code === undefined || code === ledger.currency ? raw : convert(raw, rates.get(code));
    return { raw, total };
  };
  const weighted = (text) => {
    const m = /^(.*?)(?:\s+(-?\d+(?:\.\d+)?))?$/.exec(text);
    if (m[2] !== undefined && !/^0*[1-9]\d*$/.test(m[2])) throw new Error(`"${m[2]}" is not a weight; it must be a whole number of 1 or more`);
    return { name: person(m[1]), weight: Number(m[2] ?? 1) };
  };
  const exact = (text) => {
    const m = /^(.*?)\s+(\S+)$/.exec(text);
    if (!m) throw new Error(`"${text}" is not a name and an amount`);
    return { name: person(m[1]), weight: cents(m[2]) };
  };

  const kinds = [
    [/^currency\s+([A-Z]{3})$/, ([code]) => {
      if (ledger.currency !== null) throw new Error("the currency is given twice");
      ledger.currency = code;
    }],
    [/^rate\s+([A-Z]{3})\s+(\S+)$/, ([code, value]) => void rates.set(code, rateOf(value))],
    [/^people\s+(.+)$/, ([names]) => {
      if (ledger.people !== null) throw new Error("the people are given twice");
      const people = names.split(",").map((n) => n.trim());
      ledger.people = [...new Set(people)];
      if (people.includes("")) throw new Error("a name is empty");
      if (ledger.people.length < people.length) throw new Error("a person is named twice in the people");
    }],
    [/^(\S+)\s+(.+?)\s+paid\s+(\S+)(?:\s+([A-Z]{3}))?\s+for\s+"([^"]*)"(?:\s+(split|exact)\s+(.+))?$/, ([day, who, amount, code, title, how, rest]) => {
      ready(day);
      const payer = person(who);
      const { raw, total } = money(amount, code);
      const parts = how === undefined ? ledger.people.map((name) => ({ name, weight: 1 })) : list(rest, how === "split" ? weighted : exact);
      if (how === "exact" && parts.reduce((n, p) => n + p.weight, 0) !== raw) throw new Error("the parts do not add up to the amount");
      ledger.entries.push({ day, kind: "paid", payer, total, title, shares: share(total, parts) });
    }],
    [/^(\S+)\s+(.+?)\s+gave\s+(.+?)\s+(\d\S*|-\S+)(?:\s+([A-Z]{3}))?$/, ([day, who, whom, amount, code]) => {
      ready(day);
      const [from, to] = [person(who), person(whom)];
      if (from === to) throw new Error(`${from} cannot give money to themselves`);
      ledger.entries.push({ day, kind: "gave", from, to, total: money(amount, code).total });
    }],
  ];
  const ready = (day) => {
    if (!isDay(day)) throw new Error(`"${day}" is not a day`);
    if (ledger.currency === null) throw new Error("the currency must be given before the first entry");
    if (ledger.people === null) throw new Error("the people must be given before the first entry");
  };

  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) return;
    try {
      const kind = kinds.find(([pattern]) => pattern.test(line));
      if (!kind) throw new Error("this line cannot be read");
      kind[1](kind[0].exec(line).slice(1));
    } catch (e) {
      errors.push({ line: i + 1, message: e.message });
    }
  });
  for (const key of ["currency", "people"]) if (ledger[key] === null && !errors.some((e) => e.message.startsWith(`the ${key} must`))) errors.push({ line: lines.length, message: `there is no line "${key}"` });
  return { ...ledger, errors };
}

export function totals({ people, entries }) {
  const sums = new Map(people.map((p) => [p, { paid: 0, share: 0, gave: 0, received: 0 }]));
  for (const e of entries) {
    if (e.kind === "gave") {
      sums.get(e.from).gave += e.total;
      sums.get(e.to).received += e.total;
    } else {
      sums.get(e.payer).paid += e.total;
      for (const [name, part] of e.shares) sums.get(name).share += part;
    }
  }
  return sums;
}

const balances = (ledger) => new Map([...totals(ledger)].map(([p, s]) => [p, s.paid - s.share + s.gave - s.received]));

export function settle(ledger) {
  const left = balances(ledger);
  const payments = [];
  for (;;) {
    let [from, to] = [null, null];
    for (const [name, value] of left) {
      if (value < (left.get(from) ?? 0)) from = name;
      if (value > (left.get(to) ?? 0)) to = name;
    }
    if (from === null || to === null) return payments;
    const amount = Math.min(-left.get(from), left.get(to));
    left.set(from, left.get(from) + amount);
    left.set(to, left.get(to) - amount);
    payments.push({ from, to, amount });
  }
}

const show = (value) => (value / 100).toFixed(2);
const mapped = (map, f) => Object.fromEntries([...map].map(([k, v]) => [k, f(v)]));

const COMMANDS = {
  balance: (ledger) => {
    const all = balances(ledger);
    return {
      json: { balances: mapped(all, (v) => v / 100) },
      lines: [...all].map(([name, v]) => `${name} ${v > 0 ? "+" : ""}${show(v)} ${ledger.currency}`),
    };
  },
  settle: (ledger) => {
    const payments = settle(ledger);
    return {
      json: { payments: payments.map((p) => ({ ...p, amount: p.amount / 100 })) },
      lines: payments.length ? payments.map((p) => `${p.from} pays ${p.to} ${show(p.amount)} ${ledger.currency}`) : ["Nothing to settle."],
    };
  },
  report: (ledger, { person, from, to }) => {
    if (person !== undefined && !ledger.people.includes(person)) throw new Usage(`"${person}" is not one of the people`);
    const entries = ledger.entries.filter((e) => (from === undefined || e.day >= from) && (to === undefined || e.day <= to));
    const people = [...totals({ ...ledger, entries })].filter(([name]) => person === undefined || name === person);
    const expenses = entries.filter((e) => e.kind === "paid");
    const total = expenses.reduce((n, e) => n + e.total, 0);
    return {
      json: { total: total / 100, expenses: expenses.length, people: mapped(new Map(people), (s) => mapped(new Map(Object.entries(s)), (v) => v / 100)) },
      lines: [
        ...people.map(([name, s]) => `${name}: paid ${show(s.paid)}, share ${show(s.share)}, gave ${show(s.gave)}, received ${show(s.received)}`),
        `Total expenses: ${show(total)} ${ledger.currency} (${expenses.length})`,
      ],
    };
  },
};

function main(argv) {
  const text = { type: "string" };
  let values, positionals;
  try {
    ({ values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { json: { type: "boolean" }, person: text, from: text, to: text } }));
  } catch (e) {
    throw new Usage(e.message.split("\n")[0]);
  }
  const [name, file, ...more] = positionals;
  if (!Object.hasOwn(COMMANDS, name ?? "")) throw new Usage(`unknown command "${name ?? ""}"; use balance, settle or report`);
  if (file === undefined || more.length > 0) throw new Usage(`usage: split.mjs ${name} FILE`);
  const { json, ...options } = values;
  if (name !== "report" && Object.keys(options).length > 0) throw new Usage(`--${Object.keys(options)[0]} belongs to report`);
  for (const day of [options.from, options.to]) if (day !== undefined && !isDay(day)) throw new Usage(`"${day}" is not a day`);
  if (options.from > options.to) throw new Usage("--from is after --to");
  let content;
  try {
    content = readFileSync(file, "utf8");
  } catch (e) {
    throw new Usage(`${file} cannot be read (${e.code})`);
  }
  const ledger = parseLedger(content);
  if (ledger.errors.length > 0) {
    for (const e of ledger.errors) console.error(`${file}:${e.line}: ${e.message}`);
    return 1;
  }
  const result = COMMANDS[name](ledger, options);
  console.log(json ? JSON.stringify({ currency: ledger.currency, ...result.json }) : result.lines.join("\n"));
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  if (!(e instanceof Usage)) throw e;
  console.error(e.message);
  process.exitCode = 2;
}
