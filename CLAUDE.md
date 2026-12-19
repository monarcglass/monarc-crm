# MONARC CRM

Read docs/brief.md and docs/build-guide.md before starting any task.

## Rules
- Keep it simple: fewest screens and fields that do the job. No feature outside the current user story.
- Build so features can be added later without rework: one module per folder, shared Job and Item records.
- Web app only, works in a phone browser (Android and iOS). No native app.
- Permissions are per role, not per person. One user per role at launch; any role can take more users.
- Data hosted in Australia. Dates DD/MM/YYYY, currency AUD, GST 10%, metric units (mm, m2).
- Branding: the MONARC brand package is the standard. Gold #C4A878 (accent only, never small text on white), charcoal #191919, ivory #F6F3ED, sandstone #D8CBB7. DM Sans for text, Italiana for page headlines. MONARC logo from docs/samples/; the full logo needs about 250 px of width, use the symbol alone when smaller.
- Accounting connects through one adapter so Xero or MYOB can be swapped in.
- Every user story ships with automated tests for its done-when checks.
- The CRM does not build or price quotes. Quotes are estimated in MS Softech V6; the CRM logs them under each builder.
- Quotes enter the CRM through one import point (manual entry for now), so an automatic import from MS Softech V6 can be added later without changing screens or data.
- Ask before adding a new library or service.
