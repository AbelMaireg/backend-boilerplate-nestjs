import { Module } from '@nestjs/common';
import { CommonModule } from 'common/common';
import { ConfigModule } from 'config/config';
import { LoggerModule } from 'logger/logger';
import { DocsModule } from 'docs/docs';
import { StorageModule } from 'storage/storage';
import { DatabaseModule } from 'database/database';
import { AuthModule } from 'auth/auth';
import { CacheModule } from 'cache/cache';
import { RateLimitModule } from 'rate-limit/rate-limit';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

@Module({
  imports: [
    ConfigModule.forRoot(),
    LoggerModule.forRoot(),
    // Registers the global exception filter and ValidationPipe.
    CommonModule,
    DocsModule,
    StorageModule.forRoot(),
    DatabaseModule,
    AuthModule.forRoot(),
    CacheModule.forRoot(),
    // Registers the global rate-limit guard.
    RateLimitModule.forRoot(),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
