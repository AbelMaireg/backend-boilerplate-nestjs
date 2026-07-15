import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { of, throwError, type Observable } from 'rxjs';
import { LoggingInterceptor } from './logging.interceptor.js';
import { LoggerContextStore } from './logger-context.store.js';
import type { WideEventLogger } from './wide-event-logger.interface.js';

describe('LoggingInterceptor', () => {
  let interceptor: LoggingInterceptor;
  let contextStore: LoggerContextStore;
  let logger: WideEventLogger & {
    info: ReturnType<typeof vi.fn<(event: Record<string, unknown>) => void>>;
    error: ReturnType<typeof vi.fn<(event: Record<string, unknown>) => void>>;
  };

  const httpContext = (): ExecutionContext =>
    ({
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => ({ method: 'GET', url: '/test', headers: {} }),
        getResponse: () => ({ statusCode: 200 }),
      }),
    }) as unknown as ExecutionContext;

  const rpcContext = (): ExecutionContext =>
    ({ getType: () => 'rpc' }) as unknown as ExecutionContext;

  const handlerReturning = (observable: Observable<unknown>): CallHandler => ({
    handle: () => observable,
  });

  beforeEach(() => {
    logger = {
      info: vi.fn<(event: Record<string, unknown>) => void>(),
      error: vi.fn<(event: Record<string, unknown>) => void>(),
    };
    contextStore = new LoggerContextStore();
    interceptor = new LoggingInterceptor(logger, contextStore);
  });

  it('emits exactly one info event on success', async () => {
    const result$ = interceptor.intercept(
      httpContext(),
      handlerReturning(of('ok')),
    );
    await new Promise<void>((resolve) =>
      result$.subscribe({ complete: resolve }),
    );

    expect(logger.info).toHaveBeenCalledTimes(1);
    expect(logger.error).not.toHaveBeenCalled();
    const event = logger.info.mock.calls[0][0];
    expect(event).toMatchObject({
      method: 'GET',
      url: '/test',
      status_code: 200,
      outcome: 'success',
    });
    expect(typeof event.duration_ms).toBe('number');
    expect(event.start_time).toBeUndefined();
  });

  it('emits exactly one error event and rethrows on failure', async () => {
    const err = new Error('boom');
    const result$ = interceptor.intercept(
      httpContext(),
      handlerReturning(throwError(() => err)),
    );

    const caught: unknown[] = [];
    await new Promise<void>((resolve) => {
      result$.subscribe({
        error: (e) => {
          caught.push(e);
          resolve();
        },
      });
    });

    expect(caught).toEqual([err]);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.info).not.toHaveBeenCalled();
    const event = logger.error.mock.calls[0][0];
    expect(event).toMatchObject({ outcome: 'error', status_code: 500 });
    expect(event.error).toMatchObject({ message: 'boom' });
  });

  it('passes non-HTTP contexts through untouched', async () => {
    const result$ = interceptor.intercept(
      rpcContext(),
      handlerReturning(of('ok')),
    );
    await new Promise<void>((resolve) =>
      result$.subscribe({ complete: resolve }),
    );

    expect(logger.info).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('does not clobber an outcome already set to error mid-request', async () => {
    const handler: CallHandler = {
      handle: () => {
        contextStore.set({
          outcome: 'error',
          error: { message: 'handled business error', type: 'Error' },
        });
        return of('ok');
      },
    };

    const result$ = interceptor.intercept(httpContext(), handler);
    await new Promise<void>((resolve) =>
      result$.subscribe({ complete: resolve }),
    );

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.info).not.toHaveBeenCalled();
    const event = logger.error.mock.calls[0][0];
    expect(event.outcome).toBe('error');
    expect(event.status_code).toBe(200);
  });
});
