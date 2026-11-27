import express from "express";
import fs from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import { config } from "./config.js";
import { db, getSetting } from "./db.js";
import { hashPassword } from "./crypto.js";
import { HttpError } from "./people.js";
import { authRouter, COOKIE_NAME } from "./routes/auth.js";
import { loadSession } from "./routes/middleware.js";
import { peopleRouter } from "./routes/people.js";
import { photosRouter } from "./routes/photos.js";
import { eventsRouter } from "./routes/events.js";
import { icsRouter } from "./routes/ics.js";
import { settingsRouter } from "./routes/settings.js";
import { adminsRouter } from "./routes/admins.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "12mb" }));
app.use(cookieParser());
app.use(loadSession);

/* ----------------------------------- API ----------------------------------- */

app.use("/api/auth", authRouter());
app.use("/api/people", peopleRouter());
app.use("/api/photos", photosRouter());
app.use("/api/events", eventsRouter());
app.use("/api/ics", icsRouter());
app.use("/api/settings", settingsRouter());
app.use("/api/admins", adminsRouter());

app.get("/api/health", (req, res) => res.json({ ok: true }));

/* --------------------------------- first admin --------------------------------- */

const adminCount = (db.prepare("SELECT COUNT(*) AS c FROM admin_user").get() as { c: number }).c;
if (adminCount === 0 && config.firstAdmin.username && config.firstAdmin.password) {
  db.prepare("INSERT INTO admin_user (username, password_hash) VALUES (?, ?)").run(
    config.firstAdmin.username,
    hashPassword(config.firstAdmin.password),
  );
  console.log(`[boot] Created first admin user "${config.firstAdmin.username}".`);
}
if (adminCount === 0) {
  console.warn("[boot] No admin users and ADMIN_USERNAME/ADMIN_PASSWORD not set. The app is unusable until an admin exists.");
}

if (!getSetting("app_name")) {
  // default app name
  db.prepare("INSERT INTO settings (key, value) VALUES ('app_name', 'Family Tree')").run();
}

/* ------------------------------- static client ------------------------------- */

const clientDist = config.clientDist;
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  // SPA fallback for all non-API GET routes.
  app.get(/^(?!\/api\/).*/, (req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });
} else if (!config.isProduction) {
  console.warn(`[boot] Client build not found at ${clientDist}. API only (use Vite dev server for the UI).`);
}

/* ---------------------------------- errors ---------------------------------- */

app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err && typeof err === "object" && "name" in err && (err as { name: string }).name === "ZodError") {
    const issues = (err as { issues?: Array<{ path: (string | number)[]; message: string }> }).issues ?? [];
    const details = issues.map((e) => `${e.path.join(".") || "input"}: ${e.message}`).join("; ");
    res.status(400).json({ error: details || "Invalid input." });
    return;
  }
  console.error("[error]", err);
  res.status(500).json({ error: "Something went wrong." });
});

app.listen(config.port, () => {
  console.log(`[boot] Family Tree server listening on :${config.port} (data: ${config.dataDir})`);
});

export { COOKIE_NAME };
