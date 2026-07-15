import { Global, Module, type DynamicModule } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { LOGGER_MODULE_OPTIONS } from './logger.tokens.js';
import type { LoggerModuleAsyncOptions } from './logger-module-options.interface.js';
import { LoggerService } from './logger.service.js';
import { LoggerContextStore } from './logger-context.store.js';
import { PinoTransportRef } from './pino-transport.ref.js';
import { pinoLoggerProvider } from './pino-logger.provider.js';
import { LoggingInterceptor } from './logging.interceptor.js';

@Global()
@Module({})
export class LoggerModule {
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
      exports: [LoggerService],
    };
  }
}
