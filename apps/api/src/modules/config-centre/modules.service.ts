/**
 * Module registry state (FR-159): switching a module off blocks every route
 * whose permission belongs to it. Cached 30 s (FR-159 allows 1 minute).
 */
import { Inject, Injectable } from '@nestjs/common';
import { PRISMA, type Db } from '../../db/prisma.module';

const TTL_MS = 30_000;

@Injectable()
export class ModulesService {
  private state: {
    at: number;
    enabled: Map<string, boolean>;
    permModule: Map<string, string>;
  } | null = null;

  constructor(@Inject(PRISMA) private readonly prisma: Db) {}

  private async load() {
    if (this.state && Date.now() - this.state.at < TTL_MS) return this.state;
    const [mods, perms] = await Promise.all([
      this.prisma.module.findMany({ select: { code: true, enabled: true } }),
      this.prisma.permission.findMany({ select: { code: true, moduleCode: true } }),
    ]);
    this.state = {
      at: Date.now(),
      enabled: new Map(mods.map((m) => [m.code, m.enabled])),
      permModule: new Map(perms.map((p) => [p.code, p.moduleCode])),
    };
    return this.state;
  }

  async isEnabled(moduleCode: string): Promise<boolean> {
    return (await this.load()).enabled.get(moduleCode) ?? true;
  }

  /** The module a permission belongs to, and whether that module is on. */
  async permissionModule(permission: string): Promise<{ module: string | null; enabled: boolean }> {
    const s = await this.load();
    const module = s.permModule.get(permission) ?? null;
    return { module, enabled: module ? (s.enabled.get(module) ?? true) : true };
  }

  invalidate(): void {
    this.state = null;
  }
}
