import { redirect } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";

export default async function SettingsPage() {
  await requirePermission("settings.manage");
  redirect("/settings/users");
}
