const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
function valid(year, month, day) {
  if (!(month >= 1 && month <= 12) || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= days;
}
export function parseDate(text) {
  const s = String(text).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  let year, month, day;
  if (m) { year = Number(m[1]); month = Number(m[2]); day = Number(m[3]); }
  else {
    m = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(s);
    if (!m) return null;
    const name = m[2].toLowerCase();
    const idx = MONTHS.findIndex((n) => n === name || (name.length === 3 && n.startsWith(name)));
    if (idx < 0) return null;
    year = Number(m[3]); month = idx + 1; day = Number(m[1]);
  }
  return valid(year, month, day) ? { year, month, day } : null;
}
