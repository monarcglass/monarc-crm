import type { Role } from "@prisma/client";

// Every permission in the app. Add new ones here as later user stories need them.
export const PERMISSIONS = [
  "settings.manage",
  "contacts.view",
  "contacts.manage",
  "leads.manage", // log and work on leads they own
  "leads.all", // see every lead and choose its owner
  "measures.manage", // record sites and openings on leads they can work on
  "quotes.manage", // log quotes and see the ones they own
  "quotes.all", // see every quote
  "jobs.view", // see every job (read-only unless another permission allows more)
  "jobs.assigned", // see the jobs they are project manager on
  "variations.manage", // add and update variations on jobs they manage
  "invoices.manage", // send invoices to the accounting system and check payments
  "time.view", // see workers' timesheets and hours on every job
  "time.manage", // add workers, give out their clock links and PINs, correct time entries
  "pay.manage", // see and change workers' pay rates and the labour cost of their time
] as const;
export type Permission = (typeof PERMISSIONS)[number];

// Permissions are per role, never per person (CLAUDE.md).
const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  DIRECTOR: PERMISSIONS, // Director / admin: everything
  SALES: ["contacts.view", "contacts.manage", "leads.manage", "measures.manage", "quotes.manage", "jobs.view"],
  PROJECT_MANAGER: ["contacts.view", "jobs.assigned", "variations.manage"],
  DRAFTSPERSON: [],
  PRODUCTION_MANAGER: [],
  PURCHASING: [],
  INSTALLER: [],
  ACCOUNTS: ["contacts.view", "jobs.view", "invoices.manage", "time.view"],
};

export const ROLE_LABELS: Record<Role, string> = {
  DIRECTOR: "Director / admin",
  SALES: "Sales / estimator",
  PROJECT_MANAGER: "Project manager",
  DRAFTSPERSON: "Draftsperson / technical",
  PRODUCTION_MANAGER: "Production manager",
  PURCHASING: "Purchasing / stores",
  INSTALLER: "Installer",
  ACCOUNTS: "Accounts",
};

export const ROLES = Object.keys(ROLE_LABELS) as Role[];

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
