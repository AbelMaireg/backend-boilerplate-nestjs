import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateIf,
} from 'class-validator';

export type StorageDriverType = 'local' | 's3';

export class StorageConfig {
  @IsIn(['local', 's3'])
  driver!: StorageDriverType;

  @IsString()
  baseUrl!: string;

  @IsInt()
  @Min(1)
  maxFileSize!: number;

  @IsString({ each: true })
  allowedMimeTypes!: string[];

  @IsInt()
  @Min(1)
  defaultLinkExpiresIn!: number;

  @ValidateIf((config: StorageConfig) => config.driver === 'local')
  @IsString()
  localRoot!: string;

  @ValidateIf((config: StorageConfig) => config.driver === 'local')
  @IsString()
  localSigningSecret!: string;

  @ValidateIf((config: StorageConfig) => config.driver === 's3')
  @IsString()
  s3Bucket!: string;

  @ValidateIf((config: StorageConfig) => config.driver === 's3')
  @IsString()
  s3Region!: string;

  @ValidateIf((config: StorageConfig) => config.driver === 's3')
  @IsString()
  s3AccessKeyId!: string;

  @ValidateIf((config: StorageConfig) => config.driver === 's3')
  @IsString()
  s3SecretAccessKey!: string;

  @IsOptional()
  @IsString()
  s3Endpoint?: string;

  @IsOptional()
  s3ForcePathStyle?: boolean;
}

export function loadStorageConfig(env: NodeJS.ProcessEnv): StorageConfig {
  const config = new StorageConfig();
  config.driver = (env.STORAGE_DRIVER as StorageDriverType) ?? 'local';
  config.baseUrl = env.STORAGE_BASE_URL ?? 'http://localhost:3000';
  config.maxFileSize = Number(env.STORAGE_MAX_FILE_SIZE ?? 10 * 1024 * 1024);
  config.allowedMimeTypes = (env.STORAGE_ALLOWED_MIME_TYPES ?? '')
    .split(',')
    .map((mimeType) => mimeType.trim())
    .filter(Boolean);
  config.defaultLinkExpiresIn = Number(
    env.STORAGE_DEFAULT_LINK_EXPIRES_IN ?? 7 * 24 * 60 * 60,
  );
  config.localRoot = env.STORAGE_LOCAL_ROOT ?? 'storage/uploads';
  config.localSigningSecret = env.STORAGE_LOCAL_SIGNING_SECRET ?? '';
  config.s3Bucket = env.STORAGE_S3_BUCKET ?? '';
  config.s3Region = env.STORAGE_S3_REGION ?? '';
  config.s3AccessKeyId = env.STORAGE_S3_ACCESS_KEY_ID ?? '';
  config.s3SecretAccessKey = env.STORAGE_S3_SECRET_ACCESS_KEY ?? '';
  config.s3Endpoint = env.STORAGE_S3_ENDPOINT;
  config.s3ForcePathStyle = env.STORAGE_S3_FORCE_PATH_STYLE === 'true';
  return config;
}
