import { IsIn, IsInt, IsString, Min } from 'class-validator';
import type { CacheDriverType } from './cache.config.js';

export class RateLimitConfig {
  @IsIn(['memory', 'redis'])
  driver!: CacheDriverType;

  @IsString()
  prefix!: string;

  @IsInt()
  @Min(1)
  points!: number;

  @IsInt()
  @Min(1)
  duration!: number;
}

export function loadRateLimitConfig(env: NodeJS.ProcessEnv): RateLimitConfig {
  const config = new RateLimitConfig();
  config.driver = (env.RATE_LIMIT_DRIVER as CacheDriverType) ?? 'memory';
  config.prefix = env.RATE_LIMIT_PREFIX ?? 'rl:';
  config.points = Number(env.RATE_LIMIT_POINTS ?? 100);
  config.duration = Number(env.RATE_LIMIT_DURATION ?? 60);
  return config;
}
