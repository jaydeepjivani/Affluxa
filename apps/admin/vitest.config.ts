import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    env: {
      // Keep unit tests on ADR memory stores even if the shell exported live flags.
      // Live smoke scripts set AFFLUXA_LIVE_STORE_TESTS=1 which wins in hasServiceRoleConfigured().
      AFFLUXA_FORCE_MEMORY_STORES:
        process.env.AFFLUXA_LIVE_STORE_TESTS === '1' ? '0' : '1',
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@affluxa/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
});
