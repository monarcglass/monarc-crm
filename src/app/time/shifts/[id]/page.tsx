import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { getShiftFor } from "@/modules/timesheets/service";
import { ddmmyyyy, sydneyDate, sydneyHhmm, weekStart } from "@/modules/timesheets/time";
import { AppHeader } from "@/components/AppHeader";
import { ShiftForm } from "../../ShiftForm";

export default async function EditShiftPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("time.all");
  const shift = await getShiftFor(user, (await params).id);
  if (!shift) notFound();
  const date = sydneyDate(shift.clockOn);
  return (
    <>
      <AppHeader user={user} />
      <main>
        <p><Link href={`/time?user=${shift.user.id}&week=${weekStart(date)}`}>← Hours</Link></p>
        <h1>{shift.user.name}: shift on {ddmmyyyy(date)}</h1>
        <div className="card">
          <ShiftForm
            userId={shift.user.id}
            entryId={shift.id}
            today={sydneyDate(new Date())}
            current={{ date, clockOn: sydneyHhmm(shift.clockOn), clockOff: shift.clockOff ? sydneyHhmm(shift.clockOff) : "" }}
          />
        </div>
      </main>
    </>
  );
}
