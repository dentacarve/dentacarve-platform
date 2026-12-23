import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { ErrorEnvelopeFilter } from './common/error-envelope.filter';
import { JsonLogger, setRootLogger } from './common/logger';
import { requestIdMiddleware } from './common/request-id.middleware';
import { securityHeaders } from './common/security-headers';
import { loadEnv } from './config/env';
import { OtpChannelRegistry } from './infra/otp/otp-channel.registry';
import { ErrorSink } from './modules/monitoring/error-sink.service';

/** Local dev convenience: load apps/api/.env (never overrides real env vars). */
function loadDotEnv(): void {
  if (process.env.NODE_ENV === 'production' || !existsSync('.env')) return;
  process.loadEnvFile('.env');
}

export async function createApp(): Promise<NestExpressApplication> {
  loadDotEnv();
  const env = loadEnv();
  const log = new JsonLogger(env.LOG_LEVEL, { service: 'api', version: env.APP_VERSION });
  setRootLogger(log);

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: log,
    rawBody: true, // payment webhooks verify signatures on the exact raw body
    bodyParser: true,
  });
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  // Input size limits: JSON 1 MB (file bodies never pass through the API), forms 100 KB.
  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { limit: '100kb', extended: false });
  app.use(securityHeaders({ hsts: env.isProduction }));
  app.use(requestIdMiddleware(log, { gatewaySecret: env.GATEWAY_SECRET }));
  app.setGlobalPrefix('v1');
  app.enableCors({
    origin: env.CORS_ORIGINS.length > 0 ? env.CORS_ORIGINS : false,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    exposedHeaders: ['x-request-id', 'retry-after'],
    maxAge: 600,
  });

  const sink = app.get(ErrorSink);
  app.useGlobalFilters(new ErrorEnvelopeFilter(sink));
  app.enableShutdownHooks();

  process.on('unhandledRejection', (reason) => {
    const err = reason instanceof Error ? reason : new Error(String(reason));
    log.event('error', 'unhandledRejection', { error: err.message, stack: err.stack }, 'process');
    sink.record({ source: 'API', level: 'fatal', error: err, code: 'UNHANDLED_REJECTION' });
  });

  if (!env.isProduction) {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('DentaCarve API')
        .setVersion(env.APP_VERSION)
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('docs', app, doc);
  }

  log.info('otp channels', app.get(OtpChannelRegistry).status(), 'bootstrap');
  return app;
}

async function bootstrap(): Promise<void> {
  const app = await createApp();
  const env = loadEnv();
  await app.listen(env.PORT);
  new JsonLogger(env.LOG_LEVEL).info(
    `API listening on http://localhost:${env.PORT}/v1 (docs: /docs)`,
    {},
    'bootstrap',
  );
}

if (typeof require !== 'undefined' && require.main === module) {
  bootstrap().catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
}
