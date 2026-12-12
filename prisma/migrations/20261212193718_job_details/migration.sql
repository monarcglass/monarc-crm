-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "contractValueCents" INTEGER NOT NULL,
ADD COLUMN     "depositCents" INTEGER NOT NULL,
ADD COLUMN     "depositReceivedOn" DATE NOT NULL,
ADD COLUMN     "projectManagerId" TEXT NOT NULL,
ADD COLUMN     "quoteId" TEXT NOT NULL,
ADD COLUMN     "stageId" TEXT NOT NULL,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Job_quoteId_key" ON "Job"("quoteId");

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_projectManagerId_fkey" FOREIGN KEY ("projectManagerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "ListOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Job stages (docs/build-guide.md). The director can relabel these later.
INSERT INTO "ListOption" ("id", "list", "key", "label", "sortOrder") VALUES
  ('opt_jobstage_deposit', 'job_stage', 'DEPOSIT_RECEIVED', 'Deposit received', 1),
  ('opt_jobstage_shop', 'job_stage', 'SHOP_DRAWINGS', 'Shop drawings', 2),
  ('opt_jobstage_signoff', 'job_stage', 'CLIENT_SIGN_OFF', 'Client sign-off', 3),
  ('opt_jobstage_production', 'job_stage', 'IN_PRODUCTION', 'In production', 4),
  ('opt_jobstage_dispatch', 'job_stage', 'READY_FOR_DISPATCH', 'Ready for dispatch', 5),
  ('opt_jobstage_installing', 'job_stage', 'INSTALLING', 'Installing', 6),
  ('opt_jobstage_pc', 'job_stage', 'PRACTICAL_COMPLETION', 'Practical completion', 7),
  ('opt_jobstage_defects', 'job_stage', 'DEFECTS_PERIOD', 'Defects period', 8),
  ('opt_jobstage_closed', 'job_stage', 'CLOSED', 'Closed', 9);
