# MONARC CRM software brief

Dec 12, 2026 · @Monarc

MONARC Glass & Aluminium needs one system that carries every job from first enquiry to final handover, across manufacturing, supply and installation of windows and doors for architectural homes and commercial projects.

## Purpose and goals

Today, a job's information is likely spread across email, spreadsheets, quoting files and the factory floor. The CRM replaces that with a single job record that sales, estimating, production, installation and accounts all work from.

The system must:

- Capture every lead and enquiry, from homeowners, architects, builders and commercial contractors, and track it to a won or lost outcome.
- Keep track of every quote under its builder or client, with revisions, status and follow-ups. Quotes are prepared outside the CRM.
- Turn a won quote into a job, then into production orders, deliveries and install bookings without re-keying.
- Track progress claims, variations, deposits and retentions so cash flow is visible per job.
- Give management a live view of pipeline, factory load, install schedule and job profitability.

Success looks like: no lost enquiries, every quote followed up, no data re-entered between departments, and margin known on every job before it closes.

Two rules guide every choice: keep it simple and easy to use, and build it so new features can be added at any time without rework.

## Users and roles

Each role sees what it needs and nothing it shouldn't; permissions are set per role, not per person. Launch with one user per role; more users can join any role later.

| Role | Main tasks in the CRM | Access |
| --- | --- | --- |
| Director / admin | Pipeline, margins, approvals, settings | Everything |
| Sales / estimator | Leads, site measures, quotes, follow-ups | Own leads and quotes; read-only jobs |
| Project manager | Won jobs, variations, builder liaison, programme dates | Assigned jobs |
| Draftsperson / technical | Shop drawings, approvals, compliance specs | Jobs in drafting |
| Production manager | Cutting lists, factory schedule, material orders | Production and purchasing |
| Purchasing / stores | Supplier orders (glass, extrusions, hardware), stock | Purchasing and stock |
| Installer (mobile) | Daily jobs, site photos, checklists, sign-off | Assigned installs only |
| Accounts | Deposits, progress claims, invoices, retentions | Financials across jobs |
| Customer / builder (portal, later phase) | Quote approval, drawing sign-off, delivery dates | Their own jobs |

## End-to-end job workflow

**Job workflow (12 stages, 1 decision):**

1. New enquiry: lead logged
2. Site measure: on mobile
3. Quote: revisions tracked
4. Accepted? No: follow up or mark lost (back to Quote). Yes: continue
5. Deposit paid: job created
6. Shop drawings: client sign-off
7. Order materials: glass, extrusions
8. Manufacture and QA
9. Deliver to site
10. Install: photos, sign-off
11. Handover: final claim
12. Warranty and service

An accepted quote becomes a job once the deposit lands; every later stage updates that same job, so nothing is re-keyed between sales, factory and site.

## Functional requirements by module

Ten modules share one job record; each is listed with its must-have features.

1. **Contacts and companies**
   - Separate records for homeowners, architects, builders, developers and commercial head contractors, with links between them (one architect across many jobs).
   - Full history per contact: calls, emails, quotes, jobs, site notes.
   - Lead source tracking (website, referral, architect, builder, showroom, tender portal).
2. **Leads and pipeline**
   - Kanban and list views by stage: New enquiry, Site measure booked, Quoting, Quote sent, Follow-up, Won, Lost.
   - Lost reason captured (price, lead time, product, went with competitor).
   - Automatic follow-up reminders on quotes not answered within a set number of days.
   - Tender register for commercial work: tender close date, head contractor, bid status.
3. **Site measure and survey**
   - Mobile form per opening: location, width, height, reveal, sill, wall type, access, photos.
   - The measure sheet is saved against the lead, ready for estimating in MS Softech V6.
4. **Quote tracking**
   - One quote record per builder or client: quote number, revision, value, sent date, status, with the quote PDF attached.
   - The CRM does not build or price quotes; they are estimated in MS Softech V6 and logged here by hand. Quote entry is built so an automatic import from V6 can be added later without rework.
   - Each builder's page lists every quote under that builder, with totals quoted, won and lost, and the win rate.
   - Follow-up reminders when a sent quote has no answer after a set number of days.
   - Revisions logged as Rev A, B, C, each with its own value and PDF; only the latest counts in totals.
   - Search and filter quotes by builder, status, date and value.
   - Quote value and status feed the pipeline and sales reports.
