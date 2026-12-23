-- AlterTable
ALTER TABLE "CaseType" ADD COLUMN     "translations" JSONB;

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "translations" JSONB;

-- AlterTable
ALTER TABLE "ReferenceListItem" ADD COLUMN     "translations" JSONB;

-- AlterTable
ALTER TABLE "RxFormVersion" ADD COLUMN     "translations" JSONB;

-- AlterTable
ALTER TABLE "TurnaroundTier" ADD COLUMN     "translations" JSONB;
