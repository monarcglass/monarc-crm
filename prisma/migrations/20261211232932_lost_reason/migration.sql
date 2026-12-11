-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "lostReasonId" TEXT;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_lostReasonId_fkey" FOREIGN KEY ("lostReasonId") REFERENCES "ListOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Starting dropdown values (docs/build-guide.md). The director can relabel these later.
INSERT INTO "ListOption" ("id", "list", "key", "label", "sortOrder") VALUES
  ('opt_lost_price', 'lost_reason', 'PRICE', 'Price', 1),
  ('opt_lost_lead_time', 'lost_reason', 'LEAD_TIME', 'Lead time', 2),
  ('opt_lost_product', 'lost_reason', 'PRODUCT', 'Product', 3),
  ('opt_lost_competitor', 'lost_reason', 'COMPETITOR', 'Went with competitor', 4);
