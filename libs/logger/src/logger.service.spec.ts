import { Test, TestingModule } from '@nestjs/testing';
import { LoggerService } from './logger.service.js';
import {
  LoggerContextStore,
  type WideEventContext,
} from './logger-context.store.js';
import { PINO_LOGGER } from './logger.tokens.js';

describe('LoggerService', () => {
  let service: LoggerService;
  let contextStore: LoggerContextStore;
  let pino: { info: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const baseContext: WideEventContext = {
    request_id: 'req-1',
    start_time: 0,
    method: 'GET',
    url: '/test',
  };

  beforeEach(async () => {
    pino = { info: vi.fn(), error: vi.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LoggerService,
        LoggerContextStore,
        { provide: PINO_LOGGER, useValue: pino },
      ],
    }).compile();

    service = module.get(LoggerService);
    contextStore = module.get(LoggerContextStore);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('addContext merges fields into the active request context', () => {
    contextStore.run({ ...baseContext }, () => {
      service.addContext({ user_id: 'u1' });
      expect(contextStore.getStore()).toMatchObject({ user_id: 'u1' });
    });
  });

  it('addContext is a no-op outside a request context', () => {
    expect(() => service.addContext({ user_id: 'u1' })).not.toThrow();
  });

  it('getRequestId returns the seeded request id inside a request, undefined outside one', () => {
    expect(service.getRequestId()).toBeUndefined();
    contextStore.run({ ...baseContext }, () => {
      expect(service.getRequestId()).toBe('req-1');
    });
  });

  it('log() inside a request enriches context.logs instead of calling pino', () => {
    contextStore.run({ ...baseContext }, () => {
      service.log('hello', 'MyContext');
      const store = contextStore.getStore();
      expect(store?.logs).toEqual([
        { logLevel: 'log', message: 'hello', context: 'MyContext' },
      ]);
    });
    expect(pino.info).not.toHaveBeenCalled();
  });

  it('log() outside a request emits immediately via pino.info', () => {
    service.log('hello');
    expect(pino.info).toHaveBeenCalledWith({
      logLevel: 'log',
      message: 'hello',
    });
  });

  it('error() inside a request sets outcome and error, and emits nothing directly', () => {
    contextStore.run({ ...baseContext }, () => {
      service.error('boom', 'stack-trace', 'MyContext');
      const store = contextStore.getStore();
      expect(store?.outcome).toBe('error');
      expect(store?.error).toEqual({
        message: 'boom',
        stack: 'stack-trace',
        context: 'MyContext',
      });
      expect(store?.logs).toEqual([
        { logLevel: 'error', message: 'boom', context: 'MyContext' },
      ]);
    });
    expect(pino.error).not.toHaveBeenCalled();
  });

  it('error() outside a request emits immediately via pino.error', () => {
    service.error('boom', 'stack-trace');
    expect(pino.error).toHaveBeenCalledWith({
      logLevel: 'error',
      message: 'boom',
      stack: 'stack-trace',
    });
  });
});