5. **Jobs and project management**
   - One click converts an accepted quote into a job, carrying its builder, value and PDF across.
   - Job stages: Deposit received, Shop drawings, Client sign-off, In production, Ready for dispatch, Installing, Practical completion, Defects period, Closed.
   - Variations register: each variation priced, approved by the client in writing, and added to the job value.
   - Document store per job: plans, shop drawings, approvals, compliance certificates, photos.
6. **Production and manufacturing**
   - Production orders generated from the job schedule, with cutting lists for extrusions.
   - Factory schedule board by week, showing capacity against booked work.
   - Item status tracked through cutting, machining, assembly, glazing, QA and dispatch.
   - Barcode or QR label per frame so each item can be scanned at each station and on site.
7. **Purchasing and stock**
   - Purchase orders to suppliers for glass, extrusions, hardware and seals, linked to the job.
   - Expected delivery dates for glass, with alerts when a supplier date threatens the install date.
   - Basic stock levels for common extrusions and hardware, with reorder points.
8. **Scheduling and installation**
   - Calendar of site measures, deliveries and installs by crew, with drag-and-drop booking.
   - Installer screens in the phone browser (no native app for now): today's jobs, address and access notes, item list, drawings, pre-start safety checklist.
   - Site photos, defect notes and customer or builder sign-off captured on the phone.
   - SMS or email confirmations to clients before measure, delivery and install.
9. **Invoicing and payments**
   - Deposit invoices on acceptance; progress claims by stage or percentage for builders and commercial clients.
   - Retention tracking with release dates at practical completion and end of defects period.
   - Payment status synced from the accounting system; overdue alerts.
10. **Service and warranty**
    - Warranty register per job and item, with expiry dates.
    - Service tickets for defects and call-backs, scheduled into the install calendar.

## Core data model

The Job is the hub every module links to; Items (one window or door) are added to a job for production and install tracking.

| Entity | Key fields | Links to |
| --- | --- | --- |
| Company | Name, ABN, type (builder, architect, developer, homeowner), terms | Contacts, Leads, Jobs |
| Contact | Name, role, phone, email | Company, Leads, Jobs |
| Lead | Source, stage, value, owner, next action date, lost reason | Company, Contact, Quotes |
| Site | Address, access notes, BAL rating, wind region | Lead, Job |
| Quote | Number, revision, builder, value, sent date, status, PDF | Lead, Company (builder), Job |
| Item | Code (W01), type, size, system, finish, glass, hardware, U-value, price | Job, Production order |
| Job | Number, stage, contract value, PM, key dates | Quote, Items, Variations, Invoices |
| Variation | Description, value, approval status, date | Job |
| Production order | Items, station status, scheduled week | Job, Items |
| Purchase order | Supplier, lines, expected date, status | Job, Supplier |
| Booking | Type (measure, delivery, install, service), date, crew | Job, Site |
| Invoice / claim | Type, amount, due date, paid status, retention held | Job |
| Document / photo | File, category, uploaded by, date | Any record |
| Warranty / service ticket | Item, issue, status, booking | Job, Item |

## Integrations

Accounting is the one integration needed at launch; the rest can follow in later phases.

| System | Purpose | Priority |
| --- | --- | --- |
| Xero or MYOB | Push invoices and claims, pull payment status, sync contacts | Phase 1 |
| Microsoft 365 or Google Workspace | Email logging against contacts and jobs, calendar sync | Phase 1 |
| SMS gateway | Appointment confirmations and reminders | Phase 2 |
| E-signature | Quote acceptance, variation approval, sign-off | Phase 2 |
| MS Softech V6 (estimating and factory software) | Import item specs and export cutting lists | Phase 2 |
| Supplier portals or email | Send purchase orders, receive confirmations | Phase 3 |
| Website enquiry form | Create leads automatically | Phase 1 |
| Maps | Route and travel time for measures and installs | Phase 3 |

