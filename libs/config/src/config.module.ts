import { Global, Module, type DynamicModule } from '@nestjs/common';
import { LoggerService } from 'logger/logger';
import { CONFIG } from './config.tokens.js';
import { ConfigService } from './config.service.js';
import { validateConfig } from './validate-config.js';

@Global()
@Module({})
export class ConfigModule {
  static forRoot(): DynamicModule {
    return {
      module: ConfigModule,
      providers: [
        {
          provide: CONFIG,
          useFactory: (logger: LoggerService) => {
            try {
              return validateConfig(process.env);
            } catch (err) {
              const message = err instanceof Error ? err.message : String(err);
              const stack = err instanceof Error ? err.stack : undefined;
              logger.error(message, stack, 'ConfigModule');
              throw err;
            }
          },
          inject: [LoggerService],
        },
        ConfigService,
      ],
      exports: [ConfigService],
    };
  }
}
