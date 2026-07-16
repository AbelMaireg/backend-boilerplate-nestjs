import { NestFactory } from '@nestjs/core';
import { ConfigService } from 'config/config';
import { LoggerService } from 'logger/logger';
import { setupApiDocs } from 'docs/docs';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(LoggerService));
  app.enableShutdownHooks();

  setupApiDocs(app);

  await app.listen(app.get(ConfigService).get('app.port'));
}
await bootstrap();
