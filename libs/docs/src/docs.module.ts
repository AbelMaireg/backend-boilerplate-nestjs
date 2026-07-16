import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from 'config/config';
import { DOCS_OPTIONS } from './docs.tokens.js';
import type { ApiDocsSetupOptions } from './docs.types.js';

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: DOCS_OPTIONS,
      useFactory: (config: ConfigService): ApiDocsSetupOptions => ({
        title: config.get('docs.title'),
        description: config.get('docs.description'),
        version: config.get('docs.version'),
        openApiPath: config.get('docs.openApiPath'),
        docsPath: config.get('docs.docsPath'),
      }),
      inject: [ConfigService],
    },
  ],
  exports: [DOCS_OPTIONS],
})
export class DocsModule {}
