import type { AppConfig } from './app.config.js';
import type { LoggerConfig } from './logger.config.js';
import type { DocsConfig } from './docs.config.js';
import type { StorageConfig } from './storage.config.js';

export interface AppConfigSchema {
  app: AppConfig;
  logger: LoggerConfig;
  docs: DocsConfig;
  storage: StorageConfig;
}
