/**
 * Date helpers. Birth dates are stored with the year first when it is known
 * (YYYY, YYYY-MM, YYYY-MM-DD) and month-first when it is not (MM, MM-DD).
 * A 4-digit first segment means a year is present; a 2-digit one means it is not.
 */

export type BirthDate = string | null;

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/** True when the stored date begins with a 4-digit year. */
function hasYear(s: string): boolean {
  return /^\d{4}$/.test(s.split("-")[0] ?? "");
}

/** Parse a (possibly partial) birth date into {year, month, day}. */
export function parseBirthDate(s: BirthDate): { year: number | null; month: number | null; day: number | null } {
  if (!s) return { year: null, month: null, day: null };
  const parts = s.split("-").map((x) => (x === "" ? null : Number(x)));
  if (hasYear(s)) return { year: parts[0] ?? null, month: parts[1] ?? null, day: parts[2] ?? null };
  return { year: null, month: parts[0] ?? null, day: parts[1] ?? null };
}

/** Normalize a partial date to zero-padded form (e.g. "1958-3" → "1958-03", "3-5" → "03-05"), or null. */
export function normalizeBirthDate(s: string | null): string | null {
  if (!s) return null;
  const parts = s.split("-");
  if (hasYear(s)) {
    let out = parts[0];
    if (parts[1]) out += `-${parts[1].padStart(2, "0")}`;
    if (parts[2]) out += `-${parts[2].padStart(2, "0")}`;
    return out;
  }
  let out = parts[0].padStart(2, "0");
  if (parts[1]) out += `-${parts[1].padStart(2, "0")}`;
  return out;
}

/**
 * Next occurrence of the birthday from `from` (inclusive).
 * Returns null when the month and day are unknown.
 */
export function nextBirthday(s: BirthDate, from: Date): Date | null {
  const { year, month, day } = parseBirthDate(s);
  if (!month || !day) return null;
  const nowYear = from.getFullYear();
  let candidate = new Date(nowYear, month - 1, day);
  if (candidate < startOfDay(from)) candidate = new Date(nowYear + 1, month - 1, day);
  return candidate;
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Age on the given date, or null when birth year is unknown. */
export function ageOn(s: BirthDate, on: Date): number | null {
  const { year, month, day } = parseBirthDate(s);
  if (!year) return null;
  let age = on.getFullYear() - year;
  if (month && day) {
    const bday = new Date(on.getFullYear(), month - 1, day);
    if (bday > on) age -= 1;
  } else if (month) {
    if (on.getMonth() + 1 < month) age -= 1;
  }
  return age;
}

/** Days from `from` (exclusive of past) until `target`, 0 = same day. */
export function daysUntil(from: Date, target: Date): number {
  const ms = startOfDay(target).getTime() - startOfDay(from).getTime();
  return Math.round(ms / 86_400_000);
}

/** Human display of a partial date, e.g. "March 14, 1958" or "March" or "1958". */
export function formatBirthDate(s: BirthDate): string {
  const { year, month, day } = parseBirthDate(s);
  const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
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

/**
 * Match a name+date entry against a stored (possibly partial) birth date.
 * The user always enters a full date; the stored value may be partial.
 */
export function birthdayMatches(stored: BirthDate, entered: string): boolean {
  const s = parseBirthDate(stored);
  const e = parseBirthDate(entered);
  if (!e.year || !e.month || !e.day) return false;
  if (s.year !== null && s.year !== e.year) return false;
  if (s.month !== null && s.month !== e.month) return false;
  if (s.day !== null && s.day !== e.day) return false;
  // Require at least a month match so "1958" alone never matches a random name.
  return s.month !== null || s.day !== null || s.year !== null;
}
