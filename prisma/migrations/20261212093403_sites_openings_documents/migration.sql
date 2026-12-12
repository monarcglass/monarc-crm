-- CreateTable
CREATE TABLE "Site" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "jobTypeId" TEXT NOT NULL,
    "accessNotes" TEXT,
    "balId" TEXT,
    "windId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Site_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Opening" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "widthMm" INTEGER NOT NULL,
    "heightMm" INTEGER NOT NULL,
    "revealMm" INTEGER,
    "sill" TEXT,
    "wallTypeId" TEXT,
    "access" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Opening_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "openingId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Site_leadId_idx" ON "Site"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "Opening_siteId_code_key" ON "Opening"("siteId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Document_storageKey_key" ON "Document"("storageKey");

-- CreateIndex
CREATE INDEX "Document_openingId_idx" ON "Document"("openingId");

-- AddForeignKey
ALTER TABLE "Site" ADD CONSTRAINT "Site_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Site" ADD CONSTRAINT "Site_jobTypeId_fkey" FOREIGN KEY ("jobTypeId") REFERENCES "ListOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Site" ADD CONSTRAINT "Site_balId_fkey" FOREIGN KEY ("balId") REFERENCES "ListOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Site" ADD CONSTRAINT "Site_windId_fkey" FOREIGN KEY ("windId") REFERENCES "ListOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opening" ADD CONSTRAINT "Opening_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opening" ADD CONSTRAINT "Opening_wallTypeId_fkey" FOREIGN KEY ("wallTypeId") REFERENCES "ListOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_openingId_fkey" FOREIGN KEY ("openingId") REFERENCES "Opening"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Starting dropdown values. Wall types are placeholders until MONARC supplies its list.
INSERT INTO "ListOption" ("id", "list", "key", "label", "sortOrder") VALUES
  ('opt_jobtype_residential', 'job_type', 'RESIDENTIAL', 'Residential', 1),
  ('opt_jobtype_commercial', 'job_type', 'COMMERCIAL', 'Commercial', 2),
  ('opt_bal_low', 'bal_rating', 'BAL_LOW', 'BAL-LOW', 1),
  ('opt_bal_12_5', 'bal_rating', 'BAL_12_5', 'BAL-12.5', 2),
  ('opt_bal_19', 'bal_rating', 'BAL_19', 'BAL-19', 3),
  ('opt_bal_29', 'bal_rating', 'BAL_29', 'BAL-29', 4),
  ('opt_bal_40', 'bal_rating', 'BAL_40', 'BAL-40', 5),
  ('opt_bal_fz', 'bal_rating', 'BAL_FZ', 'BAL-FZ', 6),
  ('opt_wind_n1', 'wind_region', 'N1', 'N1', 1),
  ('opt_wind_n2', 'wind_region', 'N2', 'N2', 2),
  ('opt_wind_n3', 'wind_region', 'N3', 'N3', 3),
  ('opt_wind_n4', 'wind_region', 'N4', 'N4', 4),
  ('opt_wind_n5', 'wind_region', 'N5', 'N5', 5),
  ('opt_wind_n6', 'wind_region', 'N6', 'N6', 6),
  ('opt_wind_c1', 'wind_region', 'C1', 'C1', 7),
  ('opt_wind_c2', 'wind_region', 'C2', 'C2', 8),
  ('opt_wind_c3', 'wind_region', 'C3', 'C3', 9),
  ('opt_wind_c4', 'wind_region', 'C4', 'C4', 10),
  ('opt_wall_brick_veneer', 'wall_type', 'BRICK_VENEER', 'Brick veneer', 1),
  ('opt_wall_double_brick', 'wall_type', 'DOUBLE_BRICK', 'Double brick', 2),
  ('opt_wall_timber_frame', 'wall_type', 'TIMBER_FRAME', 'Timber frame', 3),
  ('opt_wall_steel_frame', 'wall_type', 'STEEL_FRAME', 'Steel frame', 4);
