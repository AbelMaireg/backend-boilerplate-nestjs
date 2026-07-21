import type { ArgumentsHost } from '@nestjs/common';
import { NotFoundException } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { LoggerContextStore, type WideEventLogger } from 'logger/logger';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import { AppException } from './app.exception.js';

function setup() {
  const httpAdapter = {
    isHeadersSent: vi.fn(() => false),
    reply: vi.fn(),
  };
  const logger: WideEventLogger = { info: vi.fn(), error: vi.fn() };
  const contextStore = new LoggerContextStore();
  const filter = new AllExceptionsFilter(
    { httpAdapter } as unknown as HttpAdapterHost,
    contextStore,
    logger,
  );

  const host = {
    getType: () => 'http',
    switchToHttp: () => ({
      getResponse: () => ({ res: true }),
      getRequest: () => ({ method: 'GET', originalUrl: '/me' }),
    }),
  } as unknown as ArgumentsHost;

  return { filter, host, httpAdapter, logger, contextStore };
}

function replyBody(httpAdapter: { reply: ReturnType<typeof vi.fn> }) {
  return httpAdapter.reply.mock.calls[0][1] as {
    error: Record<string, unknown>;
  };
}

describe('AllExceptionsFilter', () => {
  it('writes the error envelope with the status from mapError', () => {
    const { filter, host, httpAdapter } = setup();

    filter.catch(new NotFoundException('no such file'), host);

    expect(httpAdapter.reply).toHaveBeenCalledTimes(1);
    expect(httpAdapter.reply.mock.calls[0][2]).toBe(404);
    expect(replyBody(httpAdapter).error).toMatchObject({
      code: 'NOT_FOUND',
      message: 'no such file',
    });
  });

  it('omits details when the error carries none', () => {
    const { filter, host, httpAdapter } = setup();

    filter.catch(new NotFoundException('no such file'), host);

    expect(replyBody(httpAdapter).error).not.toHaveProperty('details');
  });

  it('includes details when the error carries them', () => {
    const { filter, host, httpAdapter } = setup();

    filter.catch(
      new AppException('VALIDATION_FAILED', 'Request validation failed.', 400, [
        { path: 'limit', constraints: ['too big'] },
      ]),
      host,
    );

    expect(replyBody(httpAdapter).error.details).toEqual([
      { path: 'limit', constraints: ['too big'] },
    ]);
  });

  it('reuses the request id of the active wide event and leaves the logging to the interceptor', () => {
    const { filter, host, httpAdapter, logger, contextStore } = setup();

    contextStore.run(
      {
        request_id: 'req-1',
        start_time: 0,
        method: 'GET',
        url: '/me',
      },
      () => filter.catch(new NotFoundException('nope'), host),
    );

    expect(replyBody(httpAdapter).error.requestId).toBe('req-1');
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('emits its own wide event when the failure never reached the interceptor', () => {
    const { filter, host, httpAdapter, logger } = setup();

    // No contextStore.run(): this is what a guard rejection looks like, since guards run before
    // interceptors and so before the wide event exists.
    filter.catch(
      new AppException('SESSION_EXPIRED', 'Session expired.', 401),
      host,
    );

    expect(logger.error).toHaveBeenCalledTimes(1);
    const event = (logger.error as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as Record<string, unknown>;
    expect(event).toMatchObject({
      method: 'GET',
      url: '/me',
      status_code: 401,
      outcome: 'error',
      error_code: 'SESSION_EXPIRED',
    });
    // The id in the log line is the one the client is told to quote.
    expect(event.request_id).toBe(replyBody(httpAdapter).error.requestId);
  });

  it('does not try to rewrite a response that is already on the wire', () => {
    const { filter, host, httpAdapter } = setup();
    httpAdapter.isHeadersSent.mockReturnValue(true);

    filter.catch(new Error('stream died mid-download'), host);

    expect(httpAdapter.reply).not.toHaveBeenCalled();
  });

  it('rethrows on non-HTTP transports', () => {
    const { filter } = setup();
    const rpcHost = { getType: () => 'rpc' } as unknown as ArgumentsHost;
    const error = new Error('boom');

    expect(() => filter.catch(error, rpcHost)).toThrow(error);
  });
});
