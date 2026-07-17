import { defineConfig, env } from 'prisma/config';

// Prisma's CLI evaluates this file in a context that doesn't reliably inherit Bun's
// automatic .env loading, so load it explicitly here.
process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
