import type { AppConfig } from './app.config.js';
import type { LoggerConfig } from './logger.config.js';
import type { DocsConfig } from './docs.config.js';
import type { StorageConfig } from './storage.config.js';
import type { DatabaseConfig } from './database.config.js';
import type { AuthConfig } from './auth.config.js';
import type { CacheConfig } from './cache.config.js';
import type { RateLimitConfig } from './rate-limit.config.js';

export interface AppConfigSchema {
  app: AppConfig;
  logger: LoggerConfig;
  docs: DocsConfig;
  storage: StorageConfig;
  database: DatabaseConfig;
  auth: AuthConfig;
  cache: CacheConfig;
  rateLimit: RateLimitConfig;
}
