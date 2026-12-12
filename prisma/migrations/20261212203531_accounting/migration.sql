-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('NOT_SENT', 'UNPAID', 'PAID');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "accountingId" TEXT;

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'DEPOSIT',
    "amountCents" INTEGER NOT NULL,
    "issuedOn" DATE NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'NOT_SENT',
    "externalId" TEXT,
    "externalNumber" TEXT,
    "balanceCents" INTEGER,
    "dueDate" DATE,
    "paidOn" DATE,
    "lastError" TEXT,
    "sendingAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "checkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Invoice_jobId_idx" ON "Invoice"("jobId");

-- CreateIndex
CREATE INDEX "Invoice_status_idx" ON "Invoice"("status");

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

