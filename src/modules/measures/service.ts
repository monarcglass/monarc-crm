import type { Opening, Site, User } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/modules/auth/permissions";
import { canWorkOn } from "@/modules/leads/service";

import { readPhotos, saveDocument } from "@/modules/files/service";

export class MeasureError extends Error {}

type Actor = Pick<User, "id" | "role">;

export const MEASURE_LISTS = {
  jobType: "job_type",
  bal: "bal_rating",
  wind: "wind_region",
  wallType: "wall_type",
} as const;

function assertCanMeasure(actor: Actor) {
  if (!can(actor.role, "measures.manage") && !can(actor.role, "leads.all")) {
    throw new MeasureError("Your role cannot record site measures.");
  }
}

async function optionIn(list: string, id: string | null | undefined, required: string | null) {
  if (!id) {
    if (required) throw new MeasureError(required);
    return null;
  }
  const option = await db.listOption.findFirst({ where: { id, list, active: true } });
  if (!option) throw new MeasureError("Choose an option from the list.");
  return option.id;
}

const text = (v: string | null | undefined) => (v ?? "").trim() || null;

export async function addSite(
  actor: Actor,
  leadId: string,
  input: { address: string; jobTypeId: string; accessNotes?: string; balId?: string; windId?: string },
): Promise<Site> {
  assertCanMeasure(actor);
  const lead = await db.lead.findUnique({ where: { id: leadId } });
  if (!lead || !canWorkOn(actor, lead)) throw new MeasureError("That lead is not yours.");
  const address = text(input.address);
  if (!address) throw new MeasureError("Enter the site address.");
  return db.site.create({
    data: {
      leadId: lead.id,
      address,
      jobTypeId: (await optionIn(MEASURE_LISTS.jobType, input.jobTypeId, "Choose the job type."))!,
      accessNotes: text(input.accessNotes),
      balId: await optionIn(MEASURE_LISTS.bal, input.balId, null),
      windId: await optionIn(MEASURE_LISTS.wind, input.windId, null),
    },
  });
}

/** A site with its openings and photos, if the actor may work on its lead. */
export async function getSiteFor(actor: Actor, siteId: string) {
  const site = await db.site.findUnique({
    where: { id: siteId },
    include: {
      lead: { include: { contact: true } },
      jobType: true,
      bal: true,
      wind: true,
      openings: {
        orderBy: { code: "asc" },
        include: { wallType: true, photos: { orderBy: { createdAt: "asc" } } },
      },
    },
  });
  return site && canWorkOn(actor, site.lead) ? site : null;
}

export type NewOpening = {
  code: string;
  location: string;
  widthMm: string;
  heightMm: string;
  revealMm?: string;
  sill?: string;
  wallTypeId?: string;
  access?: string;
  photos?: File[];
};

function millimetres(value: string | undefined, label: string, required: boolean): number | null {
  const s = (value ?? "").replace(/[\s,]/g, "").replace(/mm$/i, "");
  if (!s) {
    if (required) throw new MeasureError(`Enter the ${label} in mm.`);
    return null;
  }
  if (!/^\d+$/.test(s)) throw new MeasureError(`Enter the ${label} as whole millimetres.`);
  const n = Number(s);
  if (n < 1 || n > 20000) throw new MeasureError(`The ${label} should be between 1 and 20,000 mm.`);
  return n;
}

/** Saves an opening and its photos against the site. */
export async function addOpening(actor: Actor, siteId: string, input: NewOpening): Promise<Opening> {
  assertCanMeasure(actor);
  const site = await db.site.findUnique({ where: { id: siteId }, include: { lead: true } });
  if (!site || !canWorkOn(actor, site.lead)) throw new MeasureError("That site is not yours.");

  const code = (input.code ?? "").trim().toUpperCase().replace(/\s/g, "");
  if (!/^[A-Z]{1,3}\d{1,4}$/.test(code)) throw new MeasureError("Enter a code like W01 or D01.");
  const location = text(input.location);
  if (!location) throw new MeasureError("Enter where the opening is, e.g. Kitchen.");
  const widthMm = millimetres(input.widthMm, "width", true)!;
  const heightMm = millimetres(input.heightMm, "height", true)!;
  const revealMm = millimetres(input.revealMm, "reveal", false);
  const wallTypeId = await optionIn(MEASURE_LISTS.wallType, input.wallTypeId, null);
  if (await db.opening.findUnique({ where: { siteId_code: { siteId, code } } })) {
    throw new MeasureError(`${code} is already on this site.`);
  }
  const photos = await readPhotos(input.photos ?? []); // checked before anything is saved

  const opening = await db.opening.create({
    data: { siteId, code, location, widthMm, heightMm, revealMm, sill: text(input.sill), wallTypeId, access: text(input.access) },
  });
  for (const p of photos) {
    await saveDocument({
      bytes: p.bytes,
      fileName: p.file.name,
      contentType: p.type,
      ext: p.ext,
      uploadedById: actor.id,
      openingId: opening.id,
    });
  }
  return opening;
}

/** Suggests the next code: after W01 and W02 comes W03. */
export function nextOpeningCode(codes: string[], prefix = "W"): string {
  const numbers = codes
    .filter((c) => c.startsWith(prefix) && /^\d+$/.test(c.slice(prefix.length)))
    .map((c) => Number(c.slice(prefix.length)));
  const next = (numbers.length ? Math.max(...numbers) : 0) + 1;
  return `${prefix}${String(next).padStart(2, "0")}`;
}

