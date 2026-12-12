import { requirePermission } from "@/modules/auth/session";
import { followUpDays } from "@/modules/quotes/follow-up";
import { AppHeader } from "@/components/AppHeader";
import { SettingsNav } from "../SettingsNav";
import { DaysForm } from "./DaysForm";

export default async function QuoteSettingsPage() {
  const user = await requirePermission("settings.manage");
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Settings: quotes</h1>
        <SettingsNav current="quotes" />
        <div className="card">
          <p>
            A quote whose latest revision is Sent or Follow-up shows as a reminder for its owner this
            many days after it was sent, and again the same number of days after each follow-up.
          </p>
          <DaysForm days={await followUpDays()} />
        </div>
      </main>
    </>
  );
}
