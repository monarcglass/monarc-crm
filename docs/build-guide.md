# Build guide for Phase 1

Dec 11, 2026 · @Monarc

This tab turns the brief into instructions Claude Code or a developer can build Phase 1 from, one small, testable task at a time.

## Project setup

Export this doc to Markdown and save it in the code project as `docs/brief.md`; Claude Code reads files in the project, not this page.

1. Create an empty code repository (for example on GitHub) named `monarc-crm`.
2. Save the Brief tab as `docs/brief.md` and this tab as `docs/build-guide.md`.
3. Put sample files in `docs/samples/`: logo, current quote PDF, a sample window schedule.
4. Add a `CLAUDE.md` file at the top of the project with the rules below.
5. Give Claude Code one user story at a time from the build order, and check its done-when test before moving on.

Contents of `CLAUDE.md`:

```markdown
# MONARC CRM

Read docs/brief.md and docs/build-guide.md before starting any task.

## Rules
- Keep it simple: fewest screens and fields that do the job. No feature outside the current user story.
- Build so features can be added later without rework: one module per folder, shared Job and Item records.
- Web app only, works in a phone browser (Android and iOS). No native app.
- Permissions are per role, not per person. One user per role at launch; any role can take more users.
- Data hosted in Australia. Dates DD/MM/YYYY, currency AUD, GST 10%, metric units (mm, m2).
- Branding: gold #C4A878, charcoal #191919, MONARC logo from docs/samples/.
- Accounting connects through one adapter so Xero or MYOB can be swapped in.
- Every user story ships with automated tests for its done-when checks.
- The CRM does not build or price quotes. Quotes are estimated in MS Softech V6; the CRM logs them under each builder.
- Quotes enter the CRM through one import point (manual entry for now), so an automatic import from MS Softech V6 can be added later without changing screens or data.
- Ask before adding a new library or service.
```

## Technology

Use one widely supported web stack so any developer can take over the code later; Claude Code works well with all of these.

| Part | Recommendation | Why |
| --- | --- | --- |
| App | Next.js (TypeScript), one app for office and phone | One codebase, works in any browser |
| Database | PostgreSQL | Handles linked records (Job, Item, Quote) well |
| Hosting | A managed cloud host in a Sydney data centre | Meets the Australian-hosting rule |
| Logins | Email and password with two-factor, roles in the app | Matches the security requirement |
| Quote PDFs | Uploaded with each quote and stored, not generated | Quotes are estimated in MS Softech V6 |
| Files and photos | Cloud file storage in the same Sydney region | Plans, drawings and site photos per job |
| Tests | Automated tests run on every change | Proves each done-when check still passes |

A developer should confirm the host and monthly running cost before the build starts.

## Phase 1 build order

Build these 12 stories in order; each one is a single Claude Code task and is finished only when its test passes.

| Step | User story | Done when |
| --- | --- | --- |
| 1 | As the director, I log in with two-factor and add one user per role. | A sales user cannot open settings; the director can; a second sales user can be added. |
| 2 | As sales, I add a company and its contacts. | An architect contact links to two companies' jobs and shows both in their history. |
| 3 | As sales, I log a new enquiry with its source. | A lead saved with source "Architect" appears in the New enquiry column. |
| 4 | As anyone, a website enquiry creates a lead by itself. | Submitting the website form creates a lead with source "Website" within 1 minute. |
| 5 | As sales, I move leads through the pipeline board. | Dragging a lead to Lost asks for a lost reason and will not save without one. |
| 6 | As a measurer, I record each opening on my phone. | On a phone browser, W01 at 1200 × 2400 mm with 2 photos saves against the site. |
| 7 | As sales, I log a quote under a builder and attach its PDF. | The quote shows on the builder's page with its number, value, sent date and PDF. |
| 8 | As sales, I log a new revision of a quote. | Rev B saves; Rev A keeps its own value and PDF; builder totals count Rev B only. |
| 9 | As sales, I see every quote under a builder. | The builder page lists all their quotes by status, with totals quoted, won and lost, and the win rate. |
| 10 | As sales, I am reminded to follow up quotes. | A quote sent 7 days ago with no answer shows as a reminder for its owner. |
| 11 | As sales, I convert an accepted quote into a job. | Marking a quote Accepted and recording the deposit creates a job linked to the builder, with the quote's number, value and PDF. |
| 12 | As a project manager, I add a variation to a job. | An approved $850 variation raises the job value by $850; an unapproved one does not. |

The accounting connection (deposit invoices out, payment status back) is step 13, once Xero or MYOB is chosen.

## Phase 1 fields

Only required fields block saving; everything else stays optional so screens stay short. Dropdown lists are editable by the director in settings.

| Record | Required | Optional | Dropdown lists |
| --- | --- | --- | --- |
| Company | Name, type | ABN, address, payment terms, notes | Type: Homeowner, Architect, Builder, Developer, Commercial contractor |
| Contact | First name, last name, phone or email | Role, company | — |
| Lead | Contact, source, stage, owner | Estimated value, next action date, notes | Source: Website, Referral, Architect, Builder, Showroom, Tender portal. Stage: New enquiry, Site measure booked, Quoting, Quote sent, Follow-up, Won, Lost. Lost reason: Price, Lead time, Product, Went with competitor |
| Site | Address, job type | Access notes, BAL rating, wind region | Job type: Residential, Commercial |
| Opening (measure) | Code (W01, D01), location, width mm, height mm | Reveal, sill, wall type, access, photos | Wall type: list from MONARC |
| Quote | Number, revision, builder (company), value AUD ex GST, status, sent date | Lead, PDF, validity date, MS Softech V6 reference, notes | Status: Draft, Sent, Follow-up, Accepted, Declined |
| Job | Number, quote, contract value, project manager, stage | Key dates | Stage: Deposit received, Shop drawings, Client sign-off, In production, Ready for dispatch, Installing, Practical completion, Defects period, Closed |
| Variation | Job, description, value, status | Date approved, approval file | Status: Draft, Sent, Approved, Declined |

Number formats (for example Q-2027-0001 for quotes, J-2027-0001 for jobs) are a MONARC choice; Claude Code should keep them in settings.

## Inputs MONARC supplies

Tick each item off as it goes into `docs/samples/`.

- [ ] One current quote PDF, so the quote record holds the right details.
- [ ] Quote numbering format used in MS Softech V6.
- [ ] Follow-up period: days after sending before a reminder appears.
- [ ] MONARC logo files (SVG or high-resolution PNG).
- [ ] Accounting choice: Xero or MYOB, needed before step 13.
- [ ] Website form details: which form and who manages the website, needed before step 4.
- [ ] Wall types used on site measures.
- [ ] For Phase 2: a sample export file from MS Softech V6.
