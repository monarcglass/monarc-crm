-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "companyId" TEXT,
    "sourceId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "estimatedValueCents" INTEGER,
    "nextActionDate" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Lead_stageId_idx" ON "Lead"("stageId");

-- CreateIndex
CREATE INDEX "Lead_ownerId_idx" ON "Lead"("ownerId");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "ListOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "ListOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Starting dropdown values (docs/build-guide.md). The director can relabel these later.
INSERT INTO "ListOption" ("id", "list", "key", "label", "sortOrder") VALUES
  ('opt_source_website', 'lead_source', 'WEBSITE', 'Website', 1),
  ('opt_source_referral', 'lead_source', 'REFERRAL', 'Referral', 2),
  ('opt_source_architect', 'lead_source', 'ARCHITECT', 'Architect', 3),
  ('opt_source_builder', 'lead_source', 'BUILDER', 'Builder', 4),
  ('opt_source_showroom', 'lead_source', 'SHOWROOM', 'Showroom', 5),
  ('opt_source_tender', 'lead_source', 'TENDER_PORTAL', 'Tender portal', 6),
  ('opt_stage_new', 'lead_stage', 'NEW_ENQUIRY', 'New enquiry', 1),
  ('opt_stage_measure', 'lead_stage', 'SITE_MEASURE_BOOKED', 'Site measure booked', 2),
  ('opt_stage_quoting', 'lead_stage', 'QUOTING', 'Quoting', 3),
  ('opt_stage_quote_sent', 'lead_stage', 'QUOTE_SENT', 'Quote sent', 4),
  ('opt_stage_follow_up', 'lead_stage', 'FOLLOW_UP', 'Follow-up', 5),
  ('opt_stage_won', 'lead_stage', 'WON', 'Won', 6),
  ('opt_stage_lost', 'lead_stage', 'LOST', 'Lost', 7);
