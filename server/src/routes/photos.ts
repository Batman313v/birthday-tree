import { Router, type Request, type Response } from "express";
import { photoFilePath } from "../people.js";
import { parseId } from "./middleware.js";

// Person photos are served from /api/photos/<id> — the URL that toApi() and the
// upload response advertise. (An earlier version of this route lived inside the
// people router at /api/people/photos/<id>, a path no client ever requests, so
// no photo ever loaded.)
export function photosRouter(): Router {
  const router = Router();

  router.get("/:id", (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const file = id !== null ? photoFilePath(id) : null;
    if (!file) {
      res.status(404).json({ error: "No photo." });
      return;
    }
    const ext = file.split(".").pop()!;
    const types: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
    res.setHeader("Content-Type", types[ext] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "private, max-age=86400");
    res.sendFile(file);
  });

  return router;
}
