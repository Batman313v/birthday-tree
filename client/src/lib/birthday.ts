import { ageOn, daysUntil, localISODate, nextBirthday } from "./dates";

export interface NextBirthdayInfo {
  daysUntil: number;
  age: number | null;
  date: string;
}

/** Client-side next birthday for a (possibly partial) stored birth date. */
export function nextBirthdayOf(stored: string | null): NextBirthdayInfo | null {
  const now = new Date();
  const nb = nextBirthday(stored, now);
  if (!nb) return null;
  return {
    daysUntil: daysUntil(now, nb),
    age: ageOn(stored, nb),
    date: localISODate(nb),
  };
}
