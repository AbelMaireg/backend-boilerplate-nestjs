import type { AppConfig } from './app.config.js';
import type { LoggerConfig } from './logger.config.js';

export interface AppConfigSchema {
  app: AppConfig;
  logger: LoggerConfig;
}
