import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { getEntryFor } from "@/modules/time/timesheets";
import { mondayOf, sydneyDate, toSydneyInput } from "@/modules/time/sydney";
import { db } from "@/lib/db";
import { AppHeader } from "@/components/AppHeader";
import { CorrectForm } from "./CorrectForm";

export default async function CorrectEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("time.manage");
  const entry = await getEntryFor(user, (await params).id);
  if (!entry) notFound();
  const jobs = await db.job.findMany({ select: { id: true, number: true }, orderBy: { number: "asc" } });
  return (
    <>
      <AppHeader user={user} />
      <main>
        <p><Link href={`/timesheets?week=${mondayOf(sydneyDate(entry.clockOnAt))}`}>← Timesheets</Link></p>
        <h1>Correct time: {entry.worker.name}</h1>
        <div className="card">
          <CorrectForm
            entryId={entry.id}
            jobs={jobs}
            current={{
              jobId: entry.jobId,
              clockOnAt: toSydneyInput(entry.clockOnAt),
              clockOffAt: entry.clockOffAt ? toSydneyInput(entry.clockOffAt) : "",
              breakMinutes: entry.breakMinutes,
            }}
          />
        </div>
      </main>
    </>
  );
}
