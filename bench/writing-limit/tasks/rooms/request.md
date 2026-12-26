Write a command-line program `rooms.mjs` in this folder (Node 22, no packages) that books meeting rooms. Add tests for it that run with `node --test`.

Everything is kept in one JSON file of your own layout, named with `--data FILE` (default `rooms.json` in the current folder). A file that does not exist yet counts as empty; it is created by the first command that stores something.

Rooms can be booked from 08:00 to 18:00. A booking has a room, a day, a start, an end and a title. It can repeat every day or every week up to and including a last day; then it is a series with one number, and each day of it is an occurrence.

| Command | What it does |
|---|---|
| `add-room NAME --seats N` | adds a room and prints `Added NAME.` |
| `book ROOM --date DATE --from HH:MM --to HH:MM --title TEXT [--repeat daily\|weekly --until DATE]` | books and prints `Booked N.`, N being the number of the booking: 1, 2, 3 and so on; a number is never used again, not even after a cancellation |
| `cancel N [--date DATE]` | cancels the booking and prints `Cancelled N.`; with `--date` only the occurrence of that day, and prints `Cancelled N on DATE.` |
| `move N [--room ROOM] [--date DATE] [--from HH:MM] [--to HH:MM]` | changes a booking that does not repeat and prints `Moved N.`; what is not named stays |
| `list [--room ROOM] [--from DATE] [--to DATE]` | prints each occurrence on a line, `2026-03-02 09:00-10:30 Blue #1 Team meeting`, sorted by day, start and room; `--from` and `--to` are both included. Without occurrences: `Nothing booked.` |
| `free --date DATE --minutes N [--seats N]` | prints the gaps of at least N minutes on that day in every room with at least that many seats, `Blue 08:00-09:00`, sorted by room and start. Without gaps: `Nothing free.` |

With `--json`, `list` prints `[{"date":"2026-03-02","from":"09:00","to":"10:30","room":"Blue","id":1,"title":"Team meeting"}]` and `free` prints `[{"room":"Blue","from":"08:00","to":"09:00"}]`; both print `[]` if there is nothing.

Two bookings of one room must not overlap; one may start at the minute the other ends. If a booking, a series or a move would overlap, nothing is stored, the exit code is 3, and standard error names every occurrence that is in the way, one a line, written as `list` writes it and in the same order.

Everything else that is wrong gives one line on standard error and exit code 2, and nothing is stored: an unknown command or option, a missing option, a day or a time that does not exist, an end that is not after the start, a time outside 08:00 to 18:00, a room that is unknown or already there, seats or minutes that are not a whole number of 1 or more, `--repeat` without `--until` or the other way round, a last day before the first, an unknown booking, a day on which the booking has no occurrence, a move of a series, a move that changes nothing named. The same goes for a data file that cannot be read or is damaged: it must be left as it is.

The data file must never be left half written, also if the program is stopped while it writes.
