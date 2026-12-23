-- AlterTable
ALTER TABLE "DesignerProfile" ADD COLUMN     "lastAssignedAt" TIMESTAMP(3),
ADD COLUMN     "maxActiveCases" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "rateCard" JSONB,
ADD COLUMN     "shiftEndMinute" INTEGER,
ADD COLUMN     "shiftStartMinute" INTEGER,
ADD COLUMN     "timeZone" TEXT NOT NULL DEFAULT 'Asia/Kolkata';

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "buyer" JSONB,
ADD COLUMN     "financialYear" TEXT,
ADD COLUMN     "paymentId" TEXT,
ADD COLUMN     "placeOfSupply" TEXT,
ADD COLUMN     "seller" JSONB;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "proofStorageKey" TEXT,
ADD COLUMN     "purpose" TEXT NOT NULL DEFAULT 'CASES',
ADD COLUMN     "rejectedReason" TEXT,
ADD COLUMN     "subscriptionId" TEXT;

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "includedTierCodes" TEXT[],
ADD COLUMN     "perCaseDiscountBps" INTEGER,
ADD COLUMN     "prices" JSONB,
ADD COLUMN     "providerPlanIds" JSONB,
ADD COLUMN     "rolloverMaxCenti" INTEGER;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "pendingPlanId" TEXT;

-- CreateTable
CREATE TABLE "DesignerEarning" (
    "id" TEXT NOT NULL,
    "designerUserId" TEXT NOT NULL,
    "caseId" TEXT,
    "designVersionId" TEXT,
    "type" TEXT NOT NULL,
    "creditsCenti" INTEGER NOT NULL DEFAULT 0,
    "amountMinor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "idempotencyKey" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DesignerEarning_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceSequence" (
    "sellerEntity" TEXT NOT NULL,
    "financialYear" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "InvoiceSequence_pkey" PRIMARY KEY ("sellerEntity","financialYear","kind")
);

-- CreateTable
CREATE TABLE "WebhookEvent" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OtaRelease" (
    "id" UUID NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'production',
    "runtimeVersion" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'UPDATE',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "rolloutPercent" INTEGER NOT NULL DEFAULT 100,
    "sequence" INTEGER NOT NULL,
    "metadata" JSONB,
    "extra" JSONB,
    "message" TEXT,
    "gitCommit" TEXT,
    "createdById" TEXT,
    "publishedById" TEXT,
    "publishedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OtaRelease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OtaReleaseAsset" (
    "id" TEXT NOT NULL,
    "releaseId" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "fileExtension" TEXT NOT NULL,
    "isLaunchAsset" BOOLEAN NOT NULL DEFAULT false,
    "sizeBytes" INTEGER,

    CONSTRAINT "OtaReleaseAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppVersionGate" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'production',
    "latestBuild" INTEGER NOT NULL DEFAULT 0,
    "latestVersionName" TEXT,
    "latestIsLive" BOOLEAN NOT NULL DEFAULT false,
    "liveConfirmedAt" TIMESTAMP(3),
    "minSupportedBuild" INTEGER NOT NULL DEFAULT 0,
    "storeUrl" TEXT,
    "message" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppVersionGate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DesignerEarning_idempotencyKey_key" ON "DesignerEarning"("idempotencyKey");

-- CreateIndex
CREATE INDEX "DesignerEarning_designerUserId_createdAt_idx" ON "DesignerEarning"("designerUserId", "createdAt");

-- CreateIndex
CREATE INDEX "DesignerEarning_caseId_idx" ON "DesignerEarning"("caseId");

-- CreateIndex
CREATE UNIQUE INDEX "WebhookEvent_provider_eventId_key" ON "WebhookEvent"("provider", "eventId");

-- CreateIndex
CREATE INDEX "OtaRelease_channel_runtimeVersion_platform_status_idx" ON "OtaRelease"("channel", "runtimeVersion", "platform", "status");

-- CreateIndex
CREATE UNIQUE INDEX "OtaRelease_channel_runtimeVersion_platform_sequence_key" ON "OtaRelease"("channel", "runtimeVersion", "platform", "sequence");

-- CreateIndex
CREATE INDEX "OtaReleaseAsset_releaseId_idx" ON "OtaReleaseAsset"("releaseId");

-- CreateIndex
CREATE UNIQUE INDEX "AppVersionGate_platform_channel_key" ON "AppVersionGate"("platform", "channel");

-- CreateIndex
CREATE INDEX "Invoice_organizationId_createdAt_idx" ON "Invoice"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "Invoice_paymentId_idx" ON "Invoice"("paymentId");

-- AddForeignKey
ALTER TABLE "OtaReleaseAsset" ADD CONSTRAINT "OtaReleaseAsset_releaseId_fkey" FOREIGN KEY ("releaseId") REFERENCES "OtaRelease"("id") ON DELETE CASCADE ON UPDATE CASCADE;
