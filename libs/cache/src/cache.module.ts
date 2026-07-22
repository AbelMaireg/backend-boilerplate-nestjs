import { Global, Module, type DynamicModule } from '@nestjs/common';
import { ConfigurationError } from 'common/common';
import { ConfigModule, ConfigService } from 'config/config';
import { LoggerService } from 'logger/logger';
import type {
  CacheModuleAsyncOptions,
  CacheModuleOptions,
} from './cache-module-options.interface.js';
import { CacheService } from './cache.service.js';
import { CACHE_MODULE_OPTIONS, CACHE_STORE_REGISTRY } from './cache.tokens.js';
import { MemoryCacheStore } from './drivers/memory-cache.driver.js';
import { RedisCacheStore } from './drivers/redis-cache.driver.js';
import { CacheRepository } from './repositories/cache.repository.js';

@Global()
@Module({})
export class CacheModule {
  static forRoot(): DynamicModule {
    return this.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService): CacheModuleOptions => {
        const driver = config.get('cache.driver');
        // Provisioned whenever CACHE_DRIVER=redis OR another module (e.g. rate-limit) needs a
        // redis store, even when it isn't this app's default cache driver.
        const needsRedis =
          driver === 'redis' || config.get('rateLimit.driver') === 'redis';
        return {
          default: driver,
          prefix: config.get('cache.prefix'),
          defaultTtl: config.get('cache.defaultTtl'),
          logHits: config.get('cache.logHits'),
          memory: { maxItems: config.get('cache.memoryMaxItems') },
          redis: needsRedis
            ? {
                url: config.get('cache.redisUrl'),
                host: config.get('cache.redisHost'),
                port: config.get('cache.redisPort'),
                password: config.get('cache.redisPassword'),
                db: config.get('cache.redisDb'),
              }
            : undefined,
        };
      },
      inject: [ConfigService],
    });
  }

  static forRootAsync(options: CacheModuleAsyncOptions): DynamicModule {
    return {
      module: CacheModule,
      imports: options.imports ?? [],
      providers: [
        {
          provide: CACHE_MODULE_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        {
          provide: CACHE_STORE_REGISTRY,
          useFactory: (opts: CacheModuleOptions, logger: LoggerService) =>
            CacheModule.createRegistry(opts, logger),
          inject: [CACHE_MODULE_OPTIONS, LoggerService],
        },
        CacheService,
      ],
      exports: [CacheService],
    };
  }

  private static createRegistry(
    opts: CacheModuleOptions,
    logger: LoggerService,
  ): Map<string, CacheRepository> {
    const registry = new Map<string, CacheRepository>();
    const repoOptions = (storeName: string) => ({
      storeName,
      defaultTtl: opts.defaultTtl,
      logHits: opts.logHits,
    });

    if (opts.memory) {
      registry.set(
        'memory',
        new CacheRepository(
          new MemoryCacheStore(opts.prefix, opts.memory),
          logger,
          repoOptions('memory'),
        ),
      );
    }

    if (opts.redis) {
      registry.set(
        'redis',
        new CacheRepository(
          new RedisCacheStore(opts.prefix, opts.redis),
          logger,
          repoOptions('redis'),
        ),
      );
    }

    if (!registry.has(opts.default)) {
      throw new ConfigurationError(
        `Default cache store [${opts.default}] is not configured`,
      );
    }

    return registry;
  }
}
