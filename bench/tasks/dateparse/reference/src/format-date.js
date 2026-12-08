const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function formatDate({ year, month, day }, style) {
  if (style === "iso") return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (style === "long") return `${String(day)} ${LONG[month - 1]} ${String(year)}`;
  throw new TypeError(`unknown style: ${String(style)}`);
}
