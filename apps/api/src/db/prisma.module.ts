import { Global, Module, type OnApplicationShutdown } from '@nestjs/common';
import { type PrismaClient } from '@prisma/client';
import { db, disconnectPrisma } from './prisma';

export const PRISMA = Symbol('PRISMA');
export type Db = PrismaClient;

@Global()
@Module({
  providers: [{ provide: PRISMA, useValue: db }],
  exports: [PRISMA],
})
export class PrismaModule implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await disconnectPrisma();
  }
}
