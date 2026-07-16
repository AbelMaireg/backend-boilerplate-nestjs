import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { LocalStorageDriver } from './drivers/local-storage.driver.js';
import type { StorageDriver } from './interfaces/storage-driver.interface.js';
import { StorageService } from './storage.service.js';
import { STORAGE_DRIVER } from './storage.tokens.js';

describe('StorageService', () => {
  let service: StorageService;
  let driver: {
    [K in keyof StorageDriver]: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    driver = {
      upload: vi.fn(),
      download: vi.fn(),
      getUrl: vi.fn(),
      getSignedUrl: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StorageService,
        { provide: STORAGE_DRIVER, useValue: driver },
      ],
    }).compile();

    service = module.get<StorageService>(StorageService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('delegates upload to the configured driver', async () => {
    const stored = {
      key: 'abc.png',
      originalName: 'a.png',
      mimeType: 'image/png',
      size: 1,
    };
    driver.upload.mockResolvedValue(stored);

    const input = {
      buffer: Buffer.from('x'),
      originalName: 'a.png',
      mimeType: 'image/png',
      size: 1,
    };
    await expect(service.upload(input)).resolves.toEqual(stored);
    expect(driver.upload).toHaveBeenCalledWith(input);
  });

  it('delegates getLink to the driver getUrl method', async () => {
    driver.getUrl.mockResolvedValue('https://example.com/abc.png');
    await expect(service.getLink('abc.png')).resolves.toBe(
      'https://example.com/abc.png',
    );
    expect(driver.getUrl).toHaveBeenCalledWith('abc.png');
  });

  it('delegates getExpiringLink to the driver getSignedUrl method', async () => {
    driver.getSignedUrl.mockResolvedValue('https://example.com/abc.png?sig=1');
    await expect(service.getExpiringLink('abc.png', 60)).resolves.toBe(
      'https://example.com/abc.png?sig=1',
    );
    expect(driver.getSignedUrl).toHaveBeenCalledWith('abc.png', 60);
  });

  it('throws when verifying a local access token against a non-local driver', () => {
    expect(() => service.verifyLocalAccessToken('abc.png', 'token')).toThrow(
      NotFoundException,
    );
  });

  it('delegates local access token verification to a local driver', async () => {
    const localDriver = new LocalStorageDriver({
      root: '/tmp/does-not-matter',
      baseUrl: 'http://localhost:3000',
      signingSecret: 'secret',
      defaultLinkExpiresIn: 60,
    });
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StorageService,
        { provide: STORAGE_DRIVER, useValue: localDriver },
      ],
    }).compile();
    const localService = module.get<StorageService>(StorageService);

    const url = await localDriver.getSignedUrl('abc.png', 60);
    const token = new URL(url).searchParams.get('token')!;

    expect(localService.verifyLocalAccessToken('abc.png', token)).toBe(true);
    expect(localService.verifyLocalAccessToken('other.png', token)).toBe(false);
  });
});
