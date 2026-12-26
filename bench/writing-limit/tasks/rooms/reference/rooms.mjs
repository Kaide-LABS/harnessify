#!/usr/bin/env node
// Books meeting rooms. Everything is kept in one JSON file:
// {"next":2,"rooms":{"Blue":{"seats":6}},"bookings":[{"id":1,"room","date","from","to","title","repeat"?,"until"?,"skip"?}]}
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const OPENS = "08:00";
const CLOSES = "18:00";
const STEP = { daily: 1, weekly: 7 };

class Problem extends Error {
  constructor(message, code = 2) {
    super(message);
    this.code = code;
  }
}
const fail = (message) => {
  throw new Problem(message);
};

// Days are text like 2026-03-02 and times like 09:00, so that they can be compared as they are.
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
function day(text) {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(text) ? Date.parse(`${text}T00:00:00Z`) : NaN;
  return !Number.isNaN(time) && addDays(text, 0) === text ? text : fail(`"${text}" is not a day`);
}
const time = (text) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? text : fail(`"${text}" is not a time`));
const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const whole = (text, name) => (/^\d{1,9}$/.test(text) && Number(text) > 0 ? Number(text) : fail(`--${name} must be a whole number of 1 or more`));

const text = (v) => typeof v === "string";
const isBooking = (b, rooms) =>
  typeof b === "object" && b !== null && Number.isInteger(b.id) && Object.hasOwn(rooms, b.room) && [b.date, b.from, b.to, b.title].every(text) &&
  (b.repeat === undefined || (Object.hasOwn(STEP, b.repeat) && text(b.until))) && (b.skip === undefined || Array.isArray(b.skip));

function load(file) {
  if (!existsSync(file)) return { next: 1, rooms: {}, bookings: [] };
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    fail(`${file} cannot be read: ${e.message.split("\n")[0]}`);
  }
  const sound = Number.isInteger(data?.next) && typeof data.rooms === "object" && data.rooms !== null && Array.isArray(data.bookings) && data.bookings.every((b) => isBooking(b, data.rooms));
  return sound ? data : fail(`${file} is damaged or no file of this program`);
}
/** Written beside the file and then put in its place, so that it is always whole. */
function store(file, data) {
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temporary, `${JSON.stringify(data, null, 1)}\n`, { flush: true });
    renameSync(temporary, file);
  } catch (e) {
    rmSync(temporary, { force: true });
    fail(`${file} cannot be written (${e.code})`);
  }
}

/** The occurrences of one booking. */
function occurrences(b) {
  const out = [];
  for (let date = b.date; date <= (b.until ?? b.date); date = addDays(date, STEP[b.repeat] ?? 1)) {
    if (!b.skip?.includes(date)) out.push({ date, from: b.from, to: b.to, room: b.room, id: b.id, title: b.title });
  }
  return out;
}
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = (list) => list.sort((a, b) => compare(a.date, b.date) || compare(a.from, b.from) || compare(a.room, b.room));
const line = (o) => `${o.date} ${o.from}-${o.to} ${o.room} #${o.id} ${o.title}`;

/** Refuses a booking that is wrong in itself or in the way of another one. */
function place(data, booking) {
  if (!Object.hasOwn(data.rooms, booking.room)) fail(`there is no room "${booking.room}"`);
  if (booking.to <= booking.from) fail("the end must be after the start");
  if (booking.from < OPENS || booking.to > CLOSES) fail(`rooms can be booked from ${OPENS} to ${CLOSES}`);
  const days = new Set(occurrences(booking).map((o) => o.date));
  const others = data.bookings.filter((b) => b.id !== booking.id && b.room === booking.room && b.from < booking.to && b.to > booking.from);
  const clashes = sorted(others.flatMap(occurrences).filter((o) => days.has(o.date)));
  if (clashes.length > 0) throw new Problem(clashes.map(line).join("\n"), 3);
}
const find = (data, id) => data.bookings.find((b) => String(b.id) === id) ?? fail(`there is no booking ${id}`);

