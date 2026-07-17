import { IsString, MinLength } from 'class-validator';

export class AuthConfig {
  @IsString()
  @MinLength(32)
  secret!: string;

  @IsString()
  baseUrl!: string;

  @IsString({ each: true })
  trustedOrigins!: string[];
}

export function loadAuthConfig(env: NodeJS.ProcessEnv): AuthConfig {
  const config = new AuthConfig();
  config.secret = env.BETTER_AUTH_SECRET ?? '';
  config.baseUrl = env.BETTER_AUTH_URL ?? 'http://localhost:3000';
  config.trustedOrigins = (env.BETTER_AUTH_TRUSTED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return config;
}
