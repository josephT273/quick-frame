import { defineConfig } from '@neon/config/v1';

export default defineConfig({
  auth: true,
  buckets: {
    upload: {
      access: 'public_read',
    },
  },
  functions: {
    cleanup: {
      name: 'nightly cleanup',
      source: 'src/functions/cleanup/index.ts',
    },
    pubapi: {
      name: 'publishing api',
      source: 'src/functions/pubapi/index.ts',
    },
  },
  triggers: {
    'nightly-cleanup': {
      type: 'schedule',
      function: 'cleanup',
      cron: '0 2 * * *',
    },
  },
});
