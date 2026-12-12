import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { addOpening, addSite, getSiteFor, nextOpeningCode } from "@/modules/measures/service";
import { detectPhotoType } from "@/modules/files/service";
import { fileStorage } from "@/modules/files/storage";
import { createTestUser, resetDatabase } from "../helpers/db";
import { JPEG_STUB, NOT_A_PHOTO, PNG_1X1 } from "../helpers/photos";

const opt = (list: string, key: string) =>
  db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);

let director: User, sam: User, sue: User, installer: User;
let leadId: string;

beforeEach(async () => {
  await resetDatabase(db);
  const pw = "password-12345";
  ({ user: director } = await createTestUser(db, { email: "d@x.au", name: "Dana", role: "DIRECTOR", password: pw }));
  ({ user: sam } = await createTestUser(db, { email: "sam@x.au", name: "Sam", role: "SALES", password: pw }));
  ({ user: sue } = await createTestUser(db, { email: "sue@x.au", name: "Sue", role: "SALES", password: pw }));
  ({ user: installer } = await createTestUser(db, { email: "i@x.au", name: "Ivan", role: "INSTALLER", password: pw }));
  const contact = await db.contact.create({ data: { firstName: "Hana", lastName: "Home", phone: "0400" } });
  ({ id: leadId } = await db.lead.create({
    data: {
      contactId: contact.id,
      sourceId: await opt("lead_source", "WEBSITE"),
      stageId: await opt("lead_stage", "NEW_ENQUIRY"),
      ownerId: sam.id,
    },
  }));
});
afterAll(() => db.$disconnect());

const newSite = async (actor: User = sam) =>
  addSite(actor, leadId, { address: "12 Harbour St, Mosman NSW", jobTypeId: await opt("job_type", "RESIDENTIAL") });

const photo = (bytes: Buffer, name: string, type = "image/jpeg") => new File([new Uint8Array(bytes)], name, { type });

describe("sites", () => {
  it("need an address and a job type", async () => {
    await expect(addSite(sam, leadId, { address: "", jobTypeId: await opt("job_type", "RESIDENTIAL") })).rejects.toThrow(/address/);
    await expect(addSite(sam, leadId, { address: "12 Harbour St", jobTypeId: "" })).rejects.toThrow(/job type/);
    const site = await addSite(sam, leadId, {
      address: "12 Harbour St",
      jobTypeId: await opt("job_type", "COMMERCIAL"),
      balId: await opt("bal_rating", "BAL_29"),
      windId: await opt("wind_region", "N2"),
      accessNotes: "Steep driveway",
    });
    expect(site.leadId).toBe(leadId);
  });

  it("can only be added to leads the person works on", async () => {
    await expect(newSite(sue)).rejects.toThrow(/not yours/);
    await expect(newSite(installer)).rejects.toThrow(/cannot record/);
    await newSite(director);
  });
});

describe("openings", () => {
  it("W01 at 1200 × 2400 mm with 2 photos saves against the site", async () => {
    const site = await newSite();
    await addOpening(sam, site.id, {
      code: "w01",
      location: "Kitchen",
      widthMm: "1,200",
      heightMm: "2400",
      revealMm: "110",
      wallTypeId: await opt("wall_type", "BRICK_VENEER"),
      photos: [photo(JPEG_STUB, "IMG_0001.jpg"), photo(PNG_1X1, "IMG_0002.png", "image/png")],
    });
    const saved = await getSiteFor(sam, site.id);
    expect(saved!.openings).toHaveLength(1);
    const w01 = saved!.openings[0];
    expect(w01).toMatchObject({ code: "W01", location: "Kitchen", widthMm: 1200, heightMm: 2400, revealMm: 110 });
    expect(w01.wallType?.label).toBe("Brick veneer");
    expect(w01.photos.map((p) => p.contentType)).toEqual(["image/jpeg", "image/png"]);
    expect(Buffer.from(await fileStorage().get(w01.photos[1].storageKey))).toEqual(PNG_1X1);
    expect(w01.photos[0].uploadedById).toBe(sam.id);
  });

  it("check code, location and sizes", async () => {
    const site = await newSite();
    const base = { code: "W01", location: "Kitchen", widthMm: "1200", heightMm: "2400" };
    await expect(addOpening(sam, site.id, { ...base, code: "Window" })).rejects.toThrow(/like W01/);
    await expect(addOpening(sam, site.id, { ...base, location: " " })).rejects.toThrow(/where the opening is/);
    await expect(addOpening(sam, site.id, { ...base, widthMm: "" })).rejects.toThrow(/width in mm/);
    await expect(addOpening(sam, site.id, { ...base, heightMm: "2.4m" })).rejects.toThrow(/whole millimetres/);
    await expect(addOpening(sam, site.id, { ...base, widthMm: "0" })).rejects.toThrow(/between/);
    await addOpening(sam, site.id, base);
    await expect(addOpening(sam, site.id, base)).rejects.toThrow(/W01 is already on this site/);
  });

  it("refuse files that are not photos, and save nothing", async () => {
    const site = await newSite();
    await expect(
      addOpening(sam, site.id, {
        code: "W01", location: "Kitchen", widthMm: "1200", heightMm: "2400",
        photos: [photo(JPEG_STUB, "ok.jpg"), photo(NOT_A_PHOTO, "plan.jpg")],
      }),
    ).rejects.toThrow(/plan.jpg is not a photo/);
    expect(await db.opening.count()).toBe(0);
    expect(await db.document.count()).toBe(0);
  });

  it("are private to the lead's owner and the director", async () => {
    const site = await newSite();
    expect(await getSiteFor(sue, site.id)).toBeNull();
    expect(await getSiteFor(director, site.id)).not.toBeNull();
    await expect(addOpening(sue, site.id, { code: "W01", location: "K", widthMm: "1", heightMm: "1" })).rejects.toThrow(/not yours/);
  });
});

describe("helpers", () => {
  it("suggest the next opening code", () => {
    expect(nextOpeningCode([])).toBe("W01");
    expect(nextOpeningCode(["W01", "W02", "D01"])).toBe("W03");
    expect(nextOpeningCode(["W01", "D01"], "D")).toBe("D02");
    expect(nextOpeningCode(["W09"])).toBe("W10");
  });

  it("recognise photo types by their bytes", () => {
    expect(detectPhotoType(JPEG_STUB)?.type).toBe("image/jpeg");
    expect(detectPhotoType(PNG_1X1)?.type).toBe("image/png");
    expect(detectPhotoType(NOT_A_PHOTO)).toBeNull();
  });
});