The system should expose a documented API so future tools can connect without rebuilding.

## Reporting and KPIs

A director dashboard opens on login, with drill-down from any figure to the jobs behind it.

- **Sales:** pipeline value by stage, quotes sent per week, quote value and win rate by builder, source and salesperson, average time from enquiry to quote, lost reasons.
- **Operations:** factory load against capacity by week, items by production station, glass orders at risk of running late, installs booked for the next 4 weeks.
- **Finance:** contract value won per month, invoiced vs collected, debtors by age, retentions held and due for release.
- **Job profitability:** quoted margin vs actual margin per job, variations as a share of contract value.
- **Service:** open defects, average time to close, call-backs per installer.

All reports export to Excel and PDF, and can be filtered by date, salesperson, client type and region; every report can show residential and commercial split or combined.

## Technical and non-functional requirements

The CRM should be cloud-based, work in a browser in the office and on phones and tablets on site.

- **Platform:** one web app for everyone, used in a browser in the office and on Android and iOS phones and tablets on site. No native app for now; a mobile app with offline mode can be added later.
- **Hosting and data:** Australian-hosted data, daily backups, data exportable at any time in standard formats.
- **Security:** individual logins, two-factor authentication, role-based permissions, audit log of who changed what.
- **Privacy:** handles personal information in line with the Australian Privacy Principles.
- **Performance:** pages load in under 2 seconds; starts with one user per role, adds users to any role without rework, and keeps 10 years of job history.
- **Branding:** MONARC logo and colours (gold #C4A878, charcoal #191919) on the interface, invoices and client emails.
- **Usability:** a new staff member can log a quote after one hour of training; installers need no training beyond a 10-minute walkthrough.
- **Data migration:** none. The CRM starts clean; contacts and jobs are entered as new work comes in.
- **Ownership:** MONARC owns the custom-built source code, designs and data outright, with full source code and technical documentation handed over at the end of each phase.

## Phased delivery

Build in three phases so the business gets value early and each phase is proven before the next starts.

**Delivery roadmap (3 phases, 2 gates):**

| Phase | Goal | Includes |
| --- | --- | --- |
| Phase 1: Sell and quote | MVP: one record per job | Contacts, companies, leads; site measure on mobile; quote tracking by builder; won quote to job, variations; Xero or MYOB sync, web leads |
| Gate 1 | All quotes logged in the CRM | |
| Phase 2: Make and install | Factory and site on the system | Production orders and lists; factory schedule, QR tags; purchase orders for glass; install calendar, crew web screens; SMS reminders, e-signature |
| Gate 2 | Factory runs off the CRM | |
| Phase 3: Grow and service | Clients, suppliers, service | Client and builder portal; warranty and service tickets; stock levels and reorders; supplier PO integrations; profitability dashboards |

Phase 1 is the MVP: sales and estimating stop using spreadsheets before the factory and site teams move across. Each gate is a go/no-go check with the director before the next phase is funded.

## Decisions and open questions

Scope is now settled, and the CRM tracks quotes made elsewhere rather than building them; budget and go-live date stay open until developer quotes are in.

| Topic | Decision |
| --- | --- |
| Build or buy | Custom build. Next: shortlist developers and get fixed-price quotes per phase against this brief. |
| Accounting | Xero or MYOB, not yet chosen; the integration must support both. |
| Factory software | MS Softech V6 is used for estimating and in the factory; the CRM connects to it in Phase 2 to import item specs and export cutting lists. |
| Users | One user per role at launch; more can be added to any role later. |
| Data migration | None. The CRM starts clean. |
| Devices and app | Staff use Android and iOS. No native app for now; everyone uses the web app in a browser. |
| Residential vs commercial | Both handled. Each job is tagged residential or commercial; lists and reports show them split or combined. |
| Go-live and budget | Open. Set once developer quotes are in. |

Step-by-step build instructions for Phase 1: see docs/build-guide.md
