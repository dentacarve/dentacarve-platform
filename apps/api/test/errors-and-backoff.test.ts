import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from '../src/common/app-error';
import { mapException } from '../src/common/error-envelope.filter';
import { backoffMs } from '../src/infra/jobs/backoff';
import { buildStorageKey, extensionOf } from '../src/infra/storage/storage';
import { fingerprint } from '../src/modules/monitoring/error-sink.service';

describe('error envelope mapping', () => {
  it('maps AppError with retryAfter', () => {
    const m = mapException(
      new AppError('RATE_LIMITED', 'Too many OTP requests', undefined, 600),
      'r1',
    );
    expect(m.status).toBe(429);
    expect(m.body).toMatchObject({ code: 'RATE_LIMITED', requestId: 'r1', retryAfter: 600 });
  });
  it('maps zod errors to VALIDATION_FAILED', () => {
    const err = z.object({ a: z.string() }).safeParse({}).error!;
    const m = mapException(err, 'r2');
    expect(m.status).toBe(400);
    expect(m.body.code).toBe('VALIDATION_FAILED');
  });
  it('maps Nest HTTP exceptions', () => {
    expect(mapException(new NotFoundException()).body.code).toBe('NOT_FOUND');
    expect(mapException(new BadRequestException('nope')).body.message).toBe('nope');
  });
  it('hides internal errors', () => {
    const m = mapException(new Error('db password=secret leaked'));
    expect(m.status).toBe(500);
    expect(m.body.message).toBe('Internal server error');
  });
});

describe('backoff', () => {
  it('grows exponentially and caps', () => {
    const mid = () => 0.5;
    expect(backoffMs(1, { random: mid })).toBe(30_000);
    expect(backoffMs(2, { random: mid })).toBe(60_000);
    expect(backoffMs(20, { random: mid })).toBe(3_600_000);
    expect(backoffMs(1, { random: () => 0 })).toBe(24_000);
  });
});

describe('storage keys', () => {
  it('never contains the client file name', () => {
    const key = buildStorageKey({
      organizationId: 'org1',
      caseId: 'case1',
      area: 'originals',
      fileId: 'f1',
      extension: extensionOf('John Smith upper.STL'),
    });
    expect(key).toBe('org/org1/case/case1/originals/f1.stl');
  });
});

describe('monitoring fingerprint', () => {
  it('groups messages that differ only by ids', () => {
    expect(fingerprint('API', 'Case 123 not found')).toBe(fingerprint('API', 'Case 456 not found'));
    expect(fingerprint('API', 'Case 123 not found')).not.toBe(
      fingerprint('WEB', 'Case 123 not found'),
    );
  });
});
