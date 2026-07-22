import { validateSync } from 'class-validator';
import { loadAppConfig } from './app.config.js';
import { loadLoggerConfig } from './logger.config.js';
import { loadDocsConfig } from './docs.config.js';
import { loadStorageConfig } from './storage.config.js';
import { loadDatabaseConfig } from './database.config.js';
import { loadAuthConfig } from './auth.config.js';
import { loadCacheConfig } from './cache.config.js';
import { loadRateLimitConfig } from './rate-limit.config.js';
import {
  ConfigValidationError,
  toFieldErrors,
  type ConfigFieldError,
} from './config-validation.error.js';
import type { AppConfigSchema } from './config.schema.js';

export function validateConfig(env: NodeJS.ProcessEnv): AppConfigSchema {
  const errors: ConfigFieldError[] = [];

  const app = loadAppConfig(env);
  errors.push(...toFieldErrors('app', validateSync(app)));

  const logger = loadLoggerConfig(env);
  errors.push(...toFieldErrors('logger', validateSync(logger)));

  const docs = loadDocsConfig(env);
  errors.push(...toFieldErrors('docs', validateSync(docs)));

  const storage = loadStorageConfig(env);
  errors.push(...toFieldErrors('storage', validateSync(storage)));

  const database = loadDatabaseConfig(env);
  errors.push(...toFieldErrors('database', validateSync(database)));

  const auth = loadAuthConfig(env);
  errors.push(...toFieldErrors('auth', validateSync(auth)));

  const cache = loadCacheConfig(env);
  errors.push(...toFieldErrors('cache', validateSync(cache)));

  const rateLimit = loadRateLimitConfig(env);
  errors.push(...toFieldErrors('rateLimit', validateSync(rateLimit)));

  if (errors.length > 0) throw new ConfigValidationError(errors);

  return Object.freeze({
    app,
    logger,
    docs,
    storage,
    database,
    auth,
    cache,
    rateLimit,
  });
}
