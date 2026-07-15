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
    });

    expect(config.app.nodeEnv).toBe('production');
    expect(config.app.port).toBe(4000);
    expect(config.logger.filePath).toBe('logs/custom.log');
    expect(config.logger.level).toBe('debug');
    expect(config.logger.serviceName).toBe('my-service');
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('falls back to defaults for unset env vars', () => {
    const config = validateConfig({});
    expect(config.app.nodeEnv).toBe('development');
    expect(config.app.port).toBe(3000);
    expect(config.logger.filePath).toBe('logs/app.log');
    expect(config.logger.level).toBe('info');
    expect(config.logger.serviceName).toBe('boilerplate');
  });

  it('aggregates errors across every invalid namespace', () => {
    expect.assertions(2);
    try {
      validateConfig({ NODE_ENV: 'nope', LOG_LEVEL: 'nope' });
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigValidationError);
      const namespaces = (err as ConfigValidationError).fieldErrors.map(
        (e) => e.namespace,
      );
      expect(namespaces.sort()).toEqual(['app', 'logger']);
    }
  });
});
