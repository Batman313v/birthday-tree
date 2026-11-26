import { Router, type Request, type Response } from "express";
import { getAllPeople, getPerson } from "../people.js";
import { getEvents } from "../events.js";
import { buildIcs } from "../ics.js";
import { getSetting } from "../db.js";
import { parseId, requireAuth } from "./middleware.js";

export function icsRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  const appName = () => getSetting("app_name") ?? "Family Tree";

  /** All-family feed: recurring birthdays plus one-off events (subscription). */
  router.get("/all.ics", (req: Request, res: Response) => {
    const people = getAllPeople().filter((p) => p.birth_date && !p.is_deceased);
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.send(buildIcs(
      people.map((p) => ({ id: p.id, name: p.name, number: p.number, birthDate: p.birth_date })),
      `${appName()} — birthdays & events`,
      getEvents(),
    ));
  });

  /** Single-person birthday feed (subscription). */
  router.get("/person/:id.ics", (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const person = id !== null ? getPerson(id) : null;
    if (!person) {
      res.status(404).json({ error: "Person not found." });
      return;
    }
    // Deceased people get an empty calendar so existing subscriptions keep working.
    const events = person.is_deceased
      ? []
      : [{ id: person.id, name: person.name, number: person.number, birthDate: person.birth_date }];
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.send(buildIcs(events, `${person.name}'s birthday`));
  });

  return router;
}
