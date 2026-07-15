import { IsBoolean, IsIn, IsString } from 'class-validator';

export class LoggerConfig {
  @IsString()
  filePath!: string;

  @IsIn(['fatal', 'error', 'warn', 'info', 'debug', 'trace'])
  level!: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace';

  @IsString()
  serviceName!: string;

  @IsBoolean()
  console!: boolean;
}

export function loadLoggerConfig(env: NodeJS.ProcessEnv): LoggerConfig {
  const config = new LoggerConfig();
  config.filePath = env.LOG_FILE_PATH ?? 'logs/app.log';
  config.level = (env.LOG_LEVEL as LoggerConfig['level']) ?? 'info';
  config.serviceName = env.SERVICE_NAME ?? 'boilerplate';
  config.console =
    (env.LOG_CONSOLE ?? (env.NODE_ENV === 'production' ? 'false' : 'true')) ===
    'true';
  return config;
}
