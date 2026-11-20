import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { getSetting, setSetting, db } from "../db.js";
import { getAllPeople, getPerson, setRoot, toApi, getNextNumber } from "../people.js";
import { requireAdmin } from "./middleware.js";

export function settingsRouter(): Router {
  const router = Router();
  router.use(requireAdmin);

  router.get("/", (req: Request, res: Response) => {
    const rootId = getSetting("root_person_id");
    const root = rootId ? getPerson(Number(rootId)) : null;
    res.json({
      appName: getSetting("app_name") ?? "Family Tree",
      rootPerson: root ? toApi(root) : null,
      nextNumber: getNextNumber(),
      memberCount: getAllPeople().length,
    });
  });

  const schema = z.object({
    appName: z.string().trim().min(1).max(60).optional(),
    rootPersonId: z.number().int().nullable().optional(),
  });

  router.put("/", (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = schema.parse(req.body);
      if (input.appName !== undefined) setSetting("app_name", input.appName);
      if (input.rootPersonId !== undefined) {
        if (input.rootPersonId === null) {
          db.prepare("UPDATE person SET is_root = 0").run();
          setSetting("root_person_id", "");
        } else {
          const person = getPerson(input.rootPersonId);
          if (!person) {
            res.status(404).json({ error: "Person not found." });
            return;
          }
          setRoot(input.rootPersonId);
        }
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
