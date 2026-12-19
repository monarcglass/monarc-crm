import { db } from "@/lib/db";
import { currentUser } from "@/modules/auth/session";
import { canWorkOn } from "@/modules/leads/service";
import { canSeeQuote } from "@/modules/quotes/access";
import { canSeeJob } from "@/modules/jobs/service";
import { fileStorage } from "@/modules/files/storage";

// Serves a stored file to people allowed to see the record it belongs to.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return new Response("Not logged in", { status: 401 });
  const doc = await db.document.findUnique({
    where: { id: (await params).id },
    include: { opening: { include: { site: { include: { lead: true } } } }, quote: { include: { job: true } }, variation: { include: { job: true } } },
  });
  const allowed =
    (doc?.opening && canWorkOn(user, doc.opening.site.lead)) ||
    (doc?.quote && (canSeeQuote(user, doc.quote) || (doc.quote.job && canSeeJob(user, doc.quote.job)))) ||
    (doc?.variation && canSeeJob(user, doc.variation.job));
  if (!doc || !allowed) return new Response("Not found", { status: 404 });
  // Stored files never change, so a browser that already has this one need not fetch it again.
  const etag = `"${doc.id}"`;
  const cacheControl = "private, max-age=3600";
  if (req.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": cacheControl } });
  }
  const bytes = await fileStorage().get(doc.storageKey);
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": doc.contentType,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename="${doc.fileName.replace(/[^\w.\- ]/g, "_")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": cacheControl,
      ETag: etag,
    },
  });
}
