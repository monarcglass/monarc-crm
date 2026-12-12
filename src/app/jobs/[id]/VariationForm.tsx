"use client";

import { useActionState, useState } from "react";
import { addVariationAction, updateVariationAction } from "@/modules/variations/actions";

type Status = { key: string; label: string };

/** Adds a variation (jobId only) or changes an existing one's status (variationId too). */
export function VariationForm({ jobId, variationId, statuses, today, current }: {
  jobId: string;
  variationId?: string;
  statuses: Status[];
  today: string;
  current?: { statusKey: string; approvedOn: string };
}) {
  const bound = variationId
    ? updateVariationAction.bind(null, variationId, jobId)
    : addVariationAction.bind(null, jobId);
  const [state, action, pending] = useActionState(bound, {});
  const [status, setStatus] = useState(current?.statusKey ?? "DRAFT");
  const approved = status === "APPROVED";
  return (
    <form action={action}>
      <div className="grid">
        {!variationId && (
          <>
            <div style={{ gridColumn: "1 / -1" }}>
              <label htmlFor="description" className="required">What changed</label>
              <textarea id="description" name="description" required rows={2} maxLength={1000}
                placeholder="e.g. Add obscure glass to bathroom window W04" />
            </div>
            <div>
              <label htmlFor="value" className="required">Value (AUD ex GST)</label>
              <input id="value" name="value" inputMode="decimal" required placeholder="e.g. 850 or -200 for a credit" />
            </div>
          </>
        )}
        <div>
          <label htmlFor="statusKey" className="required">Status</label>
          <select id="statusKey" name="statusKey" value={status} onChange={(e) => setStatus(e.target.value)}>
            {statuses.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
        {approved && (
          <>
            <div>
              <label htmlFor="approvedOn" className="required">Date approved</label>
              <input id="approvedOn" name="approvedOn" type="date" required max={today}
                defaultValue={current?.approvedOn || today} />
            </div>
            <div>
              <label htmlFor="approval">Signed approval (PDF or photo)</label>
              <input id="approval" name="approval" type="file" accept="application/pdf,image/*" />
            </div>
          </>
        )}
      </div>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : variationId ? "Save status" : "Add variation"}
      </button>
    </form>
  );
}
