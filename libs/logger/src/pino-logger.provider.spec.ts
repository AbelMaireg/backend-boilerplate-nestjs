import { buildPinoTargets } from './pino-logger.provider.js';

describe('buildPinoTargets', () => {
  it('builds a single pino/file target with defaults', () => {
    const targets = buildPinoTargets({ filePath: 'logs/app.log' });

    expect(targets).toEqual([
      {
        target: 'pino/file',
        level: 'info',
        options: { destination: 'logs/app.log', mkdir: true },
      },
    ]);
  });

  it('reflects a custom level on the target', () => {
    const targets = buildPinoTargets({
      filePath: 'logs/app.log',
      level: 'debug',
    });

    expect(targets[0].level).toBe('debug');
  });
});
