"use client";

import { useActionState, useState } from "react";
import { addOpeningAction } from "@/modules/measures/actions";

type Option = { id: string; label: string };

export function OpeningForm({ siteId, code, wallTypes }: { siteId: string; code: string; wallTypes: Option[] }) {
  const [state, action, pending] = useActionState(addOpeningAction.bind(null, siteId), {});
  const [photoCount, setPhotoCount] = useState(0);
  return (
    <form action={action}>
      <div className="grid">
        <div>
          <label htmlFor="code" className="required">Code</label>
          <input id="code" name="code" defaultValue={code} required autoCapitalize="characters" pattern="[A-Za-z]{1,3}[0-9]{1,4}" />
        </div>
        <div>
          <label htmlFor="location" className="required">Location</label>
          <input id="location" name="location" required placeholder="e.g. Kitchen" />
        </div>
        <div>
          <label htmlFor="widthMm" className="required">Width (mm)</label>
          <input id="widthMm" name="widthMm" inputMode="numeric" pattern="[0-9 ,]*" required />
        </div>
        <div>
          <label htmlFor="heightMm" className="required">Height (mm)</label>
          <input id="heightMm" name="heightMm" inputMode="numeric" pattern="[0-9 ,]*" required />
        </div>
        <div>
          <label htmlFor="revealMm">Reveal (mm)</label>
          <input id="revealMm" name="revealMm" inputMode="numeric" pattern="[0-9 ,]*" />
        </div>
        <div>
          <label htmlFor="wallTypeId">Wall type</label>
          <select id="wallTypeId" name="wallTypeId" defaultValue="">
            <option value="">Not recorded</option>
            {wallTypes.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
      </div>
      <label htmlFor="sill">Sill</label>
      <input id="sill" name="sill" placeholder="e.g. Tiled, 20 mm step down" />
      <label htmlFor="access">Access</label>
      <input id="access" name="access" placeholder="e.g. Second storey, needs scaffold" />
      <label htmlFor="photos">Photos</label>
      <input
        id="photos"
        name="photos"
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => setPhotoCount(e.target.files?.length ?? 0)}
      />
      <p className="muted">{photoCount ? `${photoCount} photo${photoCount === 1 ? "" : "s"} chosen` : "Take or choose up to 8 photos."}</p>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save opening"}</button>
    </form>
  );
}
