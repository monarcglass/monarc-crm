-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "variationId" TEXT;

-- CreateTable
CREATE TABLE "Variation" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "valueCents" INTEGER NOT NULL,
    "statusId" TEXT NOT NULL,
    "approvedOn" DATE,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Variation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Variation_jobId_number_key" ON "Variation"("jobId", "number");

-- CreateIndex
CREATE INDEX "Document_variationId_idx" ON "Document"("variationId");

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_variationId_fkey" FOREIGN KEY ("variationId") REFERENCES "Variation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Variation" ADD CONSTRAINT "Variation_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Variation" ADD CONSTRAINT "Variation_statusId_fkey" FOREIGN KEY ("statusId") REFERENCES "ListOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Variation" ADD CONSTRAINT "Variation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Variation statuses (docs/build-guide.md). The director can relabel these later.
INSERT INTO "ListOption" ("id", "list", "key", "label", "sortOrder") VALUES
  ('opt_var_draft', 'variation_status', 'DRAFT', 'Draft', 1),
  ('opt_var_sent', 'variation_status', 'SENT', 'Sent', 2),
  ('opt_var_approved', 'variation_status', 'APPROVED', 'Approved', 3),
  ('opt_var_declined', 'variation_status', 'DECLINED', 'Declined', 4);
