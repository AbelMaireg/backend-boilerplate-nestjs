import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      'common/common/': fileURLToPath(
        new URL('./libs/common/src/', import.meta.url),
      ),
      'common/common': fileURLToPath(
        new URL('./libs/common/src/index.ts', import.meta.url),
      ),
      'config/config': fileURLToPath(
        new URL('./libs/config/src/index.ts', import.meta.url),
      ),
      'logger/logger': fileURLToPath(
        new URL('./libs/logger/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
  },
});
