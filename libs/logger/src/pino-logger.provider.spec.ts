import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { buildPinoStreams } from './pino-logger.provider.js';

function tempLogPath(): string {
  return path.join(os.tmpdir(), `logger-test-${randomUUID()}.log`);
}

describe('buildPinoStreams', () => {
  it('builds a single file stream with defaults', () => {
    const streams = buildPinoStreams({ filePath: tempLogPath() });

    expect(streams).toHaveLength(1);
    expect(streams[0].level).toBe('info');
  });

  it('reflects a custom level on the stream', () => {
    const streams = buildPinoStreams({
      filePath: tempLogPath(),
      level: 'debug',
    });

    expect(streams[0].level).toBe('debug');
  });

  it('appends a pretty console stream when console is enabled', () => {
    const streams = buildPinoStreams({
      filePath: tempLogPath(),
      console: true,
    });

    expect(streams).toHaveLength(2);
    expect(streams[1].level).toBe('info');
  });

  it('omits the console stream when console is disabled or unset', () => {
    const streams = buildPinoStreams({ filePath: tempLogPath() });
    expect(streams).toHaveLength(1);
  });
});
