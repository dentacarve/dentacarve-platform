-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "intakeNote" TEXT;

-- AlterTable
ALTER TABLE "Comment" ADD COLUMN     "aiVerdict" JSONB,
ADD COLUMN     "hiddenAt" TIMESTAMP(3),
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'TEXT',
ADD COLUMN     "moderation" TEXT NOT NULL DEFAULT 'OK',
ADD COLUMN     "moderationReasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "originalBody" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" TEXT;

-- AlterTable
ALTER TABLE "DesignerProfile" ADD COLUMN     "chatStrikes" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "Comment_moderation_createdAt_idx" ON "Comment"("moderation", "createdAt");
