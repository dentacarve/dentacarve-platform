/**
 * Notification preferences (Phase 4): push / e-mail on-off per user
 * (User.notificationPrefs) and the WhatsApp opt-in, which is recorded as an
 * append-only WHATSAPP ConsentRecord (who, when, where from) — the latest row
 * is the current state, so opt-outs are honoured and provable.
 */
import { Inject, Injectable } from '@nestjs/common';
import { type Prisma } from '@prisma/client';
import {
  maskPhone,
  type NotificationPreferences,
  type UpdateNotificationPreferencesRequest,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { currentContext } from '../../common/request-context';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import { NotificationsService, readPrefs } from './notifications.service';

@Injectable()
export class NotificationPreferencesService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  private async user(userId: string) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        countryCode: true,
        notificationPrefs: true,
        identifiers: {
          where: { type: 'PHONE', verifiedAt: { not: null } },
          select: { value: true },
          take: 1,
        },
      },
    });
    if (!u) throw new AppError('NOT_FOUND', 'User not found');
    return u;
  }

  async get(userId: string): Promise<NotificationPreferences> {
    const u = await this.user(userId);
    const prefs = readPrefs(u.notificationPrefs);
    const channels = await this.settings.get('notifications.channels', {
      COUNTRY: u.countryCode ?? undefined,
    });
    const events = await this.settings.get('whatsapp.events', {
      COUNTRY: u.countryCode ?? undefined,
    });
    const anyEvent = Object.values(events).some((e) => e.enabled);
    const phone = u.identifiers[0]?.value ?? null;
    const blocked =
      !channels.whatsapp || !anyEvent
        ? 'WhatsApp updates are coming soon'
        : !phone
          ? 'Add and verify a mobile number to get WhatsApp messages'
          : null;
    return {
      push: prefs.push !== false,
      email: prefs.email !== false,
      whatsapp: Boolean(phone) && (await this.notifications.whatsappOptedIn(userId)),
      whatsappAvailable: channels.whatsapp && anyEvent,
      whatsappPhone: phone ? maskPhone(phone) : null,
      whatsappBlockedReason: blocked,
    };
  }

  async update(
    userId: string,
    body: UpdateNotificationPreferencesRequest,
  ): Promise<NotificationPreferences> {
    const before = await this.get(userId);
    if (body.push !== undefined || body.email !== undefined) {
      const u = await this.user(userId);
      const raw = u.notificationPrefs;
      const next = {
        // Keep other keys (e.g. whatsappIntake: WhatsApp clinic choice state).
        ...(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}),
        ...readPrefs(raw),
        ...(body.push !== undefined ? { push: body.push } : {}),
        ...(body.email !== undefined ? { email: body.email } : {}),
      };
      await this.prisma.user.update({
        where: { id: userId },
        data: { notificationPrefs: next as Prisma.InputJsonValue },
      });
    }
    if (body.whatsapp !== undefined && body.whatsapp !== before.whatsapp) {
      if (body.whatsapp && before.whatsappBlockedReason)
        throw new AppError('UNPROCESSABLE', before.whatsappBlockedReason, [
          { path: 'whatsapp', message: before.whatsappBlockedReason },
        ]);
      const ctx = currentContext();
      await this.prisma.consentRecord.create({
        data: {
          userId,
          kind: 'WHATSAPP',
          version: null,
          granted: body.whatsapp,
          source: body.source ?? 'settings',
          ip: ctx?.ip ?? null,
          userAgent: ctx?.userAgent?.slice(0, 300) ?? null,
        },
      });
    }
    const after = await this.get(userId);
    await this.audit.record({
      action: 'user.notification_prefs.updated',
      entityType: 'User',
      entityId: userId,
      actorUserId: userId,
      before: { push: before.push, email: before.email, whatsapp: before.whatsapp },
      after: { push: after.push, email: after.email, whatsapp: after.whatsapp },
    });
    return after;
  }
}