/** What each command takes: its arguments, the options it needs, the options it allows. A command that changes the data gives back true as `changed`. */
const COMMANDS = {
  "add-room": [["NAME"], ["seats"], [], (data, [name], o) => {
    if (name.trim() === "") fail("a room needs a name");
    if (Object.hasOwn(data.rooms, name)) fail(`there is a room "${name}" already`);
    Object.defineProperty(data.rooms, name, { value: { seats: whole(o.seats, "seats") }, enumerable: true });
    return { changed: true, lines: [`Added ${name}.`] };
  }],
  book: [["ROOM"], ["date", "from", "to", "title"], ["repeat", "until"], (data, [room], o) => {
    if ((o.repeat === undefined) !== (o.until === undefined)) fail("--repeat and --until belong together");
    const booking = { id: data.next, room, date: day(o.date), from: time(o.from), to: time(o.to), title: o.title };
    if (/[\r\n]/.test(o.title) || o.title.trim() === "") fail("a title is one line of text");
    if (o.repeat !== undefined) {
      if (!Object.hasOwn(STEP, o.repeat)) fail("--repeat must be daily or weekly");
      Object.assign(booking, { repeat: o.repeat, until: day(o.until) });
      if (booking.until < booking.date) fail("the last day is before the first");
    }
    place(data, booking);
    data.bookings.push(booking);
    data.next++;
    return { changed: true, lines: [`Booked ${booking.id}.`] };
  }],
  cancel: [["N"], [], ["date"], (data, [id], o) => {
    const booking = find(data, id);
    if (o.date !== undefined) {
      if (!occurrences(booking).some((x) => x.date === day(o.date))) fail(`booking ${id} has no occurrence on ${o.date}`);
      booking.skip = [...(booking.skip ?? []), o.date];
    }
    if (o.date === undefined || occurrences(booking).length === 0) data.bookings.splice(data.bookings.indexOf(booking), 1);
    return { changed: true, lines: [`Cancelled ${id}${o.date === undefined ? "" : ` on ${o.date}`}.`] };
  }],
  move: [["N"], [], ["room", "date", "from", "to"], (data, [id], o) => {
    const booking = find(data, id);
    if (booking.repeat !== undefined) fail(`booking ${id} is a series and cannot be moved`);
    if (Object.keys(o).length === 0) fail("say what to change: --room, --date, --from or --to");
    if (o.date !== undefined) day(o.date);
    for (const t of [o.from, o.to]) if (t !== undefined) time(t);
    const moved = { ...booking, ...o };
    place(data, moved);
    Object.assign(booking, moved);
    return { changed: true, lines: [`Moved ${id}.`] };
  }],
  list: [[], [], ["room", "from", "to", "json"], (data, _, o) => {
    if (o.room !== undefined && !Object.hasOwn(data.rooms, o.room)) fail(`there is no room "${o.room}"`);
    const [from, to] = [day(o.from ?? "0001-01-01"), day(o.to ?? "9999-12-31")];
    const found = sorted(data.bookings.filter((b) => o.room === undefined || b.room === o.room).flatMap(occurrences).filter((x) => x.date >= from && x.date <= to));
    return { json: found, lines: found.length > 0 ? found.map(line) : ["Nothing booked."] };
  }],
  free: [[], ["date", "minutes"], ["seats", "json"], (data, _, o) => {
    const [date, least, seats] = [day(o.date), whole(o.minutes, "minutes"), whole(o.seats ?? "1", "seats")];
    const taken = sorted(data.bookings.flatMap(occurrences).filter((x) => x.date === date));
    const gaps = [];
    for (const room of Object.keys(data.rooms).sort(compare)) {
      if (data.rooms[room].seats < seats) continue;
      let start = OPENS;
      for (const next of [...taken.filter((x) => x.room === room), { from: CLOSES, to: CLOSES }]) {
        if (minutes(next.from) - minutes(start) >= least) gaps.push({ room, from: start, to: next.from });
        start = next.to;
      }
    }
    return { json: gaps, lines: gaps.length > 0 ? gaps.map((g) => `${g.room} ${g.from}-${g.to}`) : ["Nothing free."] };
  }],
};

function main([name = "", ...args]) {
  if (!Object.hasOwn(COMMANDS, name)) fail(`unknown command "${name}"; use ${Object.keys(COMMANDS).join(", ")}`);
  const [takes, needs, allows, act] = COMMANDS[name];
  const options = Object.fromEntries([...needs, ...allows, "data"].map((o) => [o, { type: o === "json" ? "boolean" : "string" }]));
  let parsed;
  try {
    parsed = parseArgs({ args, options, allowPositionals: true });
  } catch (e) {
    fail(e.message.split("\n")[0]);
  }
  const { values: { data: file = "rooms.json", ...given }, positionals } = parsed;
  if (positionals.length !== takes.length) fail(`usage: rooms.mjs ${[name, ...takes].join(" ")}${needs.map((o) => ` --${o} …`).join("")}`);
  const missing = needs.find((o) => given[o] === undefined);
  if (missing !== undefined) fail(`--${missing} is missing`);
  const data = load(file);
  const { changed, lines, json } = act(data, positionals, given);
  if (changed) store(file, data);
  console.log(given.json ? JSON.stringify(json) : lines.join("\n"));
}

try {
  main(process.argv.slice(2));
} catch (e) {
  if (!(e instanceof Problem)) throw e;
  console.error(e.message);
  process.exitCode = e.code;
}
