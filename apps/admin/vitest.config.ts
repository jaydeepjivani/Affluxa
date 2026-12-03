import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    env: {
      AFFLUXA_FORCE_MEMORY_STORES:
        process.env.AFFLUXA_LIVE_STORE_TESTS === '1' ? '0' : '1',
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@affluxa/shared/tracking-domains': path.resolve(__dirname, '../../packages/shared/src/tracking-domains.ts'),
      '@affluxa/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
      '@affluxa/ui': path.resolve(__dirname, '../../packages/ui/src/index.ts'),
    },
  },
});
