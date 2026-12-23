-- Phase 4: integrations-ai — scanner-cloud connections/imports/sync log, scan analysis, AI draft (prep package).
-- CreateTable
CREATE TABLE "ScannerConnection" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "connector" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "externalAccountId" TEXT NOT NULL,
    "displayName" TEXT,
    "credentials" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cursor" TEXT,
    "inboundTokenHash" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "lastSyncStatus" TEXT,
    "lastError" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "disconnectedAt" TIMESTAMP(3),

    CONSTRAINT "ScannerConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScannerImport" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "connector" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "patientRef" TEXT,
    "title" TEXT,
    "scannedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "caseId" TEXT,
    "files" JSONB NOT NULL DEFAULT '[]',
    "teeth" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "suggestedCaseTypeCode" TEXT,
    "error" TEXT,
    "pushedBackAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScannerImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationSyncLog" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT,
    "organizationId" TEXT,
    "connector" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "found" INTEGER NOT NULL DEFAULT 0,
    "imported" INTEGER NOT NULL DEFAULT 0,
    "deduped" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "durationMs" INTEGER,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "IntegrationSyncLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScanAnalysis" (
    "id" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "engine" TEXT,
    "score" INTEGER,
    "verdict" TEXT,
    "jaw" TEXT,
    "toothRegions" INTEGER,
    "summary" TEXT,
    "issues" JSONB,
    "report" JSONB,
    "suggestedCaseTypeCode" TEXT,
    "estimatedDesignerMinutes" INTEGER,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "ScanAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiDraft" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "output" JSONB,
    "externalRef" TEXT,
    "error" TEXT,
    "requestedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "AiDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ScannerConnection_inboundTokenHash_key" ON "ScannerConnection"("inboundTokenHash");

-- CreateIndex
CREATE INDEX "ScannerConnection_connector_status_idx" ON "ScannerConnection"("connector", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ScannerConnection_organizationId_connector_externalAccountI_key" ON "ScannerConnection"("organizationId", "connector", "externalAccountId");

-- CreateIndex
CREATE INDEX "ScannerImport_connectionId_status_idx" ON "ScannerImport"("connectionId", "status");

-- CreateIndex
CREATE INDEX "ScannerImport_caseId_idx" ON "ScannerImport"("caseId");

-- CreateIndex
CREATE UNIQUE INDEX "ScannerImport_organizationId_connector_externalId_key" ON "ScannerImport"("organizationId", "connector", "externalId");

-- CreateIndex
CREATE INDEX "IntegrationSyncLog_connector_startedAt_idx" ON "IntegrationSyncLog"("connector", "startedAt");

-- CreateIndex
CREATE INDEX "IntegrationSyncLog_connectionId_startedAt_idx" ON "IntegrationSyncLog"("connectionId", "startedAt");

-- CreateIndex
CREATE INDEX "IntegrationSyncLog_startedAt_idx" ON "IntegrationSyncLog"("startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ScanAnalysis_fileId_key" ON "ScanAnalysis"("fileId");

-- CreateIndex
CREATE INDEX "ScanAnalysis_caseId_idx" ON "ScanAnalysis"("caseId");

-- CreateIndex
CREATE UNIQUE INDEX "AiDraft_caseId_key" ON "AiDraft"("caseId");

-- AddForeignKey
ALTER TABLE "ScannerConnection" ADD CONSTRAINT "ScannerConnection_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScannerImport" ADD CONSTRAINT "ScannerImport_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "ScannerConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationSyncLog" ADD CONSTRAINT "IntegrationSyncLog_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "ScannerConnection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScanAnalysis" ADD CONSTRAINT "ScanAnalysis_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "CaseFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

