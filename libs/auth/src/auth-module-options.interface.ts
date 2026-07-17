import type {
  InjectionToken,
  ModuleMetadata,
  OptionalFactoryDependency,
} from '@nestjs/common';

export interface AuthModuleOptions {
  secret: string;
  baseUrl: string;
  trustedOrigins: string[];
}

export interface AuthModuleAsyncOptions extends Pick<
  ModuleMetadata,
  'imports'
> {
  useFactory: (
    ...args: any[]
  ) => AuthModuleOptions | Promise<AuthModuleOptions>;
  inject?: Array<InjectionToken | OptionalFactoryDependency>;
}
