import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { getSiteFor, nextOpeningCode } from "@/modules/measures/service";
import { AppHeader } from "@/components/AppHeader";

export default async function SitePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const user = await requirePermission("measures.manage", "leads.all");
  const site = await getSiteFor(user, (await params).id);
  if (!site) notFound();
  const { saved } = await searchParams;
  const codes = site.openings.map((o) => o.code);
  const nextW = nextOpeningCode(codes, "W");
  const nextD = nextOpeningCode(codes, "D");
  return (
    <>
      <AppHeader user={user} />
      <main>
        <p><Link href={`/leads/${site.leadId}`}>← {site.lead.contact.firstName} {site.lead.contact.lastName}</Link></p>
        <h1>{site.address}</h1>
        <div className="card">
          <dl className="details">
            <dt>Job type</dt><dd>{site.jobType.label}</dd>
            {site.bal && (<><dt>BAL rating</dt><dd>{site.bal.label}</dd></>)}
            {site.wind && (<><dt>Wind region</dt><dd>{site.wind.label}</dd></>)}
            {site.accessNotes && (<><dt>Access</dt><dd>{site.accessNotes}</dd></>)}
          </dl>
        </div>

        {saved && <p className="ok" role="status">{saved} saved.</p>}
        <div className="toolbar" style={{ marginTop: "1.5rem" }}>
          <h2 style={{ margin: 0 }}>Openings ({site.openings.length})</h2>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <Link className="button" href={`/sites/${site.id}/openings/new?code=${nextW}`}>Add window {nextW}</Link>
            <Link className="button" href={`/sites/${site.id}/openings/new?code=${nextD}`}>Add door {nextD}</Link>
          </div>
        </div>
        {site.openings.length === 0 ? (
          <div className="card"><p className="muted">No openings measured yet.</p></div>
        ) : (
          <ul className="openings">
            {site.openings.map((o) => (
              <li key={o.id} className="card" aria-label={`Opening ${o.code}`}>
                <strong>{o.code}</strong> · {o.location}
                <div className="size">{o.widthMm.toLocaleString("en-AU")} × {o.heightMm.toLocaleString("en-AU")} mm</div>
                <div className="small muted">
                  {[
                    o.revealMm != null && `Reveal ${o.revealMm} mm`,
                    o.sill && `Sill: ${o.sill}`,
                    o.wallType?.label,
                    o.access && `Access: ${o.access}`,
                  ].filter(Boolean).join(" · ")}
                </div>
                {o.photos.length > 0 && (
                  <div className="photos">
                    {o.photos.map((p, i) => (
                      <a key={p.id} href={`/files/${p.id}`} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/files/${p.id}`} alt={`${o.code} photo ${i + 1}`} loading="lazy" />
                      </a>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
