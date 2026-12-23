import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env';

const base = { DATABASE_URL: 'postgresql://localhost/x' };

describe('env', () => {
  it('applies defaults', () => {
    const env = loadEnv({ ...base, NODE_ENV: 'development' });
    expect(env.PORT).toBe(4000);
    expect(env.devOtpEnabled).toBe(false);
  });
  it('dev OTP needs development AND ENABLE_DEV_OTP=true', () => {
    expect(
      loadEnv({ ...base, NODE_ENV: 'development', ENABLE_DEV_OTP: 'true' }).devOtpEnabled,
    ).toBe(true);
    expect(loadEnv({ ...base, NODE_ENV: 'test', ENABLE_DEV_OTP: 'true' }).devOtpEnabled).toBe(
      false,
    );
  });
  it('refuses dev OTP and weak secrets in production', () => {
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', ENABLE_DEV_OTP: 'true' })).toThrow(
      /Dev OTP/,
    );
    expect(() => loadEnv({ ...base, NODE_ENV: 'production' })).toThrow(/JWT_ACCESS_SECRET/);
  });
  it('requires DATABASE_URL', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });
});
