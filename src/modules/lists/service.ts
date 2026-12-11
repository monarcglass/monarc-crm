import type { ListOption } from "@prisma/client";
import { db } from "@/lib/db";

// Dropdown lists live in the ListOption table so the director can edit labels in settings.
export const LISTS = { companyType: "company_type" } as const;

export function listOptions(list: string): Promise<ListOption[]> {
  return db.listOption.findMany({ where: { list, active: true }, orderBy: { sortOrder: "asc" } });
}
