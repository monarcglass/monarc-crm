import type { Metadata, Viewport } from "next";
import { clockPath, workerByToken } from "@/modules/time/workers";
import { openJobsForClock } from "@/modules/time/clock";
import { formatDay, formatTime } from "@/modules/time/sydney";
import { ClockForm } from "./ClockForm";
import { InstallHint } from "./InstallHint";
import { Logo } from "@/components/Logo";

// The manifest and icons let the worker install this page on their phone as "MONARC Time".
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  return {
    title: "MONARC Time",
    robots: { index: false, follow: false },
    manifest: `${clockPath(token)}/manifest.webmanifest`,
    icons: { icon: "/clock-icon-192.png", apple: "/clock-icon-apple.png" },
    appleWebApp: { capable: true, title: "MONARC Time", statusBarStyle: "black" },
  };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#191919" };
export const dynamic = "force-dynamic";

// Public page: no CRM login. The worker's private link plus their PIN identify them.
export default async function ClockPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const worker = await workerByToken(token);
  return (
    <>
      <header className="bar"><Logo /></header>
      <main className="clock">
        {!worker ? (
          <div className="card">
            <h1>This link no longer works</h1>
            <p>Ask the office for a new link.</p>
          </div>
        ) : (
          <ClockScreen token={token} worker={worker} />
        )}
      </main>
    </>
  );
}

async function ClockScreen({ token, worker }: {
  token: string;
  worker: NonNullable<Awaited<ReturnType<typeof workerByToken>>>;
}) {
  const open = worker.timeEntries[0];
  const jobs = open ? [] : await openJobsForClock();
  return (
    <>
      <h1>{worker.name}</h1>
      <div className="card">
        {open ? (
          <p className="status on" data-testid="clock-status">
            Clocked on to job <strong>{open.job.number}</strong> since {formatTime(open.clockOnAt)}, {formatDay(open.clockOnAt)}
          </p>
        ) : (
          <p className="status" data-testid="clock-status">Not clocked on</p>
        )}
        <ClockForm
          token={token}
          clockedOn={Boolean(open)}
          jobs={jobs.map((j) => ({ id: j.id, label: [j.number, j.builder, j.address].filter(Boolean).join(" · ") }))}
        />
      </div>
      <InstallHint />
    </>
  );
}
