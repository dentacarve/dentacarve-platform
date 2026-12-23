-- CreateEnum
CREATE TYPE "ExpenseOptionField" AS ENUM ('CATEGORY', 'PAID_BY', 'PAYMENT_MODE', 'VENDOR');

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "vendor" TEXT,
    "amountMinor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "paidBy" TEXT NOT NULL,
    "paymentMode" TEXT,
    "reimbursable" BOOLEAN NOT NULL DEFAULT true,
    "settledAt" TIMESTAMP(3),
    "settledNote" TEXT,
    "notes" TEXT,
    "receiptKey" TEXT,
    "receiptName" TEXT,
    "receiptType" TEXT,
    "receiptSize" INTEGER,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "importKey" TEXT,
    "createdById" TEXT,
    "updatedById" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseEditHistory" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT,
    "editType" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseEditHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseOption" (
    "id" TEXT NOT NULL,
    "field" "ExpenseOptionField" NOT NULL,
    "label" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isCompany" BOOLEAN NOT NULL DEFAULT false,
    "shareBps" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseOption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Expense_importKey_key" ON "Expense"("importKey");

-- CreateIndex
CREATE INDEX "Expense_date_idx" ON "Expense"("date");

-- CreateIndex
CREATE INDEX "Expense_category_idx" ON "Expense"("category");

-- CreateIndex
CREATE INDEX "Expense_paidBy_idx" ON "Expense"("paidBy");

-- CreateIndex
CREATE INDEX "Expense_reimbursable_settledAt_idx" ON "Expense"("reimbursable", "settledAt");

-- CreateIndex
CREATE INDEX "Expense_deletedAt_idx" ON "Expense"("deletedAt");

-- CreateIndex
CREATE INDEX "ExpenseEditHistory_expenseId_idx" ON "ExpenseEditHistory"("expenseId");

-- CreateIndex
CREATE INDEX "ExpenseEditHistory_createdAt_idx" ON "ExpenseEditHistory"("createdAt");

-- CreateIndex
CREATE INDEX "ExpenseOption_field_isActive_idx" ON "ExpenseOption"("field", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseOption_field_label_key" ON "ExpenseOption"("field", "label");

-- AddForeignKey
ALTER TABLE "ExpenseEditHistory" ADD CONSTRAINT "ExpenseEditHistory_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE CASCADE ON UPDATE CASCADE;
