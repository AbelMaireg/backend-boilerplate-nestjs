import { Module } from '@nestjs/common';
import { ConfigModule } from 'config/config';
import { LoggerModule } from 'logger/logger';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

@Module({
  imports: [ConfigModule.forRoot(), LoggerModule.forRoot()],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
