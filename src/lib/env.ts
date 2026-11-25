import 'dotenv/config';
import { createEnv } from '@t3-oss/env-core';
import { z } from 'zod';

export function validateEnv(rawEnv: Record<string, string | undefined> = process.env) {
  return createEnv({
    server: {
      // Neon Lakebase Postgres
      DATABASE_URL: z
        .string()
        .trim()
        .refine(
          (val) => val.startsWith('postgres://') || val.startsWith('postgresql://'),
          'DATABASE_URL must be a valid PostgreSQL connection string'
        ),
      DATABASE_URL_UNPOOLED: z.string().trim().url().optional(),

      // Neon Auth
      NEON_AUTH_BASE_URL: z.string().trim().url('NEON_AUTH_BASE_URL must be a valid URL'),
      NEON_AUTH_JWKS_URL: z.string().trim().url('NEON_AUTH_JWKS_URL must be a valid URL'),

      // Neon Object Storage (S3-compatible)
      AWS_ACCESS_KEY_ID: z.string().trim().min(1, 'AWS_ACCESS_KEY_ID is required'),
      AWS_SECRET_ACCESS_KEY: z.string().trim().min(1, 'AWS_SECRET_ACCESS_KEY is required'),
      AWS_ENDPOINT_URL_S3: z.string().trim().url('AWS_ENDPOINT_URL_S3 must be a valid URL'),
      AWS_REGION: z.string().trim().min(1, 'AWS_REGION is required'),
      NEON_STORAGE_BUCKET: z.string().trim().min(1).default('upload'),

      // App & Telegram
      PORT: z.coerce.number().int().min(1).max(65535).default(3000),
      RETENTION_HOURS: z.coerce.number().int().min(1).max(8760).default(72),
      APP_URL: z.string().trim().optional(),
      TELEGRAM_BOT_TOKEN: z.string().trim().optional(),
      TELEGRAM_WEBHOOK_SECRET: z.string().trim().optional(),
      TELEGRAM_MINI_APP_URL: z.string().trim().optional(),
      ADMIN_EMAILS: z.string().trim().optional(),
      ADMIN_TELEGRAM_IDS: z.string().trim().optional(),
    },
    clientPrefix: 'VITE_',
    client: {
      VITE_NEON_AUTH_URL: z.string().trim().url('VITE_NEON_AUTH_URL must be a valid URL'),
    },
    runtimeEnv: rawEnv,
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      const details = issues
        .map((issue) => `${issue.path?.join('.') || 'env'}: ${issue.message}`)
        .join('; ');
      throw new Error(`Invalid environment configuration: ${details}`);
    },
  });
}

export type AppEnv = ReturnType<typeof validateEnv>;
