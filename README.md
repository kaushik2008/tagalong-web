# TagAlong

A Berkeley-only board where students post outings (a Target run, lunch at Crossroads, a hike) and others tap to join. Final project for the Full Stack DeCal.

- **Frontend:** React (Vite), React Router, Tailwind CSS
- **Backend:** Node + Express, deployed as one Vercel serverless function
- **Database:** PostgreSQL on Supabase (an in-memory Postgres is used for local dev)
- **Sign-in:** Google Identity, limited to `@berkeley.edu`, checked on the server

**Live:** https://tagalong-drab.vercel.app (sign in with a `@berkeley.edu` Google account)

## Run it locally

Needs Node 20.6 or newer.

```
npm install
npm run dev
```

Open http://localhost:5173.

With no `.env` file, the app runs against an in-memory Postgres (PGlite) that is filled with demo data on every start, and shows an email-only dev sign-in. Any `@berkeley.edu` address works. These ones already have friends, groups and outings:

| Email | Who |
| --- | --- |
| `kaushik@berkeley.edu` | In all three groups, has friend requests waiting |
| `maya@berkeley.edu` | Hosts several outings, admin of nothing |
| `priya@berkeley.edu` | Admin of "CS 61A study crew" |
| `ben@berkeley.edu` | Admin of "Foothill Building B" |
| `lily@berkeley.edu` | Not friends with most people: good for checking what stays hidden |

Sign in as two of them in two browsers (or one normal window and one private window) to watch join counts update live.

The dev database lives in memory: restarting the API resets it to the demo data.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API on :3001 and the Vite dev server on :5173 (which proxies `/api`) |
| `npm run build` | Builds the frontend into `dist/` |
| `npm run db:setup` | Creates the tables on the database in `DATABASE_URL` |
| `npm run db:seed` | Same, plus demo data if the `users` table is empty |

## Environment variables

Copy `.env.example` to `.env`. Every value is optional for local dev. Secrets live only in `.env` and in Vercel's environment variables: nothing secret is in the repo or in the frontend bundle.

| Variable | What it is for |
| --- | --- |
| `DATABASE_URL` | Supabase Postgres connection string. Use the "Transaction pooler" one (`...pooler.supabase.com:6543`): the direct `db.<project>.supabase.co` host is IPv6-only and is not reachable from Vercel or from many home networks. Without it, local dev uses PGlite. |
| `JWT_SECRET` | Signs session tokens. Required in production. Use the Supabase JWT secret if you want Realtime. |
| `GOOGLE_CLIENT_ID` | Turns on "Continue with Google". The server verifies the ID token and rejects any account that is not `@berkeley.edu`. |
| `GOOGLE_PLACES_API_KEY` | Not needed. Place search is free by default: OpenStreetMap data through [Photon](https://photon.komoot.io), no key or account, called from the server and cached, with campus spots from a built-in list on top. Set this only to use Google Places (New) instead. Typing any free-text place always works. |
| `PHOTON_URL` | Optional: a self-hosted Photon server instead of the public one. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Turn on Supabase Realtime for the attendee list. Without them the app polls. |
| `ALLOW_DEV_LOGIN` | The email-only sign-in is on outside production. Set to `true` to keep it on a deployed preview. |

## Going to production (Supabase + Vercel)

1. Create a Supabase project. Put its connection string in `.env` as `DATABASE_URL` and run `npm run db:setup` (or `npm run db:seed` for demo data).
2. In Google Cloud, create an OAuth client ID of type "Web application". Add your Vercel URL and `http://localhost:5173` as authorized JavaScript origins.
3. Import the repo in Vercel with this folder as the root directory. Set `DATABASE_URL`, `JWT_SECRET`, `GOOGLE_CLIENT_ID` and, if you want Realtime, `SUPABASE_URL` and `SUPABASE_ANON_KEY`.
4. Optional, for Realtime: run `supabase/realtime.sql` in the Supabase SQL editor and set `JWT_SECRET` to the project's JWT secret.

`vercel.json` sends `/api/*` to `api/index.js` (the Express app) and everything else to the built React app.

Pushes to `main` deploy automatically through `.github/workflows/deploy.yml`, which runs `vercel deploy --prod` with three repository secrets: `VERCEL_TOKEN` (a Vercel access token), `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`.

## How it is put together

```
api/index.js          Vercel entry: exports the Express app
server/
  app.js              Routes; everything except /api/auth/* requires a session
  auth.js             Google token check, berkeley.edu rule, session tokens
  sql.js              The visibility rule and the outing-card query, shared by every route
  schema.js           Tables (idempotent)
  seed.js             Demo data
  routes/             auth, outings, groups, people (users, friends, reports, blocks, places)
shared/
  categories.js       The one list of categories, used by the form, the chips and the database check
  time.js             Pacific-time helpers
  places.js           Fallback list of Berkeley places
client/src/
  pages/              Login, Welcome, Feed, OutingForm, OutingDetail, Groups, GroupPage, JoinInvite, Profile, Friends
  components/         Layout (sidebar / mobile tabs), OutingCard, shared UI pieces
  lib/                api client, auth context, formatting, data hooks
supabase/realtime.sql Read policy + publication for Supabase Realtime
```

A few things worth knowing when reading the code:

- **Who can see an outing** is one SQL fragment (`canSee` in `server/sql.js`): the host, anyone if it is open to everyone, accepted friends if it is shared with friends, members of any group it is shared with, and anyone who already joined. Blocked users never see each other's outings. The feed, outing page, group page and profile all use it, and an outing you may not see answers `404`.
- **The feed is one query.** Tab, time chip, category, "Friends going" and sort are all applied in SQL, not in the browser.
- **Hard limits** are checked in the same transaction as the insert, with the outing row locked, so two people cannot take the last spot.
- **Repeating outings** create one outing per matching date for the next four weeks, linked by `series_id`. The host can edit or cancel one date or the whole series; people who joined get an in-app notice when a date is cancelled.
- **Times** are Pacific time everywhere.

## What is and is not here

Built: F1 sign-in and first-login profile, F2 posting (visibility, expected size and hard limit, estimated cost, repeat days, edit, cancel), F3 categories, F4 feed with tabs, filters and sort, F5 join and leave with live counts, F6 private groups with invite codes and links, F7 profiles, F9 report, block and "approve requests", F10 friends.

Each outing page shows its meeting place on an OpenStreetMap map (Leaflet, loaded on demand; outings with a typed-in place and no coordinates show a plain pin instead).

Not built: the map view of the feed (F8), which the PRD marks as not implemented.

Checked against real Supabase Postgres (through the IPv4 transaction pooler) as well as locally on PGlite, which is real Postgres compiled to WebAssembly and runs the same SQL. Not yet tried, because they need a browser sign-in or a deploy: Google sign-in, Supabase Realtime, the optional Google Places path and the Vercel deploy.
