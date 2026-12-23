import { createHash } from 'node:crypto';
import { Global, Inject, Injectable, Module } from '@nestjs/common';
import type { ScannerConnectorCode } from '@dd/shared';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { SettingsService } from '../../modules/config-centre/settings.service';
import type { ScannerConnector } from './connector';
import { MockScannerConnector } from './mock.connector';
import { DEXIS_INFO, PARTNER_INFO, PartnerStubConnector, SHARE_LINK_INFO } from './partner-stubs';
import { ShareLinkConnector } from './share-link.connector';

/** All scanner connectors, built from env. Selection/enabling is the admin setting's job. */
@Injectable()
export class ScannerRegistry {
  private readonly map = new Map<ScannerConnectorCode, ScannerConnector>();
  readonly webhookSecret: string;

  constructor(@Inject(APP_CONFIG) config: AppConfig, settings: SettingsService) {
    this.webhookSecret =
      config.SCANNER_WEBHOOK_SECRET ??
      createHash('sha256').update(`scanner-webhook:${config.JWT_ACCESS_SECRET}`).digest('hex');
    // MOCK is a development/test tool only: never offered when NODE_ENV=production.
    const mockOn = !config.isProduction;
    const maxBytes = async () => (await settings.get('files.rules')).maxFileBytes;
    const shareOpts = { production: config.isProduction, maxBytes };
    this.register(new MockScannerConnector(mockOn, this.webhookSecret));
    this.register(new ShareLinkConnector(SHARE_LINK_INFO, shareOpts));
    this.register(new ShareLinkConnector(DEXIS_INFO, shareOpts));
    this.register(
      new PartnerStubConnector(
        PARTNER_INFO.THREESHAPE,
        {
          clientId: config.THREESHAPE_CLIENT_ID,
          clientSecret: config.THREESHAPE_CLIENT_SECRET,
          authUrl: config.THREESHAPE_AUTH_URL,
          tokenUrl: config.THREESHAPE_TOKEN_URL,
          apiUrl: config.THREESHAPE_API_URL,
        },
        ['openid', 'offline_access'],
      ),
    );
    this.register(
      new PartnerStubConnector(
        PARTNER_INFO.MEDIT,
        {
          clientId: config.MEDIT_CLIENT_ID,
          clientSecret: config.MEDIT_CLIENT_SECRET,
          authUrl: config.MEDIT_AUTH_URL,
          tokenUrl: config.MEDIT_TOKEN_URL,
          apiUrl: config.MEDIT_API_URL,
        },
        ['openid', 'offline_access'],
      ),
    );
    this.register(
      new PartnerStubConnector(
        PARTNER_INFO.ITERO,
        {
          clientId: config.ITERO_CLIENT_ID,
          clientSecret: config.ITERO_CLIENT_SECRET,
          tokenUrl: config.ITERO_TOKEN_URL,
          apiUrl: config.ITERO_API_URL,
        },
        [],
      ),
    );
  }

  private register(c: ScannerConnector): void {
    this.map.set(c.info.code, c);
  }

  get(code: ScannerConnectorCode): ScannerConnector | undefined {
    return this.map.get(code);
  }

  all(): ScannerConnector[] {
    return [...this.map.values()];
  }

  mock(): MockScannerConnector {
    return this.map.get('MOCK') as MockScannerConnector;
  }
}

@Global()
@Module({ providers: [ScannerRegistry], exports: [ScannerRegistry] })
export class ScannersModule {}
