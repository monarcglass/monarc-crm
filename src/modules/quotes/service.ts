import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { visibleQuotes } from "./access";

/** Quotes under a company that the actor may see, newest first, with their PDF. */
export function quotesForCompany(actor: Pick<User, "id" | "role">, companyId: string) {
  return db.quote.findMany({
    where: { companyId, ...visibleQuotes(actor) },
    include: { status: true, documents: { orderBy: { createdAt: "desc" }, take: 1 } },
    orderBy: [{ sentDate: "desc" }, { number: "desc" }, { revision: "desc" }],
  });
}
