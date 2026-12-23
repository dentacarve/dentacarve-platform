-- Event layer: first-party analytics (hand-written; only this workstream's changes).
-- AnalyticsSession / AnalyticsEvent follow the earlier app's tables (ids only, no PII snapshot);
-- MarketingAttribution keeps first/last touch per user, persisted at sign-up.

-- CreateTable
CREATE TABLE "AnalyticsSession" (
    "id" TEXT NOT NULL,
    "anonymousId" TEXT NOT NULL,
    "userId" TEXT,
    "orgId" TEXT,
    "platform" TEXT NOT NULL,
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "utmTerm" TEXT,
    "utmContent" TEXT,
    "gclid" TEXT,
    "fbclid" TEXT,
    "msclkid" TEXT,
    "liFatId" TEXT,
    "referrerHost" TEXT,
    "landingPath" TEXT,
    "uaBrowser" TEXT,
    "uaOs" TEXT,
    "uaDevice" TEXT,
    "appVersion" TEXT,
    "marketing" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalyticsSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalyticsEvent" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sessionId" TEXT,
    "anonymousId" TEXT,
    "userId" TEXT,
    "orgId" TEXT,
    "path" TEXT,
    "properties" JSONB NOT NULL DEFAULT '{}',
    "catalogueVersion" INTEGER NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalyticsEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingAttribution" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orgId" TEXT,
    "anonymousId" TEXT,
    "firstSource" TEXT,
    "firstMedium" TEXT,
    "firstCampaign" TEXT,
    "firstTerm" TEXT,
    "firstContent" TEXT,
    "firstReferrerHost" TEXT,
    "firstLandingPath" TEXT,
    "firstGclid" TEXT,
    "firstFbclid" TEXT,
    "firstAt" TIMESTAMP(3),
    "lastSource" TEXT,
    "lastMedium" TEXT,
    "lastCampaign" TEXT,
    "lastTerm" TEXT,
    "lastContent" TEXT,
    "lastReferrerHost" TEXT,
    "lastLandingPath" TEXT,
    "lastGclid" TEXT,
    "lastFbclid" TEXT,
    "lastAt" TIMESTAMP(3),
    "signupPlatform" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingAttribution_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AnalyticsSession_anonymousId_startedAt_idx" ON "AnalyticsSession"("anonymousId", "startedAt");

-- CreateIndex
CREATE INDEX "AnalyticsSession_userId_startedAt_idx" ON "AnalyticsSession"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "AnalyticsSession_startedAt_idx" ON "AnalyticsSession"("startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalyticsEvent_eventId_key" ON "AnalyticsEvent"("eventId");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_name_occurredAt_idx" ON "AnalyticsEvent"("name", "occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_occurredAt_idx" ON "AnalyticsEvent"("occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_category_occurredAt_idx" ON "AnalyticsEvent"("category", "occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_sessionId_idx" ON "AnalyticsEvent"("sessionId");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_userId_occurredAt_idx" ON "AnalyticsEvent"("userId", "occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_orgId_occurredAt_idx" ON "AnalyticsEvent"("orgId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingAttribution_userId_key" ON "MarketingAttribution"("userId");

-- CreateIndex
CREATE INDEX "MarketingAttribution_orgId_idx" ON "MarketingAttribution"("orgId");

-- CreateIndex
CREATE INDEX "MarketingAttribution_firstSource_firstMedium_idx" ON "MarketingAttribution"("firstSource", "firstMedium");

-- CreateIndex
CREATE INDEX "MarketingAttribution_createdAt_idx" ON "MarketingAttribution"("createdAt");

