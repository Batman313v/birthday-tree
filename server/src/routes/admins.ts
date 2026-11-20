import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { hashPassword } from "../crypto.js";
import { parseId, requireAdmin } from "./middleware.js";

const USERNAME_RE = /^[a-zA-Z0-9._-]{2,32}$/;

interface AdminRow {
  id: number;
  username: string;
  password_hash: string;
  created_at: string;
}

const toApi = (a: AdminRow) => ({
  id: a.id,
  username: a.username,
  createdAt: a.created_at,
});

export function adminsRouter(): Router {
  const router = Router();
  router.use(requireAdmin);

  router.get("/", (req: Request, res: Response) => {
    const rows = db.prepare("SELECT * FROM admin_user ORDER BY username COLLATE NOCASE").all() as AdminRow[];
    res.json(rows.map(toApi));
  });

  router.post("/", (req: Request, res: Response, next: NextFunction) => {
    try {
      const { username, password } = z
        .object({ username: z.string(), password: z.string().min(8).max(200) })
        .parse(req.body);
      if (!USERNAME_RE.test(username)) {
        res.status(400).json({ error: "Username must be 2-32 characters: letters, numbers, dot, dash, underscore." });
        return;
      }
      try {
        db.prepare("INSERT INTO admin_user (username, password_hash) VALUES (?, ?)").run(
          username,
          hashPassword(password),
        );
      } catch {
        res.status(409).json({ error: "That username is already taken." });
        return;
      }
      const row = db.prepare("SELECT * FROM admin_user WHERE username = ?").get(username) as AdminRow;
      res.status(201).json(toApi(row));
    } catch (err) {
      next(err);
    }
  });

  router.put("/:id", (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      if (id === null) {
        res.status(404).json({ error: "Admin not found." });
        return;
      }
      const { username, password } = z
        .object({
          username: z.string().optional(),
          password: z.string().min(8).max(200).optional(),
        })
        .parse(req.body);
      const existing = db.prepare("SELECT * FROM admin_user WHERE id = ?").get(id) as AdminRow | undefined;
      if (!existing) {
        res.status(404).json({ error: "Admin not found." });
        return;
      }
      if (username !== undefined) {
        if (!USERNAME_RE.test(username)) {
          res.status(400).json({ error: "Invalid username." });
          return;
        }
        try {
          db.prepare("UPDATE admin_user SET username = ? WHERE id = ?").run(username, id);
        } catch {
          res.status(409).json({ error: "That username is already taken." });
          return;
        }
      }
      if (password !== undefined) {
        db.prepare("UPDATE admin_user SET password_hash = ? WHERE id = ?").run(hashPassword(password), id);
      }
      const row = db.prepare("SELECT * FROM admin_user WHERE id = ?").get(id) as AdminRow;
      res.json(toApi(row));
    } catch (err) {
      next(err);
    }
  });

  router.delete("/:id", (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (id === null) {
      res.status(404).json({ error: "Admin not found." });
      return;
    }
    const count = (db.prepare("SELECT COUNT(*) AS c FROM admin_user").get() as { c: number }).c;
    if (count <= 1) {
      res.status(400).json({ error: "Cannot delete the last admin." });
      return;
    }
    if (req.session?.adminId === id) {
      res.status(400).json({ error: "You cannot delete your own account. Delete another admin first." });
      return;
    }
    db.prepare("DELETE FROM admin_user WHERE id = ?").run(id);
    db.prepare("DELETE FROM session WHERE admin_id = ?").run(id);
    res.json({ ok: true });
  });

  return router;
}
