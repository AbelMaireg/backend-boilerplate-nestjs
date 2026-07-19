import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateIf,
} from 'class-validator';

export type CacheDriverType = 'memory' | 'redis';

export class CacheConfig {
  @IsIn(['memory', 'redis'])
  driver!: CacheDriverType;

  @IsString()
  prefix!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  defaultTtl?: number;

  @IsBoolean()
  logHits!: boolean;

  @IsInt()
  @Min(0)
  memoryMaxItems!: number;

  @ValidateIf(
    (config: CacheConfig) => config.driver === 'redis' && !config.redisUrl,
  )
  @IsString()
  redisHost!: string;

  @ValidateIf(
    (config: CacheConfig) => config.driver === 'redis' && !config.redisUrl,
  )
  @IsInt()
  @Min(1)
  redisPort!: number;

  @IsOptional()
  @IsString()
  redisUrl?: string;

  @IsOptional()
  @IsString()
  redisPassword?: string;

  @IsInt()
  @Min(0)
  redisDb!: number;
}

export function loadCacheConfig(env: NodeJS.ProcessEnv): CacheConfig {
  const config = new CacheConfig();
  config.driver = (env.CACHE_DRIVER as CacheDriverType) ?? 'memory';
  config.prefix = env.CACHE_PREFIX ?? 'boilerplate_cache';
  config.defaultTtl = env.CACHE_DEFAULT_TTL
    ? Number(env.CACHE_DEFAULT_TTL)
    : undefined;
  config.logHits = env.CACHE_LOG_HITS === 'true';
  config.memoryMaxItems = Number(env.CACHE_MEMORY_MAX_ITEMS ?? 0);
  config.redisUrl = env.CACHE_REDIS_URL;
  config.redisHost = env.CACHE_REDIS_HOST ?? 'localhost';
  config.redisPort = Number(env.CACHE_REDIS_PORT ?? 6379);
  config.redisPassword = env.CACHE_REDIS_PASSWORD;
  config.redisDb = Number(env.CACHE_REDIS_DB ?? 0);
  return config;
}
