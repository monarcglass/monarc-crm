"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { clockAction } from "@/modules/timesheets/actions";

function elapsed(fromMs: number, nowMs: number) {
  const minutes = Math.max(0, Math.floor((nowMs - fromMs) / 60_000));
  const h = Math.floor(minutes / 60);
  return h ? `${h}h ${String(minutes % 60).padStart(2, "0")}m` : `${minutes}m`;
}

/** Clock on / clock off, with how long the current shift has run. */
export function ClockCard({ onSinceMs, onSinceLabel, weekTotal }: {
  onSinceMs: number | null;
  onSinceLabel: string | null;
  weekTotal: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (onSinceMs === null) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [onSinceMs]);
  const on = onSinceMs !== null;
  const press = () =>
    start(async () => {
      const r = await clockAction(on ? "off" : "on");
      setError(r.error ?? null);
      setNow(Date.now());
    });
  return (
    <section aria-label="Clock on and off" className={`card clock-card${on ? " is-on" : ""}`}>
      <p className="clock-status" role="status">
        {on ? (
          <>
            <strong>Clocked on</strong> since {onSinceLabel} · {elapsed(onSinceMs, now)}
          </>
        ) : (
          <strong>Clocked off</strong>
        )}
      </p>
      <button type="button" className={`clock-button${on ? " off" : ""}`} onClick={press} disabled={pending}>
        {pending ? "Saving…" : on ? "Clock off" : "Clock on"}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="small muted" style={{ margin: "0.75rem 0 0" }}>
        This week: <span data-testid="week-total">{weekTotal}</span> · <Link href="/time">My hours</Link>
      </p>
    </section>
  );
}
