import { NestFactory } from '@nestjs/core';
import { ConfigService } from 'config/config';
import { LoggerService } from 'logger/logger';
import { setupApiDocs } from 'docs/docs';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(LoggerService));
  app.enableShutdownHooks();

  const config = app.get(ConfigService);
  setupApiDocs(app, {
    title: config.get('docs.title'),
    description: config.get('docs.description'),
    version: config.get('docs.version'),
    openApiPath: config.get('docs.openApiPath'),
    docsPath: config.get('docs.docsPath'),
  });

  await app.listen(config.get('app.port'));
}
await bootstrap();
