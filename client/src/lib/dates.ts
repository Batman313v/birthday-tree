export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** A partially-filled date as typed in a form. Each part is "" when unknown. */
export interface DateParts {
  year: string;
  month: string;
  day: string;
}

/** True when a stored date begins with a 4-digit year. */
function hasYear(s: string): boolean {
  return /^\d{4}$/.test(s.split("-")[0] ?? "");
}

/** Split a stored (possibly partial) date into zero-padded form parts. */
export function splitDateParts(s: string | null): DateParts {
  if (!s) return { year: "", month: "", day: "" };
  const parts = s.split("-");
  if (hasYear(s)) {
    return {
      year: parts[0],
      month: parts[1] ? parts[1].padStart(2, "0") : "",
      day: parts[2] ? parts[2].padStart(2, "0") : "",
    };
  }
  return {
    year: "",
    month: parts[0].padStart(2, "0"),
    day: parts[1] ? parts[1].padStart(2, "0") : "",
  };
}

/** Join form parts into a stored (possibly partial) date, or null when empty. */
export function joinDateParts(p: DateParts): string | null {
  const year = p.year.trim();
  const month = p.month.trim();
  const day = p.day.trim();
  // A day without a month is meaningless, so it is dropped.
  const hasDay = Boolean(month && day);
  if (!year && !month && !hasDay) return null;
  if (year) {
    let out = year;
    if (month) out += `-${month.padStart(2, "0")}`;
    if (hasDay) out += `-${day.padStart(2, "0")}`;
    return out;
  }
  let out = month.padStart(2, "0");
  if (hasDay) out += `-${day.padStart(2, "0")}`;
  return out;
}

/** "March 14, 1958" / "March 14" / "March" / "1958" / "Unknown" */
export function formatBirthDate(s: string | null): string {
  if (!s) return "Unknown";
  const { year, month, day } = parseBirthDate(s);
  if (month && day) {
    const base = `${MONTHS[month - 1]} ${day}`;
    return year ? `${base}, ${year}` : base;
  }
  if (month) {
    const mon = MONTHS[month - 1];
    return year ? `${mon} ${year}` : mon;
  }
  if (year) return String(year);
  return "Unknown";
}

/** "Mar 14" for a YYYY-MM-DD date. */
export function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS_SHORT[(m ?? 1) - 1]} ${d}`;
}

export function monthShort(iso: string): string {
  return MONTHS_SHORT[Number(iso.slice(5, 7)) - 1];
}

/** "19:00" → "7:00 PM". */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m ?? 0).padStart(2, "0")} ${suffix}`;
}

/** A Date as YYYY-MM-DD in the viewer's own time zone (toISOString() would
 * shift the date by a day in several time zones). */
export function localISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Today's date, as seen by the viewer (their time zone, not the server's). */
export function localTodayISO(): string {
  return localISODate(new Date());
}

/** "Today" / "Tomorrow" / "in 5 days" */
export function daysUntilLabel(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `in ${days} days`;
}

/* ------------------------- birthday math (mirrors server) ------------------------- */

export function parseBirthDate(s: string | null): { year: number | null; month: number | null; day: number | null } {
  if (!s) return { year: null, month: null, day: null };
  const parts = s.split("-").map((x) => (x === "" ? null : Number(x)));
  if (hasYear(s)) return { year: parts[0] ?? null, month: parts[1] ?? null, day: parts[2] ?? null };
  return { year: null, month: parts[0] ?? null, day: parts[1] ?? null };
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Next occurrence of the birthday from `from` (inclusive), or null. */
export function nextBirthday(s: string | null, from: Date): Date | null {
  const { month, day } = parseBirthDate(s);
  if (!month || !day) return null;
  const year = from.getFullYear();
  let candidate = new Date(year, month - 1, day);
  if (candidate < startOfDay(from)) candidate = new Date(year + 1, month - 1, day);
  return candidate;
}

/** Age on the given date, or null when the birth year is unknown. */
export function ageOn(s: string | null, on: Date): number | null {
  const { year, month, day } = parseBirthDate(s);
  if (!year) return null;
  let age = on.getFullYear() - year;
  if (month && day) {
    if (new Date(on.getFullYear(), month - 1, day) > on) age -= 1;
  } else if (month) {
    if (on.getMonth() + 1 < month) age -= 1;
  }
  return age;
}

export function daysUntil(from: Date, target: Date): number {
  return Math.round((startOfDay(target).getTime() - startOfDay(from).getTime()) / 86_400_000);
}

/** "turns 42" or "birthday" when the year is unknown. */
export function turnsLabel(age: number | null): string {
  return age === null ? "birthday" : `turns ${age}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
