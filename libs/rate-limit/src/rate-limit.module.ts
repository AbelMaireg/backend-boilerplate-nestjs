import { Global, Module, type DynamicModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CacheModule } from 'cache/cache';
import { ConfigModule, ConfigService } from 'config/config';
import type {
  RateLimitModuleAsyncOptions,
  RateLimitModuleOptions,
} from './rate-limit-module-options.interface.js';
import { RateLimitGuard } from './rate-limit.guard.js';
import { RateLimiterService } from './rate-limit.service.js';
import { RATE_LIMIT_MODULE_OPTIONS } from './rate-limit.tokens.js';

@Global()
@Module({})
export class RateLimitModule {
  static forRoot(): DynamicModule {
    return this.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService): RateLimitModuleOptions => ({
        driver: config.get('rateLimit.driver'),
        prefix: config.get('rateLimit.prefix'),
        points: config.get('rateLimit.points'),
        duration: config.get('rateLimit.duration'),
      }),
      inject: [ConfigService],
    });
  }

  static forRootAsync(options: RateLimitModuleAsyncOptions): DynamicModule {
    return {
      module: RateLimitModule,
      imports: [...(options.imports ?? []), CacheModule],
      providers: [
        {
          provide: RATE_LIMIT_MODULE_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        RateLimiterService,
        { provide: APP_GUARD, useClass: RateLimitGuard },
      ],
      exports: [RateLimiterService],
    };
  }
}
