/**
 * Serves the local driver's presigned-style URLs (development only). Token =
 * HMAC-signed {op, key, …, exp}; anything else is 403, like an expired S3
 * URL. Upload bodies are streamed straight to disk (never JSON-parsed).
 */
import { RateLimit } from '../../common/throttle';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { Controller, Get, Inject, Put, Query, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { AppError } from '../../common/app-error';
import { Public } from '../../common/auth.decorators';
import { verifyUrlToken } from '../../common/crypto';
import { SettingsService } from '../../modules/config-centre/settings.service';
import { LocalStorage, type LocalUrlToken } from './local-storage';
import { STORAGE, type Storage } from './storage';

@ApiExcludeController()
@Public()
@RateLimit({ limit: 1200, windowSeconds: 60 })
@Controller('storage/local')
export class LocalStorageController {
  constructor(
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly settings: SettingsService,
  ) {}

  private local(): LocalStorage {
    if (!(this.storage instanceof LocalStorage)) throw new AppError('NOT_FOUND', 'Not found');
    return this.storage;
  }

  private token(raw: unknown): LocalUrlToken {
    const t =
      typeof raw === 'string'
        ? verifyUrlToken<LocalUrlToken>(raw, this.config.FILE_URL_SECRET)
        : null;
    if (!t) throw new AppError('FORBIDDEN', 'Link expired or invalid');
    return t;
  }

  @Put('upload')
  async upload(
    @Query('token') raw: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const local = this.local();
    const t = this.token(raw);
    if (t.op === 'get') throw new AppError('FORBIDDEN', 'Wrong link type');
    const target =
      t.op === 'part' ? local.partPath(t.uploadId, t.partNumber) : local.pathFor(t.key);
    await mkdir(path.dirname(target), { recursive: true });
    const max = (await this.settings.get('files.rules')).maxFileBytes;
    const md5 = createHash('md5');
    let size = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        size += chunk.length;
        if (size > max) return cb(new Error('Too large'));
        md5.update(chunk);
        cb(null, chunk);
      },
    });
    try {
      await pipeline(req, meter, createWriteStream(target));
    } catch {
      await rm(target, { force: true });
      throw new AppError('BAD_REQUEST', 'Upload failed or exceeded the size limit');
    }
    const etag = `"${md5.digest('hex')}"`;
    res.setHeader('ETag', etag);
    res.status(200).json({ etag, size });
  }

  @Get('object')
  async object(@Query('token') raw: string, @Res() res: Response): Promise<void> {
    const local = this.local();
    const t = this.token(raw);
    if (t.op !== 'get') throw new AppError('FORBIDDEN', 'Wrong link type');
    const info = await local.head(t.key);
    if (!info) throw new AppError('NOT_FOUND', 'Not found');
    res.setHeader('Content-Length', String(info.sizeBytes));
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, no-store');
    if (t.name)
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${t.name.replace(/["\\\r\n]/g, '_')}"`,
      );
    try {
      await pipeline(local.readStream(t.key), res);
    } catch (e) {
      // The client hung up mid-download (e.g. the worker read what it needed): not a server error.
      if ((e as NodeJS.ErrnoException).code === 'ERR_STREAM_PREMATURE_CLOSE' || res.destroyed)
        return;
      throw e;
    }
  }
}
