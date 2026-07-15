import type {
  ModuleMetadata,
  InjectionToken,
  OptionalFactoryDependency,
} from '@nestjs/common';

export interface LoggerModuleOptions {
  /** Path pino/file writes NDJSON lines to. Directory is created if missing. */
  filePath: string;
  /** pino level. Wide-events convention only meaningfully uses 'info' and 'error'. Default: 'info'. */
  level?: string;
  /** Stamped into every event's pino base as `service`. Default: 'app'. */
  serviceName?: string;
  /** Extra fields merged into pino's base (present on every line) - e.g. commit_hash, region, instance_id. */
  environment?: Record<string, unknown>;
  /** Also pretty-print every event to stdout (in addition to the file target). Default: false. */
  console?: boolean;
}

export interface LoggerModuleAsyncOptions extends Pick<
  ModuleMetadata,
  'imports'
> {
  useFactory: (
    ...args: any[]
  ) => LoggerModuleOptions | Promise<LoggerModuleOptions>;
  inject?: Array<InjectionToken | OptionalFactoryDependency>;
}
