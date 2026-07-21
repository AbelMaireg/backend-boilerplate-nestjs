import { randomUUID } from 'node:crypto';
import {
  Catch,
  Inject,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import {
  LoggerContextStore,
  normalizeError,
  PINO_LOGGER,
  type WideEventLogger,
} from 'logger/logger';
import { mapError } from './map-error.js';

/**
 * Turns every escaped error into the one response envelope, and is the last line of defence
 * against internal detail leaking to a client.
 *
 * On logging: `LoggingInterceptor` owns the one-event-per-request contract, and by the time a
 * filter runs it has already emitted (its `finalize` teardown fires before Nest hands the
 * rejection to the exception layer). So this filter must not touch the wide event - it would be
 * writing to a store nobody will read again. The exception is a failure that never reached the
 * interceptor at all: guards and middleware run before it, so an `AuthGuard` rejection would
 * otherwise be logged nowhere. Those are exactly the cases with no active context store, which is
 * what the check below keys off.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly contextStore: LoggerContextStore,
    @Inject(PINO_LOGGER) private readonly logger: WideEventLogger,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    // Nothing to reply to on a non-HTTP transport; let it propagate to that transport's handler.
    if (host.getType() !== 'http') throw exception;

    const mapped = mapError(exception);
    const store = this.contextStore.getStore();
    const requestId = (store?.request_id as string | undefined) ?? randomUUID();

    if (!store)
      this.logUninstrumented(
        exception,
        mapped.status,
        mapped.code,
        requestId,
        host,
      );

    const { httpAdapter } = this.httpAdapterHost;
    const response = host.switchToHttp().getResponse();

    // A failure part-way through a streamed response (StreamableFile) has already committed a
    // status and headers - the connection can only be dropped, not rewritten.
    if (httpAdapter.isHeadersSent(response)) return;

    httpAdapter.reply(
      response,
      {
        error: {
          code: mapped.code,
          message: mapped.message,
          ...(mapped.details !== undefined ? { details: mapped.details } : {}),
          requestId,
        },
      },
      mapped.status,
    );
  }

  /** Emits the wide event for a request that failed before LoggingInterceptor could start one. */
  private logUninstrumented(
    exception: unknown,
    status: number,
    code: string,
    requestId: string,
    host: ArgumentsHost,
  ): void {
    const request = host.switchToHttp().getRequest<{
      method?: string;
      url?: string;
      originalUrl?: string;
    }>();

    this.logger.error({
      request_id: requestId,
      method: request?.method,
      url: request?.originalUrl ?? request?.url,
      status_code: status,
      outcome: 'error',
      error_code: code,
      error: normalizeError(exception),
      timestamp: new Date().toISOString(),
    });
  }
}
