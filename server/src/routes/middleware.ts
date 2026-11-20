import type { Request, Response, NextFunction } from "express";
import { serialize } from "cookie";
import { getSession, touchSession, SESSION_TTL_DAYS, type Session } from "../sessions.js";
import { COOKIE_NAME } from "./auth.js";

declare module "express-serve-static-core" {
  interface Request {
    session: Session | null;
  }
}

/** Loads the session from the cookie (or ?token= for ICS feeds) onto req. */
export function loadSession(req: Request, res: Response, next: NextFunction): void {
  const cookieToken = req.cookies?.[COOKIE_NAME] as string | undefined;
  const queryToken = typeof req.query.token === "string" ? req.query.token : undefined;
  const fromCookie = cookieToken ? getSession(cookieToken) : null;
  req.session = fromCookie ?? (queryToken ? getSession(queryToken) : null);
  // Sliding expiry: keep cookie sessions alive while the app is in use, and
  // re-issue the cookie so the browser's copy lives as long as the session.
  // ICS ?token= polls from calendar apps don't count as app usage.
  if (fromCookie && touchSession(fromCookie)) {
    res.setHeader(
      "Set-Cookie",
      serialize(COOKIE_NAME, fromCookie.token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_TTL_DAYS[fromCookie.role] * 86_400,
      }),
    );
  }
  next();
}

/** Requires any authenticated session. */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.session) {
    res.status(401).json({ error: "Not signed in." });
    return;
  }
  next();
}

/** Requires an admin session. */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (req.session?.role !== "admin") {
    res.status(403).json({ error: "Admin access required." });
    return;
  }
  next();
}

/** Parses a positive-integer route param; returns null for anything else. */
export function parseId(raw: string | string[]): number | null {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}
