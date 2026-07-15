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

  it('appends a pretty console target when console is enabled', () => {
    const targets = buildPinoTargets({
      filePath: 'logs/app.log',
      console: true,
    });

    expect(targets).toHaveLength(2);
    expect(targets[1]).toEqual({
      target: 'pino-pretty',
      level: 'info',
      options: {
        destination: 1,
        colorize: true,
        translateTime: 'SYS:standard',
        singleLine: true,
      },
    });
  });

  it('omits the console target when console is disabled or unset', () => {
    const targets = buildPinoTargets({ filePath: 'logs/app.log' });
    expect(targets).toHaveLength(1);
  });
});
