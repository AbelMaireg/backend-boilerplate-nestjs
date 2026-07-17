import { Module, type DynamicModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from 'config/config';
import { DatabaseModule, PrismaService } from 'database/database';
import type {
  AuthModuleAsyncOptions,
  AuthModuleOptions,
} from './auth-module-options.interface.js';
import { createAuthInstance } from './auth-instance.factory.js';
import { AUTH_INSTANCE, AUTH_MODULE_OPTIONS } from './auth.tokens.js';
import { AuthGuard } from './auth.guard.js';

@Module({})
export class AuthModule {
  static forRoot(): DynamicModule {
    return this.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        secret: config.get('auth.secret'),
        baseUrl: config.get('auth.baseUrl'),
        trustedOrigins: config.get('auth.trustedOrigins'),
      }),
      inject: [ConfigService],
    });
  }

  static forRootAsync(options: AuthModuleAsyncOptions): DynamicModule {
    return {
      module: AuthModule,
      imports: [...(options.imports ?? []), DatabaseModule],
      providers: [
        {
          provide: AUTH_MODULE_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        {
          provide: AUTH_INSTANCE,
          useFactory: (opts: AuthModuleOptions, prisma: PrismaService) =>
            createAuthInstance(prisma, opts),
          inject: [AUTH_MODULE_OPTIONS, PrismaService],
        },
        AuthGuard,
      ],
      exports: [AUTH_INSTANCE, AuthGuard],
    };
  }
}
