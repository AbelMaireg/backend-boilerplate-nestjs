import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalStorageDriver } from './local-storage.driver.js';

describe('LocalStorageDriver', () => {
  let root: string;
  let driver: LocalStorageDriver;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'storage-test-'));
    driver = new LocalStorageDriver({
      root,
      baseUrl: 'http://localhost:3000',
      signingSecret: 'secret',
      defaultLinkExpiresIn: 60,
    });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('writes the file to disk under a cuid2-based key', async () => {
    const stored = await driver.upload({
      buffer: Buffer.from('hello'),
      originalName: 'greeting.txt',
      mimeType: 'text/plain',
      size: 5,
    });

    expect(stored.key.endsWith('.txt')).toBe(true);
    const written = await readFile(join(root, stored.key), 'utf8');
    expect(written).toBe('hello');
  });

  it('round-trips upload and download', async () => {
    const stored = await driver.upload({
      buffer: Buffer.from('hello'),
      originalName: 'greeting.txt',
      mimeType: 'text/plain',
      size: 5,
    });

    const download = await driver.download(stored.key);
    expect(download.mimeType).toBe('text/plain');
    expect(download.size).toBe(5);

    const chunks: Buffer[] = [];
    for await (const chunk of download.stream) chunks.push(chunk as Buffer);
    expect(Buffer.concat(chunks).toString('utf8')).toBe('hello');
  });

  it('produces a signed url that verifies for the correct key only', async () => {
    const url = await driver.getSignedUrl('some-key.txt', 60);
    const token = new URL(url).searchParams.get('token')!;

    expect(driver.verifyAccessToken('some-key.txt', token)).toBe(true);
    expect(driver.verifyAccessToken('other-key.txt', token)).toBe(false);
    expect(driver.verifyAccessToken('some-key.txt', 'garbage')).toBe(false);
  });

  it('rejects an expired signed token', async () => {
    const url = await driver.getSignedUrl('some-key.txt', -1);
    const token = new URL(url).searchParams.get('token')!;

    expect(driver.verifyAccessToken('some-key.txt', token)).toBe(false);
  });
});
