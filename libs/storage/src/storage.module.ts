import {
  BadRequestException,
  Module,
  type DynamicModule,
} from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { ConfigurationError } from 'common/common';
import { ConfigModule, ConfigService } from 'config/config';
import type { Options as MulterOptions } from 'multer';
import { LocalStorageDriver } from './drivers/local-storage.driver.js';
import { S3StorageDriver } from './drivers/s3-storage.driver.js';
import type { StorageDriver } from './interfaces/storage-driver.interface.js';
import type {
  StorageModuleAsyncOptions,
  StorageModuleOptions,
} from './storage-module-options.interface.js';
import { StorageController } from './storage.controller.js';
import { StorageService } from './storage.service.js';
import { STORAGE_DRIVER, STORAGE_MODULE_OPTIONS } from './storage.tokens.js';

@Module({})
export class StorageModule {
  static forRoot(): DynamicModule {
    return this.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        driver: config.get('storage.driver'),
        baseUrl: config.get('storage.baseUrl'),
        maxFileSize: config.get('storage.maxFileSize'),
        allowedMimeTypes: config.get('storage.allowedMimeTypes'),
        defaultLinkExpiresIn: config.get('storage.defaultLinkExpiresIn'),
        local: {
          root: config.get('storage.localRoot'),
          signingSecret: config.get('storage.localSigningSecret'),
        },
        s3: {
          bucket: config.get('storage.s3Bucket'),
          region: config.get('storage.s3Region'),
          accessKeyId: config.get('storage.s3AccessKeyId'),
          secretAccessKey: config.get('storage.s3SecretAccessKey'),
          endpoint: config.get('storage.s3Endpoint'),
          forcePathStyle: config.get('storage.s3ForcePathStyle'),
        },
      }),
      inject: [ConfigService],
    });
  }

  static forRootAsync(options: StorageModuleAsyncOptions): DynamicModule {
    return {
      module: StorageModule,
      imports: [
        ...(options.imports ?? []),
        MulterModule.registerAsync({
          imports: options.imports ?? [],
          useFactory: async (...args: unknown[]): Promise<MulterOptions> => {
            const opts = await options.useFactory(...args);
            return {
              limits: { fileSize: opts.maxFileSize },
              fileFilter: (_req, file, callback) => {
                if (
                  opts.allowedMimeTypes.length > 0 &&
                  !opts.allowedMimeTypes.includes(file.mimetype)
                ) {
                  callback(
                    new BadRequestException(
                      `file type ${file.mimetype} is not allowed`,
                    ),
                  );
                  return;
                }
                callback(null, true);
              },
            };
          },
          inject: options.inject ?? [],
        }),
      ],
      controllers: [StorageController],
      providers: [
        {
          provide: STORAGE_MODULE_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        {
          provide: STORAGE_DRIVER,
          useFactory: (opts: StorageModuleOptions): StorageDriver =>
            StorageModule.createDriver(opts),
          inject: [STORAGE_MODULE_OPTIONS],
        },
        StorageService,
      ],
      exports: [StorageService],
    };
  }

  private static createDriver(opts: StorageModuleOptions): StorageDriver {
    if (opts.driver === 's3') {
      if (!opts.s3)
        throw new ConfigurationError('Missing S3 storage configuration');
      return new S3StorageDriver({
        ...opts.s3,
        defaultLinkExpiresIn: opts.defaultLinkExpiresIn,
      });
    }

    if (!opts.local)
      throw new ConfigurationError('Missing local storage configuration');
    return new LocalStorageDriver({
      ...opts.local,
      baseUrl: opts.baseUrl,
      defaultLinkExpiresIn: opts.defaultLinkExpiresIn,
    });
  }
}
