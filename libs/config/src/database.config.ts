import { IsString } from 'class-validator';

export class DatabaseConfig {
  @IsString()
  url!: string;
}

export function loadDatabaseConfig(env: NodeJS.ProcessEnv): DatabaseConfig {
  const config = new DatabaseConfig();
  config.url = env.DATABASE_URL ?? '';
  return config;
}
