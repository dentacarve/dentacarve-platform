-- Hand-written: Prisma cannot express partial unique indexes in schema.prisma.
-- Keep these in SQL migrations; never `prisma db push` (it would drop them).

-- BR-32 / FR-004: a VERIFIED phone or email belongs to exactly one account.
-- Unverified rows never block anyone (BR-33).
CREATE UNIQUE INDEX "UserIdentifier_verified_type_value_key"
  ON "UserIdentifier" ("type", "value")
  WHERE "verifiedAt" IS NOT NULL;

-- An account has at most one verified phone and one verified email (phone <-> email 1:1).
CREATE UNIQUE INDEX "UserIdentifier_verified_user_type_key"
  ON "UserIdentifier" ("userId", "type")
  WHERE "verifiedAt" IS NOT NULL;

-- Only one primary identifier per account.
CREATE UNIQUE INDEX "UserIdentifier_primary_user_key"
  ON "UserIdentifier" ("userId")
  WHERE "isPrimary" = true;

-- Phones are E.164, emails lower-case (FR-003) — enforced in the DB as a backstop.
ALTER TABLE "UserIdentifier" ADD CONSTRAINT "UserIdentifier_value_normalised_chk" CHECK (
  ("type" = 'PHONE' AND "value" ~ '^\+[1-9][0-9]{6,14}$')
  OR ("type" = 'EMAIL' AND "value" = lower("value") AND "value" = btrim("value") AND position('@' in "value") > 1)
);

-- Job queue: at most one live (QUEUED/RUNNING) job per dedupe key.
CREATE UNIQUE INDEX "Job_live_dedupeKey_key"
  ON "Job" ("dedupeKey")
  WHERE "dedupeKey" IS NOT NULL AND "status" IN ('QUEUED', 'RUNNING');

-- Money is never negative where it cannot be.
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_amount_nonneg_chk" CHECK ("amountMinor" >= 0);
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_amount_nonneg_chk" CHECK ("amountMinor" >= 0);
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_amount_pos_chk" CHECK ("amountMinor" > 0);
ALTER TABLE "PricingRule" ADD CONSTRAINT "PricingRule_unit_nonneg_chk" CHECK ("unitAmountMinor" IS NULL OR "unitAmountMinor" >= 0);
