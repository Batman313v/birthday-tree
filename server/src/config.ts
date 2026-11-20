import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Runtime configuration.
 *
 * DATA_DIR    — where the SQLite database and photos live (default: ./data)
 * PORT        — HTTP port (default: 3000)
 * SESSION_SECRET — required in production; random value generated when omitted in dev
 * ADMIN_USERNAME / ADMIN_PASSWORD — first admin, created on first boot if unset in DB
 */
export const config = {
  isProduction: process.env.NODE_ENV === "production",
  port: Number(process.env.PORT ?? 3000),
  dataDir: process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.resolve(__dirname, "..", "..", "data"),
  sessionSecret: process.env.SESSION_SECRET ?? "dev-only-insecure-secret-change-me",
  sessionDays: 30,
  firstAdmin: {
    username: process.env.ADMIN_USERNAME ?? "",
    password: process.env.ADMIN_PASSWORD ?? "",
  },
  /** Absolute path to the built client (served in production). */
  clientDist: process.env.CLIENT_DIST
    ? path.resolve(process.env.CLIENT_DIST)
    : path.resolve(__dirname, "..", "..", "client", "dist"),
};

if (config.isProduction && !process.env.SESSION_SECRET) {
  console.warn("[config] WARNING: SESSION_SECRET not set in production. Set a long random value.");
}
