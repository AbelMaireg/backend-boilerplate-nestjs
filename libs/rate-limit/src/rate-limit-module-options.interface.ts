import type {
  InjectionToken,
  ModuleMetadata,
  OptionalFactoryDependency,
} from '@nestjs/common';
import type { CacheDriverType } from 'config/config';

export interface RateLimitModuleOptions {
  /** Which CacheService store backs the counters. */
  driver: CacheDriverType;
  /** Key namespace applied within the shared cache, e.g. 'rl:'. */
  prefix: string;
  /** Default requests allowed per window. */
  points: number;
  /** Default window length, in seconds. */
  duration: number;
}

export interface RateLimitModuleAsyncOptions extends Pick<
  ModuleMetadata,
  'imports'
> {
  useFactory: (
    ...args: any[]
  ) => RateLimitModuleOptions | Promise<RateLimitModuleOptions>;
  inject?: Array<InjectionToken | OptionalFactoryDependency>;
}
