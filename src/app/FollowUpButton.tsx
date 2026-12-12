"use client";

import { useState, useTransition } from "react";
import { markFollowedUpAction } from "@/modules/quotes/follow-up-actions";

export function FollowUpButton({ quoteId, label }: { quoteId: string; label: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="secondary small-button"
        aria-label={`Mark ${label} followed up`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await markFollowedUpAction(quoteId);
            setError(r.error ?? null);
          })
        }
      >
        {pending ? "Saving…" : "Followed up"}
      </button>
      {error && <span className="error" role="alert"> {error}</span>}
    </>
  );
}
