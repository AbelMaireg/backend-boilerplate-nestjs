import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { LocalStorageDriver } from './drivers/local-storage.driver.js';
import type {
  FileDownload,
  StorageDriver,
  StoredFile,
  UploadFileInput,
} from './interfaces/storage-driver.interface.js';
import { STORAGE_DRIVER } from './storage.tokens.js';

@Injectable()
export class StorageService {
  constructor(@Inject(STORAGE_DRIVER) private readonly driver: StorageDriver) {}

  upload(input: UploadFileInput): Promise<StoredFile> {
    return this.driver.upload(input);
  }

  download(key: string): Promise<FileDownload> {
    return this.driver.download(key);
  }

  getLink(key: string): Promise<string> {
    return this.driver.getUrl(key);
  }

  getExpiringLink(key: string, expiresInSeconds: number): Promise<string> {
    return this.driver.getSignedUrl(key, expiresInSeconds);
  }

  verifyLocalAccessToken(key: string, token: string): boolean {
    if (!(this.driver instanceof LocalStorageDriver)) {
      throw new NotFoundException('signed local access is not supported');
    }
    return this.driver.verifyAccessToken(key, token);
  }
}
