import { IsIn, IsInt, Max, Min } from 'class-validator';

export class AppConfig {
  @IsIn(['development', 'production', 'test'])
  nodeEnv!: 'development' | 'production' | 'test';

  @IsInt()
  @Min(0)
  @Max(65535)
  port!: number;
}

export function loadAppConfig(env: NodeJS.ProcessEnv): AppConfig {
  const config = new AppConfig();
  config.nodeEnv = (env.NODE_ENV as AppConfig['nodeEnv']) ?? 'development';
  config.port = Number(env.PORT ?? 3000);
  return config;
}
