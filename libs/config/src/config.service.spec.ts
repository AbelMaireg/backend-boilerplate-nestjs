import { Test, TestingModule } from '@nestjs/testing';
import { CONFIG } from './config.tokens.js';
import { ConfigService } from './config.service.js';
import type { AppConfigSchema } from './config.schema.js';

const config: AppConfigSchema = {
  app: { nodeEnv: 'test', port: 3000 },
  logger: {
    filePath: 'logs/app.log',
    level: 'info',
    serviceName: 'boilerplate',
    console: true,
  },
};

describe('ConfigService', () => {
  let service: ConfigService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ConfigService, { provide: CONFIG, useValue: config }],
    }).compile();

    service = module.get<ConfigService>(ConfigService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('reads a top-level namespace value', () => {
    expect(service.get('app.port')).toBe(3000);
  });

  it('reads a nested value from another namespace', () => {
    expect(service.get('logger.serviceName')).toBe('boilerplate');
  });
});
