import { db } from "@/lib/db";

// Every setting has a fixed key here so typos fail at compile time.
export const SETTINGS = {
  websiteLeadOwnerId: "website_lead_owner_id",
  quoteFollowUpDays: "quote_follow_up_days",
  jobNumberFormat: "job_number_format",
  myobTokens: "myob_tokens",
  myobCompanyFileId: "myob_company_file_id",
  myobIncomeAccount: "myob_income_account",
  myobGstCode: "myob_gst_code",
} as const;
type SettingKey = (typeof SETTINGS)[keyof typeof SETTINGS];

export async function getSetting(key: SettingKey): Promise<string | null> {
  const row = await db.setting.findUnique({ where: { key } });
  return row?.value ?? null;
}

export async function setSetting(key: SettingKey, value: string): Promise<void> {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}
