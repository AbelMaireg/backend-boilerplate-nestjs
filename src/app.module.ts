import { Module } from '@nestjs/common';
import { ConfigModule } from 'config/config';
import { LoggerModule } from 'logger/logger';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

@Module({
  imports: [
    ConfigModule.forRoot(),
    LoggerModule.forRootAsync({
      useFactory: () => ({
        filePath: process.env.LOG_FILE_PATH ?? 'logs/app.log',
        level: process.env.LOG_LEVEL ?? 'info',
        serviceName: process.env.SERVICE_NAME ?? 'boilerplate',
        console:
          (process.env.LOG_CONSOLE ??
            (process.env.NODE_ENV === 'production' ? 'false' : 'true')) ===
          'true',
      }),
    }),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
