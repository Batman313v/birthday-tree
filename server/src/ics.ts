import { parseBirthDate } from "./dates.js";

function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

/** A one-off family event (from the events table). */
export interface IcsEvent {
  id: number;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM (24h); null = all-day event. */
  time: string | null;
  address: string | null;
}

/**
 * Build an ICS file with one yearly recurring all-day event per person with a
 * birth date, plus any one-off events. Works as a subscription feed in Google
 * and Apple Calendar.
 */
export function buildIcs(people: Person[], title: string, events: IcsEvent[] = []): string {
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Family Tree//Birthday Tracker//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsEscape(title)}`,
  ];
  for (const p of people) {
    const { month, day } = parseBirthDate(p.birthDate);
    if (!month || !day) continue;
    const uid = `family-birthday-${p.id}@family-tree`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${now.getFullYear()}${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`,
      `RRULE:FREQ=YEARLY`,
      `SUMMARY:${icsEscape(birthdaySummary(p))}`,
      `DESCRIPTION:${icsEscape(birthdaySummary(p))}`,
      "END:VEVENT",
    );
  }
  for (const ev of events) {
    const [y, m, d] = ev.date.split("-");
    const evLines: string[] = [
      "BEGIN:VEVENT",
      `UID:family-event-${ev.id}@family-tree`,
      `DTSTAMP:${stamp}`,
      ev.time
        ? `DTSTART:${y}${m}${d}T${ev.time.replace(":", "")}00`
        : `DTSTART;VALUE=DATE:${y}${m}${d}`,
      `SUMMARY:${icsEscape(ev.title)}`,
    ];
    if (ev.address) {
      evLines.push(`DESCRIPTION:${icsEscape(ev.address)}`);
      evLines.push(`LOCATION:${icsEscape(ev.address)}`);
    }
    evLines.push("END:VEVENT");
    lines.push(...evLines);
  }
  lines.push("END:VCALENDAR");
  // ICS requires CRLF line endings.
  return lines.join("\r\n") + "\r\n";
}

function birthdaySummary(p: Person): string {
  const num = p.number != null ? ` #${p.number}` : "";
  return `Birthday: ${p.name}${num}`;
}

export interface Person {
  id: number;
  name: string;
  number: number | null;
  birthDate: string | null;
}
