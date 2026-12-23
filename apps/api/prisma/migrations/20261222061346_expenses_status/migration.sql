-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('PENDING', 'PAID');

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "dueDate" DATE,
ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "status" "ExpenseStatus" NOT NULL DEFAULT 'PAID',
ALTER COLUMN "paidBy" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "Expense_status_idx" ON "Expense"("status");
