import { headers } from "next/headers";
import { requirePermission } from "@/modules/auth/session";
import { possibleOwners } from "@/modules/leads/service";
import { websiteLeadOwner } from "@/modules/website/service";
import { ROLE_LABELS } from "@/modules/auth/permissions";
import { AppHeader } from "@/components/AppHeader";
import { SettingsNav } from "../SettingsNav";
import { OwnerForm } from "./OwnerForm";

export default async function WebsiteSettingsPage() {
  const user = await requirePermission("settings.manage");
  const [owners, owner, h] = await Promise.all([possibleOwners(), websiteLeadOwner(), headers()]);
  const origin = process.env.APP_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const formUrl = `${origin}/enquire`;
  const embed = `<iframe src="${formUrl}" title="Enquire with MONARC" style="width:100%;min-height:900px;border:0"></iframe>`;
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Settings: website enquiries</h1>
        <SettingsNav current="website" />
        <div className="card">
          <p>
            Every enquiry sent from the website form becomes a lead with source Website in
            New enquiry, straight away.
          </p>
          <OwnerForm
            owners={owners.map((o) => ({ id: o.id, label: `${o.name} (${ROLE_LABELS[o.role]})` }))}
            ownerId={owner.id}
          />
        </div>
        <h2>Put the form on the website</h2>
        <div className="card">
          <p>Link to the form:</p>
          <p><a href={formUrl} target="_blank" rel="noreferrer" data-testid="form-url">{formUrl}</a></p>
          <p>Or paste this into the website&apos;s contact page to show the form there:</p>
          <textarea readOnly value={embed} aria-label="Embed code" style={{ fontFamily: "monospace" }} />
        </div>
      </main>
    </>
  );
}
