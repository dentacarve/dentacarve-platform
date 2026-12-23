/**
 * Allow-list of phones that may open the hidden admin sign-in in the app.
 * Being listed only reveals the sign-in screen: a one-time code and staff
 * permissions still protect everything behind it.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Prisma, type TrustedDevice } from '@prisma/client';
import type { AddTrustedDevice, TrustedDeviceDto } from '@dd/shared';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';

/** lastSeenAt is refreshed at most this often. */
const SEEN_THROTTLE_MS = 5 * 60_000;

@Injectable()
export class TrustedDevicesService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly audit: AuditService,
  ) {}

  async isTrusted(deviceId: string): Promise<boolean> {
    const d = await this.prisma.trustedDevice.findUnique({ where: { deviceId } });
    if (!d) return false;
    if (!d.lastSeenAt || Date.now() - d.lastSeenAt.getTime() > SEEN_THROTTLE_MS)
      await this.prisma.trustedDevice
        .updateMany({ where: { id: d.id }, data: { lastSeenAt: new Date() } })
        .catch(() => undefined);
    return true;
  }

  private async toDtos(rows: TrustedDevice[]): Promise<TrustedDeviceDto[]> {
    const ids = [...new Set(rows.map((r) => r.addedById).filter((x): x is string => !!x))];
    const users = ids.length
      ? await this.prisma.user.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(users.map((u) => [u.id, u.name]));
    return rows.map((r) => ({
      id: r.id,
      deviceId: r.deviceId,
      label: r.label,
      platform: r.platform === 'ios' || r.platform === 'android' ? r.platform : null,
      addedByName: (r.addedById && names.get(r.addedById)) || null,
      createdAt: r.createdAt.toISOString(),
      lastSeenAt: r.lastSeenAt?.toISOString() ?? null,
    }));
  }

  async list(): Promise<TrustedDeviceDto[]> {
    return this.toDtos(
      await this.prisma.trustedDevice.findMany({ orderBy: { createdAt: 'desc' } }),
    );
  }

  async add(actorId: string, body: AddTrustedDevice): Promise<TrustedDeviceDto> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.trustedDevice.create({
          data: {
            deviceId: body.deviceId,
            label: body.label,
            platform: body.platform ?? null,
            addedById: actorId,
          },
        });
        await this.audit.record(
          {
            action: 'trusted_device.add',
            entityType: 'TrustedDevice',
            entityId: created.id,
            actorUserId: actorId,
            after: { deviceId: created.deviceId, label: created.label },
          },
          tx,
        );
        return created;
      });
      return (await this.toDtos([row]))[0]!;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new AppError('CONFLICT', 'This phone is already on the list');
      throw e;
    }
  }

  private async mustFind(id: string): Promise<TrustedDevice> {
    const row = await this.prisma.trustedDevice.findUnique({ where: { id } });
    if (!row) throw new AppError('NOT_FOUND', 'That phone is not on the list any more');
    return row;
  }

  async rename(actorId: string, id: string, label: string): Promise<TrustedDeviceDto> {
    const before = await this.mustFind(id);
    const row = await this.prisma.trustedDevice.update({ where: { id }, data: { label } });
    await this.audit.record({
      action: 'trusted_device.rename',
      entityType: 'TrustedDevice',
      entityId: id,
      actorUserId: actorId,
      before: { label: before.label },
      after: { label },
    });
    return (await this.toDtos([row]))[0]!;
  }

  async remove(actorId: string, id: string): Promise<void> {
    const before = await this.mustFind(id);
    await this.prisma.trustedDevice.deleteMany({ where: { id } });
    await this.audit.record({
      action: 'trusted_device.remove',
      entityType: 'TrustedDevice',
      entityId: id,
      actorUserId: actorId,
      before: { deviceId: before.deviceId, label: before.label },
    });
  }
}
