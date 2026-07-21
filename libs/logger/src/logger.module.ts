import { Global, Module, type DynamicModule } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigService } from 'config/config';
import { LOGGER_MODULE_OPTIONS, PINO_LOGGER } from './logger.tokens.js';
import type { LoggerModuleAsyncOptions } from './logger-module-options.interface.js';
import { LoggerService } from './logger.service.js';
import { LoggerContextStore } from './logger-context.store.js';
import { PinoTransportRef } from './pino-transport.ref.js';
import { pinoLoggerProvider } from './pino-logger.provider.js';
import { LoggingInterceptor } from './logging.interceptor.js';

@Global()
@Module({})
export class LoggerModule {
  static forRoot(): DynamicModule {
    return this.forRootAsync({
      useFactory: (config: ConfigService) => ({
        filePath: config.get('logger.filePath'),
        level: config.get('logger.level'),
        serviceName: config.get('logger.serviceName'),
        console: config.get('logger.console'),
      }),
      inject: [ConfigService],
    });
  }

  static forRootAsync(options: LoggerModuleAsyncOptions): DynamicModule {
    return {
      module: LoggerModule,
      imports: options.imports ?? [],
      providers: [
        {
          provide: LOGGER_MODULE_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        PinoTransportRef,
        pinoLoggerProvider,
        LoggerContextStore,
        LoggerService,
        { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
      ],
      // LoggerContextStore and PINO_LOGGER are exported for cross-cutting infrastructure that has
      // to reach the wide event directly (e.g. common's AllExceptionsFilter). Feature code should
      // use LoggerService.addContext instead.
      exports: [LoggerService, LoggerContextStore, PINO_LOGGER],
    };
  }
}
