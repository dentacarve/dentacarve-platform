/**
 * Credit top-ups (Phase 4, payments-messaging): buy a credit pack from the
 * credits.topUpPacks setting and pay it through the routed provider (Stripe,
 * Razorpay, bank transfer or TEST) — the same Payment / capture path as cases.
 *
 * the earlier app lesson (lib/pass-topup.ts): the grant happens in ONE idempotent place
 * reached by every path that can settle the payment (client confirm, webhook,
 * orphan recovery, finance verification) — here the capture hook, keyed by
 * payment id, so a race can never grant twice.
 */
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  type CreateCreditTopUpRequest,
  type CreditTopUpOptionsResponse,
  type PaymentDto,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AnalyticsService } from '../analytics/analytics.service';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import { type CapturedPayment, PaymentsService } from '../payments/payments.service';
import { CreditsService } from './credits.service';

export const TOPUP_PURPOSE = 'CREDITS_TOPUP' as const;

interface TopUpMeta {
  topUp?: { packCode: string; packName?: string; creditsCenti: number; expiryDays: number | null };
}

@Injectable()
export class CreditTopUpsService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly payments: PaymentsService,
    private readonly credits: CreditsService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly analytics: AnalyticsService,
  ) {}

  onModuleInit(): void {
    this.payments.onCaptured('credit-topups', (p) => this.grant(p));
    this.payments.onRefunded('credit-topups', async (r, p) => {
      if (p.purpose !== TOPUP_PURPOSE) return;
      const meta = ((p.metadata ?? {}) as TopUpMeta).topUp;
      if (!meta || p.amountMinor <= 0) return;
      // Claw back credits in proportion to the money returned, never below zero.
      const share = Math.floor((meta.creditsCenti * r.amountMinor) / p.amountMinor);
      await this.prisma.$transaction(async (tx) => {
        await this.credits.lock(tx, p.organizationId);
        const bal = await this.credits.balance(p.organizationId, tx);
        const take = Math.min(share, Math.max(0, bal));
        if (take <= 0) return;
        await this.credits.entry(tx, {
          organizationId: p.organizationId,
          type: 'ADJUSTMENT',
          amountCenti: -take,
          idempotencyKey: `topup:${p.id}:refund:${r.id}`,
          reason: `Credit top-up refunded: ${meta.packName ?? `${meta.creditsCenti / 100} credits`}`,
        });
      });
    });
  }

  private async scope(orgId: string) {
    const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    return { org, scope: { COUNTRY: org.countryCode, ORGANIZATION: orgId } };
  }

  async options(orgId: string, currency?: string): Promise<CreditTopUpOptionsResponse> {
    const { org, scope } = await this.scope(orgId);
    const cfg = await this.settings.get('credits.topUpPacks', scope);
    const cur = currency ?? org.billingCurrency;
    return {
      enabled: cfg.enabled,
      currency: cur,
      packs: cfg.enabled
        ? cfg.packs
            .filter((p) => p.active && p.prices[cur] !== undefined)
            .map((p) => ({
              code: p.code,
              name: p.name,
              creditsCenti: p.creditsCenti,
              priceMinor: p.prices[cur]!,
              currency: cur,
            }))
        : [],
    };
  }

  async create(userId: string, orgId: string, body: CreateCreditTopUpRequest): Promise<PaymentDto> {
    const { org, scope } = await this.scope(orgId);
    const cfg = await this.settings.get('credits.topUpPacks', scope);
    if (!cfg.enabled) throw new AppError('FORBIDDEN', 'Credit top-ups are switched off');
    const pack = cfg.packs.find((p) => p.code === body.packCode && p.active);
    if (!pack) throw new AppError('NOT_FOUND', 'Unknown credit pack');
    const currency = body.currency ?? org.billingCurrency;
    const price = pack.prices[currency];
    if (price === undefined)
      throw new AppError('UNPROCESSABLE', `${pack.name} is not sold in ${currency}`);
    return this.payments.createRecord({
      organizationId: orgId,
      userId,
      provider: body.provider ?? (await this.payments.defaultProvider(currency, orgId)),
      amountMinor: price,
      currency,
      purpose: TOPUP_PURPOSE,
      notes: { topUp: pack.code },
      description: `${pack.name} (credit top-up)`,
      extra: {
        topUp: {
          packCode: pack.code,
          packName: pack.name,
          creditsCenti: pack.creditsCenti,
          expiryDays: cfg.expiryDays,
        },
      } satisfies TopUpMeta,
    });
  }

  /** Capture hook: one GRANT per top-up payment (idempotency key = payment id). */
  async grant(p: CapturedPayment): Promise<void> {
    if (p.purpose !== TOPUP_PURPOSE) return;
    const meta = ((p.metadata ?? {}) as TopUpMeta).topUp;
    if (!meta) return;
    const created = await this.prisma.$transaction(async (tx) => {
      await this.credits.lock(tx, p.organizationId);
      const { created } = await this.credits.entry(tx, {
        organizationId: p.organizationId,
        type: 'GRANT',
        amountCenti: meta.creditsCenti,
        idempotencyKey: `topup:${p.id}`,
        expiresAt: meta.expiryDays ? new Date(Date.now() + meta.expiryDays * 86_400_000) : null,
        reason: `Credit top-up: ${meta.packName ?? `${meta.creditsCenti / 100} credits`}`,
      });
      return created;
    });
    if (created)
      await this.analytics.emit(
        'credits_topup_purchased',
        {
          payment_id: p.id,
          pack: meta.packCode,
          value_minor: p.amountMinor,
          currency: p.currency,
        },
        { orgId: p.organizationId, key: p.id },
      );
    if (created)
      await this.audit.record({
        action: 'credits.topup.granted',
        entityType: 'Organization',
        entityId: p.organizationId,
        actorType: 'SYSTEM',
        onBehalfOfOrgId: p.organizationId,
        after: { paymentId: p.id, packCode: meta.packCode, creditsCenti: meta.creditsCenti },
      });
  }
}
