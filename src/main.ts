import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import express from 'express';
import { ConfigService } from 'config/config';
import { LoggerService } from 'logger/logger';
import { setupApiDocs } from 'docs/docs';
import { AUTH_INSTANCE, type AuthInstance } from 'auth/auth';
import { toNodeHandler } from 'better-auth/node';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    bodyParser: false, // Better Auth needs the raw, un-parsed request body
  });
  app.useLogger(app.get(LoggerService));
  app.enableShutdownHooks();

  const auth = app.get<AuthInstance>(AUTH_INSTANCE);
  const httpAdapter = app.getHttpAdapter().getInstance();

  // Must be mounted BEFORE any JSON/urlencoded body parser.
  httpAdapter.all('/api/auth/*splat', toNodeHandler(auth));

  // Re-enable body parsing for every other route.
  httpAdapter.use(express.json());
  httpAdapter.use(express.urlencoded({ extended: true }));

  setupApiDocs(app);

  await app.listen(app.get(ConfigService).get('app.port'));
}
await bootstrap();
