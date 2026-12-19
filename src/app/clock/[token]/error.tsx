"use client";

import { Logo } from "@/components/Logo";

// Shown if the clock page cannot reach the office (no signal on site, or the CRM was just
// updated). An installed app has no reload button, so the page offers its own.
export default function ClockError() {
  return (
    <>
      <header className="bar"><Logo /></header>
      <main className="clock">
        <div className="card">
          <h1>That did not go through</h1>
          <p>Nothing was recorded. Check your phone has signal, then try again.</p>
          <button type="button" className="primary" onClick={() => window.location.reload()}>Try again</button>
        </div>
      </main>
    </>
  );
}
