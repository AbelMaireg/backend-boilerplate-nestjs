import { createHmac } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { createId } from '@paralleldrive/cuid2';
import type {
  FileDownload,
  StorageDriver,
  StoredFile,
  UploadFileInput,
} from '../interfaces/storage-driver.interface.js';

interface LocalStorageDriverOptions {
  root: string;
  baseUrl: string;
  signingSecret: string;
  defaultLinkExpiresIn: number;
}

interface FileMeta {
  originalName: string;
  mimeType: string;
  size: number;
}

interface AccessTokenPayload {
  key: string;
  exp: number;
}

export class LocalStorageDriver implements StorageDriver {
  constructor(private readonly options: LocalStorageDriverOptions) {}

  async upload(input: UploadFileInput): Promise<StoredFile> {
    await mkdir(this.options.root, { recursive: true });
    const key = `${createId()}${extname(input.originalName)}`;
    const meta: FileMeta = {
      originalName: input.originalName,
      mimeType: input.mimeType,
      size: input.size,
    };
    await writeFile(this.filePath(key), input.buffer);
    await writeFile(this.metaPath(key), JSON.stringify(meta));
    return { key, ...meta };
  }

  async download(key: string): Promise<FileDownload> {
    const meta = await this.readMeta(key);
    return {
      stream: createReadStream(this.filePath(key)),
      mimeType: meta.mimeType,
      size: meta.size,
    };
  }

  async getUrl(key: string): Promise<string> {
    return this.buildSignedUrl(key, this.options.defaultLinkExpiresIn);
  }

  async getSignedUrl(key: string, expiresInSeconds: number): Promise<string> {
    return this.buildSignedUrl(key, expiresInSeconds);
  }

  verifyAccessToken(key: string, token: string): boolean {
    const [payload, signature] = token.split('.');
    if (!payload || !signature || signature !== this.sign(payload)) {
      return false;
    }

    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as AccessTokenPayload;
    return decoded.key === key && decoded.exp > Date.now();
  }

  private buildSignedUrl(key: string, expiresInSeconds: number): string {
    const payloadJson: AccessTokenPayload = {
      key,
      exp: Date.now() + expiresInSeconds * 1000,
    };
    const payload = Buffer.from(JSON.stringify(payloadJson)).toString(
      'base64url',
    );
    const token = `${payload}.${this.sign(payload)}`;
    return `${this.options.baseUrl}/storage/files/${key}/access?token=${token}`;
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.options.signingSecret)
      .update(payload)
      .digest('base64url');
  }

  private async readMeta(key: string): Promise<FileMeta> {
    const raw = await readFile(this.metaPath(key), 'utf8');
    return JSON.parse(raw) as FileMeta;
  }

  private filePath(key: string): string {
    return join(this.options.root, key);
  }

  private metaPath(key: string): string {
    return join(this.options.root, `${key}.meta.json`);
  }
}
