-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "quoteId" TEXT;

-- CreateTable
CREATE TABLE "Quote" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "revision" TEXT NOT NULL DEFAULT 'A',
    "companyId" TEXT NOT NULL,
    "leadId" TEXT,
    "valueCents" INTEGER NOT NULL,
    "statusId" TEXT NOT NULL,
    "sentDate" DATE NOT NULL,
    "validUntil" DATE,
    "v6Reference" TEXT,
    "notes" TEXT,
    "ownerId" TEXT NOT NULL,
    "importSource" TEXT NOT NULL DEFAULT 'MANUAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Quote_companyId_idx" ON "Quote"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "Quote_number_revision_key" ON "Quote"("number", "revision");

-- CreateIndex
CREATE INDEX "Document_quoteId_idx" ON "Document"("quoteId");

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_statusId_fkey" FOREIGN KEY ("statusId") REFERENCES "ListOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Starting dropdown values (docs/build-guide.md). The director can relabel these later.
INSERT INTO "ListOption" ("id", "list", "key", "label", "sortOrder") VALUES
  ('opt_quote_draft', 'quote_status', 'DRAFT', 'Draft', 1),
  ('opt_quote_sent', 'quote_status', 'SENT', 'Sent', 2),
  ('opt_quote_follow_up', 'quote_status', 'FOLLOW_UP', 'Follow-up', 3),
  ('opt_quote_accepted', 'quote_status', 'ACCEPTED', 'Accepted', 4),
  ('opt_quote_declined', 'quote_status', 'DECLINED', 'Declined', 5);
