import { db } from "./db.js";
import { HttpError } from "./people.js";

export interface EventRow {
  id: number;
  title: string;
  date: string; // YYYY-MM-DD
  time: string | null; // HH:MM (24h), null = all-day
  address: string | null;
}

export interface EventInput {
  title: string;
  date: string;
  time: string | null;
  address: string | null;
}

/** All events in chronological order (date, then time, then title). */
export function getEvents(): EventRow[] {
  return db
    .prepare("SELECT * FROM event ORDER BY date, COALESCE(time, ''), title")
    .all() as EventRow[];
}

export function getEvent(id: number): EventRow | null {
  return (db.prepare("SELECT * FROM event WHERE id = ?").get(id) as EventRow | undefined) ?? null;
}

export function createEvent(input: EventInput): EventRow {
  const info = db
    .prepare("INSERT INTO event (title, date, time, address) VALUES (?, ?, ?, ?)")
    .run(input.title, input.date, input.time, input.address);
  return getEvent(Number(info.lastInsertRowid))!;
}

export function updateEvent(id: number, input: EventInput): EventRow {
  const existing = getEvent(id);
  if (!existing) throw new HttpError(404, "Event not found.");
  db.prepare(
    "UPDATE event SET title = ?, date = ?, time = ?, address = ?, updated_at = datetime('now') WHERE id = ?",
  ).run(input.title, input.date, input.time, input.address, id);
  return getEvent(id)!;
}

export function deleteEvent(id: number): void {
  const existing = getEvent(id);
  if (!existing) throw new HttpError(404, "Event not found.");
  db.prepare("DELETE FROM event WHERE id = ?").run(id);
}

export function toApi(e: EventRow) {
  return {
    id: e.id,
    title: e.title,
    date: e.date,
    time: e.time,
    address: e.address,
  };
}
