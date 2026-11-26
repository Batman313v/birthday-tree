import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { createEvent, deleteEvent, getEvents, getEvent, toApi, updateEvent } from "../events.js";
import { HttpError } from "../people.js";
import { parseId, requireAdmin, requireAuth } from "./middleware.js";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD.")
  .refine(
    (s) => {
      const [y, m, d] = s.split("-").map(Number);
      const dt = new Date(y, m - 1, d);
      return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
    },
    "Not a valid calendar date."
  );

const eventSchema = z.object({
  title: z.string().trim().min(1).max(120),
  date: isoDate,
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:MM.")
    .nullable()
    .optional()
    .or(z.literal("")),
  address: z.string().trim().max(200).nullable().optional().or(z.literal("")),
});

function parsed(req: Request) {
  const input = eventSchema.parse(req.body);
  return {
    title: input.title,
    date: input.date,
    time: input.time || null,
    address: input.address || null,
  };
}

export function eventsRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/", (req: Request, res: Response) => {
    res.json(getEvents().map(toApi));
  });

  router.post("/", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = createEvent(parsed(req));
      res.status(201).json(toApi(event));
    } catch (err) {
      next(err);
    }
  });

  router.put("/:id", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      if (id === null) throw new HttpError(404, "Event not found.");
      const event = updateEvent(id, parsed(req));
      res.json(toApi(event));
    } catch (err) {
      next(err);
    }
  });

  router.delete("/:id", requireAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      if (id === null) throw new HttpError(404, "Event not found.");
      deleteEvent(id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
