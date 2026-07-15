import { validateSync } from 'class-validator';
import { loadAppConfig } from './app.config.js';
import { loadLoggerConfig } from './logger.config.js';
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

  if (errors.length > 0) throw new ConfigValidationError(errors);

  return Object.freeze({ app, logger });
}
