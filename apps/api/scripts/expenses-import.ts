/**
 * One-off / repeatable: bootstrap the Expenses module (permission, role
 * grants, default payers/categories) and import a CSV (default: the interim
 * founders log docs/finance/expenses.csv). Idempotent — re-running imports
 * nothing new. Usage: pnpm exec tsx --conditions=@dd/source scripts/expenses-import.ts [file.csv]
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { AuditService } from '../src/modules/audit/audit.service';
import { ExpensesService } from '../src/modules/expenses/expenses.service';
import type { Storage } from '../src/infra/storage/storage';

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const file = process.argv[2] ?? join(__dirname, '../../../docs/finance/expenses.csv');
    const svc = new ExpensesService(prisma, {} as Storage, new AuditService(prisma));
    await svc.ensureBootstrap();
    const res = await svc.importCsv(null, readFileSync(file, 'utf8'));
    console.info(JSON.stringify(res, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

void main();
