import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { serialize } from "cookie";
import { db } from "../db.js";
import { hashPassword, verifyPassword } from "../crypto.js";
import { createSession, destroySession, getSession, type Session } from "../sessions.js";
import { getAllPeople, getPerson, toApi } from "../people.js";
import { birthdayMatches } from "../dates.js";

export const COOKIE_NAME = "ct_session";

/** Simple in-memory rate limiter for login attempts (per IP). */
const attempts = new Map<string, { count: number; resetAt: number }>();
function rateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + 15 * 60_000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= 20;
}

const adminLogin = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(200),
});
const guestLogin = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  birthday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export function authRouter(): Router {
  const router = Router();

  router.post("/login", (req: Request, res: Response, next: NextFunction) => {
    try {
      const ip = req.ip ?? "unknown";
      if (!rateLimit(ip)) {
        res.status(429).json({ error: "Too many login attempts. Try again in 15 minutes." });
        return;
      }
      const body = req.body as Record<string, unknown>;

      let session: Session;
      if (body.kind === "admin") {
        const { username, password } = adminLogin.parse(body);
        const row = db
          .prepare("SELECT * FROM admin_user WHERE username = ?")
          .get(username) as { id: number; password_hash: string } | undefined;
        if (!row || !verifyPassword(password, row.password_hash)) {
          res.status(401).json({ error: "Invalid username or password." });
          return;
        }
        session = createSession("admin", null, row.id);
      } else if (body.kind === "guest") {
        const { firstName, lastName, birthday } = guestLogin.parse(body);
        const fullName = `${firstName} ${lastName}`.trim().toLowerCase();
        const matches = getAllPeople().filter(
          (p) =>
            p.name.trim().toLowerCase() === fullName &&
            birthdayMatches(p.birth_date, birthday),
        );
        if (matches.length === 0) {
          res.status(401).json({
            error: "No family member found with that name and birthday. Check the spelling or ask an admin.",
          });
          return;
        }
        if (matches.length > 1) {
          res.status(409).json({ error: "Multiple family members match. Please contact an admin." });
          return;
        }
        session = createSession("guest", matches[0].id, null);
      } else {
        res.status(400).json({ error: "Unknown login kind." });
        return;
      }

      res.setHeader(
        "Set-Cookie",
        serialize(COOKIE_NAME, session.token, {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          maxAge: session.role === "admin" ? 30 * 86_400 : 14 * 86_400,
        }),
      );
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post("/logout", (req: Request, res: Response) => {
    const token = req.cookies?.[COOKIE_NAME] as string | undefined;
    if (token) destroySession(token);
    res.setHeader(
      "Set-Cookie",
      serialize(COOKIE_NAME, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 }),
    );
    res.json({ ok: true });
  });

  router.get("/me", (req: Request, res: Response) => {
    const token = req.cookies?.[COOKIE_NAME] as string | undefined;
    const session = getSession(token);
    if (!session) {
      res.status(401).json({ error: "Not signed in." });
      return;
    }
    const person = session.role === "guest" && session.personId ? getPerson(session.personId) : null;
    res.json({
      role: session.role,
      person: person ? toApi(person) : null,
      token: session.token,
    });
  });

  return router;
}
