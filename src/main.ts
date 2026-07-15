import { NestFactory } from '@nestjs/core';
import { ConfigService } from 'config/config';
import { LoggerService } from 'logger/logger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(LoggerService));
  app.enableShutdownHooks();
  await app.listen(app.get(ConfigService).get('app.port'));
}
await bootstrap();
