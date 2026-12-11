import type { Role } from "@prisma/client";

// Every permission in the app. Add new ones here as later user stories need them.
export const PERMISSIONS = ["settings.manage", "contacts.view", "contacts.manage"] as const;
export type Permission = (typeof PERMISSIONS)[number];

// Permissions are per role, never per person (CLAUDE.md).
const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  DIRECTOR: PERMISSIONS, // Director / admin: everything
  SALES: ["contacts.view", "contacts.manage"],
  PROJECT_MANAGER: ["contacts.view"],
  DRAFTSPERSON: [],
  PRODUCTION_MANAGER: [],
  PURCHASING: [],
  INSTALLER: [],
  ACCOUNTS: ["contacts.view"],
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
