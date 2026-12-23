-- Phase 4: reports-infra (hand-written; only this workstream's changes)

-- CreateTable
CREATE TABLE "ReportRun" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "requestedById" TEXT NOT NULL,
    "emailWhenReady" BOOLEAN NOT NULL DEFAULT true,
    "storageKey" TEXT,
    "fileName" TEXT,
    "sizeBytes" INTEGER,
    "error" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReportRun_requestedById_createdAt_idx" ON "ReportRun"("requestedById", "createdAt");

-- CreateIndex
CREATE INDEX "ReportRun_status_expiresAt_idx" ON "ReportRun"("status", "expiresAt");

-- Report range scans
CREATE INDEX "Case_submittedAt_idx" ON "Case"("submittedAt");
CREATE INDEX "Case_slaStoppedAt_idx" ON "Case"("slaStoppedAt");
CREATE INDEX "Payment_confirmedAt_idx" ON "Payment"("confirmedAt");
