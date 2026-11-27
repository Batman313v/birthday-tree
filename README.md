# Family Tree

An installable web app (PWA) for a family: birthdays, contact info, and an
interactive family tree rooted at Grandma. One Docker container, one SQLite
database, no external services. Family data stays on your machine — nothing
sensitive is in this repo.

## Access levels

| Role | How they sign in | What they can do |
| --- | --- | --- |
| **Admin** | Username + password | Everything: add/edit/delete people, photos, parents, spouses, family numbers, settings, other admins |
| **Guest** | First name + last name + birthday (must match a stored person) | Read-only browsing, personal ICS calendar feed |

There are exactly two sign-in options on the login page: **Admin** and **Guest**.
Admin sessions last 30 days; guest (view-only) sessions last 14 days.
Login is rate-limited (20 attempts / 15 min / IP).

## Features

- **Dashboard** — today's and upcoming birthdays, quick links.
- **People** — searchable, sortable list; each person has a contact page with phone
  (`tel:`), email (`mailto:`), WhatsApp (`wa.me`), and a personal ICS feed.
- **Family tree** — SVG layered layout, pan/zoom/pinch, click any person to open them.
  Spouses sit side by side on the same generation row, joined by a marriage line.
- **Kinship labels** — server-computed relation to the signed-in family member
  (e.g. *Cousin, once removed*, *Mother-in-law*, *Stepfather*), plus a lineage chain
  back to Grandma with siblings shown. Blood relations always take priority over
  relations through marriage.
- **Family numbers** — auto-assigned, admin-editable (for shirts, towels, etc.). The same
  number can be given to more than one person; the app asks for confirmation when you reuse a
  number that is already assigned.
- **Calendar sync** — ICS subscription feeds that work with Google Calendar and
  Apple/iOS Calendar (all-family feed or per-person feed).
- **Photos** — per-person photo upload (JPEG/PNG/WebP, max 5 MB).
- **PWA** — installable on phones and desktop (in-app install prompt after sign-in);
  works offline for the app shell.

## Quick start (Docker)

```bash
# 1. Create your config from the template:
cp .env.example .env
#    Then edit .env:
#    - ADMIN_PASSWORD  (first admin, created on first boot)
#    - SESSION_SECRET  (long random value: `openssl rand -hex 32`)
#    (docker compose loads .env automatically; it is gitignored)

# 2. Build and start
docker compose up -d --build

# 3. Open http://localhost:8080 and sign in as the admin.
```

To change the host port, edit the `8080:3000` line in `docker-compose.yml`.

Data (SQLite DB + photos) lives in `./data` on the host. Back it up by copying that
directory. On Linux, make sure the directory is writable by the container user:

```bash
sudo chown -R 1000:1000 data
```

(Not needed on Docker Desktop for Windows/macOS.)

### Environment variables

`ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `SESSION_SECRET` are read from `.env`
(see `.env.example`); the password and secret are required — compose refuses to
start without them.

| Variable | Default | Description |
| --- | --- | --- |
| `ADMIN_USERNAME` | `admin` | First admin username, created on first boot only |
| `ADMIN_PASSWORD` | — (required) | First admin password |
| `SESSION_SECRET` | — (required) | Long random string that signs session cookies |
| `PORT` | `3000` | Port inside the container |
| `DATA_DIR` | `/data` | Where the DB and photos live |

## Development

Requires Node 22+.

```bash
npm install          # installs server + client workspaces
npm run dev          # server on :3000, Vite dev server on :5173 (proxies /api)
```

Open http://localhost:5173. The first admin is created from `ADMIN_USERNAME` /
`ADMIN_PASSWORD` env vars on first boot:

```bash
ADMIN_USERNAME=admin ADMIN_PASSWORD=your-password npm run dev
```

Other commands:

```bash
npm run typecheck    # typecheck server + client
npm run build        # build server (tsc) + client (vite)
npm start            # run the built server (serves the built client too)
npm run seed:demo    # optional: 28-person sample family (only when the DB is empty)
node scripts/e2e.mjs # API smoke test against a running server
```

To reset everything: stop the server and delete the `data/` directory.

## Calendar setup

1. Sign in as a guest or admin, open any person's page.
2. Copy the calendar feed URL (all-family or per-person).
3. **Google Calendar:** Settings → *Settings and sharing* → *Add calendar* → *From URL* → paste.
4. **Apple/iOS:** Settings → Calendar → Accounts → *Add Account* → *Other* → *Add Subscribed Calendar* → paste.

The URL contains a personal token, so treat it like a password.

## Project layout

```
server/   Express 5 + better-sqlite3 + zod. API, sessions, kinship math, ICS.
client/   React 19 + Vite + Tailwind 4 + React Router + TanStack Query + PWA.
scripts/  e2e.mjs (API smoke test), make-icons.mjs (PWA icon generator)
data/     runtime data (gitignored): family.db, photos/
```

## Design notes

- Warm minimal light theme: cream background, terracotta primary, festive green accents.
- Varela Round (display) + Nunito Sans (body), self-hosted.
- 44px+ touch targets, collapsible sidebar that doubles as mobile navigation.
- Kinship is computed server-side from parent-child and spouse edges. Blood
  relations (from parent-child edges) take priority; when two people are only
  connected through marriage, the shortest parent/child/spouse path is mapped to
  an in-law or step label (gendered when the first name implies a gender).
  People with no recorded parents appear in generation 1, and a spouse is pulled
  onto their partner's generation row.
- Birthday countdowns and "birthday is today" are computed client-side in the
  viewer's own time zone (the server runs on UTC, so a UTC clock would flip a
  birthday a day early or late for viewers across time zones).
- Notifications for birthdays and events come through the ICS calendar feed, via
  the phone's own calendar app (native, zero extra battery). Web notifications
  were intentionally not added: background sync is throttled and unavailable on
  iOS, and Web Push would require an external service.
