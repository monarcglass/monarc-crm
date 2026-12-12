import type { ListOption } from "@prisma/client";
import { db } from "@/lib/db";

// Dropdown lists live in the ListOption table so the director can edit labels in settings.
export const LISTS = {
  companyType: "company_type",
  leadSource: "lead_source",
  leadStage: "lead_stage",
  lostReason: "lost_reason",
  quoteStatus: "quote_status",
  jobStage: "job_stage",
  variationStatus: "variation_status",
} as const;

/** Finds an option by its fixed key, e.g. the NEW_ENQUIRY stage. */
export function optionByKey(list: string, key: string): Promise<ListOption> {
  return db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } });
}

export function listOptions(list: string): Promise<ListOption[]> {
  return db.listOption.findMany({ where: { list, active: true }, orderBy: { sortOrder: "asc" } });
}
