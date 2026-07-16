import { extname } from 'node:path';
import type { Readable } from 'node:stream';
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createId } from '@paralleldrive/cuid2';
import type {
  FileDownload,
  StorageDriver,
  StoredFile,
  UploadFileInput,
} from '../interfaces/storage-driver.interface.js';

interface S3StorageDriverOptions {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string;
  forcePathStyle?: boolean;
  defaultLinkExpiresIn: number;
}

export class S3StorageDriver implements StorageDriver {
  private readonly client: S3Client;

  constructor(private readonly options: S3StorageDriverOptions) {
    this.client = new S3Client({
      region: options.region,
      endpoint: options.endpoint,
      forcePathStyle: options.forcePathStyle,
      credentials: {
        accessKeyId: options.accessKeyId,
        secretAccessKey: options.secretAccessKey,
      },
    });
  }

  async upload(input: UploadFileInput): Promise<StoredFile> {
    const key = `${createId()}${extname(input.originalName)}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.options.bucket,
        Key: key,
        Body: input.buffer,
        ContentType: input.mimeType,
      }),
    );
    return {
      key,
      originalName: input.originalName,
      mimeType: input.mimeType,
      size: input.size,
    };
  }

  async download(key: string): Promise<FileDownload> {
    const result = await this.client.send(
      new GetObjectCommand({ Bucket: this.options.bucket, Key: key }),
    );
    return {
      stream: result.Body as Readable,
      mimeType: result.ContentType ?? 'application/octet-stream',
      size: result.ContentLength ?? 0,
    };
  }

  async getUrl(key: string): Promise<string> {
    return this.getSignedUrl(key, this.options.defaultLinkExpiresIn);
  }

  async getSignedUrl(key: string, expiresInSeconds: number): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.options.bucket, Key: key }),
      { expiresIn: expiresInSeconds },
    );
  }
}
