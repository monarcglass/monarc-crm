"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { moveLeadAction } from "@/modules/leads/actions";
import { formatAudWhole } from "@/lib/money";

export type BoardStage = { id: string; key: string; label: string };
export type BoardLead = {
  id: string;
  stageId: string;
  contactName: string;
  companyName: string | null;
  source: string;
  valueCents: number | null;
  nextAction: string | null; // already formatted DD/MM/YYYY
  owner: string | null; // shown only to roles that see every lead
  lostReason: string | null;
};
type Option = { id: string; label: string };

/**
 * Pipeline board. Drag a card to another column, or use its "Move to" list
 * (phones and keyboards). Moving to Lost asks for the lost reason first.
 */
export function Board({ stages, leads: initial, lostReasons }: {
  stages: BoardStage[];
  leads: BoardLead[];
  lostReasons: Option[];
}) {
  const [leads, setLeads] = useState(initial);
  const [dragging, setDragging] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const [pendingLost, setPendingLost] = useState<{ leadId: string; stageId: string } | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const lostStage = stages.find((s) => s.key === "LOST");

  function requestMove(leadId: string, stageId: string) {
    const lead = leads.find((l) => l.id === leadId);
    if (!lead || lead.stageId === stageId) return;
    setError(null);
    if (stageId === lostStage?.id) {
      setReason("");
      setPendingLost({ leadId, stageId });
      return;
    }
    save(leadId, stageId, null);
  }

  function save(leadId: string, stageId: string, lostReasonId: string | null) {
    const before = leads;
    const reasonLabel = lostReasons.find((r) => r.id === lostReasonId)?.label ?? null;
    setLeads((ls) => ls.map((l) => (l.id === leadId ? { ...l, stageId, lostReason: reasonLabel } : l)));
    startTransition(async () => {
      const result = await moveLeadAction(leadId, stageId, lostReasonId);
      if (result.error) {
        setLeads(before);
        setError(result.error);
      }
    });
  }

  function confirmLost(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingLost || !reason) return;
    save(pendingLost.leadId, pendingLost.stageId, reason);
    setPendingLost(null);
  }

  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="board">
        {stages.map((stage) => {
          const stageLeads = leads.filter((l) => l.stageId === stage.id);
          const total = stageLeads.reduce((sum, l) => sum + (l.valueCents ?? 0), 0);
          return (
            <section
              key={stage.id}
              className={`column${overStage === stage.id ? " over" : ""}`}
              aria-label={stage.label}
              data-stage={stage.key}
              onDragOver={(e) => {
                if (!dragging) return;
                e.preventDefault();
                setOverStage(stage.id);
              }}
              onDragLeave={() => setOverStage((s) => (s === stage.id ? null : s))}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("text/plain") || dragging;
                setOverStage(null);
                setDragging(null);
                if (id) requestMove(id, stage.id);
              }}
            >
              <h2>{stage.label}</h2>
              <p className="meta">
                {stageLeads.length} {stageLeads.length === 1 ? "lead" : "leads"}
                {total > 0 && ` · ${formatAudWhole(total)}`}
              </p>
              <ul>
                {stageLeads.map((lead) => (
                  <li
                    key={lead.id}
                    className="lead-card"
                    draggable
                    data-lead={lead.id}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", lead.id);
                      e.dataTransfer.effectAllowed = "move";
                      setDragging(lead.id);
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setOverStage(null);
                    }}
                  >
                    <strong><Link href={`/leads/${lead.id}`} draggable={false}>{lead.contactName}</Link></strong>
                    {lead.companyName && <span className="small">{lead.companyName}<br /></span>}
                    <span className="small">
                      {lead.source}
                      {lead.valueCents != null && ` · ${formatAudWhole(lead.valueCents)}`}
                    </span>
                    {lead.nextAction && <span className="small"><br />Next action {lead.nextAction}</span>}
                    {lead.owner && <span className="small"><br />{lead.owner}</span>}
                    {lead.lostReason && stage.key === "LOST" && (
                      <span className="small"><br />Lost: {lead.lostReason}</span>
                    )}
                    <select
                      className="move"
                      aria-label={`Move ${lead.contactName} to`}
                      value=""
                      onChange={(e) => requestMove(lead.id, e.target.value)}
                    >
                      <option value="" disabled>Move to…</option>
                      {stages.filter((s) => s.id !== stage.id).map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {pendingLost && (
        <div className="overlay">
          <form className="card dialog" role="dialog" aria-modal="true" aria-labelledby="lost-title" onSubmit={confirmLost}>
            <h2 id="lost-title" style={{ marginTop: 0 }}>Why was this lead lost?</h2>
            <label htmlFor="lostReason" className="required">Lost reason</label>
            <select id="lostReason" value={reason} onChange={(e) => setReason(e.target.value)} required autoFocus>
              <option value="" disabled>Choose a reason</option>
              {lostReasons.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
              <button className="primary" type="submit" disabled={!reason}>Mark as lost</button>
              <button type="button" className="secondary" onClick={() => setPendingLost(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
