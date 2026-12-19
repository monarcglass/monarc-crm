# MONARC CRM

Read `CLAUDE.md`, `docs/brief.md` and `docs/build-guide.md` first.

## Run it locally

Needs Node 22 and PostgreSQL.

```bash
npm install
cp .env.example .env            # then fill in DATABASE_URL and SESSION_SECRET
npm run db:migrate              # create the tables
DIRECTOR_EMAIL=you@example.com DIRECTOR_NAME="Your Name" DIRECTOR_PASSWORD="at-least-12-chars" npm run create-director
npm run dev                     # http://localhost:3000
```

The first login asks the director to scan a QR code with an authenticator app.
Every user sets up two-factor the same way on their first login.

## Tests

Tests use a separate database (`monarc_test` by default, or `TEST_DATABASE_URL`).

```bash
npm test          # unit tests (Vitest)
npm run test:e2e  # browser tests on desktop and phone sizes (Playwright)
```

## Layout

- `src/modules/<module>/`: one folder per module (business logic, server actions)
- `src/app/`: pages
- `prisma/schema.prisma`: database records
- `tests/unit`, `tests/e2e`: one e2e file per build step's done-when check

## Putting it online

See [docs/deploy-digitalocean.md](docs/deploy-digitalocean.md). `deploy/setup.sh` sets up a fresh
Ubuntu 24.04 server (Node 22, PostgreSQL, Caddy for HTTPS, firewall, nightly backups, MYOB sync).
The server installs each new version from `main` itself (`deploy/update.sh`, every 5 minutes).

## Connecting MYOB

Accounting goes through one adapter (`src/modules/accounting/adapter.ts`); MYOB is the
connector in use (`myob.ts`). Xero could be added later as another connector.

1. Register the CRM as an app in MYOB's developer centre. Use the redirect address
   `<APP_URL>/settings/accounting/callback`.
2. Put the app's key and secret in the server's `MYOB_CLIENT_ID` and `MYOB_CLIENT_SECRET`.
3. The production server must be able to reach `secure.myob.com` and `api.myob.com`.
4. A director opens Settings → Accounting, presses **Connect to MYOB**, then chooses the
   company file and enters the income account for deposits (e.g. 4-1000) and the GST code.
5. Schedule `npm run accounting:sync` nightly to send anything that failed and read payments.

The tests use a stand-in MYOB server (`tests/helpers/fake-myob.ts`). The connector has
not yet been run against a real MYOB company file.

## Build progress

| Step | Story | Status |
| --- | --- | --- |
| 1 | Director logs in with two-factor and adds one user per role | Done (5 wrong codes in a row lock that login for 15 minutes) |
| 2 | Sales adds a company and its contacts | Done (contacts are linked to jobs under "People on this job" on the job page) |
| 3 | Sales logs a new enquiry with its source | Done |
| 4 | A website enquiry creates a lead by itself | Done (CRM-hosted form at /enquire; link or embed it from Settings → Website enquiries) |
| 5 | Sales moves leads through the pipeline board | Done (drag on desktop, Move to list on phones; Lost needs a reason) |
| 6 | A measurer records each opening on their phone | Done (photos on local disk via one storage adapter until Sydney cloud storage is set up; wall types are placeholders) |
| 7 | Sales logs a quote under a builder and attaches its PDF | Done (all quotes enter through importQuote in src/modules/quotes/import.ts) |
| 8 | Sales logs a new revision of a quote | Done (earlier revisions kept and marked superseded; totals count latest only) |
| 9 | Sales sees every quote under a builder | Done (grouped by status; won = Accepted, lost = Declined, win rate = won ÷ (won + lost)) |
| 10 | Sales is reminded to follow up quotes | Done (home page; period in Settings → Quotes, default 7 days; Followed up restarts the clock) |
| 11 | Sales converts an accepted quote into a job | Done (Accept + deposit + PM creates the job; Decline on builder page; job numbers from Settings → Quotes & jobs) |
| 12 | Project manager adds a variation to a job | Done (job page; V01, V02… per job; job value = contract + approved variations; signed approval as PDF or photo) |
| 13 | Deposit invoices to MYOB, payments back | Done (job creation raises the deposit invoice in MYOB under the builder; Accounts presses Check payment, or `npm run accounting:sync` nightly; connect in Settings → Accounting) |
| 14 | Workers track time on site without logging in | Done (Settings → Workers gives each worker a private link and 4-digit PIN; they clock on to an open job and off with an unpaid break; Timesheets shows hours per worker by week, Monday to Sunday, Sydney time; the director corrects entries, Accounts can only view; 5 wrong PINs lock clocking for 15 minutes; pay rate and on-cost % per worker, and labour cost (hours × rate × (1 + on-cost)) on timesheets and job pages, are director-only; each entry keeps the rate and on-cost it closed with; the clock page installs on Android and iPhone home screens as the "MONARC Time" app, still a web page) |
