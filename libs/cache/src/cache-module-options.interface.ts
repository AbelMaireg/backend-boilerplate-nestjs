import type {
  InjectionToken,
  ModuleMetadata,
  OptionalFactoryDependency,
} from '@nestjs/common';
import type { CacheDriverType } from 'config/config';

export interface MemoryStoreOptions {
  /** Hard cap on stored entries; oldest are evicted first. 0 = unbounded. */
  maxItems: number;
}

export interface RedisStoreOptions {
  /** Full connection string (e.g. redis://user:pass@host:6379/0). Takes precedence over host/port. */
  url?: string;
  host: string;
  port: number;
  password?: string;
  db: number;
}

export interface CacheModuleOptions {
  /** Name of the store returned by the bare CacheService methods. */
  default: CacheDriverType;
  /** Key prefix applied by every store. */
  prefix: string;
  /** Default TTL (seconds) used by put/add/remember when none is passed. Undefined = forever. */
  defaultTtl?: number;
  /** When true, hit/miss/write/forget are recorded on the request wide event via LoggerService. */
  logHits: boolean;
  memory?: MemoryStoreOptions;
  redis?: RedisStoreOptions;
}

export interface CacheModuleAsyncOptions extends Pick<
  ModuleMetadata,
  'imports'
> {
  useFactory: (
    ...args: any[]
  ) => CacheModuleOptions | Promise<CacheModuleOptions>;
  inject?: Array<InjectionToken | OptionalFactoryDependency>;
}
