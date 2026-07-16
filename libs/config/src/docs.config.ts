import { IsString } from 'class-validator';

export class DocsConfig {
  @IsString()
  title!: string;

  @IsString()
  description!: string;

  @IsString()
  version!: string;

  @IsString()
  openApiPath!: string;

  @IsString()
  docsPath!: string;
}

export function loadDocsConfig(env: NodeJS.ProcessEnv): DocsConfig {
  const config = new DocsConfig();
  config.title = env.DOCS_TITLE ?? 'API Docs';
  config.description = env.DOCS_DESCRIPTION ?? '';
  config.version = env.DOCS_VERSION ?? '1.0';
  config.openApiPath = env.DOCS_OPENAPI_PATH ?? '/openapi.json';
  config.docsPath = env.DOCS_PATH ?? '/docs';
  return config;
}
