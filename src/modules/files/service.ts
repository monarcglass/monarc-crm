import { randomUUID } from "node:crypto";
import type { Document } from "@prisma/client";
import { db } from "@/lib/db";
import { fileStorage } from "./storage";

export class FileError extends Error {}

export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
export const MAX_PHOTOS_PER_UPLOAD = 8;

// Photo types phones produce, checked by the file's first bytes, not its name.
const PHOTO_TYPES: { type: string; ext: string; matches: (b: Uint8Array) => boolean }[] = [
  { type: "image/jpeg", ext: "jpg", matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/png", ext: "png", matches: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  {
    type: "image/webp",
    ext: "webp",
    matches: (b) => ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP",
  },
  {
    type: "image/heic",
    ext: "heic",
    matches: (b) => ascii(b, 4, 8) === "ftyp" && /^(heic|heix|mif1|msf1|hevc)$/.test(ascii(b, 8, 12)),
  },
];

function ascii(b: Uint8Array, from: number, to: number) {
  return String.fromCharCode(...b.slice(from, to));
}

export function detectPhotoType(bytes: Uint8Array) {
  return PHOTO_TYPES.find((t) => t.matches(bytes)) ?? null;
}

/** Checks a batch of uploaded photos before anything is saved. */
export async function readPhotos(files: File[]): Promise<{ file: File; bytes: Uint8Array; type: string; ext: string }[]> {
  const real = files.filter((f) => f.size > 0);
  if (real.length > MAX_PHOTOS_PER_UPLOAD) throw new FileError(`Add at most ${MAX_PHOTOS_PER_UPLOAD} photos at a time.`);
  const out = [];
  for (const file of real) {
    if (file.size > MAX_PHOTO_BYTES) throw new FileError(`${file.name} is too large (15 MB at most).`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = detectPhotoType(bytes);
    if (!kind) throw new FileError(`${file.name} is not a photo (JPEG, PNG, WebP or HEIC).`);
    out.push({ file, bytes, type: kind.type, ext: kind.ext });
  }
  return out;
}

export const MAX_PDF_BYTES = 25 * 1024 * 1024;

/** Checks an uploaded PDF (by its first bytes). Returns null when no file was chosen. */
export async function readPdf(file: File | null | undefined) {
  if (!file || file.size === 0) return null;
  if (file.size > MAX_PDF_BYTES) throw new FileError(`${file.name} is too large (25 MB at most).`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (ascii(bytes, 0, 5) !== "%PDF-") throw new FileError(`${file.name} is not a PDF.`);
  return { file, bytes, type: "application/pdf", ext: "pdf" };
}

/** A signed approval: a PDF, or a photo of the signed page. Null when no file was chosen. */
export async function readPdfOrPhoto(file: File | null | undefined) {
  if (!file || file.size === 0) return null;
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (ascii(bytes, 0, 5) === "%PDF-") return readPdf(file);
  const [photo] = await readPhotos([file]).catch(() => {
    throw new FileError(`${file.name} must be a PDF or a photo.`);
  });
  return photo;
}

/** Stores the bytes and records the document. Link fields say what it belongs to. */
export async function saveDocument(input: {
  bytes: Uint8Array;
  fileName: string;
  contentType: string;
  ext: string;
  uploadedById: string;
  openingId?: string;
  quoteId?: string;
  variationId?: string;
}): Promise<Document> {
  const storageKey = `${randomUUID()}.${input.ext}`;
  await fileStorage().put(storageKey, input.bytes);
  return db.document.create({
    data: {
      storageKey,
      fileName: input.fileName.slice(0, 200) || `photo.${input.ext}`,
      contentType: input.contentType,
      sizeBytes: input.bytes.length,
      uploadedById: input.uploadedById,
      openingId: input.openingId,
      quoteId: input.quoteId,
      variationId: input.variationId,
    },
  });
}
