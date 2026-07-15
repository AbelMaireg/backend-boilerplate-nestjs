import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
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
