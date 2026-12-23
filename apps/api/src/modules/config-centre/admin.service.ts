/**
 * Config centre v1 (FR-158..FR-166): typed settings by scope (validated by
 * the registry's zod schema; sensitive keys need config.security.edit),
 * module switches (core modules can't be switched off; dependencies are
 * respected), the audit log and notification template overrides.
 */
import { Inject, Injectable } from '@nestjs/common';
import { type Prisma, type ScopeType as DbScope } from '@prisma/client';
import {
  type AuditLogDto,
  type AuditLogQuery,
  type ModuleDto,
  type NotificationTemplateDto,
  type Paginated,
  type PutNotificationTemplateRequest,
  type PutSettingRequest,
  resolveSetting,
  type ScopeType,
  type SettingDto,
  type SettingKey,
  APP_LOCALES,
  SETTINGS,
  type SettingsQuery,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { zodJsonSchema } from '../../common/openapi';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { localizedDefault, NOTIFICATION_TEMPLATES, templateDef } from '../notifications/templates';
import { ModulesService } from './modules.service';
import { SettingsService } from './settings.service';

function isKey(k: string): k is SettingKey {
  return Object.prototype.hasOwnProperty.call(SETTINGS, k);
}

@Injectable()
export class AdminService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly settings: SettingsService,
    private readonly modules: ModulesService,
    private readonly audit: AuditService,
  ) {}

  private async settingDto(key: SettingKey, q: SettingsQuery): Promise<SettingDto> {
    const def = SETTINGS[key];
    const rows = await this.prisma.setting.findMany({
      where: { key },
      orderBy: [{ scopeType: 'asc' }, { scopeId: 'asc' }],
    });
    const ctx =
      q.scopeType && q.scopeType !== 'GLOBAL' && q.scopeId ? { [q.scopeType]: q.scopeId } : {};
    return {
      key,
      description: def.description,
      scopes: [...def.scopes],
      sensitive: Boolean((def as { sensitive?: boolean }).sensitive),
      default: def.default,
      effective: resolveSetting(
        key,
        rows.map((r) => ({
          key: r.key,
          scopeType: r.scopeType as ScopeType,
          scopeId: r.scopeId,
          value: r.value,
        })),
        ctx,
      ),
      overrides: rows.map((r) => ({
        scopeType: r.scopeType as ScopeType,
        scopeId: r.scopeId,
        value: r.value,
        version: r.version,
        updatedById: r.updatedById,
        updatedAt: r.updatedAt.toISOString(),
      })),
      jsonSchema: zodJsonSchema(def.schema) as Record<string, unknown>,
    };
  }

  async listSettings(q: SettingsQuery): Promise<SettingDto[]> {
    return Promise.all(
      (Object.keys(SETTINGS) as SettingKey[]).sort().map((k) => this.settingDto(k, q)),
    );
  }

  async getSetting(key: string, q: SettingsQuery): Promise<SettingDto> {
    if (!isKey(key)) throw new AppError('NOT_FOUND', 'Unknown setting');
    return this.settingDto(key, q);
  }

  private guardSensitive(key: SettingKey, perms: ReadonlySet<string>) {
    if ((SETTINGS[key] as { sensitive?: boolean }).sensitive && !perms.has('config.security.edit'))
      throw new AppError('FORBIDDEN', 'This setting needs security-admin permission');
  }

  async putSetting(
    userId: string,
    perms: ReadonlySet<string>,
    key: string,
    body: PutSettingRequest,
  ): Promise<SettingDto> {
    if (!isKey(key)) throw new AppError('NOT_FOUND', 'Unknown setting');
    this.guardSensitive(key, perms);
    const def = SETTINGS[key];
    if (!def.scopes.includes(body.scopeType))
      throw new AppError('VALIDATION_FAILED', `${key} can be set at: ${def.scopes.join(', ')}`, [
        { path: 'scopeType', message: 'Scope not allowed' },
      ]);
    const scopeId = body.scopeType === 'GLOBAL' ? '*' : body.scopeId;
    if (body.scopeType !== 'GLOBAL' && (!scopeId || scopeId === '*'))
      throw new AppError('VALIDATION_FAILED', 'scopeId is required for this scope', [
        { path: 'scopeId', message: 'Required' },
      ]);
    const parsed = (def.schema as import('zod').ZodTypeAny).safeParse(body.value);
    if (!parsed.success)
      throw new AppError(
        'VALIDATION_FAILED',
        'Invalid value for this setting',
        parsed.error.issues.map((i) => ({
          path: ['value', ...i.path].join('.'),
          message: i.message,
        })),
      );
    const before = await this.prisma.setting.findUnique({
      where: { key_scopeType_scopeId: { key, scopeType: body.scopeType as DbScope, scopeId } },
    });
    await this.prisma.$transaction(async (tx) => {
      await tx.setting.upsert({
        where: { key_scopeType_scopeId: { key, scopeType: body.scopeType as DbScope, scopeId } },
        create: {
          key,
          scopeType: body.scopeType as DbScope,
          scopeId,
          value: parsed.data as Prisma.InputJsonValue,
          updatedById: userId,
        },
        update: {
          value: parsed.data as Prisma.InputJsonValue,
          version: { increment: 1 },
          updatedById: userId,
        },
      });
      await this.audit.record(
        {
          action: 'config.setting.updated',
          entityType: 'Setting',
          entityId: `${key}@${body.scopeType}:${scopeId}`,
          actorUserId: userId,
          before: before?.value ?? null,
          after: parsed.data,
          reason: body.reason ?? null,
        },
        tx,
      );
    });
    this.settings.invalidate(key);
    return this.settingDto(key, { scopeType: body.scopeType, scopeId });
  }

  async deleteSetting(
    userId: string,
    perms: ReadonlySet<string>,
    key: string,
    scopeType: ScopeType,
    scopeId: string,
    reason?: string,
  ): Promise<void> {
    if (!isKey(key)) throw new AppError('NOT_FOUND', 'Unknown setting');
    this.guardSensitive(key, perms);
    const id = scopeType === 'GLOBAL' ? '*' : scopeId;
    const row = await this.prisma.setting.findUnique({
      where: { key_scopeType_scopeId: { key, scopeType: scopeType as DbScope, scopeId: id } },
    });
    if (!row) throw new AppError('NOT_FOUND', 'No override at this scope');
    await this.prisma.$transaction(async (tx) => {
      await tx.setting.delete({ where: { id: row.id } });
      await this.audit.record(
        {
          action: 'config.setting.reset',
          entityType: 'Setting',
          entityId: `${key}@${scopeType}:${id}`,
          actorUserId: userId,
          before: row.value,
          reason: reason ?? null,
        },
        tx,
      );
    });
    this.settings.invalidate(key);
  }

  async listModules(): Promise<ModuleDto[]> {
    const [mods, perms] = await Promise.all([
      this.prisma.module.findMany({ orderBy: { code: 'asc' } }),
      this.prisma.permission.findMany({ select: { code: true, moduleCode: true } }),
    ]);
    return mods.map((m) => ({
      code: m.code,
      name: m.name,
      enabled: m.enabled,
      core: m.core,
      phase: m.phase,
      dependsOn: m.dependsOn,
      permissions: perms
        .filter((p) => p.moduleCode === m.code)
        .map((p) => p.code)
        .sort(),
      updatedAt: m.updatedAt.toISOString(),
    }));
  }

  async toggleModule(
    userId: string,
    code: string,
    enabled: boolean,
    reason?: string,
  ): Promise<ModuleDto> {
    const m = await this.prisma.module.findUnique({ where: { code } });
    if (!m) throw new AppError('NOT_FOUND', 'Unknown module');
    if (!enabled && m.core)
      throw new AppError(
        'PRECONDITION_FAILED',
        `${m.name} is a core module and cannot be switched off`,
      );
    if (enabled) {
      const deps = await this.prisma.module.findMany({
        where: { code: { in: m.dependsOn }, enabled: false },
      });
      if (deps.length)
        throw new AppError(
          'PRECONDITION_FAILED',
          `Switch on first: ${deps.map((d) => d.name).join(', ')}`,
        );
    } else {
      const dependents = await this.prisma.module.findMany({
        where: { dependsOn: { has: code }, enabled: true },
      });
      if (dependents.length)
        throw new AppError(
          'PRECONDITION_FAILED',
          `Switch off first: ${dependents.map((d) => d.name).join(', ')}`,
        );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.module.update({ where: { code }, data: { enabled, updatedById: userId } });
      await this.audit.record(
        {
          action: enabled ? 'config.module.enabled' : 'config.module.disabled',
          entityType: 'Module',
          entityId: code,
          actorUserId: userId,
          before: { enabled: m.enabled },
          after: { enabled },
          reason: reason ?? null,
        },
        tx,
      );
    });
    this.modules.invalidate();
    return (await this.listModules()).find((x) => x.code === code)!;
  }

  async auditLogs(q: AuditLogQuery): Promise<Paginated<AuditLogDto>> {
    const where: Prisma.AuditLogWhereInput = {
      ...(q.entityType ? { entityType: q.entityType } : {}),
      ...(q.entityId ? { entityId: q.entityId } : {}),
      ...(q.actorUserId ? { actorUserId: q.actorUserId } : {}),
      ...(q.action ? { action: { startsWith: q.action } } : {}),
      ...(q.from || q.to
        ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } }
        : {}),
    };
    let cursorWhere: Prisma.AuditLogWhereInput = {};
    if (q.cursor) {
      const c = await this.prisma.auditLog.findUnique({
        where: { id: q.cursor },
        select: { id: true, createdAt: true },
      });
      if (!c) throw new AppError('BAD_REQUEST', 'Invalid cursor');
      cursorWhere = {
        OR: [{ createdAt: { lt: c.createdAt } }, { createdAt: c.createdAt, id: { lt: c.id } }],
      };
    }
    const rows = await this.prisma.auditLog.findMany({
      where: { AND: [where, cursorWhere] },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
    });
    const hasMore = rows.length > q.limit;
    const page = hasMore ? rows.slice(0, q.limit) : rows;
    return {
      items: page.map((r) => ({
        ...r,
        before: r.before ?? null,
        after: r.after ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor: hasMore ? page[page.length - 1]!.id : null,
    };
  }

  /** Every event × channel × language (en, ar, fr, ru) with its built-in text in that language. */
  async templates(): Promise<NotificationTemplateDto[]> {
    const rows = await this.prisma.notificationTemplate.findMany();
    const out: NotificationTemplateDto[] = [];
    for (const locale of APP_LOCALES)
      for (const t of NOTIFICATION_TEMPLATES)
        for (const channel of ['IN_APP', 'PUSH', 'EMAIL'] as const) {
          const o = rows.find(
            (r) => r.eventCode === t.eventCode && r.channel === channel && r.locale === locale,
          );
          const enRow = rows.find(
            (r) => r.eventCode === t.eventCode && r.channel === channel && r.locale === 'en',
          );
          if (!t.channels.includes(channel) && !o && !enRow) continue;
          const d = localizedDefault(t, locale);
          out.push({
            eventCode: t.eventCode,
            channel,
            locale,
            description: t.description,
            variables: t.variables,
            defaultSubject: d.title,
            defaultBody: d.body,
            override: o
              ? {
                  subject: o.subject,
                  body: o.body,
                  active: o.active,
                  version: o.version,
                  updatedAt: o.updatedAt.toISOString(),
                }
              : null,
          });
        }
    return out;
  }

  async putTemplate(
    userId: string,
    eventCode: string,
    body: PutNotificationTemplateRequest,
  ): Promise<NotificationTemplateDto> {
    if (!templateDef(eventCode)) throw new AppError('NOT_FOUND', 'Unknown notification event');
    const where = {
      eventCode_channel_locale: { eventCode, channel: body.channel, locale: body.locale },
    };
    const before = await this.prisma.notificationTemplate.findUnique({ where });
    await this.prisma.$transaction(async (tx) => {
      await tx.notificationTemplate.upsert({
        where,
        create: {
          eventCode,
          channel: body.channel,
          locale: body.locale,
          subject: body.subject ?? null,
          body: body.body,
          active: body.active,
          updatedById: userId,
        },
        update: {
          subject: body.subject ?? null,
          body: body.body,
          active: body.active,
          version: { increment: 1 },
          updatedById: userId,
        },
      });
      await this.audit.record(
        {
          action: 'notification.template.updated',
          entityType: 'NotificationTemplate',
          entityId: `${eventCode}/${body.channel}/${body.locale}`,
          actorUserId: userId,
          before: before
            ? { subject: before.subject, body: before.body, active: before.active }
            : null,
          after: {
            subject: body.subject ?? null,
            body: body.body,
            active: body.active,
          },
          reason: body.reason ?? null,
        },
        tx,
      );
    });
    return (await this.templates()).find(
      (t) =>
        t.eventCode === eventCode &&
        t.channel === body.channel &&
        t.locale === (body.locale ?? 'en'),
    )!;
  }
}
