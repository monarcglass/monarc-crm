import Link from "next/link";
import { requirePermission } from "@/modules/auth/session";
import { can } from "@/modules/auth/permissions";
import { pipeline } from "@/modules/leads/service";
import { LISTS, listOptions } from "@/modules/lists/service";
import { formatDate } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { Board } from "./Board";

export default async function LeadsPage() {
  const user = await requirePermission("leads.manage", "leads.all");
  const [columns, lostReasons] = await Promise.all([pipeline(user), listOptions(LISTS.lostReason)]);
  const showOwner = can(user.role, "leads.all");
  return (
    <>
      <AppHeader user={user} />
      <main className="wide">
        <div className="toolbar">
          <h1>Leads</h1>
          <Link className="button" href="/leads/new">Log enquiry</Link>
        </div>
        <Board
          stages={columns.map(({ stage }) => ({ id: stage.id, key: stage.key, label: stage.label }))}
          leads={columns.flatMap(({ leads }) =>
            leads.map((l) => ({
              id: l.id,
              stageId: l.stageId,
              contactName: `${l.contact.firstName} ${l.contact.lastName}`,
              companyName: l.company?.name ?? null,
              source: l.source.label,
              valueCents: l.estimatedValueCents,
              nextAction: l.nextActionDate ? formatDate(l.nextActionDate) : null,
              owner: showOwner ? l.owner.name : null,
              lostReason: l.lostReason?.label ?? null,
            })),
          )}
          lostReasons={lostReasons.map(({ id, label }) => ({ id, label }))}
        />
      </main>
    </>
  );
}
