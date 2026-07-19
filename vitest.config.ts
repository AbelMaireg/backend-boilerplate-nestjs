import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      'cache/cache': fileURLToPath(
        new URL('./libs/cache/src/index.ts', import.meta.url),
      ),
      'config/config': fileURLToPath(
        new URL('./libs/config/src/index.ts', import.meta.url),
      ),
      'logger/logger': fileURLToPath(
        new URL('./libs/logger/src/index.ts', import.meta.url),
      ),
      'storage/storage': fileURLToPath(
        new URL('./libs/storage/src/index.ts', import.meta.url),
      ),
      'database/database': fileURLToPath(
        new URL('./libs/database/src/index.ts', import.meta.url),
      ),
      'auth/auth': fileURLToPath(
        new URL('./libs/auth/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
  },
});
