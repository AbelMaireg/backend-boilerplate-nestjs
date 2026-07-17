import { validateConfig } from './validate-config.js';
import { ConfigValidationError } from './config-validation.error.js';

describe('validateConfig', () => {
  it('returns a typed, frozen config for a valid environment', () => {
    const config = validateConfig({
      NODE_ENV: 'production',
      PORT: '4000',
      LOG_FILE_PATH: 'logs/custom.log',
      LOG_LEVEL: 'debug',
      SERVICE_NAME: 'my-service',
      LOG_CONSOLE: 'true',
      BETTER_AUTH_SECRET: 'a'.repeat(32),
    });

    expect(config.app.nodeEnv).toBe('production');
    expect(config.app.port).toBe(4000);
    expect(config.logger.filePath).toBe('logs/custom.log');
    expect(config.logger.level).toBe('debug');
    expect(config.logger.serviceName).toBe('my-service');
    expect(config.logger.console).toBe(true);
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('falls back to defaults for unset env vars', () => {
    const config = validateConfig({ BETTER_AUTH_SECRET: 'a'.repeat(32) });
    expect(config.app.nodeEnv).toBe('development');
    expect(config.app.port).toBe(3000);
    expect(config.logger.filePath).toBe('logs/app.log');
    expect(config.logger.level).toBe('info');
    expect(config.logger.serviceName).toBe('boilerplate');
    expect(config.logger.console).toBe(true);
  });

  it('defaults console logging off in production when LOG_CONSOLE is unset', () => {
    const config = validateConfig({
      NODE_ENV: 'production',
      BETTER_AUTH_SECRET: 'a'.repeat(32),
    });
    expect(config.logger.console).toBe(false);
  });

  it('aggregates errors across every invalid namespace', () => {
    expect.assertions(2);
    try {
      validateConfig({
        NODE_ENV: 'nope',
        LOG_LEVEL: 'nope',
        BETTER_AUTH_SECRET: 'a'.repeat(32),
      });
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigValidationError);
      const namespaces = (err as ConfigValidationError).fieldErrors.map(
        (e) => e.namespace,
      );
      expect(namespaces.sort()).toEqual(['app', 'logger']);
    }
  });
});
