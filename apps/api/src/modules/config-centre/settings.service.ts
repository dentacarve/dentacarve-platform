/**
 * Typed settings: code default (@dd/shared SETTINGS) + DB overrides per scope
 * (FR-160). Overrides are cached briefly per key (30 s) so hot paths (OTP,
 * uploads) don't hit the DB each call; writes invalidate immediately on this
 * instance and propagate to others within the TTL.
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  resolveSetting,
  type ScopeType,
  type SettingKey,
  type SettingOverride,
  type SettingValue,
} from '@dd/shared';
import { PRISMA, type Db } from '../../db/prisma.module';

export type SettingContext = Partial<Record<Exclude<ScopeType, 'GLOBAL'>, string | undefined>>;

const TTL_MS = 30_000;

@Injectable()
export class SettingsService {
  private cache = new Map<string, { at: number; rows: SettingOverride[] }>();

  constructor(@Inject(PRISMA) private readonly prisma: Db) {}

  async overrides(key: string): Promise<SettingOverride[]> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.rows;
    const rows = await this.prisma.setting.findMany({ where: { key } });
    const mapped = rows.map((r) => ({
      key: r.key,
      scopeType: r.scopeType as ScopeType,
      scopeId: r.scopeId,
      value: r.value,
    }));
    this.cache.set(key, { at: Date.now(), rows: mapped });
    return mapped;
  }

  async get<K extends SettingKey>(key: K, ctx: SettingContext = {}): Promise<SettingValue<K>> {
    return resolveSetting(key, await this.overrides(key), ctx);
  }

  invalidate(key?: string): void {
    if (key) this.cache.delete(key);
    else this.cache.clear();
  }
}
