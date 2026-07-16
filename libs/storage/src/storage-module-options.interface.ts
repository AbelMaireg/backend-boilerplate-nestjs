import type {
  InjectionToken,
  ModuleMetadata,
  OptionalFactoryDependency,
} from '@nestjs/common';
import type { StorageDriverType } from 'config/config';

export interface LocalStorageOptions {
  root: string;
  signingSecret: string;
}

export interface S3StorageOptions {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string;
  forcePathStyle?: boolean;
}

export interface StorageModuleOptions {
  driver: StorageDriverType;
  baseUrl: string;
  maxFileSize: number;
  allowedMimeTypes: string[];
  defaultLinkExpiresIn: number;
  local?: LocalStorageOptions;
  s3?: S3StorageOptions;
}

export interface StorageModuleAsyncOptions extends Pick<
  ModuleMetadata,
  'imports'
> {
  useFactory: (
    ...args: any[]
  ) => StorageModuleOptions | Promise<StorageModuleOptions>;
  inject?: Array<InjectionToken | OptionalFactoryDependency>;
}
