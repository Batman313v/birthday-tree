import { randomUUID } from "node:crypto";
import { db } from "./db.js";

export interface Session {
  token: string;
  role: "admin" | "guest";
  personId: number | null;
  adminId: number | null;
  expiresAt: string;
}

/** Admin sessions last 30 days; guest (view-only) sessions last 14 days. */
export const SESSION_TTL_DAYS: Record<Session["role"], number> = { admin: 30, guest: 14 };

export function createSession(role: Session["role"], personId: number | null, adminId: number | null): Session {
  const token = randomUUID() + randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS[role] * 86_400_000).toISOString();
  db.prepare("INSERT INTO session (token, role, person_id, admin_id, expires_at) VALUES (?, ?, ?, ?, ?)").run(
    token,
    role,
    personId,
    adminId,
    expiresAt,
  );
  return { token, role, personId, adminId, expiresAt };
}

interface SessionRow {
  token: string;
  role: "admin" | "guest";
  person_id: number | null;
  admin_id: number | null;
  expires_at: string;
}

export function getSession(token: string | undefined): Session | null {
  if (!token) return null;
  const row = db.prepare("SELECT * FROM session WHERE token = ?").get(token) as SessionRow | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM session WHERE token = ?").run(token);
    return null;
  }
  return {
    token: row.token,
    role: row.role,
    personId: row.person_id,
    adminId: row.admin_id,
    expiresAt: row.expires_at,
  };
}

export function destroySession(token: string): void {
  db.prepare("DELETE FROM session WHERE token = ?").run(token);
}

/**
 * Sliding expiry: a session that is still in use gets renewed. When less than
 * half of its TTL is left it is extended back to the full TTL, so a session
 * only dies after the app has gone unused for the whole window.
 * Returns true when the session was extended.
 */
export function touchSession(session: Session): boolean {
  const ttlMs = SESSION_TTL_DAYS[session.role] * 86_400_000;
  if (new Date(session.expiresAt).getTime() - Date.now() >= ttlMs / 2) return false;
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  db.prepare("UPDATE session SET expires_at = ? WHERE token = ?").run(expiresAt, session.token);
  session.expiresAt = expiresAt;
  return true;
}

/** Remove expired sessions (called lazily). */
export function pruneSessions(): void {
  db.prepare("DELETE FROM session WHERE expires_at < datetime('now')").run();
}
