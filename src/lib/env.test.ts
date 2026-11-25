import assert from 'node:assert/strict';
import test from 'node:test';
import { validateEnv } from './env.ts';

const VALID_ENV = {
  DATABASE_URL: 'postgresql://user:pass@ep-test.us-east-2.aws.neon.tech/neondb?sslmode=require',
  NEON_AUTH_BASE_URL: 'https://ep-test.neonauth.us-east-2.aws.neon.tech/neondb/auth',
  NEON_AUTH_JWKS_URL: 'https://ep-test.neonauth.us-east-2.aws.neon.tech/neondb/auth/.well-known/jwks.json',
  VITE_NEON_AUTH_URL: 'https://ep-test.neonauth.us-east-2.aws.neon.tech/neondb/auth',
  AWS_ACCESS_KEY_ID: 'test-access-key',
  AWS_SECRET_ACCESS_KEY: 'test-secret-key',
  AWS_ENDPOINT_URL_S3: 'https://storage.us-east-2.aws.neon.tech',
  AWS_REGION: 'us-east-2',
};

test('validates required Neon environment variables with @t3-oss/env-core and applies defaults', () => {
  const env = validateEnv(VALID_ENV);
  assert.equal(env.NEON_STORAGE_BUCKET, 'upload');
  assert.equal(env.PORT, 3000);
  assert.equal(env.RETENTION_HOURS, 72);
});

test('treats empty optional strings as undefined', () => {
  const env = validateEnv({ ...VALID_ENV, TELEGRAM_BOT_TOKEN: '' });
  assert.equal(env.TELEGRAM_BOT_TOKEN, undefined);
});

test('rejects missing or invalid required Neon Postgres, Auth, or Object Storage variables', () => {
  assert.throws(
    () => validateEnv({ ...VALID_ENV, DATABASE_URL: undefined }),
    /DATABASE_URL/
  );
  assert.throws(
    () => validateEnv({ ...VALID_ENV, NEON_AUTH_JWKS_URL: 'not-a-url' }),
    /NEON_AUTH_JWKS_URL/
  );
  assert.throws(
    () => validateEnv({ ...VALID_ENV, AWS_ACCESS_KEY_ID: '' }),
    /AWS_ACCESS_KEY_ID/
  );
});
