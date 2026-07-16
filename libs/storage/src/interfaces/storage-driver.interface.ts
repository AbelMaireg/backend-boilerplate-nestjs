import type { Readable } from 'node:stream';

export interface UploadFileInput {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  size: number;
}

export interface StoredFile {
  key: string;
  originalName: string;
  mimeType: string;
  size: number;
}

export interface FileDownload {
  stream: Readable;
  mimeType: string;
  size: number;
}

export interface StorageDriver {
  upload(input: UploadFileInput): Promise<StoredFile>;
  download(key: string): Promise<FileDownload>;
  getUrl(key: string): Promise<string>;
  getSignedUrl(key: string, expiresInSeconds: number): Promise<string>;
}
