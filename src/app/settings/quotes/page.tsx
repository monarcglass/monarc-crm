import { requirePermission } from "@/modules/auth/session";
import { followUpDays } from "@/modules/quotes/follow-up";
import { AppHeader } from "@/components/AppHeader";
import { SettingsNav } from "../SettingsNav";
import { DaysForm } from "./DaysForm";
import { JobNumberForm } from "./JobNumberForm";
import { jobNumberFormat, nextNumber } from "@/modules/jobs/numbering";
import { db } from "@/lib/db";
import { todayInSydney } from "@/lib/format";

export default async function QuoteSettingsPage() {
  const user = await requirePermission("settings.manage");
  const format = await jobNumberFormat();
  const used = await db.job.findMany({ select: { number: true } });
  const example = nextNumber(format, Number(todayInSydney().slice(0, 4)), used.map((j) => j.number));
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Settings: quotes and jobs</h1>
        <SettingsNav current="quotes" />
        <div className="card">
          <p>
            A quote whose latest revision is Sent or Follow-up shows as a reminder for its owner this
            many days after it was sent, and again the same number of days after each follow-up.
          </p>
          <DaysForm days={await followUpDays()} />
        </div>
        <h2>Job numbers</h2>
        <div className="card">
          <JobNumberForm format={format} example={example} />
        </div>
      </main>
    </>
  );
}
